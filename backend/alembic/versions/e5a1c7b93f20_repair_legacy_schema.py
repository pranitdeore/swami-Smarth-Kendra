"""repair legacy schema: columns added by the role and aarti revisions

Revision ID: e5a1c7b93f20
Revises: b7f3c2a91d04

Databases created before Alembic was adopted (for example by
``Base.metadata.create_all``) can miss columns such as
``management_users.is_archived``. This revision adds them only when absent, so
it succeeds on an up-to-date database, on a database that was adopted at the
baseline revision, and on a database that was partially migrated. It never
drops columns or deletes rows.
"""

from __future__ import annotations

from alembic import op

from app.schema_repair import repair_legacy_schema

revision = "e5a1c7b93f20"
down_revision = "b7f3c2a91d04"
branch_labels = None
depends_on = None


def upgrade() -> None:
    repair_legacy_schema(op.get_bind())


def downgrade() -> None:
    # Additive repair only. Reversing it would drop columns that hold live
    # account state, so this revision is intentionally not rolled back.
    pass
