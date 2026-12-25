"""Chat endpoints: ask & clarify -> full 6-check certification -> read-only execute."""

from __future__ import annotations

import json
import re
import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session, selectinload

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


MAX_CLARIFICATIONS = 2


def _extract_clarify_question(checks: list[CertificationCheck]) -> str | None:
    for c in checks:
        if c.check_name == "clarification" and c.reason:
            try:
                parsed = json.loads(c.reason)
                q = parsed.get("question")
                if q:
                    return str(q).strip()
            except Exception:
                return c.reason.strip()
    return None


def _normalize_text(text: str | None) -> str:
    return re.sub(r"\s+", " ", (text or "").strip().lower())


def _load_session_context(
    db: Session,
    user_id: int,
    session_id: str,
    *,
    current_reply: str | None = None,
) -> dict | None:
    """Build per-user conversation context from query_history. Never includes data rows."""
    rows = list(
        db.scalars(
            select(QueryHistory)
            .options(selectinload(QueryHistory.checks))
            .where(QueryHistory.user_id == user_id, QueryHistory.session_id == session_id)
            .order_by(QueryHistory.id.asc())
        ).all()
    )
    if not rows:
        return None

    last_certified_sql = next(
        (r.sql for r in reversed(rows) if r.verdict == "certified" and r.sql),
        None,
    )

    # Track clarifications only in the active chain since the last certified answer.
    chain_start = 0
    for idx, r in enumerate(rows):
        if r.verdict == "certified":
            chain_start = idx + 1
    active_chain = rows[chain_start:]

    clarifications: list[dict[str, str | None]] = []
    for i, r in enumerate(active_chain):
        if r.verdict == "needs_clarification":
            asked = _extract_clarify_question(r.checks) or r.question
            answer = None
            if i + 1 < len(active_chain):
                answer = active_chain[i + 1].question
            elif current_reply:
                answer = current_reply
            clarifications.append({"asked": asked, "answer": answer})

    clarification_count = len(clarifications)
    remaining = max(0, MAX_CLARIFICATIONS - clarification_count)
    original_question = active_chain[0].question if active_chain else rows[0].question

    recent_turns = [
        {"question": r.question, "verdict": r.verdict}
        for r in rows[-6:]
    ]

    return {
        "original_question": original_question,
        "clarifications": clarifications,
        "clarification_count": clarification_count,
        "clarifications_remaining": remaining,
        "asked_questions_norm": {_normalize_text(c["asked"]) for c in clarifications},
        "last_certified_sql": last_certified_sql,
        "recent_turns": recent_turns,
    }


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
    conversation_context: dict | None = None,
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
            "assumption": None,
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
            "assumption": None,
            "checks": checks,
            "history_id": history_id,
            "session_id": session_id,
            "retried": False,
        }

    remaining = (
        conversation_context.get("clarifications_remaining", MAX_CLARIFICATIONS)
        if conversation_context
        else MAX_CLARIFICATIONS
    )
    asked_norm = (
        conversation_context.get("asked_questions_norm", set())
        if conversation_context
        else set()
    )
    force_answer = remaining <= 0

    try:
        ai_resp = generate_sql_or_clarify(
            question,
            current_user.role,
            business_terms,
            conversation_context=conversation_context,
            force_answer=force_answer,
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

    # Guardrail: never repeat an already-asked clarification and never exceed MAX_CLARIFICATIONS.
    if ai_resp.type == "clarify":
        is_repeat = _normalize_text(ai_resp.question) in asked_norm
        if force_answer or is_repeat:
            try:
                forced_resp = generate_sql_or_clarify(
                    question,
                    current_user.role,
                    business_terms,
                    conversation_context=conversation_context,
                    force_answer=True,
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

            if forced_resp.type == "sql":
                ai_resp = forced_resp
                if not ai_resp.assumption:
                    ai_resp.assumption = "Answered using a sensible default after clarification limit was reached."
            else:
                reason = (
                    "Could not generate a clear SQL query after reaching the clarification limit. "
                    "Please rephrase with the exact metric or filter you want."
                )
                checks = [{"name": "clarification", "passed": False, "reason": reason}]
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
                    "assumption": None,
                    "checks": checks,
                    "history_id": history_id,
                    "session_id": session_id,
                    "retried": False,
                }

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
            "assumption": None,
            "checks": [],
            "history_id": history_id,
            "session_id": session_id,
            "retried": False,
        }

    assumption = (ai_resp.assumption or "").strip() or None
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
                    conversation_context=conversation_context,
                    force_answer=force_answer,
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
                    "assumption": None,
                    "checks": [],
                    "history_id": history_id,
                    "session_id": session_id,
                    "retried": True,
                }

            assumption = (retry_resp.assumption or "").strip() or assumption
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
            "assumption": assumption,
            "checks": checks,
            "history_id": history_id,
            "session_id": session_id,
            "retried": retried,
        }

    # Run all remaining certification checks: business_logic, cost (EXPLAIN JSON), intent (separate Gemini call)
    biz_check = check_business_logic(sql, business_terms)
    cost_check = check_cost(sql, current_user.role)
    intent_check, intent_explanation = check_intent(
        question,
        sql,
        current_user.role,
        business_terms,
        conversation_context=conversation_context,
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
            "assumption": assumption,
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

    final_explanation = intent_explanation
    if assumption:
        final_explanation = (
            f"Assumption: {assumption} {intent_explanation}".strip()
            if intent_explanation
            else f"Assumption: {assumption}"
        )

    return {
        "type": "result",
        "verdict": "certified",
        "sql": sql,
        "explanation": final_explanation,
        "assumption": assumption,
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
    context = None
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
        context = _load_session_context(
            db, current_user.id, sid, current_reply=question
        )
    return _run_full_pipeline(
        question,
        current_user,
        db,
        session_id=sid,
        conversation_context=context,
    )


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

    context = _load_session_context(db, current_user.id, sid, current_reply=choice)
    combined_question = f"{orig.question} (Clarification: {choice})"
    return _run_full_pipeline(
        combined_question,
        current_user,
        db,
        session_id=sid,
        original_question=combined_question,
        conversation_context=context,
    )
