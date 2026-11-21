"""Aarti honor registrations, calendar and day schedule."""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from ..db import get_db
from ..deps import audit, current_user, require_admin
from ..models import (
    AartiDayConfig,
    AartiRegistration,
    AartiTime,
    AttendanceStatus,
    Devotee,
    Event,
    ManagementUser,
    RegistrationStatus,
)
from ..realtime import hub
from ..schemas import (
    AartiCalendarOut,
    AartiConfirmation,
    AartiDayOut,
    AartiDayUpdate,
    AartiRegistrationCreate,
    AartiRegistrationOut,
    AartiRegistrationUpdate,
    AartiSlotOut,
    AartiTimeUpdate,
    AttendanceUpdate,
)
from ..serializers import aarti_out
from ..services import (
    aarti_calendar,
    aarti_day,
    aarti_slots,
    create_aarti_registration,
    update_aarti_registration,
)

router = APIRouter(prefix="/api/v1/management/aarti", tags=["aarti"])


def _event(db: Session, event_id: int) -> Event:
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="event_not_found")
    return event


@router.get("/slots", response_model=list[AartiSlotOut])
def list_slots(
    event_id: int,
    slot_date: date = Query(alias="date"),
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    return aarti_slots(db, event_id, slot_date)


@router.get("/calendar", response_model=AartiCalendarOut)
def calendar(
    event_id: int,
    year: int | None = None,
    month: int | None = None,
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    today = date.today()
    return aarti_calendar(db, _event(db, event_id), year or today.year, month or today.month)


@router.get("/day", response_model=AartiDayOut)
def day(
    event_id: int,
    day: date = Query(alias="date"),
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    return aarti_day(db, _event(db, event_id), day)


@router.patch("/times/{aarti_id}", response_model=dict)
def update_time(
    aarti_id: int,
    payload: AartiTimeUpdate,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(require_admin),
):
    aarti = db.get(AartiTime, aarti_id)
    if aarti is None:
        raise HTTPException(status_code=404, detail="aarti_time_not_found")
    if payload.label_mr is not None:
        aarti.label_mr = payload.label_mr
    if payload.label_en is not None:
        aarti.label_en = payload.label_en
    if payload.capacity is not None:
        booked = db.scalar(
            select(func.count())
            .select_from(AartiRegistration)
            .where(
                AartiRegistration.aarti_time_id == aarti.id,
                AartiRegistration.status == RegistrationStatus.registered,
            )
        ) or 0
        if payload.capacity < booked:
            raise HTTPException(status_code=409, detail="capacity_below_bookings")
        aarti.capacity = payload.capacity
    if payload.is_active is not None:
        aarti.is_active = payload.is_active
    audit(db, user, "aarti_time_updated", "aarti_time", aarti.id, payload.model_dump(exclude_none=True))
    db.commit()
    db.refresh(aarti)
    hub.publish("aarti.time.updated", {"id": aarti.id})
    return {
        "id": aarti.id,
        "event_id": aarti.event_id,
        "aarti_time": aarti.aarti_time,
        "label_mr": aarti.label_mr,
        "label_en": aarti.label_en,
        "capacity": aarti.capacity,
        "is_active": aarti.is_active,
    }


@router.put("/days/{day_value}", response_model=dict)
def set_day(
    day_value: date,
    event_id: int,
    payload: AartiDayUpdate,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(require_admin),
):
    event = _event(db, event_id)
    if not (event.start_date <= day_value <= event.end_date):
        raise HTTPException(status_code=422, detail="date_outside_event")
    config = db.scalar(
        select(AartiDayConfig).where(
            AartiDayConfig.event_id == event_id, AartiDayConfig.day == day_value
        )
    )
    if config is None:
        config = AartiDayConfig(event_id=event_id, day=day_value, is_open=payload.is_open, note=payload.note)
        db.add(config)
    else:
        config.is_open = payload.is_open
        config.note = payload.note
    audit(db, user, "aarti_day_updated", "aarti_day", f"{event_id}:{day_value}")
    db.commit()
    hub.publish("aarti.day.updated", {"event_id": event_id, "day": day_value.isoformat()})
    return {"event_id": event_id, "day": day_value, "is_open": config.is_open, "note": config.note}


@router.delete("/days/{day_value}")
def clear_day(
    day_value: date,
    event_id: int,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(require_admin),
):
    config = db.scalar(
        select(AartiDayConfig).where(
            AartiDayConfig.event_id == event_id, AartiDayConfig.day == day_value
        )
    )
    if config is not None:
        db.delete(config)
        audit(db, user, "aarti_day_cleared", "aarti_day", f"{event_id}:{day_value}")
        db.commit()
        hub.publish("aarti.day.updated", {"event_id": event_id, "day": day_value.isoformat()})
    return {"ok": True}


@router.get("/registrations")
def list_registrations(
    event_id: int | None = None,
    slot_date: date | None = Query(default=None, alias="date"),
    date_from: date | None = None,
    date_to: date | None = None,
    status_filter: RegistrationStatus | None = Query(default=None, alias="status"),
    attendance: AttendanceStatus | None = None,
    q: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    stmt = (
        select(AartiRegistration)
        .options(
            selectinload(AartiRegistration.devotee),
            selectinload(AartiRegistration.aarti_time),
        )
        .join(Devotee, Devotee.id == AartiRegistration.devotee_id)
    )
    if event_id:
        stmt = stmt.where(AartiRegistration.event_id == event_id)
    if slot_date:
        stmt = stmt.where(AartiRegistration.slot_date == slot_date)
    if date_from:
        stmt = stmt.where(AartiRegistration.slot_date >= date_from)
    if date_to:
        stmt = stmt.where(AartiRegistration.slot_date <= date_to)
    if status_filter:
        stmt = stmt.where(AartiRegistration.status == status_filter)
    if attendance:
        stmt = stmt.where(AartiRegistration.attendance == attendance)
    if q:
        term = f"%{q.strip()}%"
        digits = "".join(ch for ch in q if ch.isdigit())
        conditions = [
            AartiRegistration.reference.ilike(term),
            Devotee.full_name_mr.ilike(term),
            Devotee.full_name_en.ilike(term),
            Devotee.village.ilike(term),
        ]
        if digits:
            conditions.append(Devotee.mobile.like(f"%{digits}%"))
        stmt = stmt.where(or_(*conditions))
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(AartiRegistration.slot_date.desc(), AartiRegistration.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    )
    return {"items": [aarti_out(r) for r in rows], "total": total, "page": page, "page_size": page_size}


@router.post("/registrations", response_model=AartiConfirmation, status_code=201)
def create_registration(
    payload: AartiRegistrationCreate,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user),
):
    registration = create_aarti_registration(db, payload, user)
    return {
        "reference": registration.reference,
        "status": registration.status,
        "message_mr": "आरती मानाची नोंद यशस्वीरित्या झाली.",
        "message_en": "Aarti honor registration was successful.",
        "registration": aarti_out(registration),
    }


@router.patch("/registrations/{registration_id}", response_model=AartiRegistrationOut)
def edit_registration(
    registration_id: int,
    payload: AartiRegistrationUpdate,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user),
):
    registration = db.get(AartiRegistration, registration_id)
    if registration is None:
        raise HTTPException(status_code=404, detail="registration_not_found")
    updated = update_aarti_registration(db, registration, payload, user)
    return aarti_out(updated)


@router.post("/registrations/{registration_id}/cancel", response_model=AartiRegistrationOut)
def cancel_registration(
    registration_id: int,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user),
):
    registration = db.get(AartiRegistration, registration_id)
    if registration is None:
        raise HTTPException(status_code=404, detail="registration_not_found")
    updated = update_aarti_registration(
        db, registration, AartiRegistrationUpdate(status=RegistrationStatus.cancelled), user
    )
    return aarti_out(updated)


@router.post("/registrations/{registration_id}/attendance", response_model=AartiRegistrationOut)
def mark_attendance(
    registration_id: int,
    payload: AttendanceUpdate,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user),
):
    registration = db.get(AartiRegistration, registration_id)
    if registration is None:
        raise HTTPException(status_code=404, detail="registration_not_found")
    updated = update_aarti_registration(
        db, registration, AartiRegistrationUpdate(attendance=payload.attendance), user
    )
    hub.publish("attendance.updated", {"kind": "aarti", "id": registration_id})
    return aarti_out(updated)
