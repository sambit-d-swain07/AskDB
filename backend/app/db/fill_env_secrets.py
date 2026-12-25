"""Fill REPLACE_WITH placeholders in backend/.env without printing secrets."""

from __future__ import annotations

import os
import re
import secrets
import string
from pathlib import Path
from urllib.parse import urlparse, urlunparse

from dotenv import load_dotenv

ALPHABET = string.ascii_uppercase + string.ascii_lowercase + string.digits + "-"
SECRET_LENGTH = 24
SKIP_KEYS = {"GEMINI_API_KEY"}


def generate_secret(length: int = SECRET_LENGTH) -> str:
    while True:
        value = "".join(secrets.choice(ALPHABET) for _ in range(length))
        if (
            any(c.isupper() for c in value)
            and any(c.islower() for c in value)
            and any(c.isdigit() for c in value)
            and "-" in value
        ):
            return value


def build_role_url(base_url: str, role: str, password: str) -> str:
    parsed = urlparse(base_url)
    host = parsed.hostname or ""
    netloc = f"{role}:{password}@{host}"
    if parsed.port:
        netloc = f"{netloc}:{parsed.port}"
    return urlunparse(
        (parsed.scheme, netloc, parsed.path, parsed.params, parsed.query, parsed.fragment)
    )


def main() -> None:
    backend_dir = Path(__file__).resolve().parents[2]
    env_path = backend_dir / ".env"
    if not env_path.exists():
        raise FileNotFoundError(f"Missing {env_path}")

    load_dotenv(env_path, override=True)
    base_url = os.getenv("POSTGRES_ADMIN_URL") or os.getenv("DATABASE_URL") or ""
    if not base_url or "REPLACE_WITH" in base_url:
        raise RuntimeError("Set DATABASE_URL / POSTGRES_ADMIN_URL before running this script.")

    lines = env_path.read_text(encoding="utf-8").splitlines()
    values: dict[str, str] = {}
    updated_keys: list[str] = []

    for line in lines:
        if "=" in line and not line.lstrip().startswith("#"):
            k, v = line.split("=", 1)
            values[k.strip()] = v.strip()

    # First ensure standalone password / secret keys are generated
    standalone_keys = [
        "ASKDB_MANAGER_DB_PASSWORD",
        "ASKDB_EMPLOYEE_DB_PASSWORD",
        "SEED_ADMIN_PASSWORD",
        "SEED_MANAGER_PASSWORD",
        "SEED_EMPLOYEE_PASSWORD",
        "JWT_SECRET",
    ]
    for key in standalone_keys:
        if key not in SKIP_KEYS and (key not in values or "REPLACE_WITH" in values[key] or not values[key]):
            values[key] = generate_secret()
            updated_keys.append(key)

    # Build role URLs from the same Neon host using the role passwords
    role_url_map = {
        "MANAGER_DATABASE_URL": ("askdb_manager", values["ASKDB_MANAGER_DB_PASSWORD"]),
        "EMPLOYEE_DATABASE_URL": ("askdb_employee", values["ASKDB_EMPLOYEE_DB_PASSWORD"]),
    }
    for key, (role, pwd) in role_url_map.items():
        if key not in values or "REPLACE_WITH" in values[key] or not values[key]:
            values[key] = build_role_url(base_url, role, pwd)
            updated_keys.append(key)

    new_lines: list[str] = []
    seen: set[str] = set()
    for line in lines:
        if "=" in line and not line.lstrip().startswith("#"):
            k, _ = line.split("=", 1)
            key = k.strip()
            seen.add(key)
            if key in updated_keys:
                new_lines.append(f"{key}={values[key]}")
                continue
        new_lines.append(line)

    for key in updated_keys:
        if key not in seen:
            new_lines.append(f"{key}={values[key]}")

    env_path.write_text("\n".join(new_lines) + "\n", encoding="utf-8")
    print(f"UPDATED_KEYS: {', '.join(updated_keys) if updated_keys else '(none)'}")

    # Report any remaining REPLACE_WITH keys (names only)
    remaining = []
    for line in new_lines:
        if "=" in line and not line.lstrip().startswith("#"):
            k, v = line.split("=", 1)
            if "REPLACE_WITH" in v:
                remaining.append(k.strip())
    print(f"REMAINING_PLACEHOLDERS: {', '.join(remaining) if remaining else '(none)'}")


if __name__ == "__main__":
    main()
