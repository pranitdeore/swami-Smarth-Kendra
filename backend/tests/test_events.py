from __future__ import annotations

from fastapi.testclient import TestClient

from .conftest import create_active_event, create_slots


def test_create_event_with_services(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "दत्त जयंती चाचणी", "Datta Jayanti Test")
    assert event["name_mr"] == "दत्त जयंती चाचणी"
    assert event["status"] == "active"
    assert len(event["parayan_types"]) == 2
    assert len(event["aarti_times"]) == 2


def test_event_validation_rejects_inverted_dates(client: TestClient, auth: dict):
    response = client.post(
        "/api/v1/management/events",
        json={
            "name_mr": "अवैध",
            "name_en": "Invalid",
            "start_date": "2026-12-10",
            "end_date": "2026-12-01",
        },
        headers=auth,
    )
    assert response.status_code == 422


def test_slot_generation_full_day(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "स्लॉट चाचणी", "Slot Test")
    result = create_slots(client, auth, event, capacity=3)
    assert result["created"] == 24
    slots = result["slots"]
    assert len(slots) == 24
    assert slots[0]["start_time"].startswith("00:00")
    assert slots[0]["capacity"] == 3
    assert slots[0]["available"] == 3
    # Re-running without replace is idempotent (no duplicates)
    again = client.post(
        f"/api/v1/management/events/{event['id']}/pahare/slots",
        json={
            "start_date": event["start_date"],
            "end_date": event["start_date"],
            "slot_minutes": 60,
            "day_start": "00:00",
            "day_end": "24:00",
            "capacity": 3,
            "replace_existing": False,
        },
        headers=auth,
    )
    assert again.status_code == 200
    assert again.json()["created"] == 0
    assert len(again.json()["slots"]) == 24


def test_update_event_status_and_configuration(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "सुधारणा चाचणी", "Update Test")
    patched = client.patch(
        f"/api/v1/management/events/{event['id']}",
        json={"status": "completed", "name_en": "Updated Name"},
        headers=auth,
    )
    assert patched.status_code == 200
    assert patched.json()["status"] == "completed"
    assert patched.json()["name_en"] == "Updated Name"

    new_type = client.post(
        f"/api/v1/management/events/{event['id']}/parayan-types",
        json={"name_mr": "नवनाथ पारायण", "name_en": "Navnath Parayan"},
        headers=auth,
    )
    assert new_type.status_code == 201

    new_aarti = client.post(
        f"/api/v1/management/events/{event['id']}/aarti-times",
        json={"aarti_time": "10:30", "label_mr": "मध्यान्ह आरती", "label_en": "Midday Aarti"},
        headers=auth,
    )
    assert new_aarti.status_code == 201


def test_inactive_event_cannot_be_booked_publicly(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "निष्क्रिय चाचणी", "Inactive Test")
    create_slots(client, auth, event, capacity=1)
    client.patch(f"/api/v1/management/events/{event['id']}", json={"status": "draft"}, headers=auth)
    slots = client.get("/api/v1/public/pahare/slots", params={"event_id": event["id"]})
    slot_id = slots.json()["slots"][0]["id"]
    response = client.post(
        "/api/v1/public/pahare/bookings",
        json={
            "event_id": event["id"],
            "slot_id": slot_id,
            "devotee": {
                "full_name_mr": "प्रलंबित",
                "mobile": "9822111999",
                "village": "मनमाड",
            },
        },
    )
    assert response.status_code == 409
    assert response.json()["detail"] == "event_not_active"
