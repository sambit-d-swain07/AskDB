"""Password hashing and JWT utilities for AskDB auth."""

from __future__ import annotations

import os
from datetime import datetime, timedelta, timezone
from pathlib import Path

import jwt
from dotenv import load_dotenv
from pwdlib import PasswordHash

BACKEND_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BACKEND_DIR / ".env")

COOKIE_NAME = "askdb_token"
_password_hash = PasswordHash.recommended()


def _get_jwt_secret() -> str:
    secret = os.getenv("JWT_SECRET", "")
    if not secret or "REPLACE_WITH" in secret:
        raise RuntimeError("JWT_SECRET is not configured in backend/.env.")
    return secret


def get_jwt_algorithm() -> str:
    return os.getenv("JWT_ALGORITHM", "HS256")


def get_jwt_expire_minutes() -> int:
    return int(os.getenv("JWT_EXPIRE_MINUTES", "60"))


def is_production() -> bool:
    return os.getenv("ENV", os.getenv("ENVIRONMENT", "development")).lower() == "production"


def hash_password(password: str) -> str:
    return _password_hash.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    return _password_hash.verify(password, password_hash)


def create_access_token(user_id: int, role: str) -> str:
    expire_minutes = get_jwt_expire_minutes()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user_id),
        "role": role,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=expire_minutes)).timestamp()),
    }
    return jwt.encode(payload, _get_jwt_secret(), algorithm=get_jwt_algorithm())


def decode_access_token(token: str) -> dict:
    return jwt.decode(
        token,
        _get_jwt_secret(),
        algorithms=[get_jwt_algorithm()],
    )
