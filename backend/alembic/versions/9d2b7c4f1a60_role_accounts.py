"""three-role accounts: management role rename, staff archiving, forced password change

Revision ID: 9d2b7c4f1a60
Revises: 5431e0122515
"""

from __future__ import annotations

import sqlalchemy as sa
from alembic import op

revision = "9d2b7c4f1a60"
down_revision = "5431e0122515"
branch_labels = None
depends_on = None


def _columns(bind, table: str) -> set[str]:
    return {column["name"] for column in sa.inspect(bind).get_columns(table)}


def upgrade() -> None:
    # Guarded so a database created by create_all (which already has these
    # columns) can be adopted and upgraded without a duplicate-column error.
    bind = op.get_bind()
    existing = _columns(bind, "management_users")
    if "is_archived" not in existing:
        op.add_column(
            "management_users",
            sa.Column("is_archived", sa.Boolean(), nullable=False, server_default=sa.false()),
        )
    if "must_change_password" not in existing:
        op.add_column(
            "management_users",
            sa.Column("must_change_password", sa.Boolean(), nullable=False, server_default=sa.false()),
        )
    # Exactly two login roles remain: admin and management.
    op.execute("UPDATE management_users SET role = 'management' WHERE role = 'manager'")


def downgrade() -> None:
    op.execute("UPDATE management_users SET role = 'manager' WHERE role = 'management'")
    existing = _columns(op.get_bind(), "management_users")
    if "must_change_password" in existing:
        op.drop_column("management_users", "must_change_password")
    if "is_archived" in existing:
        op.drop_column("management_users", "is_archived")
