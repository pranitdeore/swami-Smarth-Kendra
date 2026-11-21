"""Response serializers that decorate ORM rows with computed availability."""

from __future__ import annotations

from datetime import date

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import (
    AartiRegistration,
    Devotee,
    Event,
    PahareBooking,
    PahareSlot,
    ParayanRegistration,
    ParayanType,
    RegistrationStatus,
)
from .services import active_bookings, slot_status


def devotee_brief(devotee: Devotee | None) -> dict | None:
    if devotee is None:
        return None
    return {
        "id": devotee.id,
        "full_name_mr": devotee.full_name_mr,
        "full_name_en": devotee.full_name_en,
        "mobile": devotee.mobile,
        "village": devotee.village,
    }


def slot_out(slot: PahareSlot, booked: int | None = None) -> dict:
    if booked is None:
        booked = sum(1 for b in slot.bookings if b.status == RegistrationStatus.registered)
    return {
        "id": slot.id,
        "event_id": slot.event_id,
        "slot_date": slot.slot_date,
        "start_time": slot.start_time,
        "end_time": slot.end_time,
        "capacity": slot.capacity,
        "is_active": slot.is_active,
        "note": slot.note,
        "booked": booked,
        "available": max(0, slot.capacity - booked),
        "status": slot_status(booked, slot.capacity),
    }


def booking_out(booking: PahareBooking, slot: dict | None = None) -> dict:
    return {
        "id": booking.id,
        "reference": booking.reference,
        "event_id": booking.event_id,
        "slot_id": booking.slot_id,
        "devotee_id": booking.devotee_id,
        "family_members": booking.family_members,
        "status": booking.status,
        "attendance": booking.attendance,
        "notes": booking.notes,
        "cancel_reason": booking.cancel_reason,
        "created_at": booking.created_at,
        "updated_at": booking.updated_at,
        "devotee": devotee_brief(booking.devotee),
        "slot": slot if slot is not None else (slot_out(booking.slot) if booking.slot else None),
    }


def parayan_out(registration: ParayanRegistration) -> dict:
    ptype = registration.parayan_type
    return {
        "id": registration.id,
        "reference": registration.reference,
        "event_id": registration.event_id,
        "parayan_type_id": registration.parayan_type_id,
        "devotee_id": registration.devotee_id,
        "registration_date": registration.registration_date,
        "status": registration.status,
        "attendance": registration.attendance,
        "notes": registration.notes,
        "created_at": registration.created_at,
        "devotee": devotee_brief(registration.devotee),
        "parayan_type": (
            {
                "id": ptype.id,
                "event_id": ptype.event_id,
                "name_mr": ptype.name_mr,
                "name_en": ptype.name_en,
                "description": ptype.description,
                "is_active": ptype.is_active,
            }
            if ptype
            else None
        ),
    }


def aarti_out(registration: AartiRegistration) -> dict:
    aarti = registration.aarti_time
    return {
        "id": registration.id,
        "reference": registration.reference,
        "event_id": registration.event_id,
        "aarti_time_id": registration.aarti_time_id,
        "slot_date": registration.slot_date,
        "devotee_id": registration.devotee_id,
        "family_members": registration.family_members,
        "status": registration.status,
        "attendance": registration.attendance,
        "notes": registration.notes,
        "created_at": registration.created_at,
        "devotee": devotee_brief(registration.devotee),
        "aarti_time": (
            {
                "id": aarti.id,
                "event_id": aarti.event_id,
                "aarti_time": aarti.aarti_time,
                "label_mr": aarti.label_mr,
                "label_en": aarti.label_en,
                "is_active": aarti.is_active,
            }
            if aarti
            else None
        ),
    }


def event_detail(db: Session, event: Event) -> dict:
    slot_count, capacity = db.execute(
        select(func.count(PahareSlot.id), func.coalesce(func.sum(PahareSlot.capacity), 0)).where(
            PahareSlot.event_id == event.id, PahareSlot.is_active.is_(True)
        )
    ).one()
    booked = db.scalar(
        select(func.count())
        .select_from(PahareBooking)
        .join(PahareSlot, PahareSlot.id == PahareBooking.slot_id)
        .where(
            PahareBooking.event_id == event.id,
            PahareBooking.status == RegistrationStatus.registered,
            PahareSlot.is_active.is_(True),
        )
    ) or 0
    dates = list(
        db.scalars(
            select(PahareSlot.slot_date)
            .where(PahareSlot.event_id == event.id, PahareSlot.is_active.is_(True))
            .distinct()
            .order_by(PahareSlot.slot_date)
        )
    )
    parayan_count = db.scalar(
        select(func.count())
        .select_from(ParayanRegistration)
        .where(
            ParayanRegistration.event_id == event.id,
            ParayanRegistration.status == RegistrationStatus.registered,
        )
    ) or 0
    aarti_count = db.scalar(
        select(func.count())
        .select_from(AartiRegistration)
        .where(
            AartiRegistration.event_id == event.id,
            AartiRegistration.status == RegistrationStatus.registered,
        )
    ) or 0

    parayan_types = []
    for ptype in db.scalars(
        select(ParayanType).where(ParayanType.event_id == event.id).order_by(ParayanType.id)
    ):
        parayan_types.append(
            {
                "id": ptype.id,
                "event_id": ptype.event_id,
                "name_mr": ptype.name_mr,
                "name_en": ptype.name_en,
                "description": ptype.description,
                "is_active": ptype.is_active,
            }
        )

    aarti_times = [
        {
            "id": t.id,
            "event_id": t.event_id,
            "aarti_time": t.aarti_time,
            "label_mr": t.label_mr,
            "label_en": t.label_en,
            "capacity": t.capacity,
            "is_active": t.is_active,
        }
        for t in sorted(event.aarti_times, key=lambda x: x.aarti_time)
    ]

    return {
        "id": event.id,
        "name_mr": event.name_mr,
        "name_en": event.name_en,
        "event_type": event.event_type,
        "start_date": event.start_date,
        "end_date": event.end_date,
        "description_mr": event.description_mr,
        "description_en": event.description_en,
        "status": event.status,
        "registration_start": event.registration_start,
        "registration_end": event.registration_end,
        "pahare_enabled": event.pahare_enabled,
        "parayan_enabled": event.parayan_enabled,
        "aarti_enabled": event.aarti_enabled,
        "created_at": event.created_at,
        "updated_at": event.updated_at,
        "parayan_types": parayan_types,
        "aarti_times": aarti_times,
        "pahare_dates": dates,
        "pahare_slot_count": slot_count or 0,
        "pahare_capacity": int(capacity or 0),
        "pahare_registered": booked,
        "parayan_count": parayan_count,
        "aarti_count": aarti_count,
    }


def date_range(start: date, end: date) -> list[date]:
    from datetime import timedelta

    out = []
    day = start
    while day <= end:
        out.append(day)
        day += timedelta(days=1)
    return out
