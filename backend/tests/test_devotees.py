from __future__ import annotations

from fastapi.testclient import TestClient

from .conftest import new_devotee


def test_create_devotee_with_marathi_name(client: TestClient, auth: dict):
    payload = new_devotee("9822111001", "अनुज वाडनेरे")
    response = client.post("/api/v1/management/devotees", json=payload, headers=auth)
    assert response.status_code == 201, response.text
    body = response.json()
    assert body["full_name_mr"] == "अनुज वाडनेरे"
    assert body["full_name_en"] == "Anuj Wadnere"
    assert body["mobile"] == "9822111001"


def test_search_by_name_phone_and_village(client: TestClient, auth: dict):
    client.post("/api/v1/management/devotees", json=new_devotee("9822111002", "सुनीता देशमुख"), headers=auth)
    by_name = client.get("/api/v1/management/devotees", params={"q": "सुनीता"}, headers=auth)
    assert by_name.status_code == 200
    assert by_name.json()["total"] >= 1
    by_phone = client.get("/api/v1/management/devotees", params={"q": "9822111002"}, headers=auth)
    assert by_phone.json()["total"] >= 1
    by_village = client.get("/api/v1/management/devotees", params={"village": "मनमाड"}, headers=auth)
    assert by_village.json()["total"] >= 1


def test_duplicate_detection(client: TestClient, auth: dict):
    payload = new_devotee("9822111003", "रमेश पाटील")
    created = client.post("/api/v1/management/devotees", json=payload, headers=auth)
    assert created.status_code == 201
    dupes = client.get(
        "/api/v1/management/devotees/duplicates",
        params={"mobile": "9822111003", "name": "रमेश पाटील"},
        headers=auth,
    )
    assert dupes.status_code == 200
    assert len(dupes.json()) >= 1
    assert dupes.json()[0]["reason"] in {"mobile", "name"}


def test_edit_and_archive_devotee(client: TestClient, auth: dict):
    payload = new_devotee("9822111004", "वैशाली जोशी")
    created = client.post("/api/v1/management/devotees", json=payload, headers=auth).json()
    updated = client.patch(
        f"/api/v1/management/devotees/{created['id']}",
        json={"village": "नाशिक", "notes": "स्थायी सदस्य"},
        headers=auth,
    )
    assert updated.status_code == 200
    assert updated.json()["village"] == "नाशिक"

    archived = client.post(f"/api/v1/management/devotees/{created['id']}/archive", headers=auth)
    assert archived.status_code == 200
    assert archived.json()["is_archived"] is True
    listing = client.get("/api/v1/management/devotees", params={"q": "9822111004"}, headers=auth)
    assert listing.json()["total"] == 0
    with_archived = client.get(
        "/api/v1/management/devotees", params={"q": "9822111004", "include_archived": True}, headers=auth
    )
    assert with_archived.json()["total"] == 1

    restored = client.post(f"/api/v1/management/devotees/{created['id']}/restore", headers=auth)
    assert restored.json()["is_archived"] is False


def test_invalid_mobile_rejected(client: TestClient, auth: dict):
    payload = new_devotee("123", "अवैध नाव")
    response = client.post("/api/v1/management/devotees", json=payload, headers=auth)
    assert response.status_code == 422


def test_devotee_history(client: TestClient, auth: dict):
    created = client.post(
        "/api/v1/management/devotees", json=new_devotee("9822111005", "गणेश कुलकर्णी"), headers=auth
    ).json()
    history = client.get(f"/api/v1/management/devotees/{created['id']}/history", headers=auth)
    assert history.status_code == 200
    assert history.json()["devotee"]["full_name_mr"] == "गणेश कुलकर्णी"
    assert history.json()["pahare"] == []
