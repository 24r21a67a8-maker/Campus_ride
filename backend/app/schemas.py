from typing import Literal
from pydantic import BaseModel, EmailStr, Field, ConfigDict

class RegisterIn(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    college: str = Field(default="", max_length=150)

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    name: str
    email: EmailStr
    college: str

class RideIn(BaseModel):
    source: str = Field(min_length=2, max_length=150)
    destination: str = Field(min_length=2, max_length=150)
    ride_date: str
    ride_time: str
    vehicle: str
    seats_total: int = Field(ge=1, le=8)
    notes: str = ""

class RideOut(BaseModel):
    id: int
    driver_id: int
    driver_name: str
    source: str
    destination: str
    ride_date: str
    ride_time: str
    vehicle: str
    seats_total: int
    seats_available: int
    notes: str

class BookingOut(BaseModel):
    id: int
    ride_id: int
    passenger_id: int
    status: str

class BookingDecision(BaseModel):
    status: Literal["confirmed", "declined"]

class BookingRequestIn(BaseModel):
    pickup_location: str = Field(min_length=2, max_length=200)
    drop_location: str = Field(min_length=2, max_length=200)

class PickupVerificationIn(BaseModel):
    pin: str = Field(pattern=r"^\d{6}$")

class LocationUpdate(BaseModel):
    latitude: float = Field(ge=-90, le=90)
    longitude: float = Field(ge=-180, le=180)
