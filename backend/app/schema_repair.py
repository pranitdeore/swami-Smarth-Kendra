"""Idempotent, additive schema repairs for databases created without Alembic.

Render databases that were first created by ``Base.metadata.create_all`` (or by
an older checkout) have all their tables but no ``alembic_version`` row, so
``alembic upgrade head`` cannot start from the baseline revision. Rather than
dropping and recreating anything, the repair helpers below add only what is
missing and keep every existing row.

Used by both the startup migration gate (``app.migrations``) and the
``e5a1c7b93f20`` repair revision, so the same logic runs whether a database is
adopted at the baseline or is already stamped but incomplete.
"""

from __future__ import annotations

import logging
from typing import Sequence

import sqlalchemy as sa
from sqlalchemy import inspect
from sqlalchemy.engine import Connection

from .models import AartiDayConfig, AartiRegistration

logger = logging.getLogger("swami_seva.schema_repair")

# Columns added by the role-accounts and aarti-calendar revisions. DDL is
# deliberately dialect-neutral: PostgreSQL and SQLite both accept it.
MISSING_COLUMNS: dict[str, dict[str, str]] = {
    "management_users": {
        "is_archived": "BOOLEAN NOT NULL DEFAULT FALSE",
        "must_change_password": "BOOLEAN NOT NULL DEFAULT FALSE",
    },
    "aarti_times": {"capacity": "INTEGER NOT NULL DEFAULT 1"},
}

# Partial unique index and lookup index introduced by the aarti revision.
_AARTI_INDEXES = ("uq_aarti_active_devotee", "ix_aarti_time_date")


def repair_legacy_schema(bind: Connection) -> list[str]:
    """Add missing tables/columns/indexes. Never drops or rewrites data."""
    inspector = inspect(bind)
    tables = set(inspector.get_table_names())
    changes: list[str] = []

    for table, columns in MISSING_COLUMNS.items():
        if table not in tables:
            continue
        existing = {column["name"] for column in inspector.get_columns(table)}
        for name, ddl in columns.items():
            if name in existing:
                continue
            bind.execute(sa.text(f'ALTER TABLE "{table}" ADD COLUMN "{name}" {ddl}'))
            changes.append(f"{table}.{name}")

    if "aarti_day_configs" not in tables:
        AartiDayConfig.__table__.create(bind, checkfirst=True)
        changes.append("aarti_day_configs")

    if "aarti_registrations" in tables:
        found = {index["name"] for index in inspector.get_indexes("aarti_registrations")}
        known = {index.name: index for index in AartiRegistration.__table__.indexes}
        for name in _AARTI_INDEXES:
            index = known.get(name)
            if index is None or name in found:
                continue
            index.create(bind, checkfirst=True)
            changes.append(f"index {name}")

    if changes:
        logger.warning("Repaired legacy schema (additive): %s", ", ".join(changes))
    return changes


def missing_required_columns(bind: Connection) -> Sequence[str]:
    """Return ``table.column`` entries that are still absent after repair."""
    inspector = inspect(bind)
    tables = set(inspector.get_table_names())
    missing: list[str] = []
    for table, columns in MISSING_COLUMNS.items():
        if table not in tables:
            missing.append(table)
            continue
        existing = {column["name"] for column in inspector.get_columns(table)}
        missing.extend(f"{table}.{name}" for name in columns if name not in existing)
    return missing
