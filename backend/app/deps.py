"""FastAPI dependencies: authentication, roles, audit helper, pagination."""

from __future__ import annotations

from datetime import datetime, timezone

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .db import get_db
from .models import AuditLog, ManagementSession, ManagementUser
from .security import token_digest

SESSION_COOKIE = "ssm_session"


def _extract_token(request: Request) -> str | None:
    header = request.headers.get("authorization", "")
    if header.lower().startswith("bearer "):
        token = header[7:].strip()
        if token:
            return token
    return request.cookies.get(SESSION_COOKIE)


def _session_user(db: Session, token: str) -> ManagementUser | None:
    digest = token_digest(token)
    session = db.scalar(select(ManagementSession).where(ManagementSession.token_hash == digest))
    if session is None or session.revoked_at is not None:
        return None
    expires = session.expires_at
    if expires.tzinfo is None:
        expires = expires.replace(tzinfo=timezone.utc)
    if expires <= datetime.now(timezone.utc):
        return None
    user = db.get(ManagementUser, session.user_id)
    if user is None or not user.is_active:
        return None
    return user


def _authenticated(request: Request, db: Session) -> ManagementUser:
    token = _extract_token(request)
    if not token:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="not_authenticated")
    user = _session_user(db, token)
    if user is None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="session_expired")
    return user


def current_user(request: Request, db: Session = Depends(get_db)) -> ManagementUser:
    """Authenticated user with a completed first-login password change."""
    user = _authenticated(request, db)
    if user.must_change_password:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="password_change_required"
        )
    return user


def current_user_pending(request: Request, db: Session = Depends(get_db)) -> ManagementUser:
    """Authenticated user, even if the first-login password change is pending.

    Used only by /me and /change-password so the client can complete the forced
    change; every other management endpoint requires ``current_user``.
    """
    return _authenticated(request, db)


def optional_user(request: Request, db: Session = Depends(get_db)) -> ManagementUser | None:
    token = _extract_token(request)
    if not token:
        return None
    return _session_user(db, token)


def require_admin(user: ManagementUser = Depends(current_user)) -> ManagementUser:
    if user.role != "admin":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="admin_required")
    return user


def audit(
    db: Session,
    actor: ManagementUser | None,
    action: str,
    entity_type: str,
    entity_id: int | str | None = None,
    details: dict | None = None,
    actor_name: str | None = None,
) -> AuditLog:
    import json

    entry = AuditLog(
        actor_id=actor.id if actor else None,
        actor_name=actor.full_name if actor else (actor_name or "Public"),
        action=action,
        entity_type=entity_type,
        entity_id=str(entity_id) if entity_id is not None else None,
        details=json.dumps(details, ensure_ascii=False) if details else None,
    )
    db.add(entry)
    return entry
