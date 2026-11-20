"""Reports: real database data exported as CSV, XLSX or PDF."""

from __future__ import annotations

from datetime import date

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from ..db import get_db
from ..deps import current_user
from ..models import (
    AartiRegistration,
    AuditLog,
    Devotee,
    Event,
    ManagementUser,
    PahareBooking,
    PahareSlot,
    ParayanRegistration,
    RegistrationStatus,
)
from ..reports import render
from ..services import active_bookings

router = APIRouter(prefix="/api/v1/reports", tags=["reports"])

ATTENDANCE_MR = {"pending": "प्रलंबित", "present": "उपस्थित", "absent": "अनुपस्थित", "changed": "बदललेली नोंद"}
STATUS_MR = {"registered": "नोंदणीकृत", "cancelled": "रद्द", "completed": "पूर्ण"}
SLOT_MR = {"available": "उपलब्ध", "few": "काही जागा", "full": "पूर्ण"}


def _time(value) -> str:
    return value.strftime("%H:%M") if value else ""


def _day(value) -> str:
    return value.strftime("%d/%m/%Y") if value else ""


def _event_name(db: Session, event_id: int | None) -> str:
    if not event_id:
        return "सर्व कार्यक्रम / All events"
    event = db.get(Event, event_id)
    return f"{event.name_mr} ({_day(event.start_date)} - {_day(event.end_date)})" if event else ""


@router.get("/pahare")
def pahare_report(
    fmt: str = Query("csv", alias="format", pattern="^(csv|xlsx|pdf)$"),
    event_id: int | None = None,
    slot_date: date | None = Query(default=None, alias="date"),
    include_cancelled: bool = False,
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    stmt = (
        select(PahareBooking)
        .options(selectinload(PahareBooking.devotee), selectinload(PahareBooking.slot))
        .join(PahareSlot, PahareSlot.id == PahareBooking.slot_id)
    )
    if event_id:
        stmt = stmt.where(PahareBooking.event_id == event_id)
    if slot_date:
        stmt = stmt.where(PahareSlot.slot_date == slot_date)
    if not include_cancelled:
        stmt = stmt.where(PahareBooking.status == RegistrationStatus.registered)
    bookings = list(db.scalars(stmt.order_by(PahareSlot.slot_date, PahareSlot.start_time)))
    rows = []
    for index, booking in enumerate(bookings, start=1):
        rows.append(
            [
                index,
                booking.reference,
                _day(booking.slot.slot_date),
                f"{_time(booking.slot.start_time)} - {_time(booking.slot.end_time)}",
                booking.devotee.full_name_mr,
                booking.devotee.village,
                booking.devotee.mobile,
                booking.family_members,
                STATUS_MR.get(booking.status.value, booking.status.value),
                ATTENDANCE_MR.get(booking.attendance.value, booking.attendance.value),
                booking.notes or "",
            ]
        )
    headers = [
        "क्र.",
        "संदर्भ क्रमांक",
        "दिनांक",
        "वेळ",
        "उपासक",
        "गाव",
        "मोबाईल",
        "कुटुंब सदस्य",
        "स्थिती",
        "उपस्थिती",
        "नोंद",
    ]
    return render("pahare-report", "पहारे सेवा अहवाल", headers, rows, fmt, _event_name(db, event_id))


@router.get("/parayan")
def parayan_report(
    fmt: str = Query("csv", alias="format", pattern="^(csv|xlsx|pdf)$"),
    event_id: int | None = None,
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    stmt = (
        select(ParayanRegistration)
        .options(selectinload(ParayanRegistration.devotee), selectinload(ParayanRegistration.parayan_type))
        .where(ParayanRegistration.status == RegistrationStatus.registered)
    )
    if event_id:
        stmt = stmt.where(ParayanRegistration.event_id == event_id)
    registrations = list(db.scalars(stmt.order_by(ParayanRegistration.created_at)))
    rows = [
        [
            index,
            r.reference,
            r.parayan_type.name_mr if r.parayan_type else "",
            r.devotee.full_name_mr,
            r.devotee.village,
            r.devotee.mobile,
            _day(r.registration_date),
            ATTENDANCE_MR.get(r.attendance.value, r.attendance.value),
            r.notes or "",
        ]
        for index, r in enumerate(registrations, start=1)
    ]
    headers = ["क्र.", "संदर्भ क्रमांक", "पारायण प्रकार", "उपासक", "गाव", "मोबाईल", "नोंदणी दिनांक", "उपस्थिती", "नोंद"]
    return render("parayan-report", "पारायण नोंदणी अहवाल", headers, rows, fmt, _event_name(db, event_id))


@router.get("/aarti")
def aarti_report(
    fmt: str = Query("csv", alias="format", pattern="^(csv|xlsx|pdf)$"),
    event_id: int | None = None,
    slot_date: date | None = Query(default=None, alias="date"),
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    stmt = (
        select(AartiRegistration)
        .options(selectinload(AartiRegistration.devotee), selectinload(AartiRegistration.aarti_time))
        .where(AartiRegistration.status == RegistrationStatus.registered)
    )
    if event_id:
        stmt = stmt.where(AartiRegistration.event_id == event_id)
    if slot_date:
        stmt = stmt.where(AartiRegistration.slot_date == slot_date)
    registrations = list(db.scalars(stmt.order_by(AartiRegistration.slot_date, AartiRegistration.aarti_time_id)))
    rows = [
        [
            index,
            r.reference,
            _day(r.slot_date),
            _time(r.aarti_time.aarti_time) if r.aarti_time else "",
            (r.aarti_time.label_mr if r.aarti_time else ""),
            r.devotee.full_name_mr,
            r.devotee.village,
            r.devotee.mobile,
            r.family_members,
            ATTENDANCE_MR.get(r.attendance.value, r.attendance.value),
            r.notes or "",
        ]
        for index, r in enumerate(registrations, start=1)
    ]
    headers = [
        "क्र.",
        "संदर्भ क्रमांक",
        "दिनांक",
        "आरती वेळ",
        "आरती",
        "उपासक",
        "गाव",
        "मोबाईल",
        "कुटुंब सदस्य",
        "उपस्थिती",
        "नोंद",
    ]
    return render("aarti-report", "आरती मान अहवाल", headers, rows, fmt, _event_name(db, event_id))


@router.get("/devotees")
def devotees_report(
    fmt: str = Query("csv", alias="format", pattern="^(csv|xlsx|pdf)$"),
    include_archived: bool = False,
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    stmt = select(Devotee)
    if not include_archived:
        stmt = stmt.where(Devotee.is_archived.is_(False))
    devotees = list(db.scalars(stmt.order_by(Devotee.village, Devotee.full_name_mr)))
    rows = [
        [
            index,
            d.full_name_mr,
            d.full_name_en or "",
            d.mobile,
            d.village,
            d.address or "",
            d.age or "",
            d.gender or "",
            "संग्रहित" if d.is_archived else "सक्रिय",
            _day(d.created_at),
        ]
        for index, d in enumerate(devotees, start=1)
    ]
    headers = ["क्र.", "नाव (मराठी)", "Name (English)", "मोबाईल", "गाव", "पत्ता", "वय", "लिंग", "स्थिती", "नोंदणी दिनांक"]
    return render("devotee-report", "उपासक सूची", headers, rows, fmt, f"एकूण {len(rows)} उपासक")


@router.get("/attendance")
def attendance_report(
    fmt: str = Query("csv", alias="format", pattern="^(csv|xlsx|pdf)$"),
    event_id: int | None = None,
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    rows: list[list] = []
    index = 1
    booking_stmt = (
        select(PahareBooking)
        .options(selectinload(PahareBooking.devotee), selectinload(PahareBooking.slot))
        .where(PahareBooking.status == RegistrationStatus.registered)
    )
    parayan_stmt = (
        select(ParayanRegistration)
        .options(selectinload(ParayanRegistration.devotee), selectinload(ParayanRegistration.parayan_type))
        .where(ParayanRegistration.status == RegistrationStatus.registered)
    )
    aarti_stmt = (
        select(AartiRegistration)
        .options(selectinload(AartiRegistration.devotee), selectinload(AartiRegistration.aarti_time))
        .where(AartiRegistration.status == RegistrationStatus.registered)
    )
    if event_id:
        booking_stmt = booking_stmt.where(PahareBooking.event_id == event_id)
        parayan_stmt = parayan_stmt.where(ParayanRegistration.event_id == event_id)
        aarti_stmt = aarti_stmt.where(AartiRegistration.event_id == event_id)
    for b in db.scalars(booking_stmt):
        rows.append([index, "पहारे", b.reference, b.devotee.full_name_mr, b.devotee.village,
                     f"{_day(b.slot.slot_date)} {_time(b.slot.start_time)}",
                     ATTENDANCE_MR.get(b.attendance.value, b.attendance.value)])
        index += 1
    for p in db.scalars(parayan_stmt):
        rows.append([index, "पारायण", p.reference, p.devotee.full_name_mr, p.devotee.village,
                     p.parayan_type.name_mr if p.parayan_type else "", ATTENDANCE_MR.get(p.attendance.value, p.attendance.value)])
        index += 1
    for a in db.scalars(aarti_stmt):
        rows.append([index, "आरती मान", a.reference, a.devotee.full_name_mr, a.devotee.village,
                     f"{_day(a.slot_date)} {_time(a.aarti_time.aarti_time) if a.aarti_time else ''}",
                     ATTENDANCE_MR.get(a.attendance.value, a.attendance.value)])
        index += 1
    headers = ["क्र.", "सेवा", "संदर्भ क्रमांक", "उपासक", "गाव", "तपशील", "उपस्थिती"]
    return render("attendance-report", "उपस्थिती अहवाल", headers, rows, fmt, _event_name(db, event_id))


@router.get("/slots")
def slots_report(
    fmt: str = Query("csv", alias="format", pattern="^(csv|xlsx|pdf)$"),
    event_id: int | None = None,
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    stmt = select(PahareSlot)
    if event_id:
        stmt = stmt.where(PahareSlot.event_id == event_id)
    slots = list(db.scalars(stmt.order_by(PahareSlot.slot_date, PahareSlot.start_time)))
    counts = active_bookings(db, [s.id for s in slots])
    rows = []
    for index, slot in enumerate(slots, start=1):
        booked = counts.get(slot.id, 0)
        available = max(0, slot.capacity - booked)
        state = "full" if available == 0 else ("few" if available <= max(1, round(slot.capacity * 0.3)) else "available")
        rows.append(
            [
                index,
                _day(slot.slot_date),
                f"{_time(slot.start_time)} - {_time(slot.end_time)}",
                slot.capacity,
                booked,
                available,
                SLOT_MR[state],
                "सक्रिय" if slot.is_active else "निष्क्रिय",
            ]
        )
    headers = ["क्र.", "दिनांक", "वेळ", "क्षमता", "नोंदणी", "उपलब्ध", "स्थिती", "स्लॉट स्थिती"]
    return render("slot-report", "पहारे स्लॉट उपलब्धता", headers, rows, fmt, _event_name(db, event_id))


@router.get("/villages")
def village_report(
    fmt: str = Query("csv", alias="format", pattern="^(csv|xlsx|pdf)$"),
    event_id: int | None = None,
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    counts: dict[str, dict[str, int]] = {}
    booking_stmt = select(Devotee.village, func.count()).select_from(PahareBooking).join(
        Devotee, Devotee.id == PahareBooking.devotee_id
    ).where(PahareBooking.status == RegistrationStatus.registered)
    parayan_stmt = select(Devotee.village, func.count()).select_from(ParayanRegistration).join(
        Devotee, Devotee.id == ParayanRegistration.devotee_id
    ).where(ParayanRegistration.status == RegistrationStatus.registered)
    aarti_stmt = select(Devotee.village, func.count()).select_from(AartiRegistration).join(
        Devotee, Devotee.id == AartiRegistration.devotee_id
    ).where(AartiRegistration.status == RegistrationStatus.registered)
    if event_id:
        booking_stmt = booking_stmt.where(PahareBooking.event_id == event_id)
        parayan_stmt = parayan_stmt.where(ParayanRegistration.event_id == event_id)
        aarti_stmt = aarti_stmt.where(AartiRegistration.event_id == event_id)
    for label, stmt in (("पहारे", booking_stmt), ("पारायण", parayan_stmt), ("आरती", aarti_stmt)):
        for village, count in db.execute(stmt.group_by(Devotee.village)).all():
            bucket = counts.setdefault(village or "—", {"पहारे": 0, "पारायण": 0, "आरती": 0})
            bucket[label] = count
    rows = [
        [index, village, data["पहारे"], data["पारायण"], data["आरती"], sum(data.values())]
        for index, (village, data) in enumerate(
            sorted(counts.items(), key=lambda item: sum(item[1].values()), reverse=True), start=1
        )
    ]
    headers = ["क्र.", "गाव", "पहारे", "पारायण", "आरती", "एकूण"]
    return render("village-report", "गावनिहाय नोंदणी अहवाल", headers, rows, fmt, _event_name(db, event_id))


@router.get("/event-summary")
def event_summary_report(
    fmt: str = Query("csv", alias="format", pattern="^(csv|xlsx|pdf)$"),
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    rows = []
    for index, event in enumerate(db.scalars(select(Event).order_by(Event.start_date.desc())), start=1):
        pahare = db.scalar(
            select(func.count()).select_from(PahareBooking).where(
                PahareBooking.event_id == event.id, PahareBooking.status == RegistrationStatus.registered
            )
        ) or 0
        parayan = db.scalar(
            select(func.count()).select_from(ParayanRegistration).where(
                ParayanRegistration.event_id == event.id, ParayanRegistration.status == RegistrationStatus.registered
            )
        ) or 0
        aarti = db.scalar(
            select(func.count()).select_from(AartiRegistration).where(
                AartiRegistration.event_id == event.id, AartiRegistration.status == RegistrationStatus.registered
            )
        ) or 0
        rows.append(
            [
                index,
                event.name_mr,
                event.name_en,
                f"{_day(event.start_date)} - {_day(event.end_date)}",
                event.status.value,
                pahare,
                parayan,
                aarti,
                pahare + parayan + aarti,
            ]
        )
    headers = ["क्र.", "कार्यक्रम", "Event", "कालावधी", "स्थिती", "पहारे", "पारायण", "आरती", "एकूण"]
    return render("event-summary", "कार्यक्रम सारांश", headers, rows, fmt)


@router.get("/activity")
def activity_report(
    fmt: str = Query("csv", alias="format", pattern="^(csv|xlsx|pdf)$"),
    limit: int = Query(500, ge=1, le=5000),
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    logs = list(db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit)))
    rows = [
        [index, _day(log.created_at), log.created_at.strftime("%H:%M"), log.actor_name, log.action,
         log.entity_type, log.entity_id or "", log.details or ""]
        for index, log in enumerate(logs, start=1)
    ]
    headers = ["क्र.", "दिनांक", "वेळ", "व्यवस्थापक", "क्रिया", "प्रकार", "नोंद क्रमांक", "तपशील"]
    return render("activity-report", "व्यवस्थापन कृती अहवाल", headers, rows, fmt)
