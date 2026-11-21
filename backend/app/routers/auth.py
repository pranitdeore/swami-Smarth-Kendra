"""Management authentication and staff account administration.

Exactly two login roles exist in the application: ``admin`` and ``management``.
Devotees are public users and never authenticate. The admin owns the staff
accounts; management can never touch admin credentials or account controls.
"""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..deps import SESSION_COOKIE, audit, current_user_pending, require_admin
from ..models import ManagementSession, ManagementUser
from ..realtime import hub
from ..schemas import (
    LoginRequest,
    LoginResponse,
    ManagementUserOut,
    PasswordChange,
    StaffAccountCreated,
    StaffCreate,
    StaffUpdate,
)
from ..security import (
    generate_temporary_password,
    hash_password,
    new_session_token,
    token_digest,
    verify_password,
)

router = APIRouter(prefix="/api/v1/management", tags=["management"])

VALID_ROLES = {"admin", "management"}


def _current_token(request: Request) -> str | None:
    header = request.headers.get("authorization", "")
    if header.lower().startswith("bearer "):
        token = header[7:].strip()
        if token:
            return token
    return request.cookies.get(SESSION_COOKIE)


def _revoke_sessions(db: Session, user: ManagementUser, keep_token: str | None = None) -> None:
    keep_digest = token_digest(keep_token) if keep_token else None
    for session in user.sessions:
        if session.revoked_at is None and session.token_hash != keep_digest:
            session.revoked_at = datetime.now(timezone.utc)


def _staff_member(db: Session, user_id: int) -> ManagementUser:
    user = db.get(ManagementUser, user_id)
    if user is None or user.role not in VALID_ROLES:
        raise HTTPException(status_code=404, detail="user_not_found")
    return user


def _generate_staff_username(db: Session) -> str:
    number = 1
    while True:
        candidate = f"seva.{number:03d}"
        exists = db.scalar(
            select(ManagementUser).where(func.lower(ManagementUser.username) == candidate)
        )
        if exists is None:
            return candidate
        number += 1


@router.post("/login", response_model=LoginResponse)
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    user = db.scalar(
        select(ManagementUser).where(
            func.lower(ManagementUser.username) == payload.username.strip().lower()
        )
    )
    if (
        user is None
        or user.is_archived
        or not user.is_active
        or not verify_password(payload.password, user.password_hash)
    ):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="invalid_credentials")

    token = new_session_token()
    expires_at = datetime.now(timezone.utc) + timedelta(hours=settings.session_ttl_hours)
    db.add(
        ManagementSession(
            token_hash=token_digest(token),
            user_id=user.id,
            expires_at=expires_at,
            user_agent=(request.headers.get("user-agent") or "")[:250],
        )
    )
    user.last_login_at = datetime.now(timezone.utc)
    audit(db, user, "management_login", "management_user", user.id, {"username": user.username})
    db.commit()

    response.set_cookie(
        SESSION_COOKIE,
        token,
        httponly=True,
        samesite="lax",
        secure=settings.is_production,
        max_age=settings.session_ttl_hours * 3600,
        path="/",
    )
    return {"token": token, "user": ManagementUserOut.model_validate(user), "expires_at": expires_at}


@router.post("/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)):
    token = _current_token(request)
    if token:
        session = db.scalar(
            select(ManagementSession).where(ManagementSession.token_hash == token_digest(token))
        )
        if session is not None:
            session.revoked_at = datetime.now(timezone.utc)
            db.commit()
    response.delete_cookie(SESSION_COOKIE, path="/")
    return {"ok": True}


@router.get("/me", response_model=ManagementUserOut)
def me(user: ManagementUser = Depends(current_user_pending)):
    return user


@router.post("/change-password")
def change_password(
    payload: PasswordChange,
    request: Request,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(current_user_pending),
):
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="invalid_current_password")
    if payload.new_password == payload.current_password:
        raise HTTPException(status_code=400, detail="password_unchanged")
    user.password_hash = hash_password(payload.new_password)
    user.must_change_password = False
    # Other sessions become invalid; the session that changed the password stays.
    _revoke_sessions(db, user, keep_token=_current_token(request))
    audit(db, user, "password_changed", "management_user", user.id)
    db.commit()
    return {"ok": True, "user": ManagementUserOut.model_validate(user)}


# ------------------------------------------------------------- staff accounts


@router.get("/users", response_model=list[ManagementUserOut])
def list_users(
    include_archived: bool = False,
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(require_admin),
):
    stmt = select(ManagementUser).order_by(ManagementUser.id)
    if not include_archived:
        stmt = stmt.where(ManagementUser.is_archived.is_(False))
    return list(db.scalars(stmt))


@router.post("/users", response_model=StaffAccountCreated, status_code=201)
def create_staff(
    payload: StaffCreate,
    db: Session = Depends(get_db),
    admin: ManagementUser = Depends(require_admin),
):
    username = (payload.username or _generate_staff_username(db)).strip().lower()
    exists = db.scalar(
        select(ManagementUser).where(func.lower(ManagementUser.username) == username)
    )
    if exists:
        raise HTTPException(status_code=409, detail="username_taken")
    temporary_password = payload.password or generate_temporary_password()
    user = ManagementUser(
        username=username,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(temporary_password),
        # Only the admin role is created by bootstrap; staff are always management.
        role="management",
        must_change_password=True,
    )
    db.add(user)
    db.flush()
    audit(
        db,
        admin,
        "management_user_created",
        "management_user",
        user.id,
        {"username": user.username, "role": user.role},
    )
    db.commit()
    db.refresh(user)
    hub.publish("management.user.changed", {"id": user.id})
    return {"user": ManagementUserOut.model_validate(user), "temporary_password": temporary_password}


@router.post("/users/{user_id}/reset-password", response_model=StaffAccountCreated)
def reset_staff_password(
    user_id: int,
    db: Session = Depends(get_db),
    admin: ManagementUser = Depends(require_admin),
):
    user = _staff_member(db, user_id)
    if user.role == "admin" and user.id != admin.id:
        raise HTTPException(status_code=403, detail="admin_protected")
    temporary_password = generate_temporary_password()
    user.password_hash = hash_password(temporary_password)
    user.must_change_password = True
    _revoke_sessions(db, user)
    audit(db, admin, "management_password_reset", "management_user", user.id, {"username": user.username})
    db.commit()
    db.refresh(user)
    return {"user": ManagementUserOut.model_validate(user), "temporary_password": temporary_password}


@router.patch("/users/{user_id}", response_model=ManagementUserOut)
def update_staff(
    user_id: int,
    payload: StaffUpdate,
    db: Session = Depends(get_db),
    admin: ManagementUser = Depends(require_admin),
):
    user = _staff_member(db, user_id)
    if user.role == "admin" and user.id != admin.id:
        raise HTTPException(status_code=403, detail="admin_protected")

    deactivating = payload.is_active is False or payload.is_archived is True
    if user.id == admin.id and deactivating:
        raise HTTPException(status_code=400, detail="cannot_modify_self")

    if payload.username:
        username = payload.username.strip().lower()
        clash = db.scalar(
            select(ManagementUser).where(
                func.lower(ManagementUser.username) == username, ManagementUser.id != user.id
            )
        )
        if clash:
            raise HTTPException(status_code=409, detail="username_taken")
        user.username = username
    if payload.full_name:
        user.full_name = payload.full_name.strip()
    if payload.is_active is not None:
        user.is_active = payload.is_active
        if not payload.is_active:
            _revoke_sessions(db, user)
    if payload.is_archived is not None:
        user.is_archived = payload.is_archived
        if payload.is_archived:
            user.is_active = False
            _revoke_sessions(db, user)

    audit(
        db,
        admin,
        "management_user_updated",
        "management_user",
        user.id,
        {"fields": [k for k, v in payload.model_dump(exclude_unset=True).items() if v is not None]},
    )
    db.commit()
    db.refresh(user)
    return user


@router.delete("/users/{user_id}")
def archive_staff(
    user_id: int,
    db: Session = Depends(get_db),
    admin: ManagementUser = Depends(require_admin),
):
    user = _staff_member(db, user_id)
    if user.id == admin.id:
        raise HTTPException(status_code=400, detail="cannot_modify_self")
    if user.role == "admin":
        raise HTTPException(status_code=403, detail="admin_protected")
    user.is_archived = True
    user.is_active = False
    _revoke_sessions(db, user)
    audit(db, admin, "management_user_archived", "management_user", user.id, {"username": user.username})
    db.commit()
    hub.publish("management.user.changed", {"id": user.id})
    return {"ok": True, "archived": user.username}
