"""Role boundaries: exactly ADMIN, MANAGEMENT and public DEVOTEE.

Admins own the system and create staff accounts. Management staff run the seva
work but cannot reach account/security controls. Devotees never log in.
"""

from __future__ import annotations

from fastapi.testclient import TestClient

from .conftest import create_active_event, create_slots, new_devotee

STAFF_PASSWORD = "StaffPass@2026"


def create_staff(client: TestClient, headers: dict, name: str = "सेवा कर्मचारी") -> dict:
    response = client.post("/api/v1/management/users", json={"full_name": name}, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def staff_session(client: TestClient, headers: dict) -> tuple[dict, dict]:
    """Create a staff account, complete the forced change, return user + headers."""
    created = create_staff(client, headers)
    temp = created["temporary_password"]
    login = client.post(
        "/api/v1/management/login",
        json={"username": created["user"]["username"], "password": temp},
    )
    assert login.status_code == 200, login.text
    session = {"Authorization": f"Bearer {login.json()['token']}"}
    changed = client.post(
        "/api/v1/management/change-password",
        json={"current_password": temp, "new_password": STAFF_PASSWORD},
        headers=session,
    )
    assert changed.status_code == 200, changed.text
    return created["user"], session


def test_only_admin_and_management_roles_exist(client: TestClient, auth: dict):
    users = client.get("/api/v1/management/users", headers=auth).json()
    roles = {user["role"] for user in users}
    assert roles <= {"admin", "management"}
    assert "admin" in roles


def test_admin_creates_staff_with_generated_credentials(client: TestClient, auth: dict):
    created = create_staff(client, auth, "श्रीकांत देशमुख")
    user = created["user"]
    assert user["role"] == "management"
    assert user["must_change_password"] is True
    assert user["is_active"] is True
    assert created["temporary_password"].startswith("Seva-")
    assert len(created["temporary_password"]) >= 12
    # Only hashes are stored: no password field is ever returned.
    assert "password" not in user and "password_hash" not in user
    listed = client.get("/api/v1/management/users", headers=auth).json()
    assert any(item["id"] == user["id"] for item in listed)


def test_staff_first_login_must_change_password(client: TestClient, auth: dict):
    created = create_staff(client, auth)
    temp = created["temporary_password"]
    login = client.post(
        "/api/v1/management/login",
        json={"username": created["user"]["username"], "password": temp},
    )
    assert login.status_code == 200
    assert login.json()["user"]["must_change_password"] is True
    token = login.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}

    blocked = client.get("/api/v1/management/dashboard", headers=headers)
    assert blocked.status_code == 403
    assert blocked.json()["detail"] == "password_change_required"

    # Weak / unchanged passwords are refused.
    assert (
        client.post(
            "/api/v1/management/change-password",
            json={"current_password": temp, "new_password": temp},
            headers=headers,
        ).status_code
        == 400
    )

    changed = client.post(
        "/api/v1/management/change-password",
        json={"current_password": temp, "new_password": STAFF_PASSWORD},
        headers=headers,
    )
    assert changed.status_code == 200
    assert changed.json()["user"]["must_change_password"] is False
    assert client.get("/api/v1/management/dashboard", headers=headers).status_code == 200
    # The session that performed the change keeps working.
    assert client.get("/api/v1/management/me", headers=headers).status_code == 200


def test_management_cannot_access_admin_controls(client: TestClient, auth: dict):
    admin_me = client.get("/api/v1/management/me", headers=auth).json()
    _, staff_headers = staff_session(client, auth)

    assert client.get("/api/v1/management/users", headers=staff_headers).status_code == 403
    assert (
        client.post(
            "/api/v1/management/users", json={"full_name": "बनावट खाते"}, headers=staff_headers
        ).status_code
        == 403
    )
    assert client.get("/api/v1/management/audit", headers=staff_headers).status_code == 403
    assert (
        client.put(
            "/api/v1/management/settings", json={"center_name_mr": "x"}, headers=staff_headers
        ).status_code
        == 403
    )
    assert (
        client.delete(
            f"/api/v1/management/users/{admin_me['id']}", headers=staff_headers
        ).status_code
        == 403
    )
    assert (
        client.post(
            f"/api/v1/management/users/{admin_me['id']}/reset-password", headers=staff_headers
        ).status_code
        == 403
    )

    # But the allowed management work is open to them.
    assert client.get("/api/v1/management/dashboard", headers=staff_headers).status_code == 200
    assert client.get("/api/v1/management/devotees", headers=staff_headers).status_code == 200
    assert (
        client.get("/api/v1/reports/pahare?format=csv", headers=staff_headers).status_code
        == 200
    )


def test_admin_resets_staff_password(client: TestClient, auth: dict):
    created = create_staff(client, auth)
    temp = created["temporary_password"]
    user_id = created["user"]["id"]
    login = client.post(
        "/api/v1/management/login",
        json={"username": created["user"]["username"], "password": temp},
    )
    assert login.status_code == 200
    old_session = {"Authorization": f"Bearer {login.json()['token']}"}

    reset = client.post(f"/api/v1/management/users/{user_id}/reset-password", headers=auth)
    assert reset.status_code == 200
    new_temp = reset.json()["temporary_password"]
    assert new_temp != temp
    assert reset.json()["user"]["must_change_password"] is True

    # The reset revokes existing sessions and the old password no longer works.
    assert client.get("/api/v1/management/dashboard", headers=old_session).status_code == 401
    assert (
        client.post(
            "/api/v1/management/login",
            json={"username": created["user"]["username"], "password": temp},
        ).status_code
        == 401
    )
    relogin = client.post(
        "/api/v1/management/login",
        json={"username": created["user"]["username"], "password": new_temp},
    )
    assert relogin.status_code == 200
    assert relogin.json()["user"]["must_change_password"] is True


def test_staff_can_be_deactivated_and_archived(client: TestClient, auth: dict):
    created = create_staff(client, auth)
    user_id = created["user"]["id"]
    temp = created["temporary_password"]

    deactivated = client.patch(
        f"/api/v1/management/users/{user_id}", json={"is_active": False}, headers=auth
    )
    assert deactivated.status_code == 200
    assert deactivated.json()["is_active"] is False
    assert (
        client.post(
            "/api/v1/management/login",
            json={"username": created["user"]["username"], "password": temp},
        ).status_code
        == 401
    )

    reactivated = client.patch(
        f"/api/v1/management/users/{user_id}", json={"is_active": True}, headers=auth
    )
    assert reactivated.status_code == 200

    archived = client.delete(f"/api/v1/management/users/{user_id}", headers=auth)
    assert archived.status_code == 200
    active_list = client.get("/api/v1/management/users", headers=auth).json()
    assert all(item["id"] != user_id for item in active_list)
    all_list = client.get(
        "/api/v1/management/users?include_archived=true", headers=auth
    ).json()
    assert any(item["id"] == user_id and item["is_archived"] for item in all_list)
    assert (
        client.post(
            "/api/v1/management/login",
            json={"username": created["user"]["username"], "password": temp},
        ).status_code
        == 401
    )


def test_admin_account_is_protected(client: TestClient, auth: dict):
    admin_me = client.get("/api/v1/management/me", headers=auth).json()
    assert admin_me["role"] == "admin"
    assert client.delete(f"/api/v1/management/users/{admin_me['id']}", headers=auth).status_code == 400
    assert (
        client.patch(
            f"/api/v1/management/users/{admin_me['id']}",
            json={"is_active": False},
            headers=auth,
        ).status_code
        == 400
    )
    # Staff creation cannot mint another admin: the role is fixed to management.
    created = client.post(
        "/api/v1/management/users",
        json={"full_name": "चुकीचा प्रशासक", "role": "admin"},
        headers=auth,
    )
    assert created.status_code == 201
    assert created.json()["user"]["role"] == "management"


def test_public_devotee_registration_needs_no_login(client: TestClient, auth: dict):
    event = create_active_event(client, auth, name_mr="लॉगिनशिवाय उत्सव", name_en="No Login Festival")
    create_slots(client, auth, event, capacity=1)
    slots = client.get(
        f"/api/v1/public/pahare/slots?event_id={event['id']}&date={event['start_date']}"
    ).json()["slots"]
    slot = next(item for item in slots if item["available"] > 0)

    response = client.post(
        "/api/v1/public/pahare/bookings",
        json={
            "event_id": event["id"],
            "slot_id": slot["id"],
            "gender": "male",
            "devotee": new_devotee("9822077788", "लॉगिन नसलेला भक्त"),
            "family_members": 1,
        },
    )
    assert response.status_code in {200, 201}, response.text
    assert response.json()["reference"].startswith("PSM-")
