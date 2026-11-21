from __future__ import annotations

from fastapi.testclient import TestClient

from .conftest import create_active_event, create_slots


def _seed(client: TestClient, auth: dict, name: str = "अहवाल चाचणी") -> dict:
    event = create_active_event(client, auth, name, "Report Test")
    create_slots(client, auth, event, capacity=3)
    slots = client.get("/api/v1/public/pahare/slots", params={"event_id": event["id"]}).json()["slots"]
    booked = client.post(
        "/api/v1/public/pahare/bookings",
        json={
            "event_id": event["id"],
            "slot_id": slots[3]["id"],
            "gender": "male",
            "devotee": {"full_name_mr": "अनिता गायकवाड", "mobile": "9822888001", "village": "येवला"},
        },
    )
    assert booked.status_code == 201, booked.text
    return event


def test_reports_require_authentication(client: TestClient):
    assert client.get("/api/v1/reports/pahare").status_code == 401


def test_csv_report_has_marathi_content(client: TestClient, auth: dict):
    event = _seed(client, auth)
    response = client.get(
        "/api/v1/reports/pahare", params={"event_id": event["id"], "format": "csv"}, headers=auth
    )
    assert response.status_code == 200
    assert response.headers["content-type"].startswith("text/csv")
    assert "attachment" in response.headers["content-disposition"]
    text = response.content.decode("utf-8-sig")
    assert "पहारे सेवा अहवाल" in text
    assert "अनिता गायकवाड" in text


def test_xlsx_report(client: TestClient, auth: dict):
    event = _seed(client, auth, "एक्सेल चाचणी")
    response = client.get(
        "/api/v1/reports/pahare", params={"event_id": event["id"], "format": "xlsx"}, headers=auth
    )
    assert response.status_code == 200
    assert response.content[:2] == b"PK"
    assert "spreadsheetml" in response.headers["content-type"]


def test_pdf_report(client: TestClient, auth: dict):
    event = _seed(client, auth, "पीडीएफ चाचणी")
    response = client.get(
        "/api/v1/reports/pahare", params={"event_id": event["id"], "format": "pdf"}, headers=auth
    )
    assert response.status_code == 200
    assert response.content[:5] == b"%PDF-"
    assert len(response.content) > 1000


def test_other_reports_render(client: TestClient, auth: dict):
    for path in ("devotees", "slots", "villages", "event-summary", "attendance", "activity", "parayan", "aarti"):
        response = client.get(f"/api/v1/reports/{path}", params={"format": "csv"}, headers=auth)
        assert response.status_code == 200, (path, response.text)


def test_dashboard_and_audit(client: TestClient, auth: dict):
    _seed(client, auth, "डॅशबोर्ड चाचणी")
    dashboard = client.get("/api/v1/management/dashboard", headers=auth)
    assert dashboard.status_code == 200
    body = dashboard.json()
    assert body["devotees"] >= 1
    assert body["pahare_registrations"] >= 1
    assert isinstance(body["recent_activity"], list) and body["recent_activity"]

    audit = client.get("/api/v1/management/audit", headers=auth)
    assert audit.status_code == 200
    actions = {row["action"] for row in audit.json()["items"]}
    assert "pahare_booking_created" in actions
    assert "event_created" in actions


def test_notifications_and_settings(client: TestClient, auth: dict):
    notifications = client.get("/api/v1/management/notifications", headers=auth)
    assert notifications.status_code == 200
    assert len(notifications.json()) >= 1

    settings = client.put(
        "/api/v1/management/settings",
        json={"contact_phone": "02550-123456"},
        headers=auth,
    )
    assert settings.status_code == 200
    assert settings.json()["contact_phone"] == "02550-123456"
