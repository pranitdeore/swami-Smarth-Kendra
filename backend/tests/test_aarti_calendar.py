from __future__ import annotations

from datetime import date

from fastapi.testclient import TestClient

from .conftest import create_active_event


def _month(date_value: str) -> tuple[int, int]:
    parsed = date.fromisoformat(date_value)
    return parsed.year, parsed.month


def _calendar(client: TestClient, event: dict, day: str) -> dict:
    year, month = _month(day)
    response = client.get(
        "/api/v1/public/aarti/calendar",
        params={"event_id": event["id"], "year": year, "month": month},
    )
    assert response.status_code == 200, response.text
    return response.json()


def test_calendar_and_day_schedule(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "आरती कॅलेंडर", "Aarti Calendar")
    day = event["start_date"]
    calendar = _calendar(client, event, day)
    assert calendar["event_start"] == event["start_date"]
    entry = next(item for item in calendar["days"] if item["day"] == day)
    assert entry["status"] == "available"
    assert entry["capacity"] == 2  # two times, one honour each

    schedule = client.get(
        "/api/v1/public/aarti/day", params={"event_id": event["id"], "date": day}
    )
    assert schedule.status_code == 200, schedule.text
    body = schedule.json()
    assert body["is_open"] is True
    assert [slot["status"] for slot in body["slots"]] == ["available", "available"]
    assert body["capacity"] == 2
    assert body["booked"] == 0


def test_booking_updates_calendar_and_cancel_frees_it(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "आरती उपलब्धता", "Aarti Availability")
    day = event["start_date"]
    slot = client.get(
        "/api/v1/public/aarti/day", params={"event_id": event["id"], "date": day}
    ).json()["slots"][0]

    created = client.post(
        "/api/v1/public/aarti/registrations",
        json={
            "event_id": event["id"],
            "aarti_time_id": slot["aarti_time_id"],
            "slot_date": day,
            "devotee": {"full_name_mr": "कॅलेंडर भक्त", "mobile": "9822888001", "village": "मनमाड"},
        },
    )
    assert created.status_code == 201, created.text
    registration_id = created.json()["registration"]["id"]

    schedule = client.get(
        "/api/v1/public/aarti/day", params={"event_id": event["id"], "date": day}
    ).json()
    booked_slot = next(s for s in schedule["slots"] if s["aarti_time_id"] == slot["aarti_time_id"])
    assert booked_slot["status"] == "full"
    assert booked_slot["devotee_names"] == ["कॅलेंडर भक्त"]
    assert schedule["status"] == "partial"

    duplicate_devotee = client.post(
        "/api/v1/public/aarti/registrations",
        json={
            "event_id": event["id"],
            "aarti_time_id": slot["aarti_time_id"],
            "slot_date": day,
            "devotee": {"full_name_mr": "कॅलेंडर भक्त", "mobile": "9822888001", "village": "मनमाड"},
        },
    )
    assert duplicate_devotee.status_code == 409

    cancelled = client.post(
        f"/api/v1/management/aarti/registrations/{registration_id}/cancel",
        json={},
        headers=auth,
    )
    assert cancelled.status_code == 200
    after = client.get(
        "/api/v1/public/aarti/day", params={"event_id": event["id"], "date": day}
    ).json()
    freed = next(s for s in after["slots"] if s["aarti_time_id"] == slot["aarti_time_id"])
    assert freed["status"] == "available"
    assert after["status"] == "available"


def test_capacity_allows_multiple_families(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "आरती क्षमता", "Aarti Capacity")
    day = event["start_date"]
    time_id = event["aarti_times"][0]["id"]
    updated = client.patch(
        f"/api/v1/management/aarti/times/{time_id}", json={"capacity": 2}, headers=auth
    )
    assert updated.status_code == 200, updated.text
    assert updated.json()["capacity"] == 2

    def book(name: str, mobile: str) -> int:
        response = client.post(
            "/api/v1/public/aarti/registrations",
            json={
                "event_id": event["id"],
                "aarti_time_id": time_id,
                "slot_date": day,
                "devotee": {"full_name_mr": name, "mobile": mobile, "village": "येवला"},
            },
        )
        return response.status_code

    assert book("पहिले कुटुंब", "9822888101") == 201
    assert book("दुसरे कुटुंब", "9822888102") == 201
    assert book("तिसरे कुटुंब", "9822888103") == 409

    schedule = client.get(
        "/api/v1/public/aarti/day", params={"event_id": event["id"], "date": day}
    ).json()
    slot = next(s for s in schedule["slots"] if s["aarti_time_id"] == time_id)
    assert slot["booked_count"] == 2 and slot["capacity"] == 2 and slot["status"] == "full"


def test_closed_day_blocks_booking(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "आरती बंद दिवस", "Aarti Closed Day")
    day = event["start_date"]
    closed = client.put(
        f"/api/v1/management/aarti/days/{day}",
        params={"event_id": event["id"]},
        json={"is_open": False, "note": "सुट्टी"},
        headers=auth,
    )
    assert closed.status_code == 200, closed.text
    assert closed.json()["is_open"] is False

    calendar = _calendar(client, event, day)
    entry = next(item for item in calendar["days"] if item["day"] == day)
    assert entry["status"] == "closed"

    time_id = event["aarti_times"][0]["id"]
    blocked = client.post(
        "/api/v1/public/aarti/registrations",
        json={
            "event_id": event["id"],
            "aarti_time_id": time_id,
            "slot_date": day,
            "devotee": {"full_name_mr": "बंद दिवस", "mobile": "9822888201", "village": "मनमाड"},
        },
    )
    assert blocked.status_code == 409
    assert blocked.json()["detail"] == "aarti_closed"

    reopened = client.delete(
        f"/api/v1/management/aarti/days/{day}",
        params={"event_id": event["id"]},
        headers=auth,
    )
    assert reopened.status_code == 200
    assert _calendar(client, event, day)["days"][0]["status"] == "available"


def test_management_date_range_filter(client: TestClient, auth: dict):
    event = create_active_event(client, auth, "आरती फिल्टर", "Aarti Filter")
    day = event["start_date"]
    time_id = event["aarti_times"][0]["id"]
    created = client.post(
        "/api/v1/public/aarti/registrations",
        json={
            "event_id": event["id"],
            "aarti_time_id": time_id,
            "slot_date": day,
            "devotee": {"full_name_mr": "फिल्टर भक्त", "mobile": "9822888301", "village": "सिन्नर"},
        },
    )
    assert created.status_code == 201, created.text

    inside = client.get(
        "/api/v1/management/aarti/registrations",
        params={
            "event_id": event["id"],
            "date_from": day,
            "date_to": day,
            "q": "फिल्टर",
        },
        headers=auth,
    )
    assert inside.status_code == 200, inside.text
    assert inside.json()["total"] == 1

    outside = client.get(
        "/api/v1/management/aarti/registrations",
        params={"event_id": event["id"], "date_from": "2030-01-01", "date_to": "2030-01-02"},
        headers=auth,
    )
    assert outside.status_code == 200
    assert outside.json()["total"] == 0
