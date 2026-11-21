"""Gender-based Pahare windows: women 08:00-20:00, men 20:00-08:00."""

from __future__ import annotations

from fastapi.testclient import TestClient

from .conftest import create_active_event, create_slots


def _slots(client: TestClient, event: dict, gender: str) -> list[dict]:
    response = client.get(
        "/api/v1/public/pahare/slots",
        params={"event_id": event["id"], "date": event["start_date"], "gender": gender},
    )
    assert response.status_code == 200, response.text
    return response.json()["slots"]


def _book(client: TestClient, event: dict, slot: dict, gender: str | None, mobile: str) -> object:
    devotee = {"full_name_mr": "लिंग चाचणी", "mobile": mobile, "village": "मनमाड"}
    body = {"event_id": event["id"], "slot_id": slot["id"], "devotee": devotee}
    if gender:
        body["gender"] = gender
    return client.post("/api/v1/public/pahare/bookings", json=body)


def test_female_slots_are_daytime_only(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "महिला पहारे", "Female Pahare")
    create_slots(client, auth, event, capacity=2)

    slots = _slots(client, event, "female")
    assert slots, "expected daytime slots"
    assert all(slot["start_time"] >= "08:00:00" for slot in slots)
    assert all(slot["end_time"] <= "20:00:00" for slot in slots)
    assert slots[0]["start_time"] == "08:00:00"
    assert slots[-1]["end_time"] == "20:00:00"
    times = [slot["start_time"] for slot in slots]
    assert "12:00:00" in times


def test_male_slots_cover_overnight_and_cross_midnight(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "पुरुष पहारे", "Male Pahare")
    create_slots(client, auth, event, capacity=2)

    slots = _slots(client, event, "male")
    assert slots, "expected overnight slots"
    assert slots[0]["start_time"] == "20:00:00"
    times = [slot["start_time"] for slot in slots]
    assert "00:00:00" in times, "midnight slot must be included"
    assert times.index("20:00:00") < times.index("00:00:00")
    assert all(slot["start_time"] >= "20:00:00" or slot["end_time"] <= "08:00:00" for slot in slots)
    midnight = next(slot for slot in slots if slot["start_time"] == "00:00:00")
    assert midnight["end_time"] == "01:00:00"


def test_invalid_gender_rejected(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "लिंग वैधता", "Gender Validation")
    create_slots(client, auth, event, capacity=1)
    response = client.get(
        "/api/v1/public/pahare/slots",
        params={"event_id": event["id"], "date": event["start_date"], "gender": "other"},
    )
    assert response.status_code == 422
    assert response.json()["detail"] == "invalid_gender"


def test_booking_enforces_gender_window(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "लिंग नियम", "Gender Rules")
    create_slots(client, auth, event, capacity=3)

    female_slot = next(slot for slot in _slots(client, event, "female") if slot["start_time"] == "08:00:00")
    male_slot = next(slot for slot in _slots(client, event, "male") if slot["start_time"] == "23:00:00")
    midnight_slot = next(slot for slot in _slots(client, event, "male") if slot["start_time"] == "00:00:00")
    early_slot = next(slot for slot in _slots(client, event, "male") if slot["start_time"] == "07:00:00")

    assert _book(client, event, female_slot, "female", "9822333001").status_code == 201
    assert _book(client, event, male_slot, "male", "9822333002").status_code == 201
    assert _book(client, event, midnight_slot, "male", "9822333003").status_code == 201
    assert _book(client, event, early_slot, "male", "9822333004").status_code == 201

    mismatch = _book(client, event, male_slot, "female", "9822333005")
    assert mismatch.status_code == 409
    assert mismatch.json()["detail"] == "gender_window_mismatch"

    missing = _book(client, event, female_slot, None, "9822333006")
    assert missing.status_code == 422
    assert missing.json()["detail"] == "gender_required"
