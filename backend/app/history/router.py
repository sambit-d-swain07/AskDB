"""History APIs (user own / admin all) and admin business terms management."""

from __future__ import annotations

import json
import re
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.auth.dependencies import get_current_user, require_roles
from app.certify import check_safety
from app.db.models import BusinessTerm, QueryHistory, User
from app.db.session import get_db
from app.execute import QueryCertificationError, execute_certified_query
from sqlalchemy.exc import DBAPIError

history_router = APIRouter(prefix="/api/history", tags=["history"])
terms_router = APIRouter(prefix="/api/terms", tags=["terms"])

_TERM_PATTERN = re.compile(r"^[a-zA-Z][a-zA-Z0-9_]*$")


class CheckOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    check_name: str
    passed: bool
    reason: str | None


class HistoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    session_id: str | None = None
    user_email: str | None = None
    user_role: str | None = None
    question: str
    sql: str
    verdict: str
    created_at: datetime
    checks: list[CheckOut] = Field(default_factory=list)


class SessionSummaryOut(BaseModel):
    session_id: str
    title: str
    created_at: datetime
    updated_at: datetime
    message_count: int
    latest_verdict: str


class BusinessTermIn(BaseModel):
    term: str = Field(min_length=1, max_length=100)
    meaning: str = Field(min_length=1, max_length=1000)
    sql_expression: str = Field(min_length=1, max_length=1000)


class BusinessTermOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    term: str
    meaning: str
    sql_expression: str


def _serialize_history(item: QueryHistory, user: User | None = None) -> dict:
    owner = user or item.user
    return {
        "id": item.id,
        "user_id": item.user_id,
        "session_id": item.session_id,
        "user_email": owner.email if owner else None,
        "user_role": owner.role if owner else None,
        "question": item.question,
        "sql": item.sql,
        "verdict": item.verdict,
        "created_at": item.created_at,
        "checks": [
            {
                "id": c.id,
                "check_name": c.check_name,
                "passed": c.passed,
                "reason": c.reason,
            }
            for c in item.checks
        ],
    }


def _effective_session_id(item: QueryHistory) -> str:
    return item.session_id or f"legacy-{item.id}"


def _build_open_turn(item: QueryHistory, current_user: User) -> dict:
    """Format a saved history row for /chat; re-executes ONLY certified SQL read-only."""
    sid = _effective_session_id(item)
    checks = [
        {"name": c.check_name, "passed": bool(c.passed), "reason": c.reason}
        for c in item.checks
    ]

    if item.verdict == "needs_clarification":
        clarify_q = None
        options = []
        for c in item.checks:
            if c.check_name == "clarification" and c.reason:
                try:
                    parsed = json.loads(c.reason)
                    clarify_q = parsed.get("question")
                    options = parsed.get("options") or []
                except Exception:
                    clarify_q = c.reason
        return {
            "type": "clarify",
            "verdict": "needs_clarification",
            "question": item.question,
            "explanation": clarify_q or "This question needed clarification.",
            "options": options,
            "sql": None,
            "checks": [],
            "history_id": item.id,
            "session_id": sid,
            "retried": False,
        }

    if item.verdict != "certified" or not item.sql:
        failed = [f"{c['name']}: {c['reason']}" for c in checks if not c["passed"]]
        return {
            "type": "rejected",
            "verdict": "rejected",
            "question": item.question,
            "sql": item.sql or None,
            "explanation": (
                "; ".join(failed)
                if failed
                else "This query was rejected and cannot be executed."
            ),
            "checks": checks,
            "history_id": item.id,
            "session_id": sid,
            "retried": False,
        }

    # Re-execute using the current user's read-only role engine (never DATABASE_URL).
    try:
        result = execute_certified_query(item.sql, current_user.role)
    except QueryCertificationError as exc:
        return {
            "type": "rejected",
            "verdict": "rejected",
            "question": item.question,
            "sql": item.sql,
            "explanation": str(exc),
            "checks": exc.checks,
            "history_id": item.id,
            "session_id": sid,
            "retried": False,
        }
    except DBAPIError:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Query execution failed or timed out.",
        )

    intent_reason = next(
        (c["reason"] for c in checks if c["name"] == "intent" and c.get("reason")),
        "Re-run of your certified query from history.",
    )
    return {
        "type": "result",
        "verdict": "certified",
        "question": item.question,
        "sql": item.sql,
        "explanation": intent_reason,
        "checks": checks,
        "columns": result["columns"],
        "rows": result["rows"],
        "row_count": result["row_count"],
        "truncated": result["truncated"],
        "history_id": item.id,
        "session_id": sid,
        "retried": False,
    }


def _validate_term_expression(sql_expression: str) -> None:
    expr = sql_expression.strip()
    if not expr:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="SQL expression cannot be empty.",
        )
    if ";" in expr:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="SQL expression must not contain semicolons.",
        )
    safety = check_safety(f"SELECT {expr} AS value FROM v_sales_summary")
    if not safety["passed"]:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail=f"Invalid SQL expression: {safety['reason']}",
        )


@history_router.get("", response_model=list[HistoryOut])
def list_my_history(
    limit: int = Query(default=50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    rows = db.scalars(
        select(QueryHistory)
        .options(selectinload(QueryHistory.checks))
        .where(QueryHistory.user_id == current_user.id)
        .order_by(QueryHistory.created_at.desc(), QueryHistory.id.desc())
        .limit(limit)
    ).all()
    return [_serialize_history(r, current_user) for r in rows]


@history_router.get("/admin/all", response_model=list[HistoryOut])
def list_all_history(
    limit: int = Query(default=100, ge=1, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    rows = db.scalars(
        select(QueryHistory)
        .options(selectinload(QueryHistory.checks), selectinload(QueryHistory.user))
        .order_by(QueryHistory.created_at.desc(), QueryHistory.id.desc())
        .limit(limit)
    ).all()
    return [_serialize_history(r) for r in rows]


@history_router.get("/sessions", response_model=list[SessionSummaryOut])
def list_my_sessions(
    limit: int = Query(default=30, ge=1, le=100),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Return one sidebar entry per conversation session for the current user."""
    rows = db.scalars(
        select(QueryHistory)
        .where(QueryHistory.user_id == current_user.id)
        .order_by(QueryHistory.id.desc())
        .limit(500)
    ).all()

    grouped: dict[str, list[QueryHistory]] = {}
    for row in rows:
        sid = _effective_session_id(row)
        grouped.setdefault(sid, []).append(row)

    sessions: list[tuple[datetime, int, dict]] = []
    for sid, items in grouped.items():
        # items are currently newest-first; sort oldest-first to find title cleanly
        ordered = sorted(items, key=lambda x: x.id)
        first = ordered[0]
        latest = ordered[-1]
        sessions.append(
            (
                latest.created_at,
                latest.id,
                {
                    "session_id": sid,
                    "title": first.question,
                    "created_at": first.created_at,
                    "updated_at": latest.created_at,
                    "message_count": len(ordered),
                    "latest_verdict": latest.verdict,
                },
            )
        )

    sessions.sort(key=lambda entry: (entry[0], entry[1]), reverse=True)
    return [entry[2] for entry in sessions[:limit]]


@history_router.post("/sessions/{session_id}/open")
def open_session_in_chat(
    session_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Load all turns of a conversation session in chronological order."""
    sid = session_id.strip()
    if not sid:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation session not found.",
        )

    if sid.startswith("legacy-"):
        raw_id = sid.removeprefix("legacy-")
        if not raw_id.isdigit():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation session not found.",
            )
        item = db.scalar(
            select(QueryHistory)
            .options(selectinload(QueryHistory.checks))
            .where(QueryHistory.id == int(raw_id))
        )
        items = [item] if item else []
    else:
        items = list(
            db.scalars(
                select(QueryHistory)
                .options(selectinload(QueryHistory.checks))
                .where(QueryHistory.session_id == sid)
                .order_by(QueryHistory.id.asc())
            ).all()
        )

    if not items:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation session not found.",
        )

    if current_user.role != "admin" and any(i.user_id != current_user.id for i in items):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation session not found.",
        )

    turns = [_build_open_turn(item, current_user) for item in items]
    return {
        "session_id": sid,
        "title": items[0].question,
        "turns": turns,
    }


@history_router.get("/{history_id}", response_model=HistoryOut)
def get_history_item(
    history_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    item = db.scalar(
        select(QueryHistory)
        .options(selectinload(QueryHistory.checks), selectinload(QueryHistory.user))
        .where(QueryHistory.id == history_id)
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="History item not found.")
    if current_user.role != "admin" and item.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="History item not found.")
    return _serialize_history(item)


@history_router.post("/{history_id}/rerun")
def open_history_in_chat(
    history_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Open a saved history item in /chat; re-executes ONLY certified SQL read-only."""
    item = db.scalar(
        select(QueryHistory)
        .options(selectinload(QueryHistory.checks), selectinload(QueryHistory.user))
        .where(QueryHistory.id == history_id)
    )
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="History item not found.")
    if current_user.role != "admin" and item.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="History item not found.")
    return _build_open_turn(item, current_user)


@terms_router.get("", response_model=list[BusinessTermOut])
def list_terms(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin", "manager")),
):
    return list(db.scalars(select(BusinessTerm).order_by(BusinessTerm.term.asc())).all())


@terms_router.post("", response_model=BusinessTermOut, status_code=status.HTTP_201_CREATED)
def create_term(
    payload: BusinessTermIn,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    term_name = payload.term.strip().lower()
    if not _TERM_PATTERN.match(term_name):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_CONTENT,
            detail="Term name must start with a letter and contain only letters, numbers, or underscores.",
        )
    _validate_term_expression(payload.sql_expression)

    if db.get(BusinessTerm, term_name):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Business term '{term_name}' already exists.",
        )

    term = BusinessTerm(
        term=term_name,
        meaning=payload.meaning.strip(),
        sql_expression=payload.sql_expression.strip(),
    )
    db.add(term)
    db.commit()
    db.refresh(term)
    return term


@terms_router.put("/{term_name}", response_model=BusinessTermOut)
def update_term(
    term_name: str,
    payload: BusinessTermIn,
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    key = term_name.strip().lower()
    term = db.get(BusinessTerm, key)
    if not term:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Business term not found.")
    _validate_term_expression(payload.sql_expression)

    term.meaning = payload.meaning.strip()
    term.sql_expression = payload.sql_expression.strip()
    db.commit()
    db.refresh(term)
    return term
