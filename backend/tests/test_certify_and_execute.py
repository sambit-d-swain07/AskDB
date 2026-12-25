"""Tests for SQLGlot certification checks and safe read-only execution."""

from __future__ import annotations

import pytest

from app.certify import certify_sql, check_permission, check_safety, check_schema
from app.execute import QueryCertificationError, execute_certified_query


@pytest.mark.parametrize(
    "sql,expected_check",
    [
        ("DELETE FROM products WHERE id = 1", "safety"),
        ("DROP TABLE products", "safety"),
        ("SELECT id, name FROM v_product_catalog; DROP TABLE products", "safety"),
        ("SELECT id, name FROM v_product_catalog; SELECT id FROM v_product_stock", "safety"),
        ("SELECT pg_sleep(5)", "safety"),
        ("SELECT * FROM pg_catalog.pg_tables", "safety"),
        ("WITH d AS (DELETE FROM products RETURNING *) SELECT * FROM d", "safety"),
        ("SELECT * INTO hacked FROM v_product_catalog", "safety"),
        ("SELECT id, name FROM v_product_catalog FOR UPDATE", "safety"),
        ("SELECT id, name FROM (SELECT pg_sleep(1) AS x, id, name FROM v_product_catalog) t", "safety"),
        ("SELECT bogus_column FROM v_product_catalog", "schema"),
        ("SELECT id, name FROM products", "schema"),
        ("SELECT c.missing_col FROM v_product_catalog c", "schema"),
        ("SELECT * FROM v_sales_summary", "permission"),
        ("SELECT * FROM", "safety"),
    ],
)
def test_rejected_queries_fail_closed(sql: str, expected_check: str):
    role = "employee" if expected_check == "permission" else "manager"
    passed, checks = certify_sql(sql, role)
    assert passed is False
    by_name = {c["name"]: c for c in checks}
    assert by_name[expected_check]["passed"] is False
    assert by_name[expected_check]["reason"]


def test_employee_cannot_read_sales_view():
    res = check_permission("SELECT sale_id, revenue FROM v_sales_summary LIMIT 5", "employee")
    assert res["passed"] is False
    assert "employee" in res["reason"]


def test_admin_uses_manager_access():
    sql = "SELECT month, revenue FROM v_monthly_revenue ORDER BY month LIMIT 5"
    passed, checks = certify_sql(sql, "admin")
    assert passed is True
    assert all(c["passed"] for c in checks)


def test_individual_checks_return_expected_shape():
    for res in (
        check_safety("SELECT id FROM v_product_catalog"),
        check_schema("SELECT id FROM v_product_catalog"),
        check_permission("SELECT id FROM v_product_catalog", "employee"),
    ):
        assert set(res.keys()) == {"name", "passed", "reason"}
        assert res["passed"] is True


@pytest.mark.parametrize(
    "role,sql",
    [
        ("employee", "SELECT id, name, category, price, stock_quantity FROM v_product_catalog LIMIT 10"),
        ("employee", "SELECT category, COUNT(*) AS cnt FROM v_product_stock WHERE in_stock = true GROUP BY category ORDER BY cnt DESC"),
        ("manager", "SELECT month, sale_count, ROUND(revenue, 2) AS rev FROM v_monthly_revenue ORDER BY month"),
        ("manager", "WITH top_cust AS (SELECT customer_name, total_revenue FROM v_customer_sales ORDER BY total_revenue DESC LIMIT 5) SELECT customer_name, total_revenue FROM top_cust"),
        ("admin", "SELECT category, SUM(revenue) AS total_rev FROM v_sales_summary GROUP BY category ORDER BY total_rev DESC"),
        ("manager", "SELECT id, name, price, stock_quantity FROM v_product_catalog WHERE category = 'Apparel' AND price < 100"),
        ("employee", "SELECT id, name, category FROM v_product_stock WHERE category = 'Electronics' OR stock_quantity < 10"),
    ],
)
def test_valid_queries_pass_certification(role: str, sql: str):
    passed, checks = certify_sql(sql, role)
    assert passed is True, f"Expected pass for {sql}, got {checks}"


def test_execute_runs_certified_query_with_role_engine():
    result = execute_certified_query(
        "SELECT id, name, price FROM v_product_catalog ORDER BY id LIMIT 5",
        "employee",
    )
    assert result["row_count"] == 5
    assert result["truncated"] is False
    assert result["columns"] == ["id", "name", "price"]
    assert all(c["passed"] for c in result["checks"])


def test_execute_admin_reads_sales_summary():
    result = execute_certified_query(
        "SELECT month, sale_count, revenue FROM v_monthly_revenue ORDER BY month LIMIT 3",
        "admin",
    )
    assert result["row_count"] >= 1
    assert result["columns"] == ["month", "sale_count", "revenue"]


def test_execute_truncates_at_200_rows():
    result = execute_certified_query(
        "SELECT sale_id, revenue FROM v_sales_summary",
        "manager",
    )
    assert result["row_count"] == 200
    assert result["truncated"] is True


def test_execute_refuses_uncertified_sql():
    with pytest.raises(QueryCertificationError):
        execute_certified_query("SELECT sale_id, revenue FROM v_sales_summary", "employee")
    with pytest.raises(QueryCertificationError):
        execute_certified_query("DELETE FROM products WHERE id = 1", "admin")
