"""aarti calendar: slot capacity, day overrides, devotee-scoped uniqueness

Revision ID: b7f3c2a91d04
Revises: 9d2b7c4f1a60
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "b7f3c2a91d04"
down_revision = "9d2b7c4f1a60"
branch_labels = None
depends_on = None


def _columns(bind, table: str) -> set[str]:
    return {column["name"] for column in sa.inspect(bind).get_columns(table)}


def _tables(bind) -> set[str]:
    return set(sa.inspect(bind).get_table_names())


def _indexes(bind, table: str) -> set[str]:
    return {index["name"] for index in sa.inspect(bind).get_indexes(table)}


def upgrade() -> None:
    bind = op.get_bind()
    # Guarded so a database created by create_all (which already has the newer
    # schema) can be adopted and upgraded without duplicate-object errors.
    if "capacity" not in _columns(bind, "aarti_times"):
        op.add_column(
            "aarti_times",
            sa.Column("capacity", sa.Integer(), nullable=False, server_default="1"),
        )
    if "aarti_day_configs" not in _tables(bind):
        _create_aarti_day_configs()

    # A slot may hold several families; the devotee is the unique part.
    if "uq_aarti_active_registration" in _indexes(bind, "aarti_registrations"):
        op.drop_index(
            "uq_aarti_active_registration",
            table_name="aarti_registrations",
            sqlite_where=sa.text("status = 'registered'"),
            postgresql_where=sa.text("status = 'registered'"),
        )
    if "uq_aarti_active_devotee" not in _indexes(bind, "aarti_registrations"):
        op.create_index(
            "uq_aarti_active_devotee",
            "aarti_registrations",
            ["aarti_time_id", "slot_date", "devotee_id"],
            unique=True,
            sqlite_where=sa.text("status = 'registered'"),
            postgresql_where=sa.text("status = 'registered'"),
        )
    if "ix_aarti_time_date" not in _indexes(bind, "aarti_registrations"):
        op.create_index("ix_aarti_time_date", "aarti_registrations", ["aarti_time_id", "slot_date"])


def _create_aarti_day_configs() -> None:
    op.create_table(
        "aarti_day_configs",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("event_id", sa.Integer(), nullable=False),
        sa.Column("day", sa.Date(), nullable=False),
        sa.Column("is_open", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("note", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(["event_id"], ["events.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("event_id", "day", name="uq_aarti_day"),
    )
    op.create_index("ix_aarti_day_configs_event_id", "aarti_day_configs", ["event_id"])
    op.create_index("ix_aarti_day_configs_day", "aarti_day_configs", ["day"])


def downgrade() -> None:
    op.drop_index("ix_aarti_time_date", table_name="aarti_registrations")
    op.drop_index(
        "uq_aarti_active_devotee",
        table_name="aarti_registrations",
        sqlite_where=sa.text("status = 'registered'"),
        postgresql_where=sa.text("status = 'registered'"),
    )
    op.create_index(
        "uq_aarti_active_registration",
        "aarti_registrations",
        ["aarti_time_id", "slot_date"],
        unique=True,
        sqlite_where=sa.text("status = 'registered'"),
        postgresql_where=sa.text("status = 'registered'"),
    )
    op.drop_index("ix_aarti_day_configs_day", table_name="aarti_day_configs")
    op.drop_index("ix_aarti_day_configs_event_id", table_name="aarti_day_configs")
    op.drop_table("aarti_day_configs")
    op.drop_column("aarti_times", "capacity")
