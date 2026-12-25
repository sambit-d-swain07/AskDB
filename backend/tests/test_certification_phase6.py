"""Tests for Phase 6 full certification: business logic, cost, intent, and clarification."""

from __future__ import annotations

import os
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import pytest
from dotenv import load_dotenv
from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.ai import AIResponse, build_intent_prompt, check_intent
from app.certify import MANAGER_VIEWS, check_business_logic, check_cost
from app.db.models import CertificationCheck, QueryHistory
from app.db.session import SessionLocal
from app.main import app

BACKEND_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BACKEND_DIR / ".env")


def _login(client: TestClient, email: str, pwd_env: str):
    r = client.post(
        "/api/auth/login",
        json={"email": email, "password": os.environ[pwd_env]},
    )
    assert r.status_code == 200


def _cleanup_questions(prefix: str) -> None:
    with SessionLocal() as db:
        ids = list(
            db.scalars(
                select(QueryHistory.id).where(QueryHistory.question.like(f"{prefix}%"))
            ).all()
        )
        if ids:
            db.execute(
                delete(CertificationCheck).where(CertificationCheck.history_id.in_(ids))
            )
            db.execute(delete(QueryHistory).where(QueryHistory.id.in_(ids)))
            db.commit()


@pytest.mark.parametrize(
    "sql,expected_passed",
    [
        ("SELECT SUM(revenue) AS total_revenue FROM v_sales_summary", True),
        ("SELECT SUM(quantity * unit_price) AS revenue FROM v_sales_summary", True),
        ("SELECT month, revenue FROM v_monthly_revenue ORDER BY month", True),
        ("SELECT SUM(unit_price) AS revenue FROM v_sales_summary", False),
        ("SELECT SUM(price) AS revenue FROM v_product_catalog", False),
        (
            "SELECT SUM(s.revenue) FROM v_sales_summary s "
            "JOIN v_monthly_revenue m ON m.month = s.sale_date",
            False,
        ),
        (
            "SELECT a.sale_id, b.sale_id FROM v_sales_summary a "
            "CROSS JOIN v_sales_summary b",
            False,
        ),
    ],
)
def test_business_logic_check(sql: str, expected_passed: bool):
    res = check_business_logic(sql)
    assert res["name"] == "business_logic"
    assert res["passed"] is expected_passed, f"Unexpected result for {sql}: {res}"
    assert res["reason"]


def test_cost_check_uses_explain_json_and_enforces_limit():
    ok = check_cost("SELECT id, name FROM v_product_catalog LIMIT 5", "employee")
    assert ok["name"] == "cost"
    assert ok["passed"] is True
    assert "within limit" in ok["reason"]

    too_expensive = check_cost(
        "SELECT id, name FROM v_product_catalog",
        "employee",
        cost_limit=1.0,
    )
    assert too_expensive["passed"] is False
    assert "exceeds limit" in too_expensive["reason"]

    # Cross-join should also exceed default 5000.0 limit
    cross = check_cost(
        "SELECT a.sale_id, b.sale_id FROM v_sales_summary a CROSS JOIN v_sales_summary b",
        "manager",
    )
    assert cross["passed"] is False
    assert "exceeds limit" in cross["reason"]


def test_cost_check_never_uses_explain_analyze():
    captured_sql = []

    class FakeConn:
        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def begin(self):
            return self

        def execute(self, stmt):
            text_sql = str(stmt)
            captured_sql.append(text_sql)
            if "EXPLAIN" in text_sql:
                return SimpleNamespace(scalar=lambda: [{"Plan": {"Total Cost": 12.5}}])
            return SimpleNamespace(scalar=lambda: None)

    fake_engine = SimpleNamespace(connect=lambda: FakeConn())
    res = check_cost("SELECT id FROM v_product_catalog", "employee", engine=fake_engine)
    assert res["passed"] is True
    explain_stmts = [s for s in captured_sql if "EXPLAIN" in s.upper()]
    assert len(explain_stmts) == 1
    assert "FORMAT JSON" in explain_stmts[0].upper()
    assert "ANALYZE" not in explain_stmts[0].upper()


def test_intent_check_mocked_and_fail_closed():
    prompt = build_intent_prompt(
        "Show all products",
        "SELECT id, name FROM v_product_catalog",
        MANAGER_VIEWS,
        [{"term": "revenue", "meaning": "Total revenue", "sql_expression": "SUM(quantity * unit_price)"}],
    )
    assert "<user_question>" in prompt
    assert "<candidate_sql>" in prompt
    assert "v_product_catalog" in prompt

    ok_client = SimpleNamespace(
        models=SimpleNamespace(
            generate_content=lambda **kwargs: SimpleNamespace(
                text='{"matches": true, "reason": "Matches request.", "explanation": "Lists all products."}'
            )
        )
    )
    chk, expl = check_intent("Show all products", "SELECT id, name FROM v_product_catalog", "manager", [], client=ok_client)
    assert chk["passed"] is True
    assert expl == "Lists all products."

    fail_client = SimpleNamespace(
        models=SimpleNamespace(
            generate_content=lambda **kwargs: (_ for _ in ()).throw(RuntimeError("boom"))
        )
    )
    chk2, _ = check_intent("Show all products", "SELECT id, name FROM v_product_catalog", "manager", [], client=fail_client)
    assert chk2["passed"] is False
    assert "could not complete" in chk2["reason"].lower()


def test_clarify_endpoint_per_user_isolation():
    prefix = "pytest-p6-clarify-"
    question = f"{prefix}best products"
    try:
        with TestClient(app) as manager_client:
            _login(manager_client, "manager@gmail.com", "SEED_MANAGER_PASSWORD")
            ask_mock = AIResponse(
                type="clarify",
                question="Rank products by revenue or units sold?",
                options=["By revenue", "By units sold"],
            )
            with patch("app.chat.router.generate_sql_or_clarify", return_value=ask_mock):
                ask_res = manager_client.post("/api/chat/ask", json={"question": question})
            assert ask_res.status_code == 200
            ask_data = ask_res.json()
            assert ask_data["verdict"] == "needs_clarification"
            assert ask_data["options"] == ["By revenue", "By units sold"]
            hid = ask_data["history_id"]

            # Another user cannot clarify manager's question
            with TestClient(app) as emp_client:
                _login(emp_client, "employee@gmail.com", "SEED_EMPLOYEE_PASSWORD")
                unauth = emp_client.post(
                    "/api/chat/clarify",
                    json={"history_id": hid, "choice": "By revenue"},
                )
                assert unauth.status_code == 404

            # Owner can clarify and get certified result
            sql_mock = AIResponse(
                type="sql",
                sql="SELECT product_name, SUM(revenue) AS total_revenue FROM v_sales_summary GROUP BY product_name ORDER BY total_revenue DESC LIMIT 5",
            )
            with (
                patch("app.chat.router.generate_sql_or_clarify", return_value=sql_mock),
                patch(
                    "app.chat.router.check_intent",
                    return_value=(
                        {"name": "intent", "passed": True, "reason": "Matches clarified request."},
                        "Top 5 products ranked by total revenue.",
                    ),
                ),
            ):
                clar_res = manager_client.post(
                    "/api/chat/clarify",
                    json={"history_id": hid, "choice": "By revenue"},
                )
            assert clar_res.status_code == 200
            clar_data = clar_res.json()
            assert clar_data["verdict"] == "certified"
            assert clar_data["row_count"] == 5
            assert len(clar_data["checks"]) == 6
    finally:
        _cleanup_questions(prefix)


def test_intent_mismatch_rejects_without_running():
    prefix = "pytest-p6-intent-reject-"
    question = f"{prefix}total revenue"
    try:
        with TestClient(app) as client:
            _login(client, "manager@gmail.com", "SEED_MANAGER_PASSWORD")
            sql_mock = AIResponse(type="sql", sql="SELECT id, name FROM v_product_catalog LIMIT 5")
            with (
                patch("app.chat.router.generate_sql_or_clarify", return_value=sql_mock),
                patch(
                    "app.chat.router.check_intent",
                    return_value=(
                        {"name": "intent", "passed": False, "reason": "SQL returns products, not revenue."},
                        "Rejected because the SQL does not calculate total revenue.",
                    ),
                ),
                patch("app.chat.router.execute_certified_query") as mock_exec,
            ):
                res = client.post("/api/chat/ask", json={"question": question})
            assert res.status_code == 200
            data = res.json()
            assert data["verdict"] == "rejected"
            assert mock_exec.call_count == 0
    finally:
        _cleanup_questions(prefix)
