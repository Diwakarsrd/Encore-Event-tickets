from datetime import datetime
from typing import Annotated
from pydantic import BaseModel, BeforeValidator, EmailStr, Field, ConfigDict, field_validator
from .models import Role, BookingStatus


def _require_whole_int(value):
    if isinstance(value, bool) or isinstance(value, float):
        raise ValueError("Must be a whole integer")
    return value


WholeInt = Annotated[int, BeforeValidator(_require_whole_int)]


class RegisterIn(BaseModel):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=120)
    password: str = Field(min_length=8, max_length=128)


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: int
    email: EmailStr
    full_name: str
    role: Role
    model_config = ConfigDict(from_attributes=True)


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut


class EventIn(BaseModel):
    event_code: str = Field(min_length=2, max_length=40)
    name: str = Field(min_length=2, max_length=180)
    venue: str = Field(min_length=2, max_length=180)
    category: str = Field(min_length=2, max_length=60)
    starts_at: datetime
    ticket_price: float = Field(ge=0)
    seats_available: WholeInt = Field(ge=0)

    @field_validator("event_code", "name", "venue", "category", mode="before")
    @classmethod
    def strip_text(cls, value):
        return value.strip() if isinstance(value, str) else value


class EventOut(EventIn):
    id: int
    model_config = ConfigDict(from_attributes=True)


class TicketsIn(BaseModel):
    tickets: WholeInt = Field(ge=1)


class SeatsIn(BaseModel):
    seats: WholeInt = Field(ge=1)


class BookingOut(BaseModel):
    id: int
    event_id: int
    tickets: int
    total_price: float
    booked_at: datetime
    status: BookingStatus
    model_config = ConfigDict(from_attributes=True)


class BookingWithEvent(BookingOut):
    event: EventOut
