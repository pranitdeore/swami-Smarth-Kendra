"""Bootstrap administrator creation and development-only demo data.

Demo data is only inserted when SEED_DEMO_DATA is enabled (default: development
environment) and the database is empty, and it is clearly marked in the event
description. Production never receives demo rows.
"""

from __future__ import annotations

import logging
import os
from datetime import date, time, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .config import settings
from .models import (
    AartiRegistration,
    AppSetting,
    AartiTime,
    Devotee,
    Event,
    EventStatus,
    PahareBooking,
    PahareSlot,
    ParayanRegistration,
    ParayanType,
)
from .security import hash_password

logger = logging.getLogger("swami_seva.seed")


INITIAL_ACCOUNTS_MARKER = "initial_accounts_seeded"


def _initial_account(db: Session, username: str, full_name: str, password: str, role: str) -> "ManagementUser":
    from .models import ManagementUser

    user = ManagementUser(
        username=username,
        full_name=full_name,
        password_hash=hash_password(password),
        role=role,
        # The issued credential is single-use: only the hash is stored and the
        # owner must set a new password at first login.
        must_change_password=True,
    )
    db.add(user)
    db.flush()
    return user


def ensure_initial_accounts(db: Session) -> None:
    """Create the two initial accounts exactly once.

    * ``admin.sshree``  — role admin (full control)
    * ``staff.swami``   — role management (staff operations)

    A marker row in ``app_settings`` records that initialisation already ran, so
    restarts never recreate or reset an account. Existing accounts — including
    their passwords, active state and archived state — are left untouched, and
    accounts deleted later are not resurrected.
    """
    from .models import ManagementUser

    marker = db.get(AppSetting, INITIAL_ACCOUNTS_MARKER)
    if marker is not None and marker.value == "true":
        return

    created: list[str] = []
    failed = False

    # 1. ADMIN -----------------------------------------------------------------
    admin_exists = db.scalar(
        select(ManagementUser).where(ManagementUser.role == "admin")
    )
    if admin_exists is None:
        try:
            admin = _initial_account(
                db,
                (settings.bootstrap_admin_username.strip().lower() or "admin.sshree"),
                settings.bootstrap_admin_name,
                settings.bootstrap_admin_password,
                "admin",
            )
        except ValueError:
            logger.error(
                "BOOTSTRAP_ADMIN_PASSWORD must be at least 8 characters; admin not created."
            )
            failed = True
        else:
            created.append(admin.username)

    # 2. MANAGEMENT / STAFF ----------------------------------------------------
    staff_username = settings.bootstrap_staff_username.strip().lower() or "staff.swami"
    staff_exists = db.scalar(
        select(ManagementUser).where(func.lower(ManagementUser.username) == staff_username)
    )
    if staff_exists is None:
        try:
            staff = _initial_account(
                db,
                staff_username,
                settings.bootstrap_staff_name,
                settings.bootstrap_staff_password,
                "management",
            )
        except ValueError:
            logger.error(
                "BOOTSTRAP_STAFF_PASSWORD must be at least 8 characters; staff account not created."
            )
            failed = True
        else:
            created.append(staff.username)

    db.commit()

    if failed:
        # Leave the marker unset so a corrected configuration can complete the
        # setup on the next start; existing accounts are still never duplicated.
        return

    if marker is None:
        db.add(AppSetting(key=INITIAL_ACCOUNTS_MARKER, value="true"))
    else:
        marker.value = "true"
    db.commit()

    for username in created:
        logger.info(
            "Initial account '%s' created; password change required at first login.",
            username,
        )
    if not created:
        logger.info("Initial accounts already present; credentials left unchanged.")


def seed_demo(db: Session) -> None:
    if not settings.seed_demo_data:
        return
    existing = db.scalar(select(func.count()).select_from(Event)) or 0
    if existing:
        return
    if os.getenv("ALLOW_DEMO_SEED", "true").lower() not in {"1", "true", "yes"}:
        return

    today = date.today()
    event = Event(
        name_mr="दत्त जयंती २०२६",
        name_en="Datta Jayanti 2026",
        event_type="jayanti",
        start_date=today + timedelta(days=10),
        end_date=today + timedelta(days=11),
        description_mr="हा नमुना कार्यक्रम विकास चाचणीसाठी तयार केला आहे. (Demo data for development testing.)",
        description_en="Demo event seeded for development/testing only.",
        status=EventStatus.active,
        registration_start=today - timedelta(days=5),
        registration_end=today + timedelta(days=9),
        created_by="System (demo seed)",
        updated_by="System (demo seed)",
    )
    db.add(event)
    db.flush()

    for name_mr, name_en in (
        ("स्वामी चरित्र पारायण", "Swami Charitra Parayan"),
        ("दत्त पारायण", "Datta Parayan"),
        ("नवनाथ पारायण", "Navnath Parayan"),
    ):
        db.add(ParayanType(event_id=event.id, name_mr=name_mr, name_en=name_en))

    for hour, minute, label_mr, label_en in (
        (8, 30, "सकाळची आरती", "Morning Aarti"),
        (10, 30, "मध्यान्ह आरती", "Midday Aarti"),
        (18, 30, "संध्याकाळची आरती", "Evening Aarti"),
    ):
        db.add(
            AartiTime(
                event_id=event.id,
                aarti_time=time(hour, minute),
                label_mr=label_mr,
                label_en=label_en,
            )
        )

    day = event.start_date
    while day <= event.end_date:
        for hour in range(24):
            db.add(
                PahareSlot(
                    event_id=event.id,
                    slot_date=day,
                    start_time=time(hour, 0),
                    end_time=time((hour + 1) % 24, 0),
                    capacity=2 if 8 <= hour <= 20 else 1,
                    created_by="System (demo seed)",
                )
            )
        day += timedelta(days=1)

    devotees = [
        ("अनुज वाडनेरे", "Anuj Wadnere", "9822011101", "मनमाड"),
        ("सुनीता देशमुख", "Sunita Deshmukh", "9822011102", "मनमाड"),
        ("रमेश पाटील", "Ramesh Patil", "9822011103", "येवला"),
        ("वैशाली जोशी", "Vaishali Joshi", "9822011104", "नाशिक"),
        ("गणेश कुलकर्णी", "Ganesh Kulkarni", "9822011105", "नांदगाव"),
        ("माधुरी शिंदे", "Madhuri Shinde", "9822011106", "मनमाड"),
        ("प्रकाश भोसले", "Prakash Bhosale", "9822011107", "सिन्नर"),
        ("अनिता गायकवाड", "Anita Gaikwad", "9822011108", "येवला"),
        ("दत्तात्रय कापसे", "Dattatray Kapse", "9822011109", "मनमाड"),
        ("सविता चव्हाण", "Savita Chavan", "9822011110", "देवळाली"),
    ]
    for name_mr, name_en, mobile, village in devotees:
        db.add(
            Devotee(
                full_name_mr=name_mr,
                full_name_en=name_en,
                mobile=mobile,
                village=village,
                created_by="System (demo seed)",
                updated_by="System (demo seed)",
            )
        )
    db.commit()

    slots = list(
        db.scalars(
            select(PahareSlot)
            .where(PahareSlot.slot_date == event.start_date)
            .order_by(PahareSlot.start_time)
            .limit(4)
        )
    )
    devotees_rows = list(db.scalars(select(Devotee).limit(6)))
    for slot, devotee in zip(slots, devotees_rows):
        db.add(
            PahareBooking(
                reference=f"DEMO-PSM-{devotee.id:04d}",
                event_id=event.id,
                slot_id=slot.id,
                devotee_id=devotee.id,
                created_by="System (demo seed)",
                updated_by="System (demo seed)",
            )
        )
    ptype = db.scalar(select(ParayanType).where(ParayanType.event_id == event.id))
    for index, devotee in enumerate(devotees_rows[:4]):
        db.add(
            ParayanRegistration(
                reference=f"DEMO-PRY-{index + 1:04d}",
                event_id=event.id,
                parayan_type_id=ptype.id,
                devotee_id=devotee.id,
                registration_date=today,
                created_by="System (demo seed)",
                updated_by="System (demo seed)",
            )
        )
    aartis = list(
        db.scalars(select(AartiTime).where(AartiTime.event_id == event.id).order_by(AartiTime.aarti_time))
    )
    for index, devotee in enumerate(devotees_rows[:2]):
        db.add(
            AartiRegistration(
                reference=f"DEMO-ART-{index + 1:04d}",
                event_id=event.id,
                aarti_time_id=aartis[index % len(aartis)].id,
                slot_date=event.start_date,
                devotee_id=devotee.id,
                created_by="System (demo seed)",
                updated_by="System (demo seed)",
            )
        )
    db.commit()
    logger.info("Demo data seeded (development only).")
