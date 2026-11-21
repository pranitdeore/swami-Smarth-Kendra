"""SQLAlchemy ORM models for SwamiSeva Digital.

Schema notes
------------
* Personal data lives only in ``devotees``; every service registration points at it
  by foreign key, so names / mobiles / villages are never duplicated.
* Uniqueness that only applies to *active* rows uses partial unique indexes
  (supported by both PostgreSQL and SQLite).
* Every table that is edited by management carries created_by / updated_by and
  timestamp columns for auditability.
"""

from __future__ import annotations

import enum
from datetime import date, datetime, time, timezone

from sqlalchemy import (
    Boolean,
    Date,
    DateTime,
    Enum,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Time,
    UniqueConstraint,
    text,
    func,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class TimestampMixin:
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False
    )


class EventStatus(str, enum.Enum):
    draft = "draft"
    active = "active"
    completed = "completed"
    cancelled = "cancelled"


class RegistrationStatus(str, enum.Enum):
    registered = "registered"
    cancelled = "cancelled"
    completed = "completed"


class AttendanceStatus(str, enum.Enum):
    pending = "pending"
    present = "present"
    absent = "absent"
    changed = "changed"


# --------------------------------------------------------------------------- auth


class ManagementUser(Base, TimestampMixin):
    __tablename__ = "management_users"

    id: Mapped[int] = mapped_column(primary_key=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    full_name: Mapped[str] = mapped_column(String(160), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    # Exactly two login roles exist: "admin" and "management". Devotees never log in.
    role: Mapped[str] = mapped_column(String(20), default="management", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_archived: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    must_change_password: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    sessions: Mapped[list[ManagementSession]] = relationship(
        back_populates="user", cascade="all, delete-orphan"
    )


class ManagementSession(Base):
    __tablename__ = "management_sessions"

    id: Mapped[int] = mapped_column(primary_key=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, nullable=False, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("management_users.id", ondelete="CASCADE"), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    user_agent: Mapped[str | None] = mapped_column(String(255))

    user: Mapped[ManagementUser] = relationship(back_populates="sessions")


# ------------------------------------------------------------------------ devotees


class Devotee(Base, TimestampMixin):
    __tablename__ = "devotees"

    id: Mapped[int] = mapped_column(primary_key=True)
    full_name_mr: Mapped[str] = mapped_column(String(160), nullable=False, index=True)
    full_name_en: Mapped[str | None] = mapped_column(String(160))
    mobile: Mapped[str] = mapped_column(String(20), nullable=False, index=True)
    village: Mapped[str] = mapped_column(String(120), default="", nullable=False, index=True)
    address: Mapped[str | None] = mapped_column(Text)
    age: Mapped[int | None] = mapped_column(Integer)
    gender: Mapped[str | None] = mapped_column(String(20))
    notes: Mapped[str | None] = mapped_column(Text)
    is_archived: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_by: Mapped[str | None] = mapped_column(String(120))
    updated_by: Mapped[str | None] = mapped_column(String(120))

    pahare_bookings: Mapped[list[PahareBooking]] = relationship(back_populates="devotee")
    parayan_registrations: Mapped[list[ParayanRegistration]] = relationship(back_populates="devotee")
    aarti_registrations: Mapped[list[AartiRegistration]] = relationship(back_populates="devotee")


# --------------------------------------------------------------------------- events


class Event(Base, TimestampMixin):
    __tablename__ = "events"

    id: Mapped[int] = mapped_column(primary_key=True)
    name_mr: Mapped[str] = mapped_column(String(160), nullable=False)
    name_en: Mapped[str] = mapped_column(String(160), nullable=False)
    event_type: Mapped[str] = mapped_column(String(60), default="festival", nullable=False)
    start_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    end_date: Mapped[date] = mapped_column(Date, nullable=False)
    description_mr: Mapped[str | None] = mapped_column(Text)
    description_en: Mapped[str | None] = mapped_column(Text)
    status: Mapped[EventStatus] = mapped_column(
        Enum(EventStatus, name="event_status"), default=EventStatus.draft, nullable=False
    )
    registration_start: Mapped[date | None] = mapped_column(Date)
    registration_end: Mapped[date | None] = mapped_column(Date)
    pahare_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    parayan_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    aarti_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_by: Mapped[str | None] = mapped_column(String(120))
    updated_by: Mapped[str | None] = mapped_column(String(120))

    pahare_slots: Mapped[list[PahareSlot]] = relationship(
        back_populates="event", cascade="all, delete-orphan"
    )
    parayan_types: Mapped[list[ParayanType]] = relationship(
        back_populates="event", cascade="all, delete-orphan"
    )
    aarti_times: Mapped[list[AartiTime]] = relationship(
        back_populates="event", cascade="all, delete-orphan"
    )


class ParayanType(Base, TimestampMixin):
    __tablename__ = "parayan_types"

    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), nullable=False, index=True)
    name_mr: Mapped[str] = mapped_column(String(160), nullable=False)
    name_en: Mapped[str] = mapped_column(String(160), nullable=False)
    description: Mapped[str | None] = mapped_column(Text)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    event: Mapped[Event] = relationship(back_populates="parayan_types")
    registrations: Mapped[list[ParayanRegistration]] = relationship(back_populates="parayan_type")

    __table_args__ = (UniqueConstraint("event_id", "name_mr", name="uq_parayan_type_name"),)


class PahareSlot(Base, TimestampMixin):
    __tablename__ = "pahare_slots"

    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), nullable=False, index=True)
    slot_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)
    capacity: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    note: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[str | None] = mapped_column(String(120))

    event: Mapped[Event] = relationship(back_populates="pahare_slots")
    bookings: Mapped[list[PahareBooking]] = relationship(
        back_populates="slot", cascade="all, delete-orphan"
    )

    __table_args__ = (
        UniqueConstraint("event_id", "slot_date", "start_time", name="uq_pahare_slot"),
        Index("ix_pahare_event_date", "event_id", "slot_date"),
    )

    def occupied(self) -> int:
        return sum(1 for b in self.bookings if b.status == RegistrationStatus.registered)


class PahareBooking(Base, TimestampMixin):
    __tablename__ = "pahare_bookings"

    id: Mapped[int] = mapped_column(primary_key=True)
    reference: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), nullable=False, index=True)
    slot_id: Mapped[int] = mapped_column(ForeignKey("pahare_slots.id", ondelete="CASCADE"), nullable=False, index=True)
    devotee_id: Mapped[int] = mapped_column(
        ForeignKey("devotees.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    family_members: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[RegistrationStatus] = mapped_column(
        Enum(RegistrationStatus, name="registration_status"),
        default=RegistrationStatus.registered,
        nullable=False,
    )
    attendance: Mapped[AttendanceStatus] = mapped_column(
        Enum(AttendanceStatus, name="attendance_status"), default=AttendanceStatus.pending, nullable=False
    )
    attendance_marked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    attendance_marked_by: Mapped[str | None] = mapped_column(String(120))
    notes: Mapped[str | None] = mapped_column(Text)
    cancel_reason: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[str | None] = mapped_column(String(120))
    updated_by: Mapped[str | None] = mapped_column(String(120))

    slot: Mapped[PahareSlot] = relationship(back_populates="bookings")
    devotee: Mapped[Devotee] = relationship(back_populates="pahare_bookings")
    event: Mapped[Event] = relationship()

    __table_args__ = (
        Index(
            "uq_pahare_active_booking",
            "slot_id",
            "devotee_id",
            unique=True,
            sqlite_where=text("status = 'registered'"),
            postgresql_where=text("status = 'registered'"),
        ),
    )


class ParayanRegistration(Base, TimestampMixin):
    __tablename__ = "parayan_registrations"

    id: Mapped[int] = mapped_column(primary_key=True)
    reference: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), nullable=False, index=True)
    parayan_type_id: Mapped[int] = mapped_column(
        ForeignKey("parayan_types.id", ondelete="CASCADE"), nullable=False, index=True
    )
    devotee_id: Mapped[int] = mapped_column(
        ForeignKey("devotees.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    registration_date: Mapped[date] = mapped_column(Date, nullable=False, default=date.today)
    status: Mapped[RegistrationStatus] = mapped_column(
        Enum(RegistrationStatus, name="parayan_status"),
        default=RegistrationStatus.registered,
        nullable=False,
    )
    attendance: Mapped[AttendanceStatus] = mapped_column(
        Enum(AttendanceStatus, name="parayan_attendance"), default=AttendanceStatus.pending, nullable=False
    )
    attendance_marked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    attendance_marked_by: Mapped[str | None] = mapped_column(String(120))
    notes: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[str | None] = mapped_column(String(120))
    updated_by: Mapped[str | None] = mapped_column(String(120))

    devotee: Mapped[Devotee] = relationship(back_populates="parayan_registrations")
    parayan_type: Mapped[ParayanType] = relationship(back_populates="registrations")
    event: Mapped[Event] = relationship()

    __table_args__ = (
        Index(
            "uq_parayan_active_registration",
            "event_id",
            "parayan_type_id",
            "devotee_id",
            unique=True,
            sqlite_where=text("status = 'registered'"),
            postgresql_where=text("status = 'registered'"),
        ),
    )


class AartiTime(Base, TimestampMixin):
    __tablename__ = "aarti_times"

    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), nullable=False, index=True)
    aarti_time: Mapped[time] = mapped_column(Time, nullable=False)
    label_mr: Mapped[str] = mapped_column(String(80), default="आरती")
    label_en: Mapped[str] = mapped_column(String(80), default="Aarti")
    # How many families may take this aarti on one date. 1 = exclusive honor.
    capacity: Mapped[int] = mapped_column(Integer, default=1, nullable=False, server_default="1")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)

    event: Mapped[Event] = relationship(back_populates="aarti_times")
    registrations: Mapped[list[AartiRegistration]] = relationship(
        back_populates="aarti_time", cascade="all, delete-orphan"
    )

    __table_args__ = (UniqueConstraint("event_id", "aarti_time", name="uq_aarti_time"),)


class AartiDayConfig(Base, TimestampMixin):
    """Per-date override: close Aarti booking or mark a special open day."""

    __tablename__ = "aarti_day_configs"

    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), nullable=False, index=True)
    day: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    is_open: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    note: Mapped[str | None] = mapped_column(Text)

    event: Mapped[Event] = relationship()

    __table_args__ = (UniqueConstraint("event_id", "day", name="uq_aarti_day"),)


class AartiRegistration(Base, TimestampMixin):
    __tablename__ = "aarti_registrations"

    id: Mapped[int] = mapped_column(primary_key=True)
    reference: Mapped[str] = mapped_column(String(32), unique=True, nullable=False, index=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), nullable=False, index=True)
    aarti_time_id: Mapped[int] = mapped_column(
        ForeignKey("aarti_times.id", ondelete="CASCADE"), nullable=False, index=True
    )
    slot_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    devotee_id: Mapped[int] = mapped_column(
        ForeignKey("devotees.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    family_members: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[RegistrationStatus] = mapped_column(
        Enum(RegistrationStatus, name="aarti_status"),
        default=RegistrationStatus.registered,
        nullable=False,
    )
    attendance: Mapped[AttendanceStatus] = mapped_column(
        Enum(AttendanceStatus, name="aarti_attendance"), default=AttendanceStatus.pending, nullable=False
    )
    attendance_marked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    attendance_marked_by: Mapped[str | None] = mapped_column(String(120))
    notes: Mapped[str | None] = mapped_column(Text)
    created_by: Mapped[str | None] = mapped_column(String(120))
    updated_by: Mapped[str | None] = mapped_column(String(120))

    devotee: Mapped[Devotee] = relationship(back_populates="aarti_registrations")
    aarti_time: Mapped[AartiTime] = relationship(back_populates="registrations")
    event: Mapped[Event] = relationship()

    __table_args__ = (
        # A devotee may hold only one active honor per time/date, while a slot
        # itself can host several families when its capacity allows it.
        Index(
            "uq_aarti_active_devotee",
            "aarti_time_id",
            "slot_date",
            "devotee_id",
            unique=True,
            sqlite_where=text("status = 'registered'"),
            postgresql_where=text("status = 'registered'"),
        ),
        Index("ix_aarti_time_date", "aarti_time_id", "slot_date"),
    )


# ----------------------------------------------------------------- audit & notices


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id: Mapped[int] = mapped_column(primary_key=True)
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("management_users.id", ondelete="SET NULL"))
    actor_name: Mapped[str] = mapped_column(String(160), nullable=False)
    action: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    entity_type: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    entity_id: Mapped[str | None] = mapped_column(String(64))
    details: Mapped[str | None] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)


class Notification(Base, TimestampMixin):
    __tablename__ = "notifications"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("management_users.id", ondelete="CASCADE"))
    kind: Mapped[str] = mapped_column(String(40), default="info", nullable=False)
    title_mr: Mapped[str] = mapped_column(String(200), nullable=False)
    title_en: Mapped[str] = mapped_column(String(200), nullable=False)
    body_mr: Mapped[str | None] = mapped_column(Text)
    body_en: Mapped[str | None] = mapped_column(Text)
    is_read: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class AppSetting(Base, TimestampMixin):
    __tablename__ = "app_settings"

    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    value: Mapped[str | None] = mapped_column(Text)


# ----------------------------------------------------------------- helpers


def slot_capacity_left(slot: PahareSlot) -> int:
    return max(0, slot.capacity - slot.occupied())


def new_reference(prefix: str) -> str:
    # Reference is generated per registration; uniqueness enforced by DB.
    return f"{prefix}-{int(datetime.now(timezone.utc).timestamp() * 1000):x}"


__all__ = [
    "AppSetting",
    "AartiDayConfig",
    "AartiRegistration",
    "AartiTime",
    "AttendanceStatus",
    "AuditLog",
    "Devotee",
    "Event",
    "EventStatus",
    "ManagementSession",
    "ManagementUser",
    "Notification",
    "PahareBooking",
    "PahareSlot",
    "ParayanRegistration",
    "ParayanType",
    "RegistrationStatus",
    "new_reference",
    "slot_capacity_left",
    "utcnow",
    "func",
]
