"""History APIs (user own / admin all) and admin business terms management."""

from __future__ import annotations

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
    user_email: str | None = None
    user_role: str | None = None
    question: str
    sql: str
    verdict: str
    created_at: datetime
    checks: list[CheckOut] = Field(default_factory=list)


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
