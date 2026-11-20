"""Management devotee CRUD, search, duplicate detection and history."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import audit, current_user
from ..models import (
    AartiRegistration,
    Devotee,
    ManagementUser,
    PahareBooking,
    ParayanRegistration,
    RegistrationStatus,
)
from ..realtime import hub
from ..schemas import (
    DevoteeCreate,
    DevoteeDuplicateOut,
    DevoteeListOut,
    DevoteeOut,
    DevoteeUpdate,
)
from ..serializers import aarti_out, booking_out, parayan_out
from ..services import find_devotee_duplicates, normalize_name

router = APIRouter(prefix="/api/v1/management/devotees", tags=["devotees"])


@router.get("", response_model=DevoteeListOut)
def list_devotees(
    q: str | None = None,
    village: str | None = None,
    include_archived: bool = False,
    page: int = Query(1, ge=1),
    page_size: int = Query(25, ge=1, le=200),
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    stmt = select(Devotee)
    if not include_archived:
        stmt = stmt.where(Devotee.is_archived.is_(False))
    if q:
        term = f"%{q.strip()}%"
        digits = "".join(ch for ch in q if ch.isdigit())
        conditions = [
            Devotee.full_name_mr.ilike(term),
            Devotee.full_name_en.ilike(term),
            Devotee.village.ilike(term),
        ]
        if digits:
            conditions.append(Devotee.mobile.like(f"%{digits}%"))
        stmt = stmt.where(or_(*conditions))
    if village:
        stmt = stmt.where(Devotee.village.ilike(f"%{village.strip()}%"))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(Devotee.full_name_mr).offset((page - 1) * page_size).limit(page_size)
        )
    )
    return {"items": rows, "total": total, "page": page, "page_size": page_size}


@router.get("/duplicates", response_model=list[DevoteeDuplicateOut])
def duplicates(
    mobile: str | None = None,
    name: str | None = None,
    exclude_id: int | None = None,
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    digits = "".join(ch for ch in (mobile or "") if ch.isdigit())
    if digits and len(digits) >= 10:
        digits = digits[-10:]
    return find_devotee_duplicates(db, digits or None, name, exclude_id)


@router.post("", response_model=DevoteeOut, status_code=201)
def create_devotee(
    payload: DevoteeCreate,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user),
):
    matches = find_devotee_duplicates(db, payload.mobile, payload.full_name_mr)
    devotee = Devotee(
        **payload.model_dump(), created_by=user.full_name, updated_by=user.full_name
    )
    db.add(devotee)
    db.flush()
    audit(
        db,
        user,
        "devotee_created",
        "devotee",
        devotee.id,
        {"name": devotee.full_name_mr, "mobile": devotee.mobile, "possible_duplicates": [m["id"] for m in matches]},
    )
    db.commit()
    db.refresh(devotee)
    hub.publish("devotee.created", {"id": devotee.id, "name": devotee.full_name_mr})
    return devotee


@router.get("/{devotee_id}", response_model=DevoteeOut)
def get_devotee(
    devotee_id: int, db: Session = Depends(get_db), _: ManagementUser = Depends(current_user)
):
    devotee = db.get(Devotee, devotee_id)
    if devotee is None:
        raise HTTPException(status_code=404, detail="devotee_not_found")
    return devotee


@router.get("/{devotee_id}/history")
def devotee_history(
    devotee_id: int, db: Session = Depends(get_db), _: ManagementUser = Depends(current_user)
):
    devotee = db.get(Devotee, devotee_id)
    if devotee is None:
        raise HTTPException(status_code=404, detail="devotee_not_found")
    bookings = list(
        db.scalars(
            select(PahareBooking)
            .where(PahareBooking.devotee_id == devotee_id)
            .order_by(PahareBooking.created_at.desc())
        )
    )
    parayan = list(
        db.scalars(
            select(ParayanRegistration)
            .where(ParayanRegistration.devotee_id == devotee_id)
            .order_by(ParayanRegistration.created_at.desc())
        )
    )
    aarti = list(
        db.scalars(
            select(AartiRegistration)
            .where(AartiRegistration.devotee_id == devotee_id)
            .order_by(AartiRegistration.created_at.desc())
        )
    )
    return {
        "devotee": DevoteeOut.model_validate(devotee),
        "pahare": [booking_out(b) for b in bookings],
        "parayan": [parayan_out(p) for p in parayan],
        "aarti": [aarti_out(a) for a in aarti],
    }


@router.patch("/{devotee_id}", response_model=DevoteeOut)
def update_devotee(
    devotee_id: int,
    payload: DevoteeUpdate,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user),
):
    devotee = db.get(Devotee, devotee_id)
    if devotee is None:
        raise HTTPException(status_code=404, detail="devotee_not_found")
    changes = payload.model_dump(exclude_unset=True)
    for key, value in changes.items():
        setattr(devotee, key, value)
    devotee.updated_by = user.full_name
    audit(db, user, "devotee_updated", "devotee", devotee.id, {"fields": list(changes)})
    db.commit()
    db.refresh(devotee)
    hub.publish("devotee.updated", {"id": devotee.id, "name": devotee.full_name_mr})
    return devotee


@router.post("/{devotee_id}/archive", response_model=DevoteeOut)
def archive_devotee(
    devotee_id: int, db: Session = Depends(get_db), user: ManagementUser = Depends(current_user)
):
    devotee = db.get(Devotee, devotee_id)
    if devotee is None:
        raise HTTPException(status_code=404, detail="devotee_not_found")
    devotee.is_archived = True
    devotee.updated_by = user.full_name
    audit(db, user, "devotee_archived", "devotee", devotee.id)
    db.commit()
    db.refresh(devotee)
    hub.publish("devotee.archived", {"id": devotee.id})
    return devotee


@router.post("/{devotee_id}/restore", response_model=DevoteeOut)
def restore_devotee(
    devotee_id: int, db: Session = Depends(get_db), user: ManagementUser = Depends(current_user)
):
    devotee = db.get(Devotee, devotee_id)
    if devotee is None:
        raise HTTPException(status_code=404, detail="devotee_not_found")
    devotee.is_archived = False
    devotee.updated_by = user.full_name
    audit(db, user, "devotee_restored", "devotee", devotee.id)
    db.commit()
    db.refresh(devotee)
    return devotee
