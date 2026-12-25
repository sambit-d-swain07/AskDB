# How AskDB Works (Beginner's Guide)

This guide follows **one business question** — for example, *"Monthly revenue trend"* asked by a **manager** — from the moment you click **Ask** on the screen to the moment a chart and table appear.

---

## Step 1: The Browser Sends Your Question
- **File**: `frontend/app/chat/page.js`
- **What it does**: When you type a question and click **Ask**, the page calls `POST /api/chat/ask` with your question and includes your browser's `httpOnly` login cookie (`credentials: "include"`). While waiting, it shows a loading box (and a helpful slow-AI message after 6 seconds).

## Step 2: Next.js Forwards the Request to FastAPI
- **File**: `frontend/next.config.mjs`
- **What it does**: The frontend runs on port `3000`, and the backend runs on port `8001`. Next.js rewrites every `/api/:path*` request to `http://127.0.0.1:8001/api/:path*`. That way the browser thinks it's talking to one site, so cookies work smoothly without CORS headaches.

## Step 3: FastAPI Routes the Request and Checks Who You Are
- **Files**:
  - `backend/app/main.py` — registers all API routers (`auth`, `users`, `chat`, `history`, `terms`).
  - `backend/app/auth/dependencies.py` — reads the `askdb_token` cookie, verifies the JWT using `backend/app/auth/security.py`, and loads your `User` row from PostgreSQL. If you aren't logged in, it immediately returns `401 Unauthorized`.

## Step 4: The Chat Controller Prepares Safe Context
- **File**: `backend/app/chat/router.py`
- **What it does**:
  1. Loads only the `business_terms` your role is allowed to see (`employee` gets `[]`, never sales/revenue terms).
  2. If an `employee` asks about restricted topics like `revenue`, `sales`, `orders`, or `customers`, it immediately rejects the question (`verdict: "rejected"`), saves the attempt, and **never even calls Gemini**.
  3. Otherwise, it calls the AI generator.

## Step 5: Gemini Translates English into Structured JSON
- **File**: `backend/app/ai/generator.py`
- **What it does**: Sends Gemini (`google-genai`) ONLY:
  - the allowed views and columns for your role (from `backend/app/certify/schemas.py`),
  - your role's allowed business terms,
  - your question wrapped in `<user_question>...</user_question>` as untrusted text.
- It **never** sends any database rows.
- Gemini must reply with valid JSON: either `{ "type": "sql", "sql": "SELECT ..." }` or `{ "type": "clarify", "question": "...", "options": [...] }`.
- If Gemini asks to clarify (e.g. *"Show the best products"*), the backend saves the context in `query_history` and returns `verdict: "needs_clarification"`. When you click an option button, the UI calls `POST /api/chat/clarify` to continue.

## Step 6: The 6 Certification Checks (Safety Gate)
Before any SQL runs, it is treated as **untrusted** and must pass **every** check:

1. **`safety`** (`backend/app/certify/checks.py`): Uses SQLGlot to confirm there is exactly **one** read-only `SELECT` query, no writes (`INSERT`/`UPDATE`/`DELETE`/`DROP` — even inside CTEs or subqueries), no `SELECT INTO`, no locking clauses, no system catalogs (`pg_catalog`), and only allowlisted functions/connectors.
2. **`schema`** (`backend/app/certify/checks.py` + `schemas.py`): Confirms every view and column actually exists in our real PostgreSQL business views. If *only* the schema check fails (and safety & permission passed), `router.py` asks Gemini to fix the SQL **once**. It **never** retries on safety or permission failures.
3. **`permission`** (`backend/app/certify/checks.py`): Confirms your role is allowed to read every view mentioned (`employee`: `v_product_catalog` and `v_product_stock` only; `manager`/`admin`: all 6 business views).
4. **`business_logic`** (`backend/app/certify/checks.py`): Prevents double-counting across view grains (for example, joining line-item `v_sales_summary` with pre-aggregated `v_monthly_revenue`) and ensures revenue follows `SUM(quantity * unit_price)`.
5. **`cost`** (`backend/app/certify/checks.py`): Runs `EXPLAIN (FORMAT JSON)` (never `EXPLAIN ANALYZE`) on the read-only database role to make sure the planner's estimated cost is ≤ `5000.0`.
6. **`intent`** (`backend/app/ai/generator.py`): Makes a **separate** Gemini call comparing your original question with the candidate SQL (still sending zero data rows) to verify the query actually answers what you asked and produce a short plain-English explanation.

If **any** check fails or can't finish, the verdict is `rejected` and the SQL is **never executed**.

## Step 7: Saving the Audit Record
- **Files**: `backend/app/chat/router.py` and `backend/app/db/models.py`
- **What it does**: Writes the question, SQL, final verdict (`certified`, `needs_clarification`, or `rejected`), and every individual check result + reason into `query_history` and `certification_checks` in PostgreSQL.

## Step 8: Safe Read-Only Execution in PostgreSQL
- **File**: `backend/app/execute/runner.py`
- **What it does**: Only runs when the verdict is `certified`. Re-runs the core checks as extra protection, connects using **`MANAGER_DATABASE_URL`** (for `manager`/`admin`) or **`EMPLOYEE_DATABASE_URL`** (for `employee`) — **never** `DATABASE_URL` — sets `SET LOCAL TRANSACTION READ ONLY` and `SET LOCAL statement_timeout = 5000` (5 seconds), and fetches at most **200 rows**.
- PostgreSQL itself enforces the same role permissions created by `backend/app/db/setup_roles.py`.

## Step 9: Displaying Results, Chart, and Safe CSV Export
- **Files**:
  - `frontend/app/chat/page.js` — renders the verdict badge, short explanation, all 6 checks with pass/fail reasons, collapsible SQL block, and responsive results table.
  - `frontend/components/ResultChart.js` — draws a Recharts line chart (for date/month trends) or bar chart **only** when the returned data fits a chart (2–60 rows with a label column and a numeric column).
  - `frontend/components/csv.js` — exports results as CSV while prefixing risky cells (`=`, `+`, `-`, `@`, tab, CR) with `'` so Excel/Sheets won't execute formulas.

## Step 10: Viewing History Later
- **Files**: `backend/app/history/router.py` and `frontend/app/history/page.js`
- **What it does**: Users can view their own past questions, verdicts, SQL, and checks via `GET /api/history`. Admins can toggle **All Users** (`GET /api/history/admin/all`) and edit validated SQL business terms on `/admin/terms` (`frontend/app/admin/terms/page.js`).
