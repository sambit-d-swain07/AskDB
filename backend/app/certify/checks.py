"""SQLGlot-based safety, schema, and permission checks (fail closed)."""

from __future__ import annotations

import sqlglot
from sqlglot import exp
from sqlglot.errors import SqlglotError

from app.certify.schemas import DISALLOWED_SCHEMAS, VIEW_COLUMNS, allowed_views_for_role


def _result(name: str, passed: bool, reason: str) -> dict:
    return {"name": name, "passed": passed, "reason": reason}


# Forbidden AST node types anywhere inside the query (including CTEs and subqueries)
_FORBIDDEN_NODE_NAMES = (
    "Insert",
    "Update",
    "Delete",
    "Merge",
    "Drop",
    "Create",
    "Alter",
    "TruncateTable",
    "Grant",
    "Revoke",
    "Commit",
    "Rollback",
    "Set",
    "Command",
    "Copy",
    "LoadData",
    "Use",
    "Pragma",
    "Transaction",
    "Into",
    "Lock",
)
_FORBIDDEN_NODE_TYPES = tuple(
    getattr(exp, name) for name in _FORBIDDEN_NODE_NAMES if hasattr(exp, name)
)

# Strict allowlist of safe read-only SQLGlot function/connector expression classes
# Note: in sqlglot 30.x, boolean connectors And/Or inherit from exp.Binary -> exp.Func.
_ALLOWED_FUNC_NAMES = (
    "And",
    "Or",
    "Count",
    "Sum",
    "Avg",
    "Min",
    "Max",
    "Coalesce",
    "NullIf",
    "Nullif",
    "Round",
    "Abs",
    "Ceil",
    "Floor",
    "Lower",
    "Upper",
    "Trim",
    "Length",
    "Substring",
    "Concat",
    "ConcatWs",
    "Left",
    "Right",
    "Replace",
    "SplitPart",
    "TimestampTrunc",
    "DateTrunc",
    "Extract",
    "DatePart",
    "CurrentDate",
    "CurrentTimestamp",
    "TimeToStr",
    "Cast",
    "TryCast",
    "Greatest",
    "Least",
    "If",
    "Case",
)
_ALLOWED_FUNC_TYPES = tuple(
    getattr(exp, name) for name in _ALLOWED_FUNC_NAMES if hasattr(exp, name)
)

_ALLOWED_ROOT_TYPES = (exp.Select, exp.Union, exp.Intersect, exp.Except)


def _parse_single_statement(sql: str) -> tuple[exp.Expression | None, str | None]:
    if not isinstance(sql, str) or not sql.strip():
        return None, "SQL query is empty."
    try:
        statements = sqlglot.parse(sql, read="postgres")
    except SqlglotError as exc:
        return None, f"SQL failed to parse: {exc}"
    except Exception:
        return None, "SQL failed to parse."

    non_empty = [s for s in statements if s is not None]
    if len(non_empty) == 0:
        return None, "SQL query is empty."
    if len(non_empty) > 1:
        return None, f"Multiple statements are not allowed (found {len(non_empty)})."
    return non_empty[0], None


def check_safety(sql: str) -> dict:
    """Verify exactly one read-only SELECT with safe functions and no system catalogs."""
    stmt, err = _parse_single_statement(sql)
    if err or stmt is None:
        return _result("safety", False, err or "SQL could not be parsed.")

    if not isinstance(stmt, _ALLOWED_ROOT_TYPES):
        return _result(
            "safety",
            False,
            f"Only a single read-only SELECT query is allowed (got {type(stmt).__name__}).",
        )

    for node in stmt.walk():
        if isinstance(node, _FORBIDDEN_NODE_TYPES):
            return _result(
                "safety",
                False,
                f"Forbidden SQL construct detected: {type(node).__name__}.",
            )

        if isinstance(node, exp.Table):
            schema_name = (node.db or "").lower()
            table_name = (node.name or "").lower()
            catalog_name = (node.catalog or "").lower()
            if catalog_name:
                return _result(
                    "safety",
                    False,
                    f"Cross-catalog reference is not allowed: {catalog_name}.{table_name}.",
                )
            if schema_name in DISALLOWED_SCHEMAS or table_name.startswith("pg_"):
                return _result(
                    "safety",
                    False,
                    f"Access to system catalog is not allowed: {node.sql(dialect='postgres')}.",
                )

        if isinstance(node, exp.Func):
            if isinstance(node, exp.Anonymous):
                return _result(
                    "safety",
                    False,
                    f"Function is not in the allowlist: {node.name}.",
                )
            if not isinstance(node, _ALLOWED_FUNC_TYPES):
                return _result(
                    "safety",
                    False,
                    f"Function is not in the allowlist: {type(node).__name__}.",
                )

    return _result("safety", True, "Passed read-only safety checks.")


def _infer_select_columns(
    select_node: exp.Expression,
    cte_columns: dict[str, frozenset[str] | None],
) -> frozenset[str] | None:
    """Infer projected output column names of a SELECT/CTE (None means unknown due to *)."""
    if isinstance(select_node, (exp.Union, exp.Intersect, exp.Except)):
        return _infer_select_columns(select_node.this, cte_columns)
    if not isinstance(select_node, exp.Select):
        return None

    cols: set[str] = set()
    for expr in select_node.expressions:
        if isinstance(expr, exp.Star):
            return None
        if isinstance(expr, exp.Alias):
            cols.add(expr.alias.lower())
        elif isinstance(expr, exp.Column):
            if expr.name == "*":
                return None
            cols.add(expr.name.lower())
        else:
            return None
    return frozenset(cols)


def _check_select_scope(
    select_node: exp.Select,
    cte_columns: dict[str, frozenset[str] | None],
    parent_aliases: dict[str, frozenset[str] | None],
) -> str | None:
    """Validate all table and column references within a single SELECT scope."""
    local_aliases: dict[str, frozenset[str] | None] = {}

    sources: list[exp.Expression] = []
    from_clause = select_node.args.get("from_")
    if from_clause is not None and from_clause.this is not None:
        sources.append(from_clause.this)
    for join in select_node.args.get("joins") or []:
        if join.this is not None:
            sources.append(join.this)

    for src in sources:
        if isinstance(src, exp.Table):
            schema_name = (src.db or "").lower()
            table_name = (src.name or "").lower()
            catalog_name = (src.catalog or "").lower()
            if catalog_name:
                return f"Unknown or disallowed catalog: {catalog_name}."
            if schema_name and schema_name != "public":
                return f"Disallowed schema: {schema_name}."
            alias = (src.alias or table_name).lower()
            if table_name in cte_columns:
                local_aliases[alias] = cte_columns[table_name]
            elif table_name in VIEW_COLUMNS:
                local_aliases[alias] = VIEW_COLUMNS[table_name]
            else:
                return f"Table or view is not allowed: {table_name}."
        elif isinstance(src, exp.Subquery):
            sub_err = _walk_expression_scopes(src.this, cte_columns, {**parent_aliases, **local_aliases})
            if sub_err:
                return sub_err
            alias = (src.alias or "").lower()
            cols = _infer_select_columns(src.this, cte_columns)
            if alias:
                local_aliases[alias] = cols
        else:
            return f"Unsupported FROM source: {type(src).__name__}."

    visible_aliases = {**parent_aliases, **local_aliases}

    # Collect SELECT aliases so ORDER BY / GROUP BY / HAVING can reference them
    select_aliases: set[str] = set()
    for expr in select_node.expressions:
        if isinstance(expr, exp.Alias) and expr.alias:
            select_aliases.add(expr.alias.lower())

    # Validate columns owned directly by this SELECT (do not descend into nested SELECT/Subquery)
    def _direct_columns(node: exp.Expression):
        if isinstance(node, exp.Column):
            yield node
            return
        for child in node.iter_expressions():
            if isinstance(child, (exp.Select, exp.Subquery, exp.Union, exp.Intersect, exp.Except)):
                continue
            yield from _direct_columns(child)

    clauses_to_check: list[exp.Expression] = list(select_node.expressions)
    for key in ("where", "group", "having", "order", "qualify"):
        clause = select_node.args.get(key)
        if clause is not None:
            clauses_to_check.append(clause)
    for join in select_node.args.get("joins") or []:
        on_clause = join.args.get("on")
        if on_clause is not None:
            clauses_to_check.append(on_clause)

    for clause in clauses_to_check:
        for col in _direct_columns(clause):
            col_name = (col.name or "").lower()
            if not col_name or col_name == "*":
                continue
            table_ref = (col.table or "").lower()
            if table_ref:
                if table_ref not in visible_aliases:
                    return f"Unknown table or alias in column reference: {table_ref}.{col_name}."
                allowed_cols = visible_aliases[table_ref]
                if allowed_cols is not None and col_name not in allowed_cols:
                    return f"Unknown column '{col_name}' on '{table_ref}'."
            else:
                if col_name in select_aliases:
                    continue
                if not local_aliases:
                    return f"Unknown column '{col_name}' (no valid view in FROM clause)."
                any_unknown = any(cols is None for cols in local_aliases.values())
                if any_unknown:
                    continue
                in_local = any(col_name in cols for cols in local_aliases.values() if cols is not None)
                in_parent = any(
                    col_name in cols for cols in parent_aliases.values() if cols is not None
                )
                if not in_local and not in_parent:
                    return f"Unknown column '{col_name}'."

    # Validate nested subqueries inside WHERE / SELECT / HAVING / JOIN ON / etc.
    for clause in clauses_to_check:
        for sub in clause.find_all(exp.Subquery):
            if sub.find_ancestor(exp.Select) is select_node:
                sub_err = _walk_expression_scopes(sub.this, cte_columns, visible_aliases)
                if sub_err:
                    return sub_err

    return None


def _walk_expression_scopes(
    node: exp.Expression,
    cte_columns: dict[str, frozenset[str] | None],
    parent_aliases: dict[str, frozenset[str] | None],
) -> str | None:
    if isinstance(node, exp.Select):
        return _check_select_scope(node, cte_columns, parent_aliases)
    if isinstance(node, (exp.Union, exp.Intersect, exp.Except)):
        left_err = _walk_expression_scopes(node.this, cte_columns, parent_aliases)
        if left_err:
            return left_err
        return _walk_expression_scopes(node.expression, cte_columns, parent_aliases)
    return f"Unsupported query expression: {type(node).__name__}."


def check_schema(sql: str) -> dict:
    """Verify query references only real business views and their real columns."""
    stmt, err = _parse_single_statement(sql)
    if err or stmt is None:
        return _result("schema", False, err or "SQL could not be parsed.")

    if not isinstance(stmt, _ALLOWED_ROOT_TYPES):
        return _result("schema", False, "Only read-only SELECT queries can be schema-checked.")

    # Validate and collect CTEs in order
    cte_columns: dict[str, frozenset[str] | None] = {}
    with_clause = stmt.args.get("with_")
    if with_clause is not None:
        for cte in with_clause.expressions:
            cte_name = (cte.alias_or_name or "").lower()
            if not cte_name:
                return _result("schema", False, "Unnamed CTE is not allowed.")
            cte_err = _walk_expression_scopes(cte.this, cte_columns, {})
            if cte_err:
                return _result("schema", False, cte_err)
            cte_columns[cte_name] = _infer_select_columns(cte.this, cte_columns)

    scope_err = _walk_expression_scopes(stmt, cte_columns, {})
    if scope_err:
        return _result("schema", False, scope_err)

    return _result("schema", True, "Passed schema validation against business views.")


def check_permission(sql: str, role: str) -> dict:
    """Verify all referenced views are permitted for the user's role."""
    allowed_views = allowed_views_for_role(role)
    if allowed_views is None:
        return _result("permission", False, f"Unknown or unauthorized role: {role}.")

    stmt, err = _parse_single_statement(sql)
    if err or stmt is None:
        return _result("permission", False, err or "SQL could not be parsed.")

    cte_names = {(cte.alias_or_name or "").lower() for cte in stmt.find_all(exp.CTE)}
    for table in stmt.find_all(exp.Table):
        schema_name = (table.db or "").lower()
        catalog_name = (table.catalog or "").lower()
        table_name = (table.name or "").lower()
        if table_name in cte_names and not schema_name and not catalog_name:
            continue
        if catalog_name:
            return _result(
                "permission",
                False,
                f"Catalog access not allowed for role '{role}': {catalog_name}.{table_name}.",
            )
        if schema_name and schema_name != "public":
            return _result(
                "permission",
                False,
                f"Schema '{schema_name}' is not allowed for role '{role}'.",
            )
        if table_name not in allowed_views:
            return _result(
                "permission",
                False,
                f"Role '{role}' is not allowed to query '{table_name}'.",
            )

    return _result("permission", True, f"All views are permitted for role '{role}'.")


def certify_sql(sql: str, role: str) -> tuple[bool, list[dict]]:
    """Run safety, schema, and permission checks. Returns (all_passed, checks)."""
    checks = [
        check_safety(sql),
        check_schema(sql),
        check_permission(sql, role),
    ]
    return all(c["passed"] for c in checks), checks


# Default EXPLAIN total cost limit chosen from live Neon measurements:
#   v_product_catalog: ~11.10, v_customer_sales: ~116.33,
#   v_sales_summary: ~118.72-124.95, v_monthly_revenue: ~284.90,
#   cartesian cross-join of v_sales_summary: ~78,112.18.
# 5000.0 gives ~17x headroom over our heaviest legitimate view query while
# rejecting runaway joins / Cartesian products.
DEFAULT_COST_LIMIT = 5000.0

_LINE_ITEM_VIEWS = frozenset({"v_sales_summary"})
_AGGREGATE_VIEWS = frozenset({"v_monthly_revenue", "v_customer_sales"})


def check_business_logic(sql: str, business_terms: list[dict[str, str]] | None = None) -> dict:
    """Verify totals follow business_terms and avoid double-counting across view grains."""
    stmt, err = _parse_single_statement(sql)
    if err or stmt is None:
        return _result("business_logic", False, err or "SQL could not be parsed.")

    if not isinstance(stmt, _ALLOWED_ROOT_TYPES):
        return _result("business_logic", False, "Only read-only SELECT queries are allowed.")

    cte_names = {(cte.alias_or_name or "").lower() for cte in stmt.find_all(exp.CTE)}

    for select_node in stmt.find_all(exp.Select):
        tables: list[str] = []
        from_clause = select_node.args.get("from_")
        if from_clause is not None and isinstance(from_clause.this, exp.Table):
            tname = (from_clause.this.name or "").lower()
            if tname not in cte_names:
                tables.append(tname)
        for join in select_node.args.get("joins") or []:
            if isinstance(join.this, exp.Table):
                tname = (join.this.name or "").lower()
                if tname not in cte_names:
                    tables.append(tname)
            # Prevent unconditioned cross joins on sales/revenue views
            if (join.kind or "").upper() == "CROSS" and any(
                t in _LINE_ITEM_VIEWS or t in _AGGREGATE_VIEWS for t in tables
            ):
                return _result(
                    "business_logic",
                    False,
                    "CROSS JOIN on sales or revenue views risks double-counting.",
                )

        table_set = set(tables)
        if (table_set & _LINE_ITEM_VIEWS) and (table_set & _AGGREGATE_VIEWS):
            return _result(
                "business_logic",
                False,
                "Joining line-item view (v_sales_summary) with pre-aggregated views "
                "(v_monthly_revenue / v_customer_sales) double-counts totals.",
            )

        has_agg = any(
            isinstance(n, (exp.Sum, exp.Count, exp.Avg))
            for n in select_node.find_all(exp.Func)
        )
        for view in (_LINE_ITEM_VIEWS | _AGGREGATE_VIEWS):
            if tables.count(view) > 1 and has_agg:
                return _result(
                    "business_logic",
                    False,
                    f"Self-joining '{view}' with aggregation risks double-counting.",
                )

        # Ensure revenue aliases follow revenue = SUM(quantity * unit_price)
        for expr in select_node.expressions:
            if not isinstance(expr, exp.Alias):
                continue
            alias = (expr.alias or "").lower()
            if alias not in ("revenue", "total_revenue"):
                continue
            inner = expr.this
            if isinstance(inner, exp.Sum):
                inner_sql = inner.this.sql(dialect="postgres").lower()
                if "unit_price" in inner_sql and "quantity" not in inner_sql:
                    return _result(
                        "business_logic",
                        False,
                        "Revenue must be SUM(quantity * unit_price), not SUM(unit_price).",
                    )
                if table_set == {"v_product_catalog"} and "price" in inner_sql:
                    return _result(
                        "business_logic",
                        False,
                        "Revenue cannot be computed as SUM(price) on v_product_catalog.",
                    )

    return _result(
        "business_logic",
        True,
        "Query respects view grain and business term definitions without double-counting.",
    )


def check_cost(
    sql: str,
    role: str,
    *,
    cost_limit: float = DEFAULT_COST_LIMIT,
    timeout_seconds: int = 5,
    engine=None,
) -> dict:
    """Run EXPLAIN (FORMAT JSON) with the role's read-only DB connection. Never ANALYZE."""
    import os
    from pathlib import Path

    from dotenv import load_dotenv
    from sqlalchemy import create_engine, text
    from sqlalchemy.exc import DBAPIError

    stmt, err = _parse_single_statement(sql)
    if err or stmt is None:
        return _result("cost", False, err or "SQL could not be parsed.")
    if not isinstance(stmt, _ALLOWED_ROOT_TYPES):
        return _result("cost", False, "Only read-only SELECT queries can be cost-checked.")

    if engine is None:
        load_dotenv(Path(__file__).resolve().parents[2] / ".env")
        if role in ("admin", "manager"):
            env_var = "MANAGER_DATABASE_URL"
        elif role == "employee":
            env_var = "EMPLOYEE_DATABASE_URL"
        else:
            return _result("cost", False, f"Unauthorized role for cost check: {role}.")
        url = os.getenv(env_var)
        if not url:
            return _result("cost", False, f"Missing {env_var} for cost check.")
        engine = create_engine(url, pool_pre_ping=True)
        dispose_after = True
    else:
        dispose_after = False

    timeout_ms = int(timeout_seconds * 1000)
    try:
        with engine.connect() as conn:
            with conn.begin():
                conn.execute(text("SET LOCAL TRANSACTION READ ONLY"))
                conn.execute(text(f"SET LOCAL statement_timeout = {timeout_ms}"))
                plan = conn.execute(text(f"EXPLAIN (FORMAT JSON) {sql}")).scalar()
        total_cost = float(plan[0]["Plan"]["Total Cost"])
    except (DBAPIError, KeyError, IndexError, TypeError, ValueError) as exc:
        return _result("cost", False, f"EXPLAIN cost check failed: {type(exc).__name__}.")
    finally:
        if dispose_after:
            engine.dispose()

    if total_cost > cost_limit:
        return _result(
            "cost",
            False,
            f"Estimated query cost {total_cost:.2f} exceeds limit {cost_limit:.2f}.",
        )

    return _result(
        "cost",
        True,
        f"Estimated query cost {total_cost:.2f} is within limit {cost_limit:.2f}.",
    )

