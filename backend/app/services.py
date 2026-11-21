"""Domain services: devotees, registrations, availability, dashboard aggregates."""

from __future__ import annotations

import math
from datetime import date, datetime, time, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy import Select, and_, func, or_, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .config import settings
from .deps import audit
from .models import (
    AartiDayConfig,
    AartiRegistration,
    AartiTime,
    AttendanceStatus,
    Devotee,
    Event,
    EventStatus,
    ManagementUser,
    Notification,
    PahareBooking,
    PahareSlot,
    ParayanRegistration,
    ParayanType,
    RegistrationStatus,
)
from .realtime import hub


# ------------------------------------------------------------------ references


def next_reference(db: Session, model, prefix: str) -> str:
    year = datetime.now(timezone.utc).year % 100
    base = f"{prefix}-{year:02d}"
    existing = db.scalar(select(func.count()).select_from(model).where(model.reference.like(f"{base}-%")))
    seq = (existing or 0) + 1
    for _ in range(200):
        candidate = f"{base}-{seq:04d}"
        if not db.scalar(select(model.id).where(model.reference == candidate)):
            return candidate
        seq += 1
    return f"{base}-{int(datetime.now(timezone.utc).timestamp() * 1000):x}"


def acquire_write_lock(db: Session) -> None:
    """Serialise the capacity check + insert on SQLite (Postgres uses row locks)."""
    if settings.is_sqlite:
        try:
            db.rollback()
            db.execute(text("BEGIN IMMEDIATE"))
        except Exception:
            db.rollback()


# ------------------------------------------------------------------- devotees


def normalize_name(value: str | None) -> str:
    if not value:
        return ""
    return "".join(ch for ch in value.casefold() if ch.isalnum())


def find_devotee_duplicates(
    db: Session, mobile: str | None, full_name_mr: str | None = None, exclude_id: int | None = None
) -> list[dict]:
    results: list[dict] = []
    seen: set[int] = set()
    if mobile:
        for row in db.scalars(select(Devotee).where(Devotee.mobile == mobile, Devotee.is_archived.is_(False))):
            if exclude_id and row.id == exclude_id:
                continue
            results.append(
                {
                    "id": row.id,
                    "full_name_mr": row.full_name_mr,
                    "mobile": row.mobile,
                    "village": row.village,
                    "reason": "mobile",
                }
            )
            seen.add(row.id)
    if full_name_mr:
        target = normalize_name(full_name_mr)
        like = f"%{full_name_mr.strip()}%"
        for row in db.scalars(
            select(Devotee).where(Devotee.full_name_mr.ilike(like), Devotee.is_archived.is_(False)).limit(20)
        ):
            if (exclude_id and row.id == exclude_id) or row.id in seen:
                continue
            if normalize_name(row.full_name_mr) == target:
                results.append(
                    {
                        "id": row.id,
                        "full_name_mr": row.full_name_mr,
                        "mobile": row.mobile,
                        "village": row.village,
                        "reason": "name",
                    }
                )
    return results


def resolve_devotee(
    db: Session,
    devotee_id: int | None,
    payload,
    actor: ManagementUser | None,
    allow_create: bool = True,
) -> tuple[Devotee, bool]:
    """Reuse an existing devotee record or create one from inline details."""
    if devotee_id:
        devotee = db.get(Devotee, devotee_id)
        if devotee is None or devotee.is_archived:
            raise HTTPException(status_code=404, detail="devotee_not_found")
        return devotee, False

    if payload is None:
        raise HTTPException(status_code=422, detail="devotee_required")
    if not allow_create:
        raise HTTPException(status_code=422, detail="devotee_required")

    existing = db.scalar(
        select(Devotee).where(
            Devotee.mobile == payload.mobile,
            Devotee.is_archived.is_(False),
            func.lower(Devotee.full_name_mr) == payload.full_name_mr.lower(),
        )
    )
    if existing is not None:
        return existing, False

    devotee = Devotee(
        **payload.model_dump(),
        created_by=actor.full_name if actor else "Public",
        updated_by=actor.full_name if actor else "Public",
    )
    db.add(devotee)
    db.flush()
    return devotee, True


# ---------------------------------------------------------------------- slots


PAHARE_FEMALE_START = 8 * 60
PAHARE_FEMALE_END = 20 * 60
PAHARE_MALE_START = 20 * 60
PAHARE_MALE_END = 8 * 60


def normalize_gender(value: str | None) -> str | None:
    """Map common inputs (and Marathi words) to ``male`` / ``female``."""
    if not value:
        return None
    text = value.strip().lower()
    if text in {"male", "m", "पुरुष", "पुरूष"}:
        return "male"
    if text in {"female", "f", "स्त्री", "महिला", "स्त्रिया"}:
        return "female"
    return None


def slot_matches_gender(start, end, gender: str) -> bool:
    """Pahare rule: women 8:00-20:00, men 20:00-08:00 (crossing midnight)."""
    start_minutes = start.hour * 60 + start.minute
    end_minutes = end.hour * 60 + end.minute
    if gender == "female":
        return PAHARE_FEMALE_START <= start_minutes < end_minutes <= PAHARE_FEMALE_END
    return start_minutes >= PAHARE_MALE_START or end_minutes <= PAHARE_MALE_END


def pahare_gender_sort_key(start) -> int:
    """Evening slots first, then the early-morning half of the same night."""
    minutes = start.hour * 60 + start.minute
    return minutes if minutes >= PAHARE_MALE_START else minutes + 24 * 60


def slot_status(booked: int, capacity: int) -> str:
    available = max(0, capacity - booked)
    if available == 0:
        return "full"
    few_threshold = max(1, math.ceil(capacity * 0.3))
    return "few" if available <= few_threshold else "available"


def slot_out(slot: PahareSlot, bookings: list[PahareBooking] | None = None) -> dict:
    rows = bookings if bookings is not None else slot.bookings
    booked = sum(1 for b in rows if b.status == RegistrationStatus.registered)
    capacity = slot.capacity
    return {
        "id": slot.id,
        "event_id": slot.event_id,
        "slot_date": slot.slot_date,
        "start_time": slot.start_time,
        "end_time": slot.end_time,
        "capacity": capacity,
        "is_active": slot.is_active,
        "note": slot.note,
        "booked": booked,
        "available": max(0, capacity - booked),
        "status": slot_status(booked, capacity),
    }


def active_bookings(db: Session, slot_ids: list[int]) -> dict[int, int]:
    if not slot_ids:
        return {}
    rows = db.execute(
        select(PahareBooking.slot_id, func.count())
        .where(
            PahareBooking.slot_id.in_(slot_ids),
            PahareBooking.status == RegistrationStatus.registered,
        )
        .group_by(PahareBooking.slot_id)
    ).all()
    return {slot_id: count for slot_id, count in rows}


def slots_for_event(db: Session, event_id: int, slot_date: date | None = None, active_only: bool = False) -> list[dict]:
    stmt = select(PahareSlot).where(PahareSlot.event_id == event_id)
    if slot_date:
        stmt = stmt.where(PahareSlot.slot_date == slot_date)
    if active_only:
        stmt = stmt.where(PahareSlot.is_active.is_(True))
    slots = list(db.scalars(stmt.order_by(PahareSlot.slot_date, PahareSlot.start_time)))
    counts = active_bookings(db, [s.id for s in slots])
    out = []
    for slot in slots:
        booked = counts.get(slot.id, 0)
        out.append(
            {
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
        )
    return out


def generate_slots(
    db: Session,
    event: Event,
    start_date: date,
    end_date: date,
    slot_minutes: int,
    day_start: str,
    day_end: str,
    capacity: int,
    replace_existing: bool,
    actor: ManagementUser,
) -> int:
    if end_date < start_date:
        raise HTTPException(status_code=422, detail="end_before_start")
    start_minutes = _parse_minutes(day_start)
    end_minutes = _parse_minutes(day_end)
    if end_minutes <= start_minutes:
        raise HTTPException(status_code=422, detail="invalid_window")
    if (end_minutes - start_minutes) % slot_minutes != 0:
        raise HTTPException(status_code=422, detail="slot_minutes_mismatch")

    created = 0
    day = start_date
    while day <= end_date:
        if replace_existing:
            for slot in list(
                db.scalars(select(PahareSlot).where(PahareSlot.event_id == event.id, PahareSlot.slot_date == day))
            ):
                booked = db.scalar(
                    select(func.count()).select_from(PahareBooking).where(
                        PahareBooking.slot_id == slot.id,
                        PahareBooking.status == RegistrationStatus.registered,
                    )
                )
                if booked:
                    continue  # never delete a slot with live registrations
                db.delete(slot)
            db.flush()
        cursor = start_minutes
        while cursor < end_minutes:
            start_t = _minutes_to_time(cursor)
            end_t = _minutes_to_time(cursor + slot_minutes)
            exists = db.scalar(
                select(PahareSlot.id).where(
                    PahareSlot.event_id == event.id,
                    PahareSlot.slot_date == day,
                    PahareSlot.start_time == start_t,
                )
            )
            if not exists:
                db.add(
                    PahareSlot(
                        event_id=event.id,
                        slot_date=day,
                        start_time=start_t,
                        end_time=end_t,
                        capacity=capacity,
                        created_by=actor.full_name,
                    )
                )
                created += 1
            cursor += slot_minutes
        day += timedelta(days=1)
    audit(
        db,
        actor,
        "slots_generated",
        "event",
        event.id,
        {
            "start_date": start_date.isoformat(),
            "end_date": end_date.isoformat(),
            "slot_minutes": slot_minutes,
            "capacity": capacity,
            "created": created,
        },
    )
    return created


def _parse_minutes(value: str) -> int:
    if value == "24:00":
        return 24 * 60
    hours, minutes = value.split(":")[:2]
    return int(hours) * 60 + int(minutes)


def _minutes_to_time(minutes: int) -> time:
    minutes = minutes % (24 * 60)
    return time(hour=minutes // 60, minute=minutes % 60)


# ---------------------------------------------------------------- validations


def ensure_event_open(event: Event, today: date, public: bool) -> None:
    if public and event.status != EventStatus.active:
        raise HTTPException(status_code=409, detail="event_not_active")
    if event.registration_start and today < event.registration_start:
        raise HTTPException(status_code=409, detail="registration_not_started")
    if event.registration_end and today > event.registration_end:
        raise HTTPException(status_code=409, detail="registration_closed")


def ensure_date_in_event(event: Event, day: date) -> None:
    if not (event.start_date <= day <= event.end_date):
        raise HTTPException(status_code=422, detail="date_outside_event")


def ensure_optional(condition: bool, detail: str, code: int = 422) -> None:
    if not condition:
        raise HTTPException(status_code=code, detail=detail)


# -------------------------------------------------------------- pahare booking


def create_pahare_booking(db: Session, data, actor: ManagementUser | None) -> PahareBooking:
    event = db.get(Event, data.event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="event_not_found")
    ensure_event_open(event, date.today(), public=actor is None)

    acquire_write_lock(db)
    slot = db.scalar(
        select(PahareSlot).where(PahareSlot.id == data.slot_id).with_for_update()
    )
    if slot is None or slot.event_id != event.id:
        raise HTTPException(status_code=404, detail="slot_not_found")
    if not slot.is_active:
        raise HTTPException(status_code=409, detail="slot_inactive")
    ensure_date_in_event(event, slot.slot_date)

    booked = db.scalar(
        select(func.count())
        .select_from(PahareBooking)
        .where(
            PahareBooking.slot_id == slot.id,
            PahareBooking.status == RegistrationStatus.registered,
        )
    ) or 0
    if booked >= slot.capacity:
        raise HTTPException(status_code=409, detail="slot_full")

    devotee, created = resolve_devotee(db, data.devotee_id, data.devotee, actor)

    gender = normalize_gender(getattr(data, "gender", None)) or normalize_gender(devotee.gender)
    if actor is None and gender is None:
        raise HTTPException(status_code=422, detail="gender_required")
    if gender is not None:
        if not slot_matches_gender(slot.start_time, slot.end_time, gender):
            raise HTTPException(status_code=409, detail="gender_window_mismatch")
        if not devotee.gender:
            devotee.gender = gender

    duplicate = db.scalar(
        select(PahareBooking).where(
            PahareBooking.slot_id == slot.id,
            PahareBooking.devotee_id == devotee.id,
            PahareBooking.status == RegistrationStatus.registered,
        )
    )
    if duplicate is not None:
        raise HTTPException(status_code=409, detail="duplicate_booking")

    booking = PahareBooking(
        reference=next_reference(db, PahareBooking, "PSM"),
        event_id=event.id,
        slot_id=slot.id,
        devotee_id=devotee.id,
        family_members=data.family_members,
        notes=data.notes,
        created_by=actor.full_name if actor else "Public",
        updated_by=actor.full_name if actor else "Public",
    )
    db.add(booking)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="duplicate_booking")

    audit(
        db,
        actor,
        "pahare_booking_created",
        "pahare_booking",
        booking.id,
        {
            "reference": booking.reference,
            "devotee": devotee.full_name_mr,
            "slot_date": slot.slot_date.isoformat(),
            "start_time": slot.start_time.strftime("%H:%M"),
        },
        actor_name="Public" if actor is None else None,
    )
    db.commit()
    db.refresh(booking)
    hub.publish(
        "pahare.booking.created",
        {
            "id": booking.id,
            "reference": booking.reference,
            "slot_id": slot.id,
            "date": slot.slot_date.isoformat(),
            "devotee": devotee.full_name_mr,
            "available": max(0, slot.capacity - booked - 1),
            "devotee_created": created,
        },
    )
    _notify(
        db,
        "registration",
        "नवीन पहारे नोंद",
        "New Pahare registration",
        f"{devotee.full_name_mr} — {slot.slot_date.isoformat()} {slot.start_time.strftime('%H:%M')}",
    )
    return booking


def update_pahare_booking(db: Session, booking: PahareBooking, data, actor: ManagementUser) -> PahareBooking:
    if data.status == RegistrationStatus.cancelled and booking.status != RegistrationStatus.cancelled:
        booking.status = RegistrationStatus.cancelled
        booking.cancel_reason = data.cancel_reason
    elif data.status == RegistrationStatus.registered and booking.status == RegistrationStatus.cancelled:
        slot = db.get(PahareSlot, data.slot_id or booking.slot_id)
        if slot is None:
            raise HTTPException(status_code=404, detail="slot_not_found")
        booked = db.scalar(
            select(func.count())
            .select_from(PahareBooking)
            .where(PahareBooking.slot_id == slot.id, PahareBooking.status == RegistrationStatus.registered)
        ) or 0
        if booked >= slot.capacity:
            raise HTTPException(status_code=409, detail="slot_full")
        booking.status = RegistrationStatus.registered
        booking.cancel_reason = None

    if data.slot_id and data.slot_id != booking.slot_id:
        new_slot = db.get(PahareSlot, data.slot_id)
        if new_slot is None or new_slot.event_id != booking.event_id:
            raise HTTPException(status_code=404, detail="slot_not_found")
        booked = db.scalar(
            select(func.count())
            .select_from(PahareBooking)
            .where(PahareBooking.slot_id == new_slot.id, PahareBooking.status == RegistrationStatus.registered)
        ) or 0
        if booking.status == RegistrationStatus.registered and booked >= new_slot.capacity:
            raise HTTPException(status_code=409, detail="slot_full")
        booking.slot_id = new_slot.id

    if data.family_members is not None:
        booking.family_members = data.family_members
    if data.notes is not None:
        booking.notes = data.notes
    if data.attendance is not None:
        booking.attendance = data.attendance
        booking.attendance_marked_at = datetime.now(timezone.utc)
        booking.attendance_marked_by = actor.full_name
    booking.updated_by = actor.full_name
    db.flush()
    audit(db, actor, "pahare_booking_updated", "pahare_booking", booking.id, data.model_dump(exclude_none=True, mode="json"))
    db.commit()
    db.refresh(booking)
    hub.publish("pahare.booking.updated", {"id": booking.id, "reference": booking.reference, "status": booking.status.value})
    return booking


# -------------------------------------------------------------------- parayan


def create_parayan_registration(db: Session, data, actor: ManagementUser | None) -> ParayanRegistration:
    event = db.get(Event, data.event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="event_not_found")
    ensure_event_open(event, date.today(), public=actor is None)
    ptype = db.get(ParayanType, data.parayan_type_id)
    if ptype is None or ptype.event_id != event.id or not ptype.is_active:
        raise HTTPException(status_code=404, detail="parayan_type_not_found")

    acquire_write_lock(db)
    devotee, created = resolve_devotee(db, data.devotee_id, data.devotee, actor)

    duplicate = db.scalar(
        select(ParayanRegistration).where(
            ParayanRegistration.event_id == event.id,
            ParayanRegistration.parayan_type_id == ptype.id,
            ParayanRegistration.devotee_id == devotee.id,
            ParayanRegistration.status == RegistrationStatus.registered,
        )
    )
    if duplicate is not None:
        raise HTTPException(status_code=409, detail="duplicate_registration")

    registration = ParayanRegistration(
        reference=next_reference(db, ParayanRegistration, "PRY"),
        event_id=event.id,
        parayan_type_id=ptype.id,
        devotee_id=devotee.id,
        registration_date=data.registration_date or date.today(),
        notes=data.notes,
        created_by=actor.full_name if actor else "Public",
        updated_by=actor.full_name if actor else "Public",
    )
    db.add(registration)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="duplicate_registration")

    audit(
        db,
        actor,
        "parayan_registration_created",
        "parayan_registration",
        registration.id,
        {"reference": registration.reference, "devotee": devotee.full_name_mr, "type": ptype.name_en},
        actor_name="Public" if actor is None else None,
    )
    db.commit()
    db.refresh(registration)
    hub.publish(
        "parayan.registration.created",
        {"id": registration.id, "reference": registration.reference, "devotee": devotee.full_name_mr, "devotee_created": created},
    )
    _notify(db, "registration", "नवीन पारायण नोंद", "New Parayan registration", f"{devotee.full_name_mr} — {ptype.name_mr}")
    return registration


def update_parayan_registration(
    db: Session, registration: ParayanRegistration, data, actor: ManagementUser
) -> ParayanRegistration:
    if data.parayan_type_id and data.parayan_type_id != registration.parayan_type_id:
        ptype = db.get(ParayanType, data.parayan_type_id)
        if ptype is None or ptype.event_id != registration.event_id:
            raise HTTPException(status_code=404, detail="parayan_type_not_found")
        duplicate = db.scalar(
            select(ParayanRegistration).where(
                ParayanRegistration.event_id == registration.event_id,
                ParayanRegistration.parayan_type_id == ptype.id,
                ParayanRegistration.devotee_id == registration.devotee_id,
                ParayanRegistration.status == RegistrationStatus.registered,
                ParayanRegistration.id != registration.id,
            )
        )
        if duplicate is not None:
            raise HTTPException(status_code=409, detail="duplicate_registration")
        registration.parayan_type_id = ptype.id
    if data.registration_date:
        registration.registration_date = data.registration_date
    if data.notes is not None:
        registration.notes = data.notes
    if data.status is not None:
        registration.status = data.status
    if data.attendance is not None:
        registration.attendance = data.attendance
        registration.attendance_marked_at = datetime.now(timezone.utc)
        registration.attendance_marked_by = actor.full_name
    registration.updated_by = actor.full_name
    db.flush()
    audit(db, actor, "parayan_registration_updated", "parayan_registration", registration.id, data.model_dump(exclude_none=True, mode="json"))
    db.commit()
    db.refresh(registration)
    hub.publish("parayan.registration.updated", {"id": registration.id, "status": registration.status.value})
    return registration


# ---------------------------------------------------------------------- aarti


def aarti_slots(db: Session, event_id: int, slot_date: date) -> list[dict]:
    """All active Aarti times for one date with live booking counts."""
    times = list(
        db.scalars(
            select(AartiTime)
            .where(AartiTime.event_id == event_id, AartiTime.is_active.is_(True))
            .order_by(AartiTime.aarti_time)
        )
    )
    if not times:
        return []
    time_ids = [t.id for t in times]
    rows = db.execute(
        select(AartiRegistration.aarti_time_id, Devotee.full_name_mr, AartiRegistration.id)
        .join(Devotee, Devotee.id == AartiRegistration.devotee_id)
        .where(
            AartiRegistration.slot_date == slot_date,
            AartiRegistration.aarti_time_id.in_(time_ids),
            AartiRegistration.status == RegistrationStatus.registered,
        )
        .order_by(AartiRegistration.created_at)
    ).all()
    by_time: dict[int, dict] = {}
    for time_id, name, reg_id in rows:
        entry = by_time.setdefault(time_id, {"names": [], "ids": []})
        entry["names"].append(name)
        entry["ids"].append(reg_id)

    slots: list[dict] = []
    for t in times:
        taken = by_time.get(t.id, {"names": [], "ids": []})
        booked = len(taken["names"])
        capacity = max(1, t.capacity or 1)
        available = max(0, capacity - booked)
        status = "full" if available == 0 else ("partial" if booked else "available")
        slots.append(
            {
                "aarti_time_id": t.id,
                "slot_date": slot_date,
                "aarti_time": t.aarti_time,
                "label_mr": t.label_mr,
                "label_en": t.label_en,
                "is_active": t.is_active,
                "capacity": capacity,
                "booked": booked > 0,
                "booked_count": booked,
                "available": available,
                "status": status,
                "devotee_names": taken["names"],
                "registration_ids": taken["ids"],
            }
        )
    return slots


def aarti_day_config(db: Session, event_id: int, day: date) -> AartiDayConfig | None:
    return db.scalar(
        select(AartiDayConfig).where(AartiDayConfig.event_id == event_id, AartiDayConfig.day == day)
    )


def aarti_day_is_open(event: Event, day: date, config: AartiDayConfig | None) -> bool:
    if not (event.start_date <= day <= event.end_date):
        return False
    if config is not None:
        return config.is_open
    return True


def aarti_day(db: Session, event: Event, day: date) -> dict:
    config = aarti_day_config(db, event.id, day)
    slots = aarti_slots(db, event.id, day)
    is_open = aarti_day_is_open(event, day, config)
    capacity = sum(slot["capacity"] for slot in slots) if is_open else 0
    booked = sum(slot["booked_count"] for slot in slots)
    if not is_open or not slots:
        status = "closed"
    elif booked >= capacity:
        status = "full"
    elif booked:
        status = "partial"
    else:
        status = "available"
    return {
        "event_id": event.id,
        "day": day,
        "is_open": is_open,
        "note": config.note if config else None,
        "capacity": capacity,
        "booked": booked,
        "status": status,
        "slots": slots if is_open else [],
    }


def aarti_calendar(db: Session, event: Event, year: int, month: int) -> dict:
    import calendar as _calendar

    first = date(year, month, 1)
    last = date(year, month, _calendar.monthrange(year, month)[1])
    start = max(first, event.start_date)
    end = min(last, event.end_date)
    active_times = list(
        db.scalars(
            select(AartiTime).where(AartiTime.event_id == event.id, AartiTime.is_active.is_(True))
        )
    )
    total_capacity = sum(max(1, t.capacity or 1) for t in active_times)
    counts = dict(
        db.execute(
            select(AartiRegistration.slot_date, func.count())
            .where(
                AartiRegistration.event_id == event.id,
                AartiRegistration.status == RegistrationStatus.registered,
                AartiRegistration.slot_date >= start,
                AartiRegistration.slot_date <= end,
            )
            .group_by(AartiRegistration.slot_date)
        ).all()
    )
    overrides = {
        cfg.day: cfg
        for cfg in db.scalars(
            select(AartiDayConfig).where(
                AartiDayConfig.event_id == event.id,
                AartiDayConfig.day >= start,
                AartiDayConfig.day <= end,
            )
        )
    }
    days = []
    cursor = start
    while cursor <= end:
        config = overrides.get(cursor)
        is_open = aarti_day_is_open(event, cursor, config) and bool(active_times)
        booked = counts.get(cursor, 0) if is_open else 0
        if not is_open:
            status = "closed"
        elif total_capacity == 0 or booked >= total_capacity:
            status = "full"
        elif booked:
            status = "partial"
        else:
            status = "available"
        days.append(
            {
                "day": cursor,
                "is_open": is_open,
                "capacity": total_capacity if is_open else 0,
                "booked": booked,
                "status": status,
            }
        )
        cursor += timedelta(days=1)
    return {
        "event_id": event.id,
        "year": year,
        "month": month,
        "event_start": event.start_date,
        "event_end": event.end_date,
        "days": days,
    }


def create_aarti_registration(db: Session, data, actor: ManagementUser | None) -> AartiRegistration:
    event = db.get(Event, data.event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="event_not_found")
    ensure_event_open(event, date.today(), public=actor is None)
    aarti = db.get(AartiTime, data.aarti_time_id)
    if aarti is None or aarti.event_id != event.id or not aarti.is_active:
        raise HTTPException(status_code=404, detail="aarti_time_not_found")
    ensure_date_in_event(event, data.slot_date)
    config = aarti_day_config(db, event.id, data.slot_date)
    if not aarti_day_is_open(event, data.slot_date, config):
        raise HTTPException(status_code=409, detail="aarti_closed")

    acquire_write_lock(db)
    capacity = max(1, aarti.capacity or 1)
    booked = db.scalar(
        select(func.count())
        .select_from(AartiRegistration)
        .where(
            AartiRegistration.aarti_time_id == aarti.id,
            AartiRegistration.slot_date == data.slot_date,
            AartiRegistration.status == RegistrationStatus.registered,
        )
    ) or 0
    if booked >= capacity:
        raise HTTPException(status_code=409, detail="slot_full")

    devotee, created = resolve_devotee(db, data.devotee_id, data.devotee, actor)
    already = db.scalar(
        select(AartiRegistration.id).where(
            AartiRegistration.aarti_time_id == aarti.id,
            AartiRegistration.slot_date == data.slot_date,
            AartiRegistration.devotee_id == devotee.id,
            AartiRegistration.status == RegistrationStatus.registered,
        )
    )
    if already:
        raise HTTPException(status_code=409, detail="duplicate_registration")

    registration = AartiRegistration(
        reference=next_reference(db, AartiRegistration, "ART"),
        event_id=event.id,
        aarti_time_id=aarti.id,
        slot_date=data.slot_date,
        devotee_id=devotee.id,
        family_members=data.family_members,
        notes=data.notes,
        created_by=actor.full_name if actor else "Public",
        updated_by=actor.full_name if actor else "Public",
    )
    db.add(registration)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="slot_full")

    audit(
        db,
        actor,
        "aarti_registration_created",
        "aarti_registration",
        registration.id,
        {"reference": registration.reference, "devotee": devotee.full_name_mr, "time": aarti.aarti_time.strftime("%H:%M")},
        actor_name="Public" if actor is None else None,
    )
    db.commit()
    db.refresh(registration)
    hub.publish(
        "aarti.registration.created",
        {"id": registration.id, "reference": registration.reference, "devotee": devotee.full_name_mr, "devotee_created": created},
    )
    _notify(db, "registration", "नवीन आरती मान नोंद", "New Aarti honor registration", f"{devotee.full_name_mr} — {data.slot_date.isoformat()}")
    return registration


def update_aarti_registration(
    db: Session, registration: AartiRegistration, data, actor: ManagementUser
) -> AartiRegistration:
    target_time = data.aarti_time_id or registration.aarti_time_id
    target_date = data.slot_date or registration.slot_date
    if data.aarti_time_id or data.slot_date:
        aarti = db.get(AartiTime, target_time)
        if aarti is None or aarti.event_id != registration.event_id:
            raise HTTPException(status_code=404, detail="aarti_time_not_found")
        ensure_date_in_event(registration.event, target_date)
        config = aarti_day_config(db, registration.event_id, target_date)
        if not aarti_day_is_open(registration.event, target_date, config):
            raise HTTPException(status_code=409, detail="aarti_closed")
        capacity = max(1, aarti.capacity or 1)
        booked = db.scalar(
            select(func.count())
            .select_from(AartiRegistration)
            .where(
                AartiRegistration.aarti_time_id == target_time,
                AartiRegistration.slot_date == target_date,
                AartiRegistration.status == RegistrationStatus.registered,
                AartiRegistration.id != registration.id,
            )
        ) or 0
        if booked >= capacity:
            raise HTTPException(status_code=409, detail="slot_full")
        duplicate = db.scalar(
            select(AartiRegistration.id).where(
                AartiRegistration.aarti_time_id == target_time,
                AartiRegistration.slot_date == target_date,
                AartiRegistration.devotee_id == registration.devotee_id,
                AartiRegistration.status == RegistrationStatus.registered,
                AartiRegistration.id != registration.id,
            )
        )
        if duplicate is not None:
            raise HTTPException(status_code=409, detail="duplicate_registration")
        registration.aarti_time_id = target_time
        registration.slot_date = target_date
    if data.family_members is not None:
        registration.family_members = data.family_members
    if data.notes is not None:
        registration.notes = data.notes
    if data.status is not None:
        registration.status = data.status
    if data.attendance is not None:
        registration.attendance = data.attendance
        registration.attendance_marked_at = datetime.now(timezone.utc)
        registration.attendance_marked_by = actor.full_name
    registration.updated_by = actor.full_name
    db.flush()
    audit(db, actor, "aarti_registration_updated", "aarti_registration", registration.id, data.model_dump(exclude_none=True, mode="json"))
    db.commit()
    db.refresh(registration)
    hub.publish("aarti.registration.updated", {"id": registration.id, "status": registration.status.value})
    return registration


# ------------------------------------------------------------------ dashboard


def _notify(db: Session, kind: str, title_mr: str, title_en: str, body: str) -> None:
    db.add(Notification(kind=kind, title_mr=title_mr, title_en=title_en, body_mr=body, body_en=body))
    db.commit()


def dashboard_summary(db: Session) -> dict:
    today = date.today()
    devotees = db.scalar(select(func.count()).select_from(Devotee).where(Devotee.is_archived.is_(False))) or 0
    archived = db.scalar(select(func.count()).select_from(Devotee).where(Devotee.is_archived.is_(True))) or 0
    active_events = db.scalar(
        select(func.count()).select_from(Event).where(Event.status == EventStatus.active)
    ) or 0
    upcoming = list(
        db.scalars(
            select(Event)
            .where(Event.status == EventStatus.active, Event.end_date >= today)
            .order_by(Event.start_date)
            .limit(5)
        )
    )
    pahare_booked = db.scalar(
        select(func.count()).select_from(PahareBooking).where(PahareBooking.status == RegistrationStatus.registered)
    ) or 0
    available_slots = db.scalar(
        select(func.count())
        .select_from(PahareSlot)
        .where(
            PahareSlot.is_active.is_(True),
            PahareSlot.slot_date >= today,
            PahareSlot.capacity
            > (
                select(func.count())
                .select_from(PahareBooking)
                .where(
                    PahareBooking.slot_id == PahareSlot.id,
                    PahareBooking.status == RegistrationStatus.registered,
                )
                .scalar_subquery()
            ),
        )
    ) or 0
    parayan_count = db.scalar(
        select(func.count()).select_from(ParayanRegistration).where(ParayanRegistration.status == RegistrationStatus.registered)
    ) or 0
    aarti_count = db.scalar(
        select(func.count()).select_from(AartiRegistration).where(AartiRegistration.status == RegistrationStatus.registered)
    ) or 0
    start_of_day = datetime.combine(today, time.min, tzinfo=timezone.utc)
    today_registrations = 0
    for model in (PahareBooking, ParayanRegistration, AartiRegistration):
        today_registrations += db.scalar(
            select(func.count()).select_from(model).where(model.created_at >= start_of_day)
        ) or 0
    attendance_pending = 0
    for model in (PahareBooking, ParayanRegistration, AartiRegistration):
        attendance_pending += db.scalar(
            select(func.count()).select_from(model).where(
                model.attendance == AttendanceStatus.pending,
                model.status == RegistrationStatus.registered,
            )
        ) or 0

    from .models import AuditLog

    recent = list(db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(12)))
    event_summary = []
    for event in db.scalars(select(Event).order_by(Event.start_date.desc()).limit(6)):
        event_summary.append(
            {
                "event_id": event.id,
                "name_mr": event.name_mr,
                "name_en": event.name_en,
                "status": event.status.value,
                "start_date": event.start_date.isoformat(),
                "pahare": db.scalar(
                    select(func.count())
                    .select_from(PahareBooking)
                    .where(
                        PahareBooking.event_id == event.id,
                        PahareBooking.status == RegistrationStatus.registered,
                    )
                )
                or 0,
                "parayan": db.scalar(
                    select(func.count())
                    .select_from(ParayanRegistration)
                    .where(
                        ParayanRegistration.event_id == event.id,
                        ParayanRegistration.status == RegistrationStatus.registered,
                    )
                )
                or 0,
                "aarti": db.scalar(
                    select(func.count())
                    .select_from(AartiRegistration)
                    .where(
                        AartiRegistration.event_id == event.id,
                        AartiRegistration.status == RegistrationStatus.registered,
                    )
                )
                or 0,
            }
        )

    return {
        "devotees": devotees,
        "archived_devotees": archived,
        "active_events": active_events,
        "upcoming_events": upcoming,
        "pahare_registrations": pahare_booked,
        "pahare_available_slots": available_slots,
        "parayan_registrations": parayan_count,
        "aarti_registrations": aarti_count,
        "today_registrations": today_registrations,
        "attendance_pending": attendance_pending,
        "recent_activity": [
            {
                "id": r.id,
                "actor": r.actor_name,
                "action": r.action,
                "entity_type": r.entity_type,
                "entity_id": r.entity_id,
                "details": r.details,
                "created_at": r.created_at.isoformat(),
            }
            for r in recent
        ],
        "event_summary": event_summary,
    }
