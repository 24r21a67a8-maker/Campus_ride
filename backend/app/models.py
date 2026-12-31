from datetime import datetime
from sqlalchemy import String, Integer, DateTime, ForeignKey, Text, Float, UniqueConstraint, Boolean
from sqlalchemy.orm import Mapped, mapped_column, relationship
from .database import Base

class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    college: Mapped[str] = mapped_column(String(150), default="")
    rides = relationship("Ride", back_populates="driver")

class Ride(Base):
    __tablename__ = "rides"
    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    driver_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    source: Mapped[str] = mapped_column(String(150))
    destination: Mapped[str] = mapped_column(String(150))
    ride_date: Mapped[str] = mapped_column(String(30))
    ride_time: Mapped[str] = mapped_column(String(20))
    vehicle: Mapped[str] = mapped_column(String(30))
    seats_total: Mapped[int] = mapped_column(Integer)
    seats_available: Mapped[int] = mapped_column(Integer)
    notes: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    driver = relationship("User", back_populates="rides")
    bookings = relationship("Booking", back_populates="ride")

class Booking(Base):
    __tablename__ = "bookings"
    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    ride_id: Mapped[int] = mapped_column(ForeignKey("rides.id"))
    passenger_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    status: Mapped[str] = mapped_column(String(20), default="requested")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    ride = relationship("Ride", back_populates="bookings")
    passenger = relationship("User")
    trip_details = relationship("BookingTripDetails", back_populates="booking", uselist=False)

class BookingTripDetails(Base):
    __tablename__ = "booking_trip_details"

    booking_id: Mapped[int] = mapped_column(ForeignKey("bookings.id"), primary_key=True)
    pickup_location: Mapped[str] = mapped_column(String(200))
    drop_location: Mapped[str] = mapped_column(String(200))
    pickup_pin_ciphertext: Mapped[str] = mapped_column(String(200))
    pin_attempts: Mapped[int] = mapped_column(Integer, default=0)
    pickup_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    verified_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    booking = relationship("Booking", back_populates="trip_details")

class BookingLocation(Base):
    __tablename__ = "booking_locations"
    __table_args__ = (UniqueConstraint("booking_id", "passenger_id"),)

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    booking_id: Mapped[int] = mapped_column(ForeignKey("bookings.id"))
    passenger_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    latitude: Mapped[float] = mapped_column(Float)
    longitude: Mapped[float] = mapped_column(Float)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
