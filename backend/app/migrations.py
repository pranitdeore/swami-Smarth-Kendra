"""Apply Alembic migrations before the API touches the database.

Render's dashboard start command may be plain ``uvicorn`` (not the Blueprint's
``alembic upgrade head && ...``), so the application itself brings the schema
up to date during startup. Two failure modes are handled without any
destructive action:

* a fresh database — the full revision chain is applied;
* a database that already has tables but no ``alembic_version`` (created by
  ``create_all`` or an older checkout) — it is adopted at the baseline
  revision, then the remaining, idempotent revisions are applied;
* a database stamped as current but still missing a column — the additive
  repair pass adds only the absent column/table/index.
"""

from __future__ import annotations

import logging

from alembic import command
from alembic.config import Config
from sqlalchemy import inspect

from .config import BASE_DIR, settings
from .db import Base, engine
from .schema_repair import missing_required_columns, repair_legacy_schema

logger = logging.getLogger("swami_seva.migrations")

BASELINE_REVISION = "5431e0122515"


def _alembic_config() -> Config:
    # No config file: env.py must use the application settings for the URL and
    # must not reconfigure the application's logging.
    config = Config()
    config.set_main_option("script_location", str(BASE_DIR / "alembic"))
    config.set_main_option("sqlalchemy.url", settings.database_url)
    return config


def _adopt_unversioned_database() -> bool:
    """Stamp a pre-Alembic database at the baseline, keeping all its data."""
    tables = set(inspect(engine).get_table_names())
    if "management_users" not in tables or "alembic_version" in tables:
        return False
    logger.warning(
        "Database has tables but no alembic_version; adopting it at baseline %s "
        "before applying the remaining migrations. No data is removed.",
        BASELINE_REVISION,
    )
    # Additive only: creates tables that do not exist yet, never alters them.
    Base.metadata.create_all(bind=engine)
    command.stamp(_alembic_config(), BASELINE_REVISION)
    return True


def ensure_schema() -> None:
    """Bring the configured database to the latest revision (idempotent)."""
    if not settings.run_startup_migrations:
        logger.info("RUN_MIGRATIONS_ON_STARTUP is disabled; schema left unchanged.")
        return

    adopted = _adopt_unversioned_database()
    command.upgrade(_alembic_config(), "head")

    with engine.begin() as connection:
        repair_legacy_schema(connection)

    with engine.connect() as connection:
        missing = missing_required_columns(connection)
    if missing:
        raise RuntimeError(
            "Database schema is incomplete after migrations: " + ", ".join(sorted(missing))
        )

    logger.info(
        "Database schema ready (env=%s, adopted_legacy=%s, head=%s)",
        settings.env,
        adopted,
        "yes",
    )
