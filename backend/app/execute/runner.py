"""Safe read-only query executor for certified SQL only."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine

from app.certify import certify_sql

BACKEND_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BACKEND_DIR / ".env")

DEFAULT_TIMEOUT_SECONDS = 5
DEFAULT_MAX_ROWS = 200

_engines: dict[str, Engine] = {}


class QueryCertificationError(ValueError):
    """Raised when a query fails safety, schema, or permission certification."""

    def __init__(self, checks: list[dict]):
        self.checks = checks
        failed = [f"{c['name']}: {c['reason']}" for c in checks if not c["passed"]]
        super().__init__("Query rejected by certification: " + "; ".join(failed))


def _get_role_engine(role: str) -> Engine:
    if role in ("admin", "manager"):
        env_var = "MANAGER_DATABASE_URL"
    elif role == "employee":
        env_var = "EMPLOYEE_DATABASE_URL"
    else:
        raise ValueError(f"Unsupported role for query execution: {role}")

    if env_var not in _engines:
        url = os.getenv(env_var)
        if not url:
            raise RuntimeError(f"Environment variable {env_var} is not configured.")
        _engines[env_var] = create_engine(url, pool_pre_ping=True)
    return _engines[env_var]


def execute_certified_query(
    sql: str,
    role: str,
    *,
    timeout_seconds: int = DEFAULT_TIMEOUT_SECONDS,
    max_rows: int = DEFAULT_MAX_ROWS,
) -> dict:
    """Certify SQL for the role and execute using ONLY the role's read-only DB URL."""
    passed, checks = certify_sql(sql, role)
    if not passed:
        raise QueryCertificationError(checks)

    engine = _get_role_engine(role)
    timeout_ms = int(timeout_seconds * 1000)

    with engine.connect() as conn:
        with conn.begin():
            conn.execute(text("SET LOCAL TRANSACTION READ ONLY"))
            conn.execute(text(f"SET LOCAL statement_timeout = {timeout_ms}"))
            result = conn.execute(text(sql))
            columns = list(result.keys())
            fetched = result.fetchmany(max_rows + 1)

    truncated = len(fetched) > max_rows
    rows = [dict(zip(columns, row)) for row in fetched[:max_rows]]
    return {
        "columns": columns,
        "rows": rows,
        "row_count": len(rows),
        "truncated": truncated,
        "checks": checks,
    }
