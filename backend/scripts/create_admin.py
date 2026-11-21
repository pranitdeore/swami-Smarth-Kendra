"""Create or update a management user.

Usage (run from the backend directory, with DATABASE_URL pointing at the target
database — local SQLite by default):

    python scripts/create_admin.py --username seva --password "…" --role management
    python scripts/create_admin.py --username admin --password "…" --reset

Nothing is printed except the username and role; the password is never echoed.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from sqlalchemy import select  # noqa: E402

from app.db import SessionLocal  # noqa: E402
from app.models import ManagementUser  # noqa: E402
from app.security import hash_password  # noqa: E402


def main() -> int:
    parser = argparse.ArgumentParser(description="Create or update a management user")
    parser.add_argument("--username", required=True)
    parser.add_argument("--password", required=True, help="minimum 8 characters")
    parser.add_argument("--name", default=None, help="display name (Marathi/English)")
    parser.add_argument("--role", choices=["admin", "management"], default="admin")
    parser.add_argument("--reset", action="store_true", help="reset password of an existing user")
    args = parser.parse_args()

    username = args.username.strip().lower()
    try:
        password_hash = hash_password(args.password)
    except ValueError as exc:
        print(f"error: {exc}", file=sys.stderr)
        return 2

    with SessionLocal() as db:
        user = db.scalar(select(ManagementUser).where(ManagementUser.username == username))
        if user and not args.reset:
            print(
                f"error: user '{username}' already exists; pass --reset to change its password",
                file=sys.stderr,
            )
            return 1
        if user:
            user.password_hash = password_hash
            user.role = args.role
            user.is_active = True
            if args.name:
                user.full_name = args.name
            action = "updated"
        else:
            db.add(
                ManagementUser(
                    username=username,
                    full_name=args.name or username,
                    password_hash=password_hash,
                    role=args.role,
                )
            )
            action = "created"
        db.commit()

    print(f"{action} management user '{username}' with role '{args.role}'")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
