import os
import secrets
from datetime import datetime, timedelta
from fastapi import FastAPI, Depends, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import select
from pathlib import Path
from .database import Base, engine, SessionLocal, get_db
from . import models, schemas
from .security import (
    hash_password, verify_password, create_token, decode_token,
    encrypt_pickup_pin, decrypt_pickup_pin,
)

Base.metadata.create_all(bind=engine)

def create_legacy_trip_details():
    with SessionLocal() as db:
        bookings = db.scalars(
            select(models.Booking).options(joinedload(models.Booking.ride))
        ).all()
        for booking in bookings:
            if db.get(models.BookingTripDetails, booking.id):
                continue
            pin = f"{secrets.randbelow(1_000_000):06d}"
            db.add(models.BookingTripDetails(
                booking_id=booking.id,
                pickup_location=booking.ride.source,
                drop_location=booking.ride.destination,
                pickup_pin_ciphertext=encrypt_pickup_pin(pin),
            ))
        db.commit()

create_legacy_trip_details()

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

@app.get("/api/public-config")
def public_config():
    return {"google_maps_api_key": os.getenv("GOOGLE_MAPS_API_KEY", "")}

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
def book_ride(ride_id: int, data: schemas.BookingRequestIn,
              db: Session = Depends(get_db),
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
        models.Booking.status.in_(["requested", "confirmed"])))
    if existing:
        raise HTTPException(status_code=409, detail="You already requested this ride")
    booking = models.Booking(ride_id=ride_id, passenger_id=user.id)
    pin = f"{secrets.randbelow(1_000_000):06d}"
    booking.trip_details = models.BookingTripDetails(
        pickup_location=data.pickup_location,
        drop_location=data.drop_location,
        pickup_pin_ciphertext=encrypt_pickup_pin(pin),
    )
    ride.seats_available -= 1
    db.add(booking)
    db.commit()
    db.refresh(booking)
    return booking

@app.get("/api/bookings/mine")
def my_bookings(db: Session = Depends(get_db),
                user: models.User = Depends(current_user)):
    rows = db.scalars(
        select(models.Booking)
        .options(
            joinedload(models.Booking.ride).joinedload(models.Ride.driver),
            joinedload(models.Booking.trip_details),
        )
        .where(models.Booking.passenger_id == user.id)
        .order_by(models.Booking.id.desc())
    ).all()
    return [booking_to_dict(row, passenger_view=True) for row in rows]

@app.get("/api/bookings/received")
def received_bookings(db: Session = Depends(get_db),
                      user: models.User = Depends(current_user)):
    rows = db.scalars(
        select(models.Booking)
        .join(models.Booking.ride)
        .options(
            joinedload(models.Booking.ride).joinedload(models.Ride.driver),
            joinedload(models.Booking.passenger),
            joinedload(models.Booking.trip_details),
        )
        .where(models.Ride.driver_id == user.id)
        .order_by(models.Booking.id.desc())
    ).all()
    return [booking_to_dict(row) for row in rows]

def booking_to_dict(booking, passenger_view=False):
    ride = booking.ride
    details = booking.trip_details
    result = {
        "id": booking.id,
        "ride_id": ride.id,
        "status": booking.status,
        "passenger_name": booking.passenger.name,
        "driver_name": ride.driver.name if ride.driver else "CampusRide student",
        "source": ride.source,
        "destination": ride.destination,
        "ride_date": ride.ride_date,
        "ride_time": ride.ride_time,
        "vehicle": ride.vehicle,
        "pickup_location": details.pickup_location if details else ride.source,
        "drop_location": (
            details.drop_location
            if details and (passenger_view or details.pickup_verified)
            else None
        ),
        "pickup_verified": bool(details and details.pickup_verified),
    }
    if passenger_view and details and booking.status == "confirmed" and not details.pickup_verified:
        result["pickup_pin"] = decrypt_pickup_pin(details.pickup_pin_ciphertext)
    return result

@app.patch("/api/bookings/{booking_id}")
def update_booking(booking_id: int, data: schemas.BookingDecision,
                   db: Session = Depends(get_db),
                   user: models.User = Depends(current_user)):
    booking = db.get(models.Booking, booking_id)
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    ride = db.get(models.Ride, booking.ride_id)
    if not ride or ride.driver_id != user.id:
        raise HTTPException(status_code=403, detail="Only the ride owner can update this request")
    if booking.status != "requested":
        raise HTTPException(status_code=409, detail="This booking request has already been processed")
    if data.status == "declined":
        ride.seats_available += 1
    booking.status = data.status
    db.commit()
    db.refresh(booking)
    return {"id": booking.id, "ride_id": booking.ride_id, "status": booking.status}

@app.post("/api/bookings/{booking_id}/verify-pickup")
def verify_pickup(booking_id: int, data: schemas.PickupVerificationIn,
                  db: Session = Depends(get_db),
                  user: models.User = Depends(current_user)):
    booking = db.get(models.Booking, booking_id)
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    ride = db.get(models.Ride, booking.ride_id)
    if not ride or ride.driver_id != user.id:
        raise HTTPException(status_code=403, detail="Only the ride owner can verify pickup")
    if booking.status != "confirmed":
        raise HTTPException(status_code=409, detail="Confirm the booking before verifying pickup")

    details = db.get(models.BookingTripDetails, booking.id)
    if not details:
        raise HTTPException(status_code=409, detail="Pickup details are not available")
    if details.pickup_verified:
        raise HTTPException(status_code=409, detail="Pickup has already been verified")
    if details.pin_attempts >= 5:
        raise HTTPException(status_code=429, detail="Too many incorrect PIN attempts")
    if not secrets.compare_digest(
        decrypt_pickup_pin(details.pickup_pin_ciphertext), data.pin
    ):
        details.pin_attempts += 1
        db.commit()
        raise HTTPException(status_code=400, detail="Incorrect pickup PIN")

    details.pickup_verified = True
    details.verified_at = datetime.utcnow()
    location = db.scalar(select(models.BookingLocation).where(
        models.BookingLocation.booking_id == booking.id,
        models.BookingLocation.passenger_id == booking.passenger_id))
    if location:
        db.delete(location)
    db.commit()
    return {"status": "started", "drop_location": details.drop_location}

def confirmed_booking(booking_id: int, db: Session):
    booking = db.get(models.Booking, booking_id)
    if not booking:
        raise HTTPException(status_code=404, detail="Booking not found")
    if booking.status != "confirmed":
        raise HTTPException(status_code=409, detail="Live location is available only for confirmed bookings")
    ride = db.get(models.Ride, booking.ride_id)
    if not ride:
        raise HTTPException(status_code=404, detail="Ride not found")
    return booking, ride

@app.post("/api/bookings/{booking_id}/live-location")
def share_live_location(booking_id: int, data: schemas.LocationUpdate,
                        db: Session = Depends(get_db),
                        user: models.User = Depends(current_user)):
    booking, _ = confirmed_booking(booking_id, db)
    if booking.passenger_id != user.id:
        raise HTTPException(status_code=403, detail="Only the passenger can share live location")
    details = db.get(models.BookingTripDetails, booking.id)
    if details and details.pickup_verified:
        raise HTTPException(status_code=409, detail="Live location sharing ended when pickup was verified")

    location = db.scalar(select(models.BookingLocation).where(
        models.BookingLocation.booking_id == booking.id,
        models.BookingLocation.passenger_id == user.id))
    if location:
        location.latitude = data.latitude
        location.longitude = data.longitude
        location.updated_at = datetime.utcnow()
    else:
        location = models.BookingLocation(
            booking_id=booking.id,
            passenger_id=user.id,
            latitude=data.latitude,
            longitude=data.longitude,
            updated_at=datetime.utcnow())
        db.add(location)
    db.commit()
    return {"sharing": True, "updated_at": location.updated_at}

@app.get("/api/bookings/{booking_id}/live-location")
def get_live_location(booking_id: int, db: Session = Depends(get_db),
                      user: models.User = Depends(current_user)):
    booking, ride = confirmed_booking(booking_id, db)
    if ride.driver_id != user.id:
        raise HTTPException(status_code=403, detail="Only the ride owner can view the passenger's location")
    details = db.get(models.BookingTripDetails, booking.id)
    if details and details.pickup_verified:
        return {"location": None}

    location = db.scalar(select(models.BookingLocation).where(
        models.BookingLocation.booking_id == booking.id,
        models.BookingLocation.passenger_id == booking.passenger_id))
    if not location:
        return {"location": None}
    if location.updated_at < datetime.utcnow() - timedelta(seconds=45):
        db.delete(location)
        db.commit()
        return {"location": None}

    passenger = db.get(models.User, booking.passenger_id)
    return {"location": {
        "passenger_name": passenger.name if passenger else "Passenger",
        "latitude": location.latitude,
        "longitude": location.longitude,
        "updated_at": location.updated_at,
    }}

@app.delete("/api/bookings/{booking_id}/live-location")
def stop_live_location(booking_id: int, db: Session = Depends(get_db),
                       user: models.User = Depends(current_user)):
    booking, _ = confirmed_booking(booking_id, db)
    if booking.passenger_id != user.id:
        raise HTTPException(status_code=403, detail="Only the passenger can stop live location sharing")

    location = db.scalar(select(models.BookingLocation).where(
        models.BookingLocation.booking_id == booking.id,
        models.BookingLocation.passenger_id == user.id))
    if location:
        db.delete(location)
        db.commit()
    return {"sharing": False}


app.mount("/", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")
