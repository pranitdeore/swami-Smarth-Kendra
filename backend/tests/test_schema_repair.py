"""Regression tests for the additive schema repair used on legacy databases."""

from __future__ import annotations

import sqlalchemy as sa
from sqlalchemy import create_engine, text

from app.schema_repair import missing_required_columns, repair_legacy_schema


def _legacy_engine(tmp_path):
    """A database whose tables predate the role and Aarti migrations."""
    engine = create_engine(f"sqlite:///{(tmp_path / 'legacy.db').as_posix()}")
    with engine.begin() as con:
        con.execute(
            text(
                "CREATE TABLE management_users ("
                "id INTEGER PRIMARY KEY, username VARCHAR(64) NOT NULL, "
                "is_active BOOLEAN NOT NULL)"
            )
        )
        con.execute(text("CREATE TABLE events (id INTEGER PRIMARY KEY)"))
        con.execute(text("CREATE TABLE aarti_times (id INTEGER PRIMARY KEY)"))
        con.execute(
            text(
                "CREATE TABLE aarti_registrations ("
                "id INTEGER PRIMARY KEY, aarti_time_id INTEGER NOT NULL, "
                "slot_date DATE NOT NULL, devotee_id INTEGER NOT NULL, "
                "status VARCHAR(20) NOT NULL)"
            )
        )
        con.execute(
            text("INSERT INTO management_users (username, is_active) VALUES ('kept.user', 1)")
        )
    return engine


def test_repair_adds_missing_schema_and_keeps_rows(tmp_path):
    engine = _legacy_engine(tmp_path)

    with engine.begin() as con:
        changes = repair_legacy_schema(con)

    with engine.connect() as con:
        users = {column["name"] for column in sa.inspect(con).get_columns("management_users")}
        aarti = {column["name"] for column in sa.inspect(con).get_columns("aarti_times")}
        tables = set(sa.inspect(con).get_table_names())
        assert {"is_archived", "must_change_password"} <= users
        assert "capacity" in aarti
        assert "aarti_day_configs" in tables
        # Existing rows are preserved untouched.
        assert con.execute(text("SELECT username FROM management_users")).scalar() == "kept.user"
        assert list(missing_required_columns(con)) == []
    assert changes


def test_repair_is_idempotent(tmp_path):
    engine = _legacy_engine(tmp_path)

    with engine.begin() as con:
        repair_legacy_schema(con)
    with engine.begin() as con:
        assert repair_legacy_schema(con) == []
