"""Real business view schemas and role-based view allowlists."""

from __future__ import annotations

# Exact column definitions read from Neon PostgreSQL information_schema.columns
VIEW_COLUMNS: dict[str, frozenset[str]] = {
    "v_business_terms": frozenset({"term", "meaning", "sql_expression"}),
    "v_customer_sales": frozenset(
        {"customer_id", "customer_name", "email", "sale_count", "total_revenue"}
    ),
    "v_monthly_revenue": frozenset({"month", "sale_count", "units_sold", "revenue"}),
    "v_product_catalog": frozenset({"id", "name", "category", "price", "stock_quantity"}),
    "v_product_stock": frozenset({"id", "name", "category", "stock_quantity", "in_stock"}),
    "v_sales_summary": frozenset(
        {
            "sale_id",
            "sale_date",
            "customer_id",
            "customer_name",
            "product_id",
            "product_name",
            "category",
            "quantity",
            "unit_price",
            "revenue",
        }
    ),
}

MANAGER_VIEWS: frozenset[str] = frozenset(VIEW_COLUMNS.keys())
EMPLOYEE_VIEWS: frozenset[str] = frozenset({"v_product_catalog", "v_product_stock"})

DISALLOWED_SCHEMAS: frozenset[str] = frozenset(
    {"pg_catalog", "information_schema", "pg_toast"}
)


def allowed_views_for_role(role: str) -> frozenset[str] | None:
    if role in ("admin", "manager"):
        return MANAGER_VIEWS
    if role == "employee":
        return EMPLOYEE_VIEWS
    return None
