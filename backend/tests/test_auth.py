from __future__ import annotations

from fastapi.testclient import TestClient


def test_health(client: TestClient):
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["database"] == "ok"


def test_protected_endpoint_requires_login(client: TestClient):
    # Earlier tests sign in with the shared session client, so drop its cookie first.
    client.cookies.clear()
    assert client.get("/api/v1/management/dashboard").status_code == 401
    assert client.get("/api/v1/management/devotees").status_code == 401
    assert client.get("/api/v1/reports/devotees").status_code == 401


def test_login_rejects_wrong_password(client: TestClient):
    response = client.post("/api/v1/management/login", json={"username": "admin.sshree", "password": "wrong-password"})
    assert response.status_code == 401
    assert response.json()["detail"] == "invalid_credentials"


def test_login_and_me(client: TestClient, auth: dict):
    response = client.get("/api/v1/management/me", headers=auth)
    assert response.status_code == 200
    assert response.json()["username"] == "admin.sshree"
    assert response.json()["role"] == "admin"


def test_logout_invalidates_session(client: TestClient, auth: dict):
    login = client.post(
        "/api/v1/management/login",
        json={"username": "admin.sshree", "password": "TestAdmin@456!"},
    )
    token = login.json()["token"]
    headers = {"Authorization": f"Bearer {token}"}
    assert client.get("/api/v1/management/me", headers=headers).status_code == 200
    assert client.post("/api/v1/management/logout", headers=headers).status_code == 200
    assert client.get("/api/v1/management/me", headers=headers).status_code == 401


def test_public_endpoints_need_no_login(client: TestClient):
    assert client.get("/api/v1/public/info").status_code == 200
    assert client.get("/api/v1/public/events").status_code == 200


def test_invalid_token_rejected(client: TestClient):
    headers = {"Authorization": "Bearer not-a-real-token"}
    assert client.get("/api/v1/management/me", headers=headers).status_code == 401
