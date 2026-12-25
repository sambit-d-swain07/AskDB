"""Create business views and least-privilege read-only PostgreSQL roles."""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv
from psycopg import sql
from sqlalchemy import create_engine, text

BACKEND_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BACKEND_DIR / ".env")

BUSINESS_VIEWS_SQL = """
CREATE OR REPLACE VIEW v_product_catalog AS
SELECT id, name, category, price, stock_quantity
FROM products;

CREATE OR REPLACE VIEW v_product_stock AS
SELECT id, name, category, stock_quantity, (stock_quantity > 0) AS in_stock
FROM products;

CREATE OR REPLACE VIEW v_sales_summary AS
SELECT
    s.id AS sale_id,
    s.sale_date,
    c.id AS customer_id,
    c.name AS customer_name,
    p.id AS product_id,
    p.name AS product_name,
    p.category,
    si.quantity,
    si.unit_price,
    (si.quantity * si.unit_price) AS revenue
FROM sales s
JOIN customers c ON c.id = s.customer_id
JOIN sale_items si ON si.sale_id = s.id
JOIN products p ON p.id = si.product_id;

CREATE OR REPLACE VIEW v_monthly_revenue AS
SELECT
    date_trunc('month', s.sale_date) AS month,
    COUNT(DISTINCT s.id) AS sale_count,
    SUM(si.quantity) AS units_sold,
    SUM(si.quantity * si.unit_price) AS revenue
FROM sales s
JOIN sale_items si ON si.sale_id = s.id
GROUP BY date_trunc('month', s.sale_date);

CREATE OR REPLACE VIEW v_customer_sales AS
SELECT
    c.id AS customer_id,
    c.name AS customer_name,
    c.email,
    COUNT(DISTINCT s.id) AS sale_count,
    COALESCE(SUM(si.quantity * si.unit_price), 0) AS total_revenue
FROM customers c
LEFT JOIN sales s ON s.customer_id = c.id
LEFT JOIN sale_items si ON si.sale_id = s.id
GROUP BY c.id, c.name, c.email;

CREATE OR REPLACE VIEW v_business_terms AS
SELECT term, meaning, sql_expression
FROM business_terms;
"""

MANAGER_VIEWS = [
    "v_product_catalog",
    "v_product_stock",
    "v_sales_summary",
    "v_monthly_revenue",
    "v_customer_sales",
    "v_business_terms",
]

EMPLOYEE_VIEWS = [
    "v_product_catalog",
    "v_product_stock",
]


def _upsert_role(conn, role_name: str, password: str) -> None:
    exists = conn.execute(
        text("SELECT 1 FROM pg_roles WHERE rolname = :name"),
        {"name": role_name},
    ).scalar()

    raw_conn = conn.connection.driver_connection
    if exists:
        stmt = sql.SQL(
            "ALTER ROLE {role} WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE "
            "NOREPLICATION NOBYPASSRLS PASSWORD {pwd}"
        ).format(role=sql.Identifier(role_name), pwd=sql.Literal(password))
    else:
        stmt = sql.SQL(
            "CREATE ROLE {role} WITH LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE "
            "NOREPLICATION NOBYPASSRLS PASSWORD {pwd}"
        ).format(role=sql.Identifier(role_name), pwd=sql.Literal(password))

    with raw_conn.cursor() as cur:
        cur.execute(stmt)
        cur.execute(
            sql.SQL("ALTER ROLE {role} SET default_transaction_read_only = on").format(
                role=sql.Identifier(role_name)
            )
        )


def _apply_grants(conn, role_name: str, allowed_views: list[str]) -> None:
    raw_conn = conn.connection.driver_connection
    role_id = sql.Identifier(role_name)

    with raw_conn.cursor() as cur:
        cur.execute(sql.SQL("REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM {}").format(role_id))
        cur.execute(sql.SQL("REVOKE ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public FROM {}").format(role_id))
        cur.execute(sql.SQL("REVOKE ALL PRIVILEGES ON SCHEMA public FROM {}").format(role_id))
        cur.execute(sql.SQL("GRANT USAGE ON SCHEMA public TO {}").format(role_id))
        for view in allowed_views:
            cur.execute(
                sql.SQL("GRANT SELECT ON TABLE public.{view} TO {role}").format(
                    view=sql.Identifier(view), role=role_id
                )
            )


def main() -> None:
    admin_url = os.getenv("POSTGRES_ADMIN_URL") or os.getenv("DATABASE_URL")
    manager_pwd = os.getenv("ASKDB_MANAGER_DB_PASSWORD")
    employee_pwd = os.getenv("ASKDB_EMPLOYEE_DB_PASSWORD")

    if not admin_url:
        raise RuntimeError("POSTGRES_ADMIN_URL or DATABASE_URL is not set.")
    if not manager_pwd or "REPLACE_WITH" in manager_pwd:
        raise RuntimeError("ASKDB_MANAGER_DB_PASSWORD is missing or a placeholder.")
    if not employee_pwd or "REPLACE_WITH" in employee_pwd:
        raise RuntimeError("ASKDB_EMPLOYEE_DB_PASSWORD is missing or a placeholder.")

    engine = create_engine(admin_url, pool_pre_ping=True)
    with engine.begin() as conn:
        conn.execute(text(BUSINESS_VIEWS_SQL))
        conn.execute(text("REVOKE CREATE ON SCHEMA public FROM PUBLIC"))
        _upsert_role(conn, "askdb_manager", manager_pwd)
        _upsert_role(conn, "askdb_employee", employee_pwd)
        _apply_grants(conn, "askdb_manager", MANAGER_VIEWS)
        _apply_grants(conn, "askdb_employee", EMPLOYEE_VIEWS)

    print(
        f"ROLES_OK: views={len(MANAGER_VIEWS)} "
        f"manager_views={len(MANAGER_VIEWS)} employee_views={len(EMPLOYEE_VIEWS)}"
    )


if __name__ == "__main__":
    main()
