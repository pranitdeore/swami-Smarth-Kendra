"""Management authentication and user administration."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..config import settings
from ..db import get_db
from ..deps import SESSION_COOKIE, audit, current_user, require_admin
from ..models import ManagementSession, ManagementUser
from ..realtime import hub
from ..schemas import (
    LoginRequest,
    LoginResponse,
    ManagementUserCreate,
    ManagementUserOut,
    PasswordChange,
)
from ..security import hash_password, new_session_token, token_digest, verify_password

router = APIRouter(prefix="/api/v1/management", tags=["management"])


@router.post("/login", response_model=LoginResponse)
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    user = db.scalar(
        select(ManagementUser).where(func.lower(ManagementUser.username) == payload.username.strip().lower())
    )
    if user is None or not user.is_active or not verify_password(payload.password, user.password_hash):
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
    token = None
    header = request.headers.get("authorization", "")
    if header.lower().startswith("bearer "):
        token = header[7:].strip()
    token = token or request.cookies.get(SESSION_COOKIE)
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
def me(user: ManagementUser = Depends(current_user)):
    return user


@router.post("/change-password")
def change_password(payload: PasswordChange, db: Session = Depends(get_db), user: ManagementUser = Depends(current_user)):
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=400, detail="invalid_current_password")
    user.password_hash = hash_password(payload.new_password)
    for session in user.sessions:
        if session.revoked_at is None:
            session.revoked_at = datetime.now(timezone.utc)
    audit(db, user, "password_changed", "management_user", user.id)
    db.commit()
    return {"ok": True}


@router.get("/users", response_model=list[ManagementUserOut])
def list_users(db: Session = Depends(get_db), _: ManagementUser = Depends(require_admin)):
    return list(db.scalars(select(ManagementUser).order_by(ManagementUser.id)))


@router.post("/users", response_model=ManagementUserOut, status_code=201)
def create_user(
    payload: ManagementUserCreate,
    db: Session = Depends(get_db),
    admin: ManagementUser = Depends(require_admin),
):
    exists = db.scalar(
        select(ManagementUser).where(func.lower(ManagementUser.username) == payload.username.lower())
    )
    if exists:
        raise HTTPException(status_code=409, detail="username_taken")
    user = ManagementUser(
        username=payload.username.lower(),
        full_name=payload.full_name,
        password_hash=hash_password(payload.password),
        role=payload.role,
    )
    db.add(user)
    db.flush()
    audit(db, admin, "management_user_created", "management_user", user.id, {"username": user.username})
    db.commit()
    db.refresh(user)
    hub.publish("management.user.changed", {"id": user.id})
    return user


@router.patch("/users/{user_id}", response_model=ManagementUserOut)
def update_user(
    user_id: int,
    payload: dict,
    db: Session = Depends(get_db),
    admin: ManagementUser = Depends(require_admin),
):
    user = db.get(ManagementUser, user_id)
    if user is None:
        raise HTTPException(status_code=404, detail="user_not_found")
    if "is_active" in payload:
        if user.id == admin.id and not payload["is_active"]:
            raise HTTPException(status_code=400, detail="cannot_deactivate_self")
        user.is_active = bool(payload["is_active"])
    if payload.get("full_name"):
        user.full_name = str(payload["full_name"])[:160]
    if payload.get("role") in {"admin", "manager"}:
        user.role = payload["role"]
    if payload.get("password"):
        user.password_hash = hash_password(str(payload["password"]))
    audit(db, admin, "management_user_updated", "management_user", user.id, {"fields": list(payload)})
    db.commit()
    db.refresh(user)
    return user
