"""Aarti honor registrations (management)."""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from ..db import get_db
from ..deps import current_user
from ..models import AartiRegistration, AttendanceStatus, Devotee, ManagementUser, RegistrationStatus
from ..realtime import hub
from ..schemas import (
    AartiConfirmation,
    AartiRegistrationCreate,
    AartiRegistrationOut,
    AartiRegistrationUpdate,
    AartiSlotOut,
    AttendanceUpdate,
)
from ..serializers import aarti_out
from ..services import aarti_slots, create_aarti_registration, update_aarti_registration

router = APIRouter(prefix="/api/v1/management/aarti", tags=["aarti"])


@router.get("/slots", response_model=list[AartiSlotOut])
def list_slots(
    event_id: int,
    slot_date: date = Query(alias="date"),
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    return aarti_slots(db, event_id, slot_date)


@router.get("/registrations")
def list_registrations(
    event_id: int | None = None,
    slot_date: date | None = Query(default=None, alias="date"),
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
    payload: dict | None = None,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user),
):
    from ..schemas import AartiRegistrationUpdate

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
    from ..schemas import AartiRegistrationUpdate

    registration = db.get(AartiRegistration, registration_id)
    if registration is None:
        raise HTTPException(status_code=404, detail="registration_not_found")
    updated = update_aarti_registration(
        db, registration, AartiRegistrationUpdate(attendance=payload.attendance), user
    )
    hub.publish("attendance.updated", {"kind": "aarti", "id": registration_id})
    return aarti_out(updated)
