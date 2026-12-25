"""Tests verifying read-only DB role enforcement for askdb_manager and askdb_employee."""

from __future__ import annotations

import os
from pathlib import Path

import pytest
from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.exc import DBAPIError

BACKEND_DIR = Path(__file__).resolve().parents[1]
load_dotenv(BACKEND_DIR / ".env")


def _engine(env_var: str):
    url = os.getenv(env_var)
    if not url:
        pytest.skip(f"{env_var} is not configured")
    return create_engine(url, pool_pre_ping=True)


@pytest.fixture(scope="module")
def manager_engine():
    eng = _engine("MANAGER_DATABASE_URL")
    yield eng
    eng.dispose()


@pytest.fixture(scope="module")
def employee_engine():
    eng = _engine("EMPLOYEE_DATABASE_URL")
    yield eng
    eng.dispose()


@pytest.mark.parametrize(
    "view_name",
    [
        "v_product_catalog",
        "v_product_stock",
        "v_sales_summary",
        "v_monthly_revenue",
        "v_customer_sales",
        "v_business_terms",
    ],
)
def test_manager_can_read_business_views(manager_engine, view_name):
    with manager_engine.connect() as conn:
        rows = conn.execute(text(f"SELECT * FROM {view_name} LIMIT 1")).fetchall()
        assert len(rows) >= 1


@pytest.mark.parametrize("view_name", ["v_product_catalog", "v_product_stock"])
def test_employee_can_read_product_and_stock_views(employee_engine, view_name):
    with employee_engine.connect() as conn:
        rows = conn.execute(text(f"SELECT * FROM {view_name} LIMIT 1")).fetchall()
        assert len(rows) >= 1


@pytest.mark.parametrize(
    "relation",
    ["sales", "sale_items", "v_sales_summary", "v_monthly_revenue", "v_customer_sales", "users"],
)
def test_employee_cannot_read_restricted_relations(employee_engine, relation):
    with pytest.raises(DBAPIError):
        with employee_engine.connect() as conn:
            conn.execute(text(f"SELECT * FROM {relation} LIMIT 1"))


def test_manager_cannot_read_users(manager_engine):
    with pytest.raises(DBAPIError):
        with manager_engine.connect() as conn:
            conn.execute(text("SELECT * FROM users LIMIT 1"))


WRITE_STATEMENTS = [
    "INSERT INTO products (name, category, price, stock_quantity) VALUES ('X', 'Y', 1.00, 1)",
    "UPDATE products SET price = 1.00 WHERE id = 1",
    "DELETE FROM products WHERE id = 1",
    "INSERT INTO customers (name, email) VALUES ('X', 'x@example.com')",
    "UPDATE customers SET name = 'X' WHERE id = 1",
    "DELETE FROM customers WHERE id = 1",
    "DELETE FROM sales WHERE id = 1",
    "DELETE FROM users WHERE id = 1",
]


@pytest.mark.parametrize("sql_stmt", WRITE_STATEMENTS)
def test_manager_cannot_write(manager_engine, sql_stmt):
    with pytest.raises(DBAPIError):
        with manager_engine.begin() as conn:
            conn.execute(text(sql_stmt))


@pytest.mark.parametrize("sql_stmt", WRITE_STATEMENTS)
def test_employee_cannot_write(employee_engine, sql_stmt):
    with pytest.raises(DBAPIError):
        with employee_engine.begin() as conn:
            conn.execute(text(sql_stmt))
