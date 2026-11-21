"""Pydantic request/response schemas."""

from __future__ import annotations

from datetime import date, datetime, time
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

from .models import AttendanceStatus, EventStatus, RegistrationStatus


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# ------------------------------------------------------------------------ auth


class LoginRequest(BaseModel):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=200)


class ManagementUserOut(ORMModel):
    id: int
    username: str
    full_name: str
    role: Literal["admin", "management"]
    is_active: bool
    is_archived: bool = False
    must_change_password: bool = False
    last_login_at: datetime | None = None


class LoginResponse(BaseModel):
    token: str
    user: ManagementUserOut
    expires_at: datetime


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=8, max_length=200)


class StaffCreate(BaseModel):
    """Admin creates a management (staff) account. The role is fixed."""

    full_name: str = Field(min_length=2, max_length=160)
    username: str | None = Field(
        default=None, min_length=3, max_length=64, pattern=r"^[a-zA-Z0-9_.-]+$"
    )
    password: str | None = Field(default=None, min_length=8, max_length=200)


class StaffUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=2, max_length=160)
    username: str | None = Field(
        default=None, min_length=3, max_length=64, pattern=r"^[a-zA-Z0-9_.-]+$"
    )
    is_active: bool | None = None
    is_archived: bool | None = None


class StaffAccountCreated(BaseModel):
    """Temporary password is returned exactly once and never stored in clear."""

    user: ManagementUserOut
    temporary_password: str


# --------------------------------------------------------------------- devotees


class DevoteeBase(BaseModel):
    full_name_mr: str = Field(min_length=1, max_length=160)
    full_name_en: str | None = Field(default=None, max_length=160)
    mobile: str = Field(min_length=7, max_length=20)
    village: str = Field(default="", max_length=120)
    address: str | None = Field(default=None, max_length=500)
    age: int | None = Field(default=None, ge=1, le=120)
    gender: str | None = Field(default=None, max_length=20)
    notes: str | None = Field(default=None, max_length=1000)

    @field_validator("mobile")
    @classmethod
    def normalize_mobile(cls, value: str) -> str:
        digits = "".join(ch for ch in value if ch.isdigit())
        if len(digits) < 7:
            raise ValueError("invalid_mobile")
        return digits[-10:] if len(digits) >= 10 else digits

    @field_validator("full_name_mr", "full_name_en", "village", "address", "notes")
    @classmethod
    def strip_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        value = value.strip()
        return value


class DevoteeCreate(DevoteeBase):
    pass


class DevoteeUpdate(BaseModel):
    full_name_mr: str | None = Field(default=None, min_length=1, max_length=160)
    full_name_en: str | None = Field(default=None, max_length=160)
    mobile: str | None = Field(default=None, min_length=7, max_length=20)
    village: str | None = Field(default=None, max_length=120)
    address: str | None = Field(default=None, max_length=500)
    age: int | None = Field(default=None, ge=1, le=120)
    gender: str | None = Field(default=None, max_length=20)
    notes: str | None = Field(default=None, max_length=1000)
    is_archived: bool | None = None

    @field_validator("mobile")
    @classmethod
    def normalize_mobile(cls, value: str | None) -> str | None:
        if value is None:
            return None
        digits = "".join(ch for ch in value if ch.isdigit())
        if len(digits) < 7:
            raise ValueError("invalid_mobile")
        return digits[-10:] if len(digits) >= 10 else digits


class DevoteeOut(ORMModel):
    id: int
    full_name_mr: str
    full_name_en: str | None
    mobile: str
    village: str
    address: str | None
    age: int | None
    gender: str | None
    notes: str | None
    is_archived: bool
    created_at: datetime
    updated_at: datetime


class DevoteeListOut(BaseModel):
    items: list[DevoteeOut]
    total: int
    page: int
    page_size: int


class DevoteeDuplicateOut(BaseModel):
    id: int
    full_name_mr: str
    mobile: str
    village: str
    reason: str


# ------------------------------------------------------------------------ events


class ParayanTypeBase(BaseModel):
    name_mr: str = Field(min_length=1, max_length=160)
    name_en: str = Field(min_length=1, max_length=160)
    description: str | None = None
    is_active: bool = True


class ParayanTypeOut(ORMModel):
    id: int
    event_id: int
    name_mr: str
    name_en: str
    description: str | None
    is_active: bool


class AartiTimeBase(BaseModel):
    aarti_time: str = Field(pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    label_mr: str = "आरती"
    label_en: str = "Aarti"
    capacity: int = Field(default=1, ge=1, le=100)
    is_active: bool = True

    @field_validator("aarti_time")
    @classmethod
    def to_time_string(cls, value: str) -> str:
        return value[:5]


class AartiTimeOut(ORMModel):
    id: int
    event_id: int
    aarti_time: time
    label_mr: str
    label_en: str
    capacity: int = 1
    is_active: bool


class EventBase(BaseModel):
    name_mr: str = Field(min_length=1, max_length=160)
    name_en: str = Field(min_length=1, max_length=160)
    event_type: str = Field(default="festival", max_length=60)
    start_date: date
    end_date: date
    description_mr: str | None = None
    description_en: str | None = None
    status: EventStatus = EventStatus.draft
    registration_start: date | None = None
    registration_end: date | None = None
    pahare_enabled: bool = True
    parayan_enabled: bool = True
    aarti_enabled: bool = True

    @field_validator("end_date")
    @classmethod
    def end_after_start(cls, value: date, info):
        start = info.data.get("start_date")
        if start and value < start:
            raise ValueError("end_before_start")
        return value

    @field_validator("registration_end")
    @classmethod
    def registration_end_valid(cls, value: date | None, info):
        start = info.data.get("registration_start")
        if start and value and value < start:
            raise ValueError("registration_end_before_start")
        return value


class EventCreate(EventBase):
    parayan_types: list[ParayanTypeBase] = []
    aarti_times: list[AartiTimeBase] = []


class EventUpdate(BaseModel):
    name_mr: str | None = Field(default=None, min_length=1, max_length=160)
    name_en: str | None = Field(default=None, min_length=1, max_length=160)
    event_type: str | None = Field(default=None, max_length=60)
    start_date: date | None = None
    end_date: date | None = None
    description_mr: str | None = None
    description_en: str | None = None
    status: EventStatus | None = None
    registration_start: date | None = None
    registration_end: date | None = None
    pahare_enabled: bool | None = None
    parayan_enabled: bool | None = None
    aarti_enabled: bool | None = None


class EventOut(ORMModel):
    id: int
    name_mr: str
    name_en: str
    event_type: str
    start_date: date
    end_date: date
    description_mr: str | None
    description_en: str | None
    status: EventStatus
    registration_start: date | None
    registration_end: date | None
    pahare_enabled: bool
    parayan_enabled: bool
    aarti_enabled: bool
    created_at: datetime
    updated_at: datetime


class EventDetailOut(EventOut):
    parayan_types: list[ParayanTypeOut] = []
    aarti_times: list[AartiTimeOut] = []
    pahare_dates: list[date] = []
    pahare_slot_count: int = 0
    pahare_capacity: int = 0
    pahare_registered: int = 0
    parayan_count: int = 0
    aarti_count: int = 0


# ------------------------------------------------------------------------ pahare


class SlotGenerate(BaseModel):
    start_date: date
    end_date: date
    slot_minutes: int = Field(default=60, ge=15, le=720)
    day_start: str = Field(default="00:00", pattern=r"^([01]\d|2[0-3]):[0-5]\d$")
    day_end: str = Field(default="24:00", pattern=r"^(([01]\d|2[0-3]):[0-5]\d|24:00)$")
    capacity: int = Field(default=1, ge=1, le=500)
    replace_existing: bool = False

    @field_validator("end_date")
    @classmethod
    def end_after_start(cls, value: date, info):
        start = info.data.get("start_date")
        if start and value < start:
            raise ValueError("end_before_start")
        return value


class SlotUpdate(BaseModel):
    capacity: int | None = Field(default=None, ge=1, le=500)
    is_active: bool | None = None
    note: str | None = None


class SlotOut(ORMModel):
    id: int
    event_id: int
    slot_date: date
    start_time: time
    end_time: time
    capacity: int
    is_active: bool
    note: str | None
    booked: int = 0
    available: int = 0
    status: Literal["available", "few", "full"] = "available"


class SlotListOut(BaseModel):
    event_id: int
    dates: list[date]
    slots: list[SlotOut]
    summary: dict


class PahareBookingCreate(BaseModel):
    event_id: int
    slot_id: int
    devotee_id: int | None = None
    devotee: DevoteeCreate | None = None
    gender: str | None = Field(default=None, max_length=20)
    family_members: int = Field(default=0, ge=0, le=50)
    notes: str | None = Field(default=None, max_length=1000)

    @field_validator("devotee")
    @classmethod
    def require_devotee_source(cls, value, info):
        return value


class PublicPahareBookingCreate(PahareBookingCreate):
    pass


class BookingUpdate(BaseModel):
    slot_id: int | None = None
    family_members: int | None = Field(default=None, ge=0, le=50)
    notes: str | None = Field(default=None, max_length=1000)
    status: RegistrationStatus | None = None
    cancel_reason: str | None = None
    attendance: AttendanceStatus | None = None


class AttendanceUpdate(BaseModel):
    attendance: AttendanceStatus


class DevoteeBrief(ORMModel):
    id: int
    full_name_mr: str
    full_name_en: str | None
    mobile: str
    village: str


class PahareBookingOut(ORMModel):
    id: int
    reference: str
    event_id: int
    slot_id: int
    devotee_id: int
    family_members: int
    status: RegistrationStatus
    attendance: AttendanceStatus
    notes: str | None
    cancel_reason: str | None
    created_at: datetime
    updated_at: datetime
    devotee: DevoteeBrief | None = None
    slot: SlotOut | None = None


class BookingConfirmation(BaseModel):
    reference: str
    status: RegistrationStatus
    message_mr: str
    message_en: str
    booking: PahareBookingOut


# ----------------------------------------------------------------------- parayan


class ParayanRegistrationCreate(BaseModel):
    event_id: int
    parayan_type_id: int
    devotee_id: int | None = None
    devotee: DevoteeCreate | None = None
    registration_date: date | None = None
    notes: str | None = Field(default=None, max_length=1000)


class ParayanRegistrationUpdate(BaseModel):
    parayan_type_id: int | None = None
    registration_date: date | None = None
    notes: str | None = None
    status: RegistrationStatus | None = None
    attendance: AttendanceStatus | None = None


class ParayanRegistrationOut(ORMModel):
    id: int
    reference: str
    event_id: int
    parayan_type_id: int
    devotee_id: int
    registration_date: date
    status: RegistrationStatus
    attendance: AttendanceStatus
    notes: str | None
    created_at: datetime
    devotee: DevoteeBrief | None = None
    parayan_type: ParayanTypeOut | None = None


class ParayanConfirmation(BaseModel):
    reference: str
    status: RegistrationStatus
    message_mr: str
    message_en: str
    registration: ParayanRegistrationOut


# ------------------------------------------------------------------------- aarti


class AartiRegistrationCreate(BaseModel):
    event_id: int
    aarti_time_id: int
    slot_date: date
    devotee_id: int | None = None
    devotee: DevoteeCreate | None = None
    family_members: int = Field(default=0, ge=0, le=50)
    notes: str | None = Field(default=None, max_length=1000)


class AartiRegistrationUpdate(BaseModel):
    aarti_time_id: int | None = None
    slot_date: date | None = None
    family_members: int | None = Field(default=None, ge=0, le=50)
    notes: str | None = None
    status: RegistrationStatus | None = None
    attendance: AttendanceStatus | None = None


class AartiRegistrationOut(ORMModel):
    id: int
    reference: str
    event_id: int
    aarti_time_id: int
    slot_date: date
    devotee_id: int
    family_members: int
    status: RegistrationStatus
    attendance: AttendanceStatus
    notes: str | None
    created_at: datetime
    devotee: DevoteeBrief | None = None
    aarti_time: AartiTimeOut | None = None


class AartiSlotOut(BaseModel):
    aarti_time_id: int
    slot_date: date
    aarti_time: time
    label_mr: str
    label_en: str
    is_active: bool
    capacity: int = 1
    booked: bool
    booked_count: int = 0
    available: int = 0
    status: Literal["available", "partial", "full"] = "available"
    devotee_names: list[str] = []
    registration_ids: list[int] = []


class AartiCalendarDayOut(BaseModel):
    day: date
    is_open: bool
    capacity: int
    booked: int
    status: Literal["available", "partial", "full", "closed"]


class AartiCalendarOut(BaseModel):
    event_id: int
    year: int
    month: int
    event_start: date
    event_end: date
    days: list[AartiCalendarDayOut]


class AartiDayOut(BaseModel):
    event_id: int
    day: date
    is_open: bool
    note: str | None = None
    capacity: int
    booked: int
    status: Literal["available", "partial", "full", "closed"]
    slots: list[AartiSlotOut]


class AartiTimeUpdate(BaseModel):
    label_mr: str | None = Field(default=None, min_length=1, max_length=80)
    label_en: str | None = Field(default=None, min_length=1, max_length=80)
    capacity: int | None = Field(default=None, ge=1, le=100)
    is_active: bool | None = None


class AartiDayUpdate(BaseModel):
    is_open: bool
    note: str | None = Field(default=None, max_length=300)


class AartiConfirmation(BaseModel):
    reference: str
    status: RegistrationStatus
    message_mr: str
    message_en: str
    registration: AartiRegistrationOut


# ---------------------------------------------------------------------- dashboard


class DashboardOut(BaseModel):
    devotees: int
    archived_devotees: int
    active_events: int
    upcoming_events: list[EventDetailOut]
    pahare_registrations: int
    pahare_available_slots: int
    parayan_registrations: int
    aarti_registrations: int
    today_registrations: int
    attendance_pending: int
    recent_activity: list[dict]
    event_summary: list[dict]


class AuditLogOut(ORMModel):
    id: int
    actor_name: str
    action: str
    entity_type: str
    entity_id: str | None
    details: str | None
    created_at: datetime


class NotificationOut(ORMModel):
    id: int
    kind: str
    title_mr: str
    title_en: str
    body_mr: str | None
    body_en: str | None
    is_read: bool
    created_at: datetime


class LookupResponse(BaseModel):
    pahare: list[PahareBookingOut] = []
    parayan: list[ParayanRegistrationOut] = []
    aarti: list[AartiRegistrationOut] = []
