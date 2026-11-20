"""Pahare slots and bookings (management)."""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from ..db import get_db
from ..deps import audit, current_user
from ..models import (
    AttendanceStatus,
    Devotee,
    ManagementUser,
    PahareBooking,
    PahareSlot,
    RegistrationStatus,
)
from ..realtime import hub
from ..schemas import (
    AttendanceUpdate,
    BookingConfirmation,
    PahareBookingCreate,
    PahareBookingOut,
    SlotListOut,
    SlotUpdate,
)
from ..serializers import booking_out, slot_out
from ..services import active_bookings, create_pahare_booking, slots_for_event, update_pahare_booking

router = APIRouter(prefix="/api/v1/management/pahare", tags=["pahare"])


@router.get("/slots", response_model=SlotListOut)
def list_slots(
    event_id: int,
    slot_date: date | None = Query(default=None, alias="date"),
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    rows = slots_for_event(db, event_id, slot_date)
    dates = sorted({row["slot_date"] for row in slots_for_event(db, event_id)})
    booked = sum(row["booked"] for row in rows)
    capacity = sum(row["capacity"] for row in rows if row["is_active"])
    return {
        "event_id": event_id,
        "dates": dates,
        "slots": rows,
        "summary": {
            "total_slots": len(rows),
            "capacity": capacity,
            "booked": booked,
            "available": max(0, capacity - booked),
            "full_slots": sum(1 for row in rows if row["status"] == "full"),
        },
    }


@router.patch("/slots/{slot_id}")
def update_slot(
    slot_id: int,
    payload: SlotUpdate,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user),
):
    slot = db.get(PahareSlot, slot_id)
    if slot is None:
        raise HTTPException(status_code=404, detail="slot_not_found")
    changes = payload.model_dump(exclude_unset=True)
    if "capacity" in changes and changes["capacity"] is not None:
        booked = active_bookings(db, [slot.id]).get(slot.id, 0)
        if changes["capacity"] < booked:
            raise HTTPException(status_code=409, detail="capacity_below_bookings")
        slot.capacity = changes["capacity"]
    if "is_active" in changes and changes["is_active"] is not None:
        slot.is_active = changes["is_active"]
    if "note" in changes:
        slot.note = changes["note"]
    audit(db, user, "pahare_slot_updated", "pahare_slot", slot.id, changes)
    db.commit()
    db.refresh(slot)
    hub.publish("pahare.slot.updated", {"id": slot.id})
    return slot_out(slot)


@router.get("/bookings")
def list_bookings(
    event_id: int | None = None,
    slot_date: date | None = Query(default=None, alias="date"),
    slot_id: int | None = None,
    status_filter: RegistrationStatus | None = Query(default=None, alias="status"),
    attendance: AttendanceStatus | None = None,
    q: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=500),
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    stmt = (
        select(PahareBooking)
        .options(selectinload(PahareBooking.devotee), selectinload(PahareBooking.slot).selectinload(PahareSlot.bookings))
        .join(Devotee, Devotee.id == PahareBooking.devotee_id)
        .join(PahareSlot, PahareSlot.id == PahareBooking.slot_id)
    )
    if event_id:
        stmt = stmt.where(PahareBooking.event_id == event_id)
    if slot_id:
        stmt = stmt.where(PahareBooking.slot_id == slot_id)
    if slot_date:
        stmt = stmt.where(PahareSlot.slot_date == slot_date)
    if status_filter:
        stmt = stmt.where(PahareBooking.status == status_filter)
    if attendance:
        stmt = stmt.where(PahareBooking.attendance == attendance)
    if q:
        term = f"%{q.strip()}%"
        digits = "".join(ch for ch in q if ch.isdigit())
        conditions = [
            PahareBooking.reference.ilike(term),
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
            stmt.order_by(PahareSlot.slot_date, PahareSlot.start_time)
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
    )
    return {
        "items": [booking_out(row) for row in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.post("/bookings", response_model=BookingConfirmation, status_code=201)
def create_booking(
    payload: PahareBookingCreate,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user),
):
    booking = create_pahare_booking(db, payload, user)
    return {
        "reference": booking.reference,
        "status": booking.status,
        "message_mr": "पहारे सेवेची नोंद यशस्वीरित्या झाली.",
        "message_en": "Pahare seva registration was successful.",
        "booking": booking_out(booking),
    }


@router.patch("/bookings/{booking_id}", response_model=PahareBookingOut)
def edit_booking(
    booking_id: int,
    payload: dict,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user),
):
    from ..schemas import BookingUpdate

    booking = db.get(PahareBooking, booking_id)
    if booking is None:
        raise HTTPException(status_code=404, detail="booking_not_found")
    updated = update_pahare_booking(db, booking, BookingUpdate(**payload), user)
    return booking_out(updated)


@router.post("/bookings/{booking_id}/cancel", response_model=PahareBookingOut)
def cancel_booking(
    booking_id: int,
    payload: dict | None = None,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user),
):
    booking = db.get(PahareBooking, booking_id)
    if booking is None:
        raise HTTPException(status_code=404, detail="booking_not_found")
    if booking.status == RegistrationStatus.cancelled:
        raise HTTPException(status_code=409, detail="already_cancelled")
    booking.status = RegistrationStatus.cancelled
    booking.cancel_reason = (payload or {}).get("reason")
    booking.updated_by = user.full_name
    audit(db, user, "pahare_booking_cancelled", "pahare_booking", booking.id, {"reference": booking.reference})
    db.commit()
    db.refresh(booking)
    hub.publish("pahare.booking.cancelled", {"id": booking.id, "reference": booking.reference})
    return booking_out(booking)


@router.post("/bookings/{booking_id}/attendance", response_model=PahareBookingOut)
def mark_attendance(
    booking_id: int,
    payload: AttendanceUpdate,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user),
):
    from ..schemas import BookingUpdate

    booking = db.get(PahareBooking, booking_id)
    if booking is None:
        raise HTTPException(status_code=404, detail="booking_not_found")
    updated = update_pahare_booking(db, booking, BookingUpdate(attendance=payload.attendance), user)
    hub.publish("attendance.updated", {"kind": "pahare", "id": booking_id})
    return booking_out(updated)
