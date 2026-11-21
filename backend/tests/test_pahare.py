from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor

from fastapi.testclient import TestClient

from .conftest import create_active_event, create_slots


def _slot(client: TestClient, event_id: int) -> dict:
    response = client.get("/api/v1/public/pahare/slots", params={"event_id": event_id})
    assert response.status_code == 200, response.text
    return response.json()["slots"][0]


def test_capacity_duplicate_and_cancel_flow(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "पहारे चाचणी", "Pahare Test")
    create_slots(client, auth, event, capacity=2)
    slot = _slot(client, event["id"])

    first = client.post(
        "/api/v1/public/pahare/bookings",
        json={
            "event_id": event["id"],
            "slot_id": slot["id"],
            "devotee": {"full_name_mr": "अनुज वाडनेरे", "mobile": "9822222001", "village": "मनमाड", "gender": "male"},
        },
    )
    assert first.status_code == 201, first.text
    booking = first.json()["booking"]
    assert first.json()["reference"].startswith("PSM-")
    assert booking["slot"]["available"] == 1

    duplicate = client.post(
        "/api/v1/public/pahare/bookings",
        json={
            "event_id": event["id"],
            "slot_id": slot["id"],
            "devotee": {"full_name_mr": "अनुज वाडनेरे", "mobile": "9822222001", "village": "मनमाड", "gender": "male"},
        },
    )
    assert duplicate.status_code == 409
    assert duplicate.json()["detail"] == "duplicate_booking"

    second = client.post(
        "/api/v1/public/pahare/bookings",
        json={
            "event_id": event["id"],
            "slot_id": slot["id"],
            "devotee": {"full_name_mr": "सुनीता देशमुख", "mobile": "9822222002", "village": "मनमाड", "gender": "male"},
        },
    )
    assert second.status_code == 201

    slot_now = client.get("/api/v1/public/pahare/slots", params={"event_id": event["id"]}).json()["slots"]
    assert all(item["id"] != slot["id"] for item in slot_now)  # full slots hidden publicly

    third = client.post(
        "/api/v1/public/pahare/bookings",
        json={
            "event_id": event["id"],
            "slot_id": slot["id"],
            "devotee": {"full_name_mr": "रमेश पाटील", "mobile": "9822222003", "village": "येवला", "gender": "male"},
        },
    )
    assert third.status_code == 409
    assert third.json()["detail"] == "slot_full"

    cancelled = client.post(
        f"/api/v1/management/pahare/bookings/{booking['id']}/cancel",
        json={"reason": "विनंतीनुसार"},
        headers=auth,
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"

    refilled = client.post(
        "/api/v1/public/pahare/bookings",
        json={
            "event_id": event["id"],
            "slot_id": slot["id"],
            "devotee": {"full_name_mr": "रमेश पाटील", "mobile": "9822222003", "village": "येवला", "gender": "male"},
        },
    )
    assert refilled.status_code == 201


def test_booking_validation(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "पहारे वैधता", "Pahare Validation")
    create_slots(client, auth, event, capacity=1)
    slot = _slot(client, event["id"])

    missing_devotee = client.post(
        "/api/v1/public/pahare/bookings", json={"event_id": event["id"], "slot_id": slot["id"]}
    )
    assert missing_devotee.status_code == 422

    wrong_slot = client.post(
        "/api/v1/public/pahare/bookings",
        json={
            "event_id": event["id"],
            "slot_id": 999999,
            "devotee": {"full_name_mr": "चुकीचा", "mobile": "9822222999", "village": "मनमाड", "gender": "male"},
        },
    )
    assert wrong_slot.status_code == 404


def test_concurrent_bookings_never_overbook(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "समांतर चाचणी", "Concurrency Test")
    create_slots(client, auth, event, capacity=1)
    slot = _slot(client, event["id"])

    def attempt(index: int) -> int:
        return client.post(
            "/api/v1/public/pahare/bookings",
            json={
                "event_id": event["id"],
                "slot_id": slot["id"],
                "devotee": {
                    "full_name_mr": f"उपासक {index}",
                    "mobile": f"98223300{index:02d}",
                    "village": "मनमाड",
                    "gender": "male",
                },
            },
        ).status_code

    with ThreadPoolExecutor(max_workers=6) as pool:
        statuses = list(pool.map(attempt, range(6)))

    assert statuses.count(201) == 1, statuses
    assert all(code in {201, 409} for code in statuses)


def test_management_booking_and_availability_summary(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "व्यवस्थापन पहारे", "Management Pahare")
    create_slots(client, auth, event, capacity=5)
    slot = _slot(client, event["id"])
    created = client.post(
        "/api/v1/management/pahare/bookings",
        json={
            "event_id": event["id"],
            "slot_id": slot["id"],
            "devotee": {"full_name_mr": "माधुरी शिंदे", "mobile": "9822444001", "village": "मनमाड", "gender": "male"},
            "family_members": 3,
            "notes": "व्यवस्थापन नोंद",
        },
        headers=auth,
    )
    assert created.status_code == 201
    summary = client.get(
        "/api/v1/management/pahare/slots", params={"event_id": event["id"]}, headers=auth
    )
    assert summary.status_code == 200
    assert summary.json()["summary"]["booked"] == 1
    assert summary.json()["summary"]["capacity"] == 24 * 5

    attendance = client.post(
        f"/api/v1/management/pahare/bookings/{created.json()['booking']['id']}/attendance",
        json={"attendance": "present"},
        headers=auth,
    )
    assert attendance.status_code == 200
    assert attendance.json()["attendance"] == "present"
