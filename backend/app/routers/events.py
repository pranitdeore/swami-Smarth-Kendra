"""Event management: events, parayan types, aarti timings, pahare slot generation."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import audit, current_user, require_admin
from ..models import (
    AartiRegistration,
    AartiTime,
    Event,
    EventStatus,
    ManagementUser,
    PahareBooking,
    PahareSlot,
    ParayanRegistration,
    ParayanType,
    RegistrationStatus,
)
from ..realtime import hub
from ..schemas import (
    AartiTimeBase,
    AartiTimeOut,
    EventCreate,
    EventDetailOut,
    EventOut,
    EventUpdate,
    ParayanTypeBase,
    ParayanTypeOut,
    SlotGenerate,
)
from ..serializers import event_detail
from ..services import generate_slots, slots_for_event

router = APIRouter(prefix="/api/v1/management/events", tags=["events"])


def _get_event(db: Session, event_id: int) -> Event:
    event = db.get(Event, event_id)
    if event is None:
        raise HTTPException(status_code=404, detail="event_not_found")
    return event


@router.get("", response_model=list[EventDetailOut])
def list_events(
    status_filter: str | None = Query(default=None, alias="status"),
    include_past: bool = True,
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    stmt = select(Event).order_by(Event.start_date.desc())
    if status_filter:
        stmt = stmt.where(Event.status == EventStatus(status_filter))
    if not include_past:
        from datetime import date

        stmt = stmt.where(Event.end_date >= date.today())
    return [event_detail(db, event) for event in db.scalars(stmt)]


@router.post("", response_model=EventDetailOut, status_code=201)
def create_event(
    payload: EventCreate,
    db: Session = Depends(get_db),
    # Event creation, publication and cancellation belong to the admin.
    user: ManagementUser = Depends(require_admin),
):
    data = payload.model_dump(exclude={"parayan_types", "aarti_times"})
    event = Event(**data, created_by=user.full_name, updated_by=user.full_name)
    db.add(event)
    db.flush()
    for ptype in payload.parayan_types:
        db.add(ParayanType(event_id=event.id, **ptype.model_dump()))
    for aarti in payload.aarti_times:
        db.add(
            AartiTime(
                event_id=event.id,
                aarti_time=_parse_time(aarti.aarti_time),
                label_mr=aarti.label_mr,
                label_en=aarti.label_en,
                capacity=aarti.capacity,
                is_active=aarti.is_active,
            )
        )
    audit(db, user, "event_created", "event", event.id, {"name": event.name_mr})
    db.commit()
    db.refresh(event)
    hub.publish("event.created", {"id": event.id, "name": event.name_mr})
    return event_detail(db, event)


@router.get("/{event_id}", response_model=EventDetailOut)
def get_event(
    event_id: int, db: Session = Depends(get_db), _: ManagementUser = Depends(current_user)
):
    return event_detail(db, _get_event(db, event_id))


@router.patch("/{event_id}", response_model=EventDetailOut)
def update_event(
    event_id: int,
    payload: EventUpdate,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(require_admin),
):
    event = _get_event(db, event_id)
    changes = payload.model_dump(exclude_unset=True)
    for key, value in changes.items():
        setattr(event, key, value)
    if event.end_date < event.start_date:
        raise HTTPException(status_code=422, detail="end_before_start")
    event.updated_by = user.full_name
    audit(db, user, "event_updated", "event", event.id, {"fields": list(changes)})
    db.commit()
    db.refresh(event)
    hub.publish("event.updated", {"id": event.id, "status": event.status.value})
    return event_detail(db, event)


@router.delete("/{event_id}", response_model=EventOut)
def cancel_event(
    event_id: int, db: Session = Depends(get_db), user: ManagementUser = Depends(require_admin)
):
    event = _get_event(db, event_id)
    event.status = EventStatus.cancelled
    event.updated_by = user.full_name
    audit(db, user, "event_cancelled", "event", event.id)
    db.commit()
    db.refresh(event)
    hub.publish("event.updated", {"id": event.id, "status": event.status.value})
    return event


@router.post("/{event_id}/parayan-types", response_model=ParayanTypeOut, status_code=201)
def add_parayan_type(
    event_id: int,
    payload: ParayanTypeBase,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user),
):
    event = _get_event(db, event_id)
    exists = db.scalar(
        select(ParayanType).where(ParayanType.event_id == event.id, ParayanType.name_mr == payload.name_mr)
    )
    if exists:
        raise HTTPException(status_code=409, detail="parayan_type_exists")
    ptype = ParayanType(event_id=event.id, **payload.model_dump())
    db.add(ptype)
    db.flush()
    audit(db, user, "parayan_type_created", "parayan_type", ptype.id, {"name": ptype.name_mr})
    db.commit()
    db.refresh(ptype)
    return ptype


@router.patch("/{event_id}/parayan-types/{type_id}", response_model=ParayanTypeOut)
def update_parayan_type(
    event_id: int,
    type_id: int,
    payload: ParayanTypeBase,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user),
):
    ptype = db.get(ParayanType, type_id)
    if ptype is None or ptype.event_id != event_id:
        raise HTTPException(status_code=404, detail="parayan_type_not_found")
    for key, value in payload.model_dump().items():
        setattr(ptype, key, value)
    audit(db, user, "parayan_type_updated", "parayan_type", ptype.id)
    db.commit()
    db.refresh(ptype)
    return ptype


@router.delete("/{event_id}/parayan-types/{type_id}")
def delete_parayan_type(
    event_id: int,
    type_id: int,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user),
):
    ptype = db.get(ParayanType, type_id)
    if ptype is None or ptype.event_id != event_id:
        raise HTTPException(status_code=404, detail="parayan_type_not_found")
    in_use = db.scalar(
        select(func.count())
        .select_from(ParayanRegistration)
        .where(
            ParayanRegistration.parayan_type_id == ptype.id,
            ParayanRegistration.status == RegistrationStatus.registered,
        )
    )
    if in_use:
        ptype.is_active = False
    else:
        db.delete(ptype)
    audit(db, user, "parayan_type_removed", "parayan_type", ptype.id)
    db.commit()
    return {"ok": True}


@router.post("/{event_id}/aarti-times", response_model=AartiTimeOut, status_code=201)
def add_aarti_time(
    event_id: int,
    payload: AartiTimeBase,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(require_admin),
):
    event = _get_event(db, event_id)
    value = _parse_time(payload.aarti_time)
    exists = db.scalar(select(AartiTime).where(AartiTime.event_id == event.id, AartiTime.aarti_time == value))
    if exists:
        raise HTTPException(status_code=409, detail="aarti_time_exists")
    aarti = AartiTime(
        event_id=event.id,
        aarti_time=value,
        label_mr=payload.label_mr,
        label_en=payload.label_en,
        capacity=payload.capacity,
        is_active=payload.is_active,
    )
    db.add(aarti)
    db.flush()
    audit(db, user, "aarti_time_created", "aarti_time", aarti.id, {"time": payload.aarti_time})
    db.commit()
    db.refresh(aarti)
    return aarti


@router.patch("/{event_id}/aarti-times/{aarti_id}", response_model=AartiTimeOut)
def update_aarti_time(
    event_id: int,
    aarti_id: int,
    payload: AartiTimeBase,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(require_admin),
):
    aarti = db.get(AartiTime, aarti_id)
    if aarti is None or aarti.event_id != event_id:
        raise HTTPException(status_code=404, detail="aarti_time_not_found")
    aarti.aarti_time = _parse_time(payload.aarti_time)
    aarti.label_mr = payload.label_mr
    aarti.label_en = payload.label_en
    aarti.capacity = payload.capacity
    aarti.is_active = payload.is_active
    audit(db, user, "aarti_time_updated", "aarti_time", aarti.id)
    db.commit()
    db.refresh(aarti)
    return aarti


@router.delete("/{event_id}/aarti-times/{aarti_id}")
def delete_aarti_time(
    event_id: int,
    aarti_id: int,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(require_admin),
):
    aarti = db.get(AartiTime, aarti_id)
    if aarti is None or aarti.event_id != event_id:
        raise HTTPException(status_code=404, detail="aarti_time_not_found")
    in_use = db.scalar(
        select(func.count())
        .select_from(AartiRegistration)
        .where(
            AartiRegistration.aarti_time_id == aarti.id,
            AartiRegistration.status == RegistrationStatus.registered,
        )
    )
    if in_use:
        aarti.is_active = False
    else:
        db.delete(aarti)
    audit(db, user, "aarti_time_removed", "aarti_time", aarti_id)
    db.commit()
    return {"ok": True}


@router.post("/{event_id}/pahare/slots")
def create_slots(
    event_id: int,
    payload: SlotGenerate,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user),
):
    event = _get_event(db, event_id)
    created = generate_slots(
        db,
        event,
        payload.start_date,
        payload.end_date,
        payload.slot_minutes,
        payload.day_start,
        payload.day_end,
        payload.capacity,
        payload.replace_existing,
        user,
    )
    db.commit()
    hub.publish("pahare.slots.generated", {"event_id": event.id, "created": created})
    return {"created": created, "slots": slots_for_event(db, event.id)}


def _parse_time(value: str):
    from datetime import time

    hours, minutes = value.split(":")[:2]
    return time(int(hours), int(minutes))
