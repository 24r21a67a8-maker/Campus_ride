from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import select
from pathlib import Path
from .database import Base, engine, get_db
from . import models, schemas
from .security import hash_password, verify_password, create_token, decode_token

Base.metadata.create_all(bind=engine)
app = FastAPI(title="CampusRide API", version="1.0.0",
              description="Student ride-sharing platform API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Restrict this to your deployed frontend origin in production.
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

bearer = HTTPBearer(auto_error=False)
FRONTEND_DIR = Path(__file__).resolve().parents[2] / "frontend"

def current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer),
    db: Session = Depends(get_db)
):
    if not credentials:
        raise HTTPException(status_code=401, detail="Please log in")
    user_id = decode_token(credentials.credentials)
    user = db.get(models.User, user_id) if user_id else None
    if not user:
        raise HTTPException(status_code=401, detail="Invalid or expired token")
    return user

@app.get("/")
def home():
    return FileResponse(FRONTEND_DIR / "index.html")

@app.get("/health")
def health():
    return {"status": "running"}

@app.post("/api/auth/register", response_model=schemas.UserOut, status_code=201)
def register(data: schemas.RegisterIn, db: Session = Depends(get_db)):
    email = data.email.lower()
    if db.scalar(select(models.User).where(models.User.email == email)):
        raise HTTPException(status_code=409, detail="Email already registered")
    user = models.User(name=data.name, email=email,
                       password_hash=hash_password(data.password),
                       college=data.college)
    db.add(user)
    db.commit()
    db.refresh(user)
    return user

@app.post("/api/auth/login")
def login(data: schemas.LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(models.User).where(models.User.email == data.email.lower()))
    if not user or not verify_password(data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
    return {"access_token": create_token(user.id), "token_type": "bearer",
            "user": schemas.UserOut.model_validate(user).model_dump()}

@app.get("/api/auth/me", response_model=schemas.UserOut)
def me(user: models.User = Depends(current_user)):
    return user

@app.post("/api/rides", response_model=schemas.RideOut, status_code=201)
def create_ride(data: schemas.RideIn, db: Session = Depends(get_db),
                user: models.User = Depends(current_user)):
    ride = models.Ride(**data.model_dump(), seats_available=data.seats_total,
                       driver_id=user.id)
    db.add(ride)
    db.commit()
    db.refresh(ride)
    return ride_to_dict(ride)

def ride_to_dict(ride):
    return {
        "id": ride.id, "driver_id": ride.driver_id,
        "driver_name": ride.driver.name if ride.driver else "CampusRide student",
        "source": ride.source, "destination": ride.destination,
        "ride_date": ride.ride_date, "ride_time": ride.ride_time,
        "vehicle": ride.vehicle, "seats_total": ride.seats_total,
        "seats_available": ride.seats_available, "notes": ride.notes
    }

@app.get("/api/rides")
def list_rides(source: str = "", destination: str = "", db: Session = Depends(get_db)):
    query = select(models.Ride).options(joinedload(models.Ride.driver)).where(
        models.Ride.seats_available > 0)
    if source:
        query = query.where(models.Ride.source.ilike(f"%{source}%"))
    if destination:
        query = query.where(models.Ride.destination.ilike(f"%{destination}%"))
    rides = db.scalars(query.order_by(models.Ride.id.desc())).all()
    return [ride_to_dict(r) for r in rides]

@app.post("/api/rides/{ride_id}/book", response_model=schemas.BookingOut, status_code=201)
def book_ride(ride_id: int, db: Session = Depends(get_db),
              user: models.User = Depends(current_user)):
    ride = db.get(models.Ride, ride_id)
    if not ride:
        raise HTTPException(status_code=404, detail="Ride not found")
    if ride.driver_id == user.id:
        raise HTTPException(status_code=400, detail="You cannot book your own ride")
    if ride.seats_available < 1:
        raise HTTPException(status_code=409, detail="No seats available")
    existing = db.scalar(select(models.Booking).where(
        models.Booking.ride_id == ride_id,
        models.Booking.passenger_id == user.id,
        models.Booking.status == "requested"))
    if existing:
        raise HTTPException(status_code=409, detail="You already requested this ride")
    booking = models.Booking(ride_id=ride_id, passenger_id=user.id)
    ride.seats_available -= 1
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking

@app.get("/api/bookings/mine")
def my_bookings(db: Session = Depends(get_db),
                user: models.User = Depends(current_user)):
    rows = db.scalars(select(models.Booking).where(
        models.Booking.passenger_id == user.id).order_by(models.Booking.id.desc())).all()
    return [{"id": b.id, "ride_id": b.ride_id, "status": b.status} for b in rows]


app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")
