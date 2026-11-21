"""Management dashboard, audit trail, notifications and settings."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..db import get_db
from ..deps import audit, current_user, require_admin
from ..models import AppSetting, AuditLog, ManagementUser, Notification
from ..schemas import AuditLogOut, DashboardOut, NotificationOut
from ..serializers import event_detail
from ..services import dashboard_summary

router = APIRouter(prefix="/api/v1/management", tags=["management-dashboard"])


@router.get("/dashboard", response_model=DashboardOut)
def dashboard(db: Session = Depends(get_db), _: ManagementUser = Depends(current_user)):
    data = dashboard_summary(db)
    data["upcoming_events"] = [event_detail(db, e) for e in data["upcoming_events"]]
    return data


@router.get("/audit")
def list_audit(
    action: str | None = None,
    entity_type: str | None = None,
    q: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(require_admin),
):
    stmt = select(AuditLog)
    if action:
        stmt = stmt.where(AuditLog.action == action)
    if entity_type:
        stmt = stmt.where(AuditLog.entity_type == entity_type)
    if q:
        term = f"%{q.strip()}%"
        stmt = stmt.where(
            AuditLog.actor_name.ilike(term)
            | AuditLog.action.ilike(term)
            | AuditLog.details.ilike(term)
        )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = list(
        db.scalars(
            stmt.order_by(AuditLog.created_at.desc()).offset((page - 1) * page_size).limit(page_size)
        )
    )
    return {
        "items": [AuditLogOut.model_validate(row) for row in rows],
        "total": total,
        "page": page,
        "page_size": page_size,
    }


@router.get("/notifications", response_model=list[NotificationOut])
def notifications(
    limit: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
    _: ManagementUser = Depends(current_user),
):
    return list(db.scalars(select(Notification).order_by(Notification.created_at.desc()).limit(limit)))


@router.post("/notifications/read")
def mark_notifications_read(
    db: Session = Depends(get_db), user: ManagementUser = Depends(current_user)
):
    for row in db.scalars(select(Notification).where(Notification.is_read.is_(False))):
        row.is_read = True
    db.commit()
    return {"ok": True}


@router.get("/settings")
def get_settings(db: Session = Depends(get_db), _: ManagementUser = Depends(current_user)):
    rows = {row.key: row.value for row in db.scalars(select(AppSetting))}
    defaults = {
        "center_name_mr": "श्री स्वामी समर्थ सेवा केंद्र, मनमाड",
        "center_name_en": "Shri Swami Samarth Seva Kendra, Manmad",
        "contact_phone": "",
        "contact_address": "मनमाड, जि. नाशिक, महाराष्ट्र",
    }
    defaults.update({k: v for k, v in rows.items() if v is not None})
    return defaults


@router.put("/settings")
def update_settings(
    payload: dict,
    db: Session = Depends(get_db),
    user: ManagementUser = Depends(require_admin),
):
    allowed = {"center_name_mr", "center_name_en", "contact_phone", "contact_address"}
    for key, value in payload.items():
        if key not in allowed:
            continue
        row = db.get(AppSetting, key)
        if row is None:
            row = AppSetting(key=key, value=str(value))
            db.add(row)
        else:
            row.value = str(value)
    audit(db, user, "settings_updated", "app_setting", None, {"keys": [k for k in payload if k in allowed]})
    db.commit()
    return get_settings(db, user)
