"""Public (no-login) endpoints used by the devotee-facing app and website."""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..db import get_db
from ..models import (
    AartiRegistration,
    Devotee,
    Event,
    EventStatus,
    PahareBooking,
    ParayanRegistration,
    ParayanType,
    RegistrationStatus,
)
from ..schemas import (
    AartiConfirmation,
    AartiCalendarOut,
    AartiDayOut,
    AartiRegistrationCreate,
    BookingConfirmation,
    ParayanConfirmation,
    ParayanRegistrationCreate,
    ParayanTypeOut,
    PublicPahareBookingCreate,
)
from ..serializers import aarti_out, booking_out, event_detail, parayan_out
from ..services import (
    aarti_calendar,
    aarti_day,
    aarti_slots,
    create_aarti_registration,
    create_pahare_booking,
    create_parayan_registration,
    normalize_gender,
    pahare_gender_sort_key,
    slot_matches_gender,
    slots_for_event,
)

router = APIRouter(prefix="/api/v1/public", tags=["public"])


@router.get("/info")
def public_info(db: Session = Depends(get_db)):
    center = {
        "name_mr": "श्री स्वामी समर्थ सेवा केंद्र, मनमाड",
        "name_en": "Shri Swami Samarth Seva Kendra, Manmad",
        "tagline_mr": "॥ श्री स्वामी समर्थ ॥",
        "tagline_en": "Shri Swami Samarth",
        "address_mr": "मनमाड, जि. नाशिक, महाराष्ट्र",
        "address_en": "Manmad, Dist. Nashik, Maharashtra",
    }
    active = list(
        db.scalars(
            select(Event)
            .where(Event.status == EventStatus.active, Event.end_date >= date.today())
            .order_by(Event.start_date)
        )
    )
    return {
        "center": center,
        "active_events": [event_detail(db, e) for e in active[:5]],
        "server_date": date.today().isoformat(),
    }


@router.get("/events")
def public_events(include_past: bool = False, db: Session = Depends(get_db)):
    stmt = select(Event)
    if include_past:
        stmt = stmt.where(Event.status != EventStatus.cancelled)
    else:
        stmt = stmt.where(Event.status == EventStatus.active, Event.end_date >= date.today())
    events = list(db.scalars(stmt.order_by(Event.start_date)))
    return [event_detail(db, e) for e in events]


@router.get("/events/{event_id}")
def public_event(event_id: int, db: Session = Depends(get_db)):
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="event_not_found")
    return event_detail(db, event)


@router.get("/parayan/types", response_model=list[ParayanTypeOut])
def public_parayan_types(event_id: int, db: Session = Depends(get_db)):
    return list(
        db.scalars(
            select(ParayanType).where(
                ParayanType.event_id == event_id, ParayanType.is_active.is_(True)
            ).order_by(ParayanType.name_mr)
        )
    )


@router.get("/pahare/slots")
def public_slots(
    event_id: int,
    slot_date: date | None = Query(default=None, alias="date"),
    gender: str | None = Query(default=None),
    db: Session = Depends(get_db),
):
    all_slots = slots_for_event(db, event_id, active_only=True)
    dates = sorted({row["slot_date"] for row in all_slots})
    rows = [row for row in all_slots if slot_date is None or row["slot_date"] == slot_date]
    normalized = normalize_gender(gender)
    if gender and normalized is None:
        raise HTTPException(status_code=422, detail="invalid_gender")
    if normalized:
        rows = [
            row
            for row in rows
            if slot_matches_gender(row["start_time"], row["end_time"], normalized)
        ]
        rows.sort(key=lambda row: (row["slot_date"], pahare_gender_sort_key(row["start_time"])))
    rows = [row for row in rows if row["status"] != "full"]
    return {"event_id": event_id, "dates": dates, "slots": rows}


@router.get("/aarti/slots")
def public_aarti_slots(
    event_id: int,
    slot_date: date = Query(alias="date"),
    db: Session = Depends(get_db),
):
    return [slot for slot in aarti_slots(db, event_id, slot_date) if slot["available"] > 0]


@router.get("/aarti/calendar", response_model=AartiCalendarOut)
def public_aarti_calendar(
    event_id: int,
    year: int | None = None,
    month: int | None = None,
    db: Session = Depends(get_db),
):
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="event_not_found")
    today = date.today()
    return aarti_calendar(db, event, year or today.year, month or today.month)


@router.get("/aarti/day", response_model=AartiDayOut)
def public_aarti_day(
    event_id: int,
    slot_date: date = Query(alias="date"),
    db: Session = Depends(get_db),
):
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="event_not_found")
    return aarti_day(db, event, slot_date)


@router.post("/pahare/bookings", response_model=BookingConfirmation, status_code=201)
def public_create_booking(payload: PublicPahareBookingCreate, db: Session = Depends(get_db)):
    if payload.devotee_id is None and payload.devotee is None:
        raise HTTPException(status_code=422, detail="devotee_required")
    booking = create_pahare_booking(db, payload, actor=None)
    return {
        "reference": booking.reference,
        "status": booking.status,
        "message_mr": "पहारे सेवेची नोंद यशस्वीरित्या झाली. कृपया संदर्भ क्रमांक जपून ठेवा.",
        "message_en": "Your Pahare seva registration is confirmed. Please keep the reference number.",
        "booking": booking_out(booking),
    }


@router.post("/parayan/registrations", response_model=ParayanConfirmation, status_code=201)
def public_create_parayan(payload: ParayanRegistrationCreate, db: Session = Depends(get_db)):
    if payload.devotee_id is None and payload.devotee is None:
        raise HTTPException(status_code=422, detail="devotee_required")
    registration = create_parayan_registration(db, payload, actor=None)
    return {
        "reference": registration.reference,
        "status": registration.status,
        "message_mr": "पारायण नोंद यशस्वीरित्या झाली. कृपया संदर्भ क्रमांक जपून ठेवा.",
        "message_en": "Your Parayan registration is confirmed. Please keep the reference number.",
        "registration": parayan_out(registration),
    }


@router.post("/aarti/registrations", response_model=AartiConfirmation, status_code=201)
def public_create_aarti(payload: AartiRegistrationCreate, db: Session = Depends(get_db)):
    if payload.devotee_id is None and payload.devotee is None:
        raise HTTPException(status_code=422, detail="devotee_required")
    registration = create_aarti_registration(db, payload, actor=None)
    return {
        "reference": registration.reference,
        "status": registration.status,
        "message_mr": "आरती मानाची नोंद यशस्वीरित्या झाली. कृपया संदर्भ क्रमांक जपून ठेवा.",
        "message_en": "Your Aarti honor registration is confirmed. Please keep the reference number.",
        "registration": aarti_out(registration),
    }


@router.get("/lookup")
def lookup(
    reference: str = Query(min_length=4),
    mobile: str = Query(min_length=7),
    db: Session = Depends(get_db),
):
    digits = "".join(ch for ch in mobile if ch.isdigit())[-10:]
    ref = reference.strip().upper()

    def devotee_matches(devotee_id: int) -> bool:
        devotee = db.get(Devotee, devotee_id)
        return bool(devotee and devotee.mobile == digits)

    pahare = db.scalar(
        select(PahareBooking).where(PahareBooking.reference == ref)
    )
    if pahare and devotee_matches(pahare.devotee_id):
        return {"pahare": [booking_out(pahare)], "parayan": [], "aarti": []}
    parayan = db.scalar(
        select(ParayanRegistration).where(ParayanRegistration.reference == ref)
    )
    if parayan and devotee_matches(parayan.devotee_id):
        return {"pahare": [], "parayan": [parayan_out(parayan)], "aarti": []}
    aarti = db.scalar(
        select(AartiRegistration).where(AartiRegistration.reference == ref)
    )
    if aarti and devotee_matches(aarti.devotee_id):
        return {"pahare": [], "parayan": [], "aarti": [aarti_out(aarti)]}
    raise HTTPException(status_code=404, detail="registration_not_found")
