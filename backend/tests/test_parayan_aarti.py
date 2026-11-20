from __future__ import annotations

from fastapi.testclient import TestClient

from .conftest import create_active_event


def test_parayan_registration_and_duplicate(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "पारायण चाचणी", "Parayan Test")
    type_id = event["parayan_types"][0]["id"]
    payload = {
        "event_id": event["id"],
        "parayan_type_id": type_id,
        "devotee": {"full_name_mr": "गणेश कुलकर्णी", "mobile": "9822555001", "village": "नांदगाव"},
    }
    created = client.post("/api/v1/public/parayan/registrations", json=payload)
    assert created.status_code == 201, created.text
    assert created.json()["reference"].startswith("PRY-")

    duplicate = client.post("/api/v1/public/parayan/registrations", json=payload)
    assert duplicate.status_code == 409
    assert duplicate.json()["detail"] == "duplicate_registration"

    listing = client.get(
        "/api/v1/management/parayan/registrations",
        params={"event_id": event["id"]},
        headers=auth,
    )
    assert listing.status_code == 200
    assert listing.json()["total"] == 1
    row = listing.json()["items"][0]
    assert row["devotee"]["full_name_mr"] == "गणेश कुलकर्णी"
    assert row["parayan_type"]["name_en"] == "Swami Charitra Parayan"

    cancelled = client.post(
        f"/api/v1/management/parayan/registrations/{row['id']}/cancel", json={}, headers=auth
    )
    assert cancelled.status_code == 200
    assert cancelled.json()["status"] == "cancelled"


def test_parayan_requires_valid_type(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "पारायण वैधता", "Parayan Validation")
    other = create_active_event(client, auth, "दुसरा कार्यक्रम", "Other Event")
    mismatched = client.post(
        "/api/v1/public/parayan/registrations",
        json={
            "event_id": event["id"],
            "parayan_type_id": other["parayan_types"][0]["id"],
            "devotee": {"full_name_mr": "अवैध प्रकार", "mobile": "9822555099", "village": "मनमाड"},
        },
    )
    assert mismatched.status_code == 404


def test_aarti_honor_flow(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "आरती चाचणी", "Aarti Test")
    slots = client.get(
        "/api/v1/public/aarti/slots", params={"event_id": event["id"], "date": event["start_date"]}
    )
    assert slots.status_code == 200
    assert len(slots.json()) == 2
    slot = slots.json()[0]

    created = client.post(
        "/api/v1/public/aarti/registrations",
        json={
            "event_id": event["id"],
            "aarti_time_id": slot["aarti_time_id"],
            "slot_date": event["start_date"],
            "devotee": {"full_name_mr": "सविता चव्हाण", "mobile": "9822666001", "village": "देवळाली"},
            "family_members": 2,
        },
    )
    assert created.status_code == 201, created.text
    reference = created.json()["reference"]
    assert reference.startswith("ART-")

    duplicate_slot = client.post(
        "/api/v1/public/aarti/registrations",
        json={
            "event_id": event["id"],
            "aarti_time_id": slot["aarti_time_id"],
            "slot_date": event["start_date"],
            "devotee": {"full_name_mr": "दुसरा उपासक", "mobile": "9822666002", "village": "मनमाड"},
        },
    )
    assert duplicate_slot.status_code == 409

    remaining = client.get(
        "/api/v1/public/aarti/slots", params={"event_id": event["id"], "date": event["start_date"]}
    )
    assert len(remaining.json()) == 1

    lookup = client.get(
        "/api/v1/public/lookup", params={"reference": reference, "mobile": "9822666001"}
    )
    assert lookup.status_code == 200
    assert lookup.json()["aarti"][0]["reference"] == reference

    wrong_lookup = client.get(
        "/api/v1/public/lookup", params={"reference": reference, "mobile": "9000000000"}
    )
    assert wrong_lookup.status_code == 404


def test_aarti_modification(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "आरती सुधारणा", "Aarti Update")
    slots = client.get(
        "/api/v1/public/aarti/slots", params={"event_id": event["id"], "date": event["start_date"]}
    ).json()
    created = client.post(
        "/api/v1/public/aarti/registrations",
        json={
            "event_id": event["id"],
            "aarti_time_id": slots[0]["aarti_time_id"],
            "slot_date": event["start_date"],
            "devotee": {"full_name_mr": "प्रकाश भोसले", "mobile": "9822777001", "village": "सिन्नर"},
        },
    )
    assert created.status_code == 201
    registration_id = created.json()["registration"]["id"]
    moved = client.patch(
        f"/api/v1/management/aarti/registrations/{registration_id}",
        json={"aarti_time_id": slots[1]["aarti_time_id"], "family_members": 4},
        headers=auth,
    )
    assert moved.status_code == 200
    assert moved.json()["aarti_time_id"] == slots[1]["aarti_time_id"]
    assert moved.json()["family_members"] == 4
