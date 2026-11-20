"""Parayan registrations (management)."""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from ..db import get_db
from ..deps import current_user
from ..models import (
    AttendanceStatus,
    Devotee,
    ManagementUser,
    ParayanRegistration,
    ParayanType,
    RegistrationStatus,
)
from ..realtime import hub
from ..schemas import (
    AttendanceUpdate,
    ParayanConfirmation,
    ParayanRegistrationCreate,
    ParayanRegistrationOut,
    ParayanRegistrationUpdate,
    ParayanTypeOut,
)
from ..serializers import parayan_out
from ..services import create_parayan_registration, update_parayan_registration

router = APIRouter(prefix="/api/v1/management/parayan", tags=["parayan"])


@router.get("/types", response_model=list[ParayanTypeOut])
def list_types(
    event_id: int | None = None,
    include_inactive: bool = True,
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    stmt = select(ParayanType)
    if event_id:
        stmt = stmt.where(ParayanType.event_id == event_id)
    if not include_inactive:
        stmt = stmt.where(ParayanType.is_active.is_(True))
    return list(db.scalars(stmt.order_by(ParayanType.name_mr)))


@router.get("/registrations")
def list_registrations(
    event_id: int | None = None,
    parayan_type_id: int | None = None,
    status_filter: RegistrationStatus | None = Query(default=None, alias="status"),
    attendance: AttendanceStatus | None = None,
    registration_date: date | None = None,
    q: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    stmt = (
        select(ParayanRegistration)
        .options(
            selectinload(ParayanRegistration.devotee),
            selectinload(ParayanRegistration.parayan_type),
        )
        .join(Devotee, Devotee.id == ParayanRegistration.devotee_id)
    )
    if event_id:
        stmt = stmt.where(ParayanRegistration.event_id == event_id)
    if parayan_type_id:
        stmt = stmt.where(ParayanRegistration.parayan_type_id == parayan_type_id)
    if status_filter:
        stmt = stmt.where(ParayanRegistration.status == status_filter)
    if attendance:
        stmt = stmt.where(ParayanRegistration.attendance == attendance)
    if registration_date:
        stmt = stmt.where(ParayanRegistration.registration_date == registration_date)
    if q:
        term = f"%{q.strip()}%"
        digits = "".join(ch for ch in q if ch.isdigit())
        conditions = [
            ParayanRegistration.reference.ilike(term),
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
            stmt.order_by(ParayanRegistration.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    )
    return {"items": [parayan_out(r) for r in rows], "total": total, "page": page, "page_size": page_size}


@router.post("/registrations", response_model=ParayanConfirmation, status_code=201)
def create_registration(
    payload: ParayanRegistrationCreate,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user),
):
    registration = create_parayan_registration(db, payload, user)
    return {
        "reference": registration.reference,
        "status": registration.status,
        "message_mr": "पारायण नोंद यशस्वीरित्या झाली.",
        "message_en": "Parayan registration was successful.",
        "registration": parayan_out(registration),
    }


@router.patch("/registrations/{registration_id}", response_model=ParayanRegistrationOut)
def edit_registration(
    registration_id: int,
    payload: ParayanRegistrationUpdate,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user),
):
    registration = db.get(ParayanRegistration, registration_id)
    if registration is None:
        raise HTTPException(status_code=404, detail="registration_not_found")
    updated = update_parayan_registration(db, registration, payload, user)
    return parayan_out(updated)


@router.post("/registrations/{registration_id}/cancel", response_model=ParayanRegistrationOut)
def cancel_registration(
    registration_id: int,
    payload: dict | None = None,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user),
):
    from ..schemas import ParayanRegistrationUpdate

    registration = db.get(ParayanRegistration, registration_id)
    if registration is None:
        raise HTTPException(status_code=404, detail="registration_not_found")
    updated = update_parayan_registration(
        db, registration, ParayanRegistrationUpdate(status=RegistrationStatus.cancelled), user
    )
    return parayan_out(updated)


@router.post("/registrations/{registration_id}/attendance", response_model=ParayanRegistrationOut)
def mark_attendance(
    registration_id: int,
    payload: AttendanceUpdate,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user),
):
    from ..schemas import ParayanRegistrationUpdate

    registration = db.get(ParayanRegistration, registration_id)
    if registration is None:
        raise HTTPException(status_code=404, detail="registration_not_found")
    updated = update_parayan_registration(
        db, registration, ParayanRegistrationUpdate(attendance=payload.attendance), user
    )
    hub.publish("attendance.updated", {"kind": "parayan", "id": registration_id})
    return parayan_out(updated)
