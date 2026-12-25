"""Tests for per-user conversation context, anti-repeat, and 2-clarification cap."""

from __future__ import annotations

import os
import uuid
from pathlib import Path
from unittest.mock import patch

from dotenv import load_dotenv
from fastapi.testclient import TestClient
from sqlalchemy import delete, select

from app.ai.generator import AIResponse, build_intent_prompt, build_prompt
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


def _cleanup_session(session_id: str | None) -> None:
    if not session_id:
        return
    with SessionLocal() as db:
        ids = list(
            db.scalars(
                select(QueryHistory.id).where(QueryHistory.session_id == session_id)
            ).all()
        )
        if ids:
            db.execute(
                delete(CertificationCheck).where(CertificationCheck.history_id.in_(ids))
            )
            db.execute(delete(QueryHistory).where(QueryHistory.id.in_(ids)))
            db.commit()


def test_build_prompt_and_intent_prompt_include_context_without_data_rows():
    ctx = {
        "original_question": "Show the best products",
        "clarifications": [
            {"asked": "Which metric?", "answer": "by revenue"},
        ],
        "clarifications_remaining": 1,
        "last_certified_sql": "SELECT id, name FROM v_product_catalog",
        "recent_turns": [{"question": "Show the best products", "verdict": "needs_clarification"}],
    }
    prompt = build_prompt(
        "only electronics",
        frozenset({"v_product_catalog"}),
        [],
        conversation_context=ctx,
        force_answer=True,
    )
    assert "<conversation_context>" in prompt
    assert "Original question: Show the best products" in prompt
    assert "DO NOT repeat these" in prompt
    assert "Which metric?" in prompt
    assert "by revenue" in prompt
    assert "Last certified SQL: SELECT id, name FROM v_product_catalog" in prompt
    assert "Clarifications remaining: 1" in prompt
    assert "clarification limit (2)" in prompt

    ip = build_intent_prompt(
        "only electronics",
        "SELECT id, name FROM v_product_catalog WHERE category = 'Electronics'",
        frozenset({"v_product_catalog"}),
        [],
        conversation_context=ctx,
    )
    assert "<conversation_context>" in ip
    assert "Last certified SQL: SELECT id, name FROM v_product_catalog" in ip


def test_typed_followup_receives_context_and_runs_all_6_checks():
    tag = uuid.uuid4().hex[:8]
    sid = None
    try:
        with TestClient(app) as client:
            _login(client, "manager@gmail.com", "SEED_MANAGER_PASSWORD")

            # Turn 1: certified query sets last_certified_sql
            with (
                patch(
                    "app.chat.router.generate_sql_or_clarify",
                    return_value=AIResponse(
                        type="sql",
                        sql="SELECT id, name, category, price, stock_quantity FROM v_product_catalog",
                    ),
                ),
                patch(
                    "app.chat.router.check_intent",
                    return_value=(
                        {"name": "intent", "passed": True, "reason": "Matches."},
                        "Lists all products.",
                    ),
                ),
            ):
                r1 = client.post("/api/chat/ask", json={"question": f"Show all products {tag}"})
            assert r1.status_code == 200
            d1 = r1.json()
            assert d1["verdict"] == "certified"
            sid = d1["session_id"]

            # Turn 2: typed follow-up receives last_certified_sql in conversation_context
            captured_ctx = {}

            def fake_gen(question, role, terms, **kwargs):
                captured_ctx["ctx"] = kwargs.get("conversation_context")
                return AIResponse(
                    type="sql",
                    sql="SELECT id, name, category, price, stock_quantity FROM v_product_catalog WHERE category = 'Electronics'",
                )

            with (
                patch("app.chat.router.generate_sql_or_clarify", side_effect=fake_gen),
                patch(
                    "app.chat.router.check_intent",
                    return_value=(
                        {"name": "intent", "passed": True, "reason": "Matches follow-up."},
                        "Filters products to Electronics.",
                    ),
                ),
            ):
                r2 = client.post(
                    "/api/chat/ask",
                    json={"question": "only electronics", "session_id": sid},
                )
            assert r2.status_code == 200
            d2 = r2.json()
            assert d2["verdict"] == "certified"
            assert d2["session_id"] == sid
            assert captured_ctx["ctx"] is not None
            assert "v_product_catalog" in (captured_ctx["ctx"]["last_certified_sql"] or "")
            check_names = {c["name"] for c in d2["checks"]}
            assert check_names == {
                "safety",
                "schema",
                "permission",
                "business_logic",
                "cost",
                "intent",
            }
    finally:
        _cleanup_session(sid)


def test_never_repeats_clarification_and_caps_at_two():
    tag = uuid.uuid4().hex[:8]
    sid = None
    try:
        with TestClient(app) as client:
            _login(client, "manager@gmail.com", "SEED_MANAGER_PASSWORD")

            # Clarification #1
            with patch(
                "app.chat.router.generate_sql_or_clarify",
                return_value=AIResponse(
                    type="clarify",
                    question="Which metric?",
                    options=["Revenue", "Units sold"],
                ),
            ):
                r1 = client.post("/api/chat/ask", json={"question": f"best products {tag}"})
            assert r1.status_code == 200
            assert r1.json()["verdict"] == "needs_clarification"
            sid = r1.json()["session_id"]

            # Attempt to repeat the exact same clarification -> server forces SQL with assumption
            calls = []

            def repeat_then_sql(question, role, terms, **kwargs):
                calls.append(kwargs.get("force_answer", False))
                if len(calls) == 1:
                    return AIResponse(type="clarify", question="which  metric?", options=["Revenue"])
                return AIResponse(
                    type="sql",
                    sql="SELECT id, name FROM v_product_catalog ORDER BY price DESC LIMIT 5",
                    assumption="Assumed top products by price.",
                )

            with (
                patch("app.chat.router.generate_sql_or_clarify", side_effect=repeat_then_sql),
                patch(
                    "app.chat.router.check_intent",
                    return_value=(
                        {"name": "intent", "passed": True, "reason": "Matches."},
                        "Returns top 5 products by price.",
                    ),
                ),
            ):
                r2 = client.post(
                    "/api/chat/ask",
                    json={"question": "something else", "session_id": sid},
                )
            assert r2.status_code == 200
            d2 = r2.json()
            assert calls == [False, True]
            assert d2["verdict"] == "certified"
            assert d2["assumption"] == "Assumed top products by price."
            assert "Assumption:" in d2["explanation"]
    finally:
        _cleanup_session(sid)


def test_third_turn_after_two_clarifications_forces_answer():
    tag = uuid.uuid4().hex[:8]
    sid = None
    try:
        with TestClient(app) as client:
            _login(client, "manager@gmail.com", "SEED_MANAGER_PASSWORD")

            # Clarification #1
            with patch(
                "app.chat.router.generate_sql_or_clarify",
                return_value=AIResponse(
                    type="clarify",
                    question="Which metric?",
                    options=["Revenue", "Units"],
                ),
            ):
                r1 = client.post("/api/chat/ask", json={"question": f"best items {tag}"})
            sid = r1.json()["session_id"]

            # Clarification #2 (different question)
            with patch(
                "app.chat.router.generate_sql_or_clarify",
                return_value=AIResponse(
                    type="clarify",
                    question="Which time range?",
                    options=["All time", "Last month"],
                ),
            ):
                r2 = client.post(
                    "/api/chat/ask",
                    json={"question": "not sure", "session_id": sid},
                )
            assert r2.json()["verdict"] == "needs_clarification"

            # Turn 3: limit reached (2 clarifications already asked) -> force_answer=True
            seen_force = []

            def forced_sql(question, role, terms, **kwargs):
                seen_force.append(kwargs.get("force_answer", False))
                return AIResponse(
                    type="sql",
                    sql="SELECT id, name FROM v_product_catalog ORDER BY id LIMIT 5",
                    assumption="Defaulted to listing 5 products from the catalog.",
                )

            with (
                patch("app.chat.router.generate_sql_or_clarify", side_effect=forced_sql),
                patch(
                    "app.chat.router.check_intent",
                    return_value=(
                        {"name": "intent", "passed": True, "reason": "Matches."},
                        "Lists 5 products.",
                    ),
                ),
            ):
                r3 = client.post(
                    "/api/chat/ask",
                    json={"question": "whatever", "session_id": sid},
                )
            assert r3.status_code == 200
            d3 = r3.json()
            assert seen_force == [True]
            assert d3["verdict"] == "certified"
            assert d3["assumption"]
    finally:
        _cleanup_session(sid)
