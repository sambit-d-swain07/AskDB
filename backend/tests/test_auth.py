"""Tests for authentication cookies, role checks, and admin user management."""

from __future__ import annotations

import os
import uuid
from pathlib import Path

from dotenv import load_dotenv
from fastapi.testclient import TestClient
from sqlalchemy import delete

from app.auth.security import COOKIE_NAME
from app.db.models import User
from app.db.session import SessionLocal
from app.main import app

BACKEND_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BACKEND_DIR / ".env")


def _login(client: TestClient, email: str, password: str):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def test_me_without_cookie_returns_401():
    with TestClient(app) as client:
        res = client.get("/api/auth/me")
        assert res.status_code == 401


def test_users_without_cookie_returns_401():
    with TestClient(app) as client:
        assert client.get("/api/users").status_code == 401
        assert (
            client.post(
                "/api/users",
                json={
                    "name": "No Auth",
                    "email": "noauth@askdb.local",
                    "password": "StrongPassword123!",
                    "role": "employee",
                },
            ).status_code
            == 401
        )


def test_wrong_password_returns_401():
    with TestClient(app) as client:
        res = _login(client, "admin@askdb.local", "definitely-wrong-password")
        assert res.status_code == 401
        assert COOKIE_NAME not in res.cookies


def test_correct_login_sets_cookie_and_me_and_logout():
    admin_password = os.environ["SEED_ADMIN_PASSWORD"]
    with TestClient(app) as client:
        login_res = _login(client, "admin@askdb.local", admin_password)
        assert login_res.status_code == 200
        body = login_res.json()
        assert body["email"] == "admin@askdb.local"
        assert body["role"] == "admin"
        assert "password_hash" not in body

        set_cookie = login_res.headers.get("set-cookie", "").lower()
        assert f"{COOKIE_NAME}=" in set_cookie
        assert "httponly" in set_cookie
        assert "samesite=lax" in set_cookie

        me_res = client.get("/api/auth/me")
        assert me_res.status_code == 200
        assert me_res.json()["email"] == "admin@askdb.local"
        assert "password_hash" not in me_res.json()

        logout_res = client.post("/api/auth/logout")
        assert logout_res.status_code == 200
        assert client.get("/api/auth/me").status_code == 401


def test_non_admin_wrong_role_gets_403():
    manager_password = os.environ["SEED_MANAGER_PASSWORD"]
    employee_password = os.environ["SEED_EMPLOYEE_PASSWORD"]

    for email, pwd in [
        ("manager@askdb.local", manager_password),
        ("employee@askdb.local", employee_password),
    ]:
        with TestClient(app) as client:
            login_res = _login(client, email, pwd)
            assert login_res.status_code == 200
            assert client.get("/api/users").status_code == 403
            assert (
                client.post(
                    "/api/users",
                    json={
                        "name": "Blocked",
                        "email": "blocked@askdb.local",
                        "password": "StrongPassword123!",
                        "role": "employee",
                    },
                ).status_code
                == 403
            )


def test_admin_list_and_create_user_hides_password_hash():
    admin_password = os.environ["SEED_ADMIN_PASSWORD"]
    test_email = f"pytest-{uuid.uuid4().hex[:8]}@askdb.local"
    try:
        with TestClient(app) as client:
            assert _login(client, "admin@askdb.local", admin_password).status_code == 200

            list_res = client.get("/api/users")
            assert list_res.status_code == 200
            users = list_res.json()
            assert len(users) >= 3
            for u in users:
                assert "password_hash" not in u

            create_res = client.post(
                "/api/users",
                json={
                    "name": "Pytest User",
                    "email": test_email,
                    "password": "StrongPassword123!",
                    "role": "employee",
                },
            )
            assert create_res.status_code == 201
            created = create_res.json()
            assert created["email"] == test_email
            assert created["role"] == "employee"
            assert "password_hash" not in created

            dup_res = client.post(
                "/api/users",
                json={
                    "name": "Duplicate",
                    "email": test_email,
                    "password": "StrongPassword123!",
                    "role": "employee",
                },
            )
            assert dup_res.status_code == 409
    finally:
        with SessionLocal() as db:
            db.execute(delete(User).where(User.email == test_email))
            db.commit()
