"""Chat endpoint: NL question -> Gemini -> certify -> read-only execute -> history."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.exc import DBAPIError
from sqlalchemy.orm import Session

from app.ai import AIServiceError, generate_sql_or_clarify
from app.auth.dependencies import get_current_user
from app.certify import certify_sql
from app.db.models import BusinessTerm, CertificationCheck, QueryHistory, User
from app.db.session import get_db
from app.execute import QueryCertificationError, execute_certified_query

chat_router = APIRouter(prefix="/api/chat", tags=["chat"])


class AskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=1000)


def _save_attempt(
    db: Session,
    *,
    user_id: int,
    question: str,
    sql: str,
    verdict: str,
    checks: list[dict],
) -> int:
    history = QueryHistory(
        user_id=user_id,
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


def _load_business_terms(db: Session) -> list[dict[str, str]]:
    terms = db.scalars(select(BusinessTerm).order_by(BusinessTerm.term.asc())).all()
    return [
        {
            "term": t.term,
            "meaning": t.meaning,
            "sql_expression": t.sql_expression,
        }
        for t in terms
    ]


def _should_retry_schema_only(checks: list[dict]) -> str | None:
    by_name = {c["name"]: c for c in checks}
    safety_ok = by_name.get("safety", {}).get("passed", False)
    permission_ok = by_name.get("permission", {}).get("passed", False)
    schema_chk = by_name.get("schema", {})
    if safety_ok and permission_ok and not schema_chk.get("passed", True):
        return schema_chk.get("reason") or "Schema validation failed."
    return None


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

    business_terms = _load_business_terms(db)

    try:
        ai_resp = generate_sql_or_clarify(question, current_user.role, business_terms)
    except AIServiceError as exc:
        _save_attempt(
            db,
            user_id=current_user.id,
            question=question,
            sql="",
            verdict="ai_error",
            checks=[],
        )
        raise HTTPException(status_code=exc.status_code, detail=exc.message)

    if ai_resp.type == "clarify":
        history_id = _save_attempt(
            db,
            user_id=current_user.id,
            question=question,
            sql="",
            verdict="clarify",
            checks=[],
        )
        return {
            "type": "clarify",
            "question": ai_resp.question,
            "options": ai_resp.options,
            "verdict": "clarify",
            "checks": [],
            "history_id": history_id,
            "retried": False,
        }

    sql = ai_resp.sql or ""
    passed, checks = certify_sql(sql, current_user.role)
    history_id = _save_attempt(
        db,
        user_id=current_user.id,
        question=question,
        sql=sql,
        verdict="passed" if passed else "rejected",
        checks=checks,
    )
    retried = False

    if not passed:
        schema_reason = _should_retry_schema_only(checks)
        if schema_reason is not None:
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
                    question=question,
                    sql="",
                    verdict="ai_error",
                    checks=[],
                )
                raise HTTPException(status_code=exc.status_code, detail=exc.message)

            if retry_resp.type == "clarify":
                history_id = _save_attempt(
                    db,
                    user_id=current_user.id,
                    question=question,
                    sql="",
                    verdict="clarify",
                    checks=[],
                )
                return {
                    "type": "clarify",
                    "question": retry_resp.question,
                    "options": retry_resp.options,
                    "verdict": "clarify",
                    "checks": [],
                    "history_id": history_id,
                    "retried": True,
                }

            sql = retry_resp.sql or ""
            passed, checks = certify_sql(sql, current_user.role)
            history_id = _save_attempt(
                db,
                user_id=current_user.id,
                question=question,
                sql=sql,
                verdict="passed" if passed else "rejected",
                checks=checks,
            )

    if not passed:
        return {
            "type": "rejected",
            "sql": sql,
            "verdict": "rejected",
            "checks": checks,
            "history_id": history_id,
            "retried": retried,
        }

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
        "sql": sql,
        "verdict": "passed",
        "checks": checks,
        "columns": result["columns"],
        "rows": result["rows"],
        "row_count": result["row_count"],
        "truncated": result["truncated"],
        "history_id": history_id,
        "retried": retried,
    }
