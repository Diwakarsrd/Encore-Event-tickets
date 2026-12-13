from datetime import datetime, timezone
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, HTTPException, Query, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select, update, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload
from .database import Base, engine, get_db
from .config import settings
from . import models, schemas
from .security import hash_password, verify_password, create_access_token
from .dependencies import get_current_user, require_admin

@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    yield
app = FastAPI(title="Event Ticket Booking API", version="1.0.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=[x.strip() for x in settings.cors_origins.split(",")], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

def now_utc(): return datetime.now(timezone.utc)
def aware(dt: datetime) -> datetime:
    return dt.replace(tzinfo=timezone.utc) if dt.tzinfo is None else dt.astimezone(timezone.utc)

@app.get("/api/health")
def health(): return {"status": "ok"}

@app.post("/api/auth/register", response_model=schemas.TokenOut, status_code=201)
def register(payload: schemas.RegisterIn, db: Session = Depends(get_db)):
    if db.scalar(select(models.User).where(models.User.email == payload.email.lower())):
        raise HTTPException(409, "An account with this email already exists")
    user = models.User(email=payload.email.lower(), full_name=payload.full_name.strip(), password_hash=hash_password(payload.password))
    db.add(user)
    try: db.commit(); db.refresh(user)
    except IntegrityError: db.rollback(); raise HTTPException(409, "An account with this email already exists")
    return {"access_token": create_access_token(str(user.id)), "user": user}

@app.post("/api/auth/login", response_model=schemas.TokenOut)
def login(payload: schemas.LoginIn, db: Session = Depends(get_db)):
    user = db.scalar(select(models.User).where(models.User.email == payload.email.lower()))
    if not user or not verify_password(payload.password, user.password_hash): raise HTTPException(401, "Incorrect email or password")
    return {"access_token": create_access_token(str(user.id)), "user": user}

@app.get("/api/auth/me", response_model=schemas.UserOut)
def me(user: models.User = Depends(get_current_user)): return user

@app.get("/api/events", response_model=list[schemas.EventOut])
def list_events(db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    return db.scalars(select(models.Event).where(models.Event.starts_at > now_utc()).order_by(models.Event.starts_at)).all()

@app.get("/api/events/search", response_model=list[schemas.EventOut])
def search_events(
    q: str | None = None,
    name: str | None = None,
    venue: str | None = None,
    category: str | None = None,
    date_from: datetime | None = None,
    date_to: datetime | None = None,
    min_price: float | None = Query(None, ge=0),
    max_price: float | None = Query(None, ge=0),
    db: Session = Depends(get_db),
    user: models.User = Depends(get_current_user),
):
    stmt = select(models.Event).where(models.Event.starts_at > now_utc())
    if q:
        stmt = stmt.where(
            or_(
                models.Event.event_code.ilike(f"%{q}%"),
                models.Event.name.ilike(f"%{q}%"),
                models.Event.venue.ilike(f"%{q}%"),
                models.Event.category.ilike(f"%{q}%"),
            )
        )
    if name:
        stmt = stmt.where(models.Event.name.ilike(f"%{name}%"))
    if venue:
        stmt = stmt.where(models.Event.venue.ilike(f"%{venue}%"))
    if category:
        stmt = stmt.where(models.Event.category.ilike(f"%{category}%"))
    if date_from:
        stmt = stmt.where(models.Event.starts_at >= aware(date_from))
    if date_to:
        stmt = stmt.where(models.Event.starts_at <= aware(date_to))
    if min_price is not None:
        stmt = stmt.where(models.Event.ticket_price >= min_price)
    if max_price is not None:
        stmt = stmt.where(models.Event.ticket_price <= max_price)
    return db.scalars(stmt.order_by(models.Event.starts_at)).all()

@app.post("/api/events", response_model=schemas.EventOut, status_code=201)
def create_event(payload: schemas.EventIn, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    if db.scalar(select(models.Event).where(models.Event.event_code == payload.event_code)): raise HTTPException(409, "Event code already exists")
    event = models.Event(**payload.model_dump())
    db.add(event)
    try: db.commit(); db.refresh(event)
    except IntegrityError: db.rollback(); raise HTTPException(409, "Event code already exists")
    return event

@app.put("/api/events/{event_id}", response_model=schemas.EventOut)
def update_event(event_id: int, payload: schemas.EventIn, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    event = db.get(models.Event, event_id)
    if not event: raise HTTPException(404, "Event not found")
    duplicate = db.scalar(select(models.Event).where(models.Event.event_code == payload.event_code, models.Event.id != event_id))
    if duplicate: raise HTTPException(409, "Event code already exists")
    for key, value in payload.model_dump().items(): setattr(event, key, value)
    try: db.commit(); db.refresh(event)
    except IntegrityError: db.rollback(); raise HTTPException(409, "Event code already exists")
    return event

@app.delete("/api/events/{event_id}", status_code=204)
def delete_event(event_id: int, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    event = db.get(models.Event, event_id)
    if not event: raise HTTPException(404, "Event not found")
    if db.scalar(select(models.Booking).where(models.Booking.event_id == event_id)): raise HTTPException(409, "Cannot delete an event with booking history")
    db.delete(event); db.commit()

@app.post("/api/events/{event_id}/add-seats", response_model=schemas.EventOut)
def add_seats(event_id: int, payload: schemas.SeatsIn, db: Session = Depends(get_db), admin: models.User = Depends(require_admin)):
    event = db.get(models.Event, event_id)
    if not event: raise HTTPException(404, "Event not found")
    event.seats_available += payload.seats; db.commit(); db.refresh(event); return event

@app.post("/api/events/{event_id}/book", response_model=schemas.BookingOut, status_code=201)
def book(event_id: int, payload: schemas.TicketsIn, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    event = db.get(models.Event, event_id)
    if not event: raise HTTPException(404, "Event not found")
    if aware(event.starts_at) <= now_utc(): raise HTTPException(400, "Past or started events cannot be booked")
    # Conditional UPDATE is the concurrency guard: competing requests cannot drive inventory below zero.
    result = db.execute(
        update(models.Event)
        .where(models.Event.id == event_id, models.Event.seats_available >= payload.tickets, models.Event.starts_at > now_utc())
        .values(seats_available=models.Event.seats_available - payload.tickets)
        .execution_options(synchronize_session=False)
    )
    if result.rowcount != 1: db.rollback(); raise HTTPException(409, "Not enough seats available")
    booking = models.Booking(user_id=user.id, event_id=event_id, tickets=payload.tickets, total_price=event.ticket_price * payload.tickets)
    db.add(booking)
    try: db.commit(); db.refresh(booking)
    except Exception: db.rollback(); raise
    return booking

@app.get("/api/bookings/me", response_model=list[schemas.BookingWithEvent])
def my_bookings(db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    return db.scalars(select(models.Booking).options(joinedload(models.Booking.event)).where(models.Booking.user_id == user.id).order_by(models.Booking.booked_at.desc())).unique().all()

@app.post("/api/bookings/{booking_id}/cancel", response_model=schemas.BookingOut)
def cancel_booking(booking_id: int, db: Session = Depends(get_db), user: models.User = Depends(get_current_user)):
    booking = db.scalar(select(models.Booking).where(models.Booking.id == booking_id).with_for_update())
    if not booking: raise HTTPException(404, "Booking not found")
    if booking.user_id != user.id: raise HTTPException(403, "You can only cancel your own bookings")
    if booking.status == models.BookingStatus.CANCELLED: raise HTTPException(409, "Booking is already cancelled")
    event = db.get(models.Event, booking.event_id)
    if aware(event.starts_at) <= now_utc(): raise HTTPException(400, "Bookings cannot be cancelled after the event starts")
    booking.status = models.BookingStatus.CANCELLED
    db.execute(
        update(models.Event)
        .where(models.Event.id == event.id)
        .values(seats_available=models.Event.seats_available + booking.tickets)
        .execution_options(synchronize_session=False)
    )
    db.commit(); db.refresh(booking); return booking
