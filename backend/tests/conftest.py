"""Pytest fixtures: isolated SQLite database and management session."""

from __future__ import annotations

import os
import pathlib

os.environ.setdefault("APP_ENV", "testing")
os.environ.setdefault("SEED_DEMO_DATA", "false")
os.environ.setdefault("BOOTSTRAP_ADMIN_PASSWORD", "TestAdmin@123")
os.environ.setdefault("BOOTSTRAP_ADMIN_USERNAME", "admin.sshree")
os.environ.setdefault("RATE_LIMIT_PER_MINUTE", "100000")
os.environ.setdefault("LOGIN_RATE_LIMIT_PER_MINUTE", "100000")

DB_FILE = pathlib.Path(__file__).resolve().parent / "test_app.db"
for suffix in ("", "-wal", "-shm"):
    path = pathlib.Path(str(DB_FILE) + suffix)
    if path.exists():
        path.unlink()
os.environ["DATABASE_URL"] = f"sqlite:///{DB_FILE.as_posix()}"

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402

ADMIN = {"username": "admin.sshree", "password": "TestAdmin@123"}
# The bootstrap credential is single-use: the admin must set a new password at
# first login, exactly as in production.
ADMIN_PASSWORD = "TestAdmin@456!"


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="session")
def admin_login(client: TestClient) -> dict:
    response = client.post("/api/v1/management/login", json=ADMIN)
    assert response.status_code == 200, response.text
    return response.json()


@pytest.fixture(scope="session")
def auth(client: TestClient, admin_login: dict) -> dict:
    """Admin session after completing the forced first-login password change."""
    token = admin_login["token"]
    headers = {"Authorization": f"Bearer {token}"}
    if admin_login["user"]["must_change_password"]:
        changed = client.post(
            "/api/v1/management/change-password",
            json={"current_password": ADMIN["password"], "new_password": ADMIN_PASSWORD},
            headers=headers,
        )
        assert changed.status_code == 200, changed.text
    return headers


def create_active_event(client: TestClient, headers: dict, name_mr: str = "चाचणी उत्सव", name_en: str = "Test Festival") -> dict:
    from datetime import date, timedelta

    today = date.today()
    payload = {
        "name_mr": name_mr,
        "name_en": name_en,
        "event_type": "festival",
        "start_date": (today + timedelta(days=1)).isoformat(),
        "end_date": (today + timedelta(days=2)).isoformat(),
        "description_mr": "चाचणी कार्यक्रम",
        "description_en": "Test event",
        "status": "active",
        "registration_start": (today - timedelta(days=1)).isoformat(),
        "registration_end": (today + timedelta(days=5)).isoformat(),
        "parayan_types": [
            {"name_mr": "स्वामी चरित्र पारायण", "name_en": "Swami Charitra Parayan"},
            {"name_mr": "दत्त पारायण", "name_en": "Datta Parayan"},
        ],
        "aarti_times": [
            {"aarti_time": "08:30", "label_mr": "सकाळची आरती", "label_en": "Morning Aarti"},
            {"aarti_time": "18:30", "label_mr": "संध्याकाळची आरती", "label_en": "Evening Aarti"},
        ],
    }
    response = client.post("/api/v1/management/events", json=payload, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def create_slots(client: TestClient, headers: dict, event: dict, capacity: int = 2) -> dict:
    response = client.post(
        f"/api/v1/management/events/{event['id']}/pahare/slots",
        json={
            "start_date": event["start_date"],
            "end_date": event["start_date"],
            "slot_minutes": 60,
            "day_start": "00:00",
            "day_end": "24:00",
            "capacity": capacity,
            "replace_existing": True,
        },
        headers=headers,
    )
    assert response.status_code == 200, response.text
    return response.json()


def new_devotee(mobile: str = "9822000001", name: str = "अनुज वाडनेरे") -> dict:
    return {
        "full_name_mr": name,
        "full_name_en": "Anuj Wadnere",
        "mobile": mobile,
        "village": "मनमाड",
        "address": "मनमाड, जि. नाशिक",
    }
