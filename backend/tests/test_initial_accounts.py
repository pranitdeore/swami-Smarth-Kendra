"""The two initial accounts are created once and never reset on restart.

admin.sshree / shree.swami  -> ADMIN
staff.swami  / shree.swami  -> MANAGEMENT
"""

from __future__ import annotations

from fastapi.testclient import TestClient
from sqlalchemy import func, select

from app.db import SessionLocal
from app.models import AppSetting, ManagementUser
from app.seed import INITIAL_ACCOUNTS_MARKER, ensure_initial_accounts

from .conftest import ADMIN_PASSWORD

INITIAL_PASSWORDS = {"admin.sshree": "TestAdmin@123", "staff.swami": "shree.swami"}


def test_both_initial_accounts_exist_with_expected_roles(client: TestClient, auth: dict):
    users = client.get("/api/v1/management/users?include_archived=true", headers=auth).json()
    by_name = {user["username"]: user for user in users}
    assert "admin.sshree" in by_name
    assert by_name["admin.sshree"]["role"] == "admin"
    assert "staff.swami" in by_name
    assert by_name["staff.swami"]["role"] == "management"
    # No other role ever appears.
    assert {user["role"] for user in users} == {"admin", "management"}


def test_initial_staff_login_forces_password_change(client: TestClient):
    login = client.post(
        "/api/v1/management/login",
        json={"username": "staff.swami", "password": INITIAL_PASSWORDS["staff.swami"]},
    )
    assert login.status_code == 200, login.text
    body = login.json()
    assert body["user"]["role"] == "management"
    assert body["user"]["must_change_password"] is True
    headers = {"Authorization": f"Bearer {body['token']}"}
    blocked = client.get("/api/v1/management/dashboard", headers=headers)
    assert blocked.status_code == 403
    assert blocked.json()["detail"] == "password_change_required"
    # Do not leak the session cookie into later tests.
    client.cookies.clear()


def test_initial_setup_is_idempotent_and_preserves_credentials(client: TestClient):
    with SessionLocal() as db:
        before = db.scalar(select(func.count()).select_from(ManagementUser))
        ensure_initial_accounts(db)
        ensure_initial_accounts(db)
        after = db.scalar(select(func.count()).select_from(ManagementUser))
        marker = db.get(AppSetting, INITIAL_ACCOUNTS_MARKER)
        assert marker is not None and marker.value == "true"
        staff = db.scalar(
            select(ManagementUser).where(ManagementUser.username == "staff.swami")
        )
        assert staff is not None and staff.must_change_password is True
    assert after == before

    # The admin password changed at first login stays valid; nothing was reset.
    relogin = client.post(
        "/api/v1/management/login",
        json={"username": "admin.sshree", "password": ADMIN_PASSWORD},
    )
    assert relogin.status_code == 200
    assert relogin.json()["user"]["must_change_password"] is False

    # The staff account still accepts its untouched initial credential.
    staff_login = client.post(
        "/api/v1/management/login",
        json={"username": "staff.swami", "password": INITIAL_PASSWORDS["staff.swami"]},
    )
    assert staff_login.status_code == 200
    assert staff_login.json()["user"]["must_change_password"] is True
    client.cookies.clear()


def test_no_plaintext_passwords_are_stored_or_returned(client: TestClient, auth: dict):
    users = client.get("/api/v1/management/users?include_archived=true", headers=auth).json()
    assert all("password" not in user and "password_hash" not in user for user in users)
    with SessionLocal() as db:
        for user in db.scalars(select(ManagementUser)):
            assert user.password_hash.startswith("scrypt$")
            assert INITIAL_PASSWORDS.get(user.username, "\0") not in user.password_hash
