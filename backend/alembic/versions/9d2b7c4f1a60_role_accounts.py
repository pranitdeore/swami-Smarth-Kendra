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


def upgrade() -> None:
    op.add_column(
        "management_users",
        sa.Column("is_archived", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    op.add_column(
        "management_users",
        sa.Column("must_change_password", sa.Boolean(), nullable=False, server_default=sa.false()),
    )
    # Exactly two login roles remain: admin and management.
    op.execute("UPDATE management_users SET role = 'management' WHERE role = 'manager'")


def downgrade() -> None:
    op.execute("UPDATE management_users SET role = 'manager' WHERE role = 'management'")
    op.drop_column("management_users", "must_change_password")
    op.drop_column("management_users", "is_archived")
