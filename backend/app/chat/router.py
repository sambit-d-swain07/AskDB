"""Chat endpoints: ask & clarify -> full 6-check certification -> read-only execute."""

from __future__ import annotations

import json
import re
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from app.ai import AIServiceError, check_intent, generate_sql_or_clarify
from app.auth.dependencies import get_current_user
from app.certify import certify_sql, check_business_logic, check_cost
from app.db.models import BusinessTerm, CertificationCheck, QueryHistory, User
from app.db.session import get_db
from app.execute import QueryCertificationError, execute_certified_query

chat_router = APIRouter(prefix="/api/chat", tags=["chat"])


class AskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=1000)
    session_id: str | None = Field(default=None, max_length=64)


class ClarifyRequest(BaseModel):
    history_id: int
    choice: str = Field(min_length=1, max_length=500)


def _save_attempt(
    db: Session,
    *,
    user_id: int,
    session_id: str,
    question: str,
    sql: str,
    verdict: str,
    checks: list[dict],
) -> int:
    history = QueryHistory(
        user_id=user_id,
        session_id=session_id,
        question=question,
        sql=sql,
        verdict=verdict,
    )
    db.add(history)
    db.flush()

    for chk in checks:
        db.add(
            CertificationCheck(
                history_id=history.id,
                check_name=chk["name"],
                passed=bool(chk["passed"]),
                reason=chk.get("reason"),
            )
        )
    db.commit()
    return history.id


def _load_business_terms(db: Session, role: str) -> list[dict[str, str]]:
    """Return only business terms the role is allowed to see."""
    if role == "employee":
        # Employees only have product catalog & stock views, never sales/revenue terms.
        return []
    terms = db.scalars(select(BusinessTerm).order_by(BusinessTerm.term.asc())).all()
    return [
        {
            "term": t.term,
            "meaning": t.meaning,
            "sql_expression": t.sql_expression,
        }
        for t in terms
    ]


_WRITE_INTENT_PATTERN = re.compile(
    r"\b(delete|drop|truncate|remove|erase|insert|update|alter|modify|edit|change|overwrite|reset|wipe)\b"
    r"(?:\s+\S+){0,5}\s+"
    r"\b(data|rows?|records?|table|tables|database|db|products?|customers?|sales?|users?|prices?|stock|entries|entry|schema|column|columns|orders?|terms?|passwords?|it)\b"
    r"|\b(delete\s+from|drop\s+table|truncate\s+table|insert\s+into|update\s+\w+\s+set|alter\s+table|create\s+table)\b",
    re.IGNORECASE,
)

_EMPLOYEE_RESTRICTED_PATTERN = re.compile(
    r"\b(revenue|sales?|sold|orders?|customers?|earnings?|turnover|profit)\b",
    re.IGNORECASE,
)


def _should_retry_schema_only(checks: list[dict]) -> str | None:
    by_name = {c["name"]: c for c in checks}
    safety_ok = by_name.get("safety", {}).get("passed", False)
    permission_ok = by_name.get("permission", {}).get("passed", False)
    schema_chk = by_name.get("schema", {})
    if safety_ok and permission_ok and not schema_chk.get("passed", True):
        return schema_chk.get("reason") or "Schema validation failed."
    return None


def _run_full_pipeline(
    question: str,
    current_user: User,
    db: Session,
    *,
    session_id: str,
    original_question: str | None = None,
) -> dict:
    business_terms = _load_business_terms(db, current_user.role)
    stored_question = original_question or question

    # Reject write/delete requests immediately for all roles without calling Gemini.
    if _WRITE_INTENT_PATTERN.search(question):
        reason = "AskDB is read-only. You cannot delete, insert, update, or modify data."
        checks = [{"name": "safety", "passed": False, "reason": reason}]
        history_id = _save_attempt(
            db,
            user_id=current_user.id,
            session_id=session_id,
            question=stored_question,
            sql="",
            verdict="rejected",
            checks=checks,
        )
        return {
            "type": "rejected",
            "verdict": "rejected",
            "sql": None,
            "explanation": reason,
            "checks": checks,
            "history_id": history_id,
            "session_id": session_id,
            "retried": False,
        }

    # Reject restricted employee requests immediately instead of asking clarifying questions.
    if current_user.role == "employee" and _EMPLOYEE_RESTRICTED_PATTERN.search(question):
        reason = (
            "Your role ('employee') only has access to product catalog and stock views. "
            "Sales, revenue, and customer data are restricted."
        )
        checks = [{"name": "permission", "passed": False, "reason": reason}]
        history_id = _save_attempt(
            db,
            user_id=current_user.id,
            session_id=session_id,
            question=stored_question,
            sql="",
            verdict="rejected",
            checks=checks,
        )
        return {
            "type": "rejected",
            "verdict": "rejected",
            "sql": None,
            "explanation": reason,
            "checks": checks,
            "history_id": history_id,
            "session_id": session_id,
            "retried": False,
        }

    try:
        ai_resp = generate_sql_or_clarify(question, current_user.role, business_terms)
    except AIServiceError as exc:
        _save_attempt(
            db,
            user_id=current_user.id,
            session_id=session_id,
            question=stored_question,
            sql="",
            verdict="rejected",
            checks=[{"name": "ai", "passed": False, "reason": exc.message}],
        )
        raise HTTPException(status_code=exc.status_code, detail=exc.message)

    if ai_resp.type == "clarify":
        clarify_reason = json.dumps(
            {"question": ai_resp.question, "options": ai_resp.options}
        )
        history_id = _save_attempt(
            db,
            user_id=current_user.id,
            session_id=session_id,
            question=stored_question,
            sql="",
            verdict="needs_clarification",
            checks=[{"name": "clarification", "passed": False, "reason": clarify_reason}],
        )
        return {
            "type": "clarify",
            "verdict": "needs_clarification",
            "question": ai_resp.question,
            "options": ai_resp.options,
            "sql": None,
            "explanation": ai_resp.question,
            "checks": [],
            "history_id": history_id,
            "session_id": session_id,
            "retried": False,
        }

    sql = ai_resp.sql or ""
    core_passed, checks = certify_sql(sql, current_user.role)
    retried = False

    if not core_passed:
        schema_reason = _should_retry_schema_only(checks)
        if schema_reason is not None:
            _save_attempt(
                db,
                user_id=current_user.id,
                session_id=session_id,
                question=stored_question,
                sql=sql,
                verdict="rejected",
                checks=checks,
            )
            retried = True
            try:
                retry_resp = generate_sql_or_clarify(
                    question,
                    current_user.role,
                    business_terms,
                    schema_feedback=schema_reason,
                )
            except AIServiceError as exc:
                _save_attempt(
                    db,
                    user_id=current_user.id,
                    session_id=session_id,
                    question=stored_question,
                    sql="",
                    verdict="rejected",
                    checks=[{"name": "ai", "passed": False, "reason": exc.message}],
                )
                raise HTTPException(status_code=exc.status_code, detail=exc.message)

            if retry_resp.type == "clarify":
                clarify_reason = json.dumps(
                    {"question": retry_resp.question, "options": retry_resp.options}
                )
                history_id = _save_attempt(
                    db,
                    user_id=current_user.id,
                    session_id=session_id,
                    question=stored_question,
                    sql="",
                    verdict="needs_clarification",
                    checks=[
                        {"name": "clarification", "passed": False, "reason": clarify_reason}
                    ],
                )
                return {
                    "type": "clarify",
                    "verdict": "needs_clarification",
                    "question": retry_resp.question,
                    "options": retry_resp.options,
                    "sql": None,
                    "explanation": retry_resp.question,
                    "checks": [],
                    "history_id": history_id,
                    "session_id": session_id,
                    "retried": True,
                }

            sql = retry_resp.sql or ""
            core_passed, checks = certify_sql(sql, current_user.role)

    if not core_passed:
        failed_reasons = [f"{c['name']}: {c['reason']}" for c in checks if not c["passed"]]
        explanation = "Query rejected before execution: " + "; ".join(failed_reasons)
        history_id = _save_attempt(
            db,
            user_id=current_user.id,
            session_id=session_id,
            question=stored_question,
            sql=sql,
            verdict="rejected",
            checks=checks,
        )
        return {
            "type": "rejected",
            "verdict": "rejected",
            "sql": sql,
            "explanation": explanation,
            "checks": checks,
            "history_id": history_id,
            "session_id": session_id,
            "retried": retried,
        }

    # Run Phase 6 certification checks: business_logic, cost (EXPLAIN JSON), intent (separate Gemini call)
    biz_check = check_business_logic(sql, business_terms)
    cost_check = check_cost(sql, current_user.role)
    intent_check, intent_explanation = check_intent(
        question, sql, current_user.role, business_terms
    )
    all_checks = [*checks, biz_check, cost_check, intent_check]
    all_passed = all(c["passed"] for c in all_checks)

    if not all_passed:
        failed_reasons = [
            f"{c['name']}: {c['reason']}" for c in all_checks if not c["passed"]
        ]
        explanation = intent_explanation or (
            "Query rejected before execution: " + "; ".join(failed_reasons)
        )
        history_id = _save_attempt(
            db,
            user_id=current_user.id,
            session_id=session_id,
            question=stored_question,
            sql=sql,
            verdict="rejected",
            checks=all_checks,
        )
        return {
            "type": "rejected",
            "verdict": "rejected",
            "sql": sql,
            "explanation": explanation,
            "checks": all_checks,
            "history_id": history_id,
            "session_id": session_id,
            "retried": retried,
        }

    history_id = _save_attempt(
        db,
        user_id=current_user.id,
        session_id=session_id,
        question=stored_question,
        sql=sql,
        verdict="certified",
        checks=all_checks,
    )

    try:
        result = execute_certified_query(sql, current_user.role)
    except QueryCertificationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
    except DBAPIError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Query execution failed or timed out.",
        )

    return {
        "type": "result",
        "verdict": "certified",
        "sql": sql,
        "explanation": intent_explanation,
        "checks": all_checks,
        "columns": result["columns"],
        "rows": result["rows"],
        "row_count": result["row_count"],
        "truncated": result["truncated"],
        "history_id": history_id,
        "session_id": session_id,
        "retried": retried,
    }


@chat_router.post("/ask")
def ask_question(
    payload: AskRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    question = payload.question.strip()
    if not question:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Question cannot be empty.",
        )
    sid = (payload.session_id or "").strip() or uuid.uuid4().hex
    if payload.session_id:
        foreign_row = db.scalar(
            select(QueryHistory.id)
            .where(QueryHistory.session_id == sid, QueryHistory.user_id != current_user.id)
            .limit(1)
        )
        if foreign_row is not None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation session not found.",
            )
    return _run_full_pipeline(question, current_user, db, session_id=sid)


@chat_router.post("/clarify")
def clarify_question(
    payload: ClarifyRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    choice = payload.choice.strip()
    if not choice:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Clarification choice cannot be empty.",
        )

    orig = db.scalar(
        select(QueryHistory).where(
            QueryHistory.id == payload.history_id,
            QueryHistory.user_id == current_user.id,
            QueryHistory.verdict == "needs_clarification",
        )
    )
    if orig is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Clarification context not found.",
        )

    sid = orig.session_id
    if not sid:
        sid = f"legacy-{orig.id}"
        orig.session_id = sid
        db.commit()

    combined_question = f"{orig.question} (Clarification: {choice})"
    return _run_full_pipeline(
        combined_question,
        current_user,
        db,
        session_id=sid,
        original_question=combined_question,
    )
