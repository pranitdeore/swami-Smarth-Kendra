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


def bootstrap_admin(db: Session) -> None:
    from .models import ManagementUser

    count = db.scalar(select(func.count()).select_from(ManagementUser)) or 0
    if count:
        return
    password = settings.bootstrap_admin_password
    if not password:
        if settings.is_production:
            logger.error(
                "No management user exists and BOOTSTRAP_ADMIN_PASSWORD is not set. "
                "Management login is disabled until it is configured."
            )
            return
        password = "swami@2026"
        logger.warning(
            "Development bootstrap admin created with the documented demo password. "
            "Set BOOTSTRAP_ADMIN_PASSWORD before deploying."
        )
    try:
        hashed = hash_password(password)
    except ValueError:
        logger.error("BOOTSTRAP_ADMIN_PASSWORD must be at least 8 characters; admin not created.")
        return
    admin = ManagementUser(
        username=settings.bootstrap_admin_username.strip().lower() or "admin",
        full_name=settings.bootstrap_admin_name,
        password_hash=hashed,
        role="admin",
    )
    db.add(admin)
    db.commit()
    logger.info("Bootstrap management user '%s' created.", admin.username)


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
