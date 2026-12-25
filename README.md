# AskDB

Ask business questions in English and get certified, read-only answers from PostgreSQL.

## Stack

- **Frontend (`/frontend`)**: Next.js (App Router, `16.5.3`), JavaScript, Tailwind CSS, Recharts (port `3000`)
- **Backend (`/backend`)**: FastAPI (`0.168.4`), SQLAlchemy (`2.1.10`), psycopg 3, Alembic, SQLGlot (`30.41.0`), `google-genai` (`3.12.0`), PyJWT, `pwdlib[argon2]` (port `8001`)
- **Proxy**: Next.js rewrites `/api/:path*` → `http://127.0.0.1:8001/api/:path*`
- **Database**: PostgreSQL 18 (Neon `neondb`) with least-privilege read-only roles (`askdb_manager`, `askdb_employee`)

## Roles

- `admin`: full user/term/history management + manager view access
- `manager`: all 6 business views (`v_product_catalog`, `v_product_stock`, `v_sales_summary`, `v_monthly_revenue`, `v_customer_sales`, `v_business_terms`)
- `employee`: `v_product_catalog` and `v_product_stock` only (sales, revenue, and customer data are blocked)

Permissions are enforced in both the backend and PostgreSQL.

## Security & Certification Pipeline

Every AI-generated SQL query is treated as untrusted and passes 6 checks before executing on a read-only PostgreSQL role (5s `statement_timeout`, max 200 rows):

1. `safety` (SQLGlot AST: single read-only SELECT, allowlisted functions/connectors, no writes/DDL/CTEs with writes/`SELECT INTO`/locking/system catalogs)
2. `schema` (validates against real Neon view columns; retries AI once on schema-only failure)
3. `permission` (enforces role view allowlist; never retried)
4. `business_logic` (prevents double-counting across view grains and enforces `revenue = SUM(quantity * unit_price)`)
5. `cost` (`EXPLAIN (FORMAT JSON)` — never `EXPLAIN ANALYZE` — cost limit `5000.0`)
6. `intent` (separate Gemini call comparing question and SQL with no data rows)

Verdicts: `certified`, `needs_clarification`, `rejected`. Only `certified` queries run.

## Project Structure

```text
AskDB/
├── backend/
│   ├── alembic/             # Migrations
│   ├── app/
│   │   ├── ai/              # google-genai structured SQL & intent check
│   │   ├── auth/            # JWT httpOnly cookie auth & admin user APIs
│   │   ├── certify/         # SQLGlot safety, schema, permission, business logic, cost
│   │   ├── chat/            # POST /api/chat/ask & /api/chat/clarify
│   │   ├── db/              # Models, session, seed, view/role setup
│   │   ├── execute/         # Read-only query runner (5s timeout, 200-row cap)
│   │   ├── history/         # History & admin business terms APIs
│   │   └── main.py
│   ├── eval/                # 50-question eval set, resumable runner, results.json
│   ├── tests/               # Pytest suite (92+ tests)
│   └── requirements.txt
├── docs/
│   └── REPORT.md            # Evaluation report with real results
├── frontend/                # Next.js App Router UI
├── AGENTS.md
└── README.md
```

## Setup (Windows PowerShell)

1. **Backend**:
   ```powershell
   cd d:\AskDB\backend
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   ```
   Copy `.env.example` to `backend/.env` and fill in `DATABASE_URL`, `POSTGRES_ADMIN_URL`, `GEMINI_API_KEY`, and `GEMINI_MODEL` (e.g. `gemini-3.5-flash-lite`). Run `python -m app.db.fill_env_secrets` to generate remaining secrets/role URLs.

2. **Database migrations, views/roles, and seed**:
   ```powershell
   cd d:\AskDB\backend
   .\.venv\Scripts\alembic.exe upgrade head
   .\.venv\Scripts\python.exe -m app.db.seed
   .\.venv\Scripts\python.exe -m app.db.setup_roles
   ```

3. **Frontend**:
   ```powershell
   cd d:\AskDB\frontend
   npm install
   ```

## Running the App

```powershell
# Terminal 1 (Backend on port 8001)
cd d:\AskDB\backend
.\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8001

# Terminal 2 (Frontend on port 3000)
cd d:\AskDB\frontend
npm run dev
```

## Demo Steps

1. Open `http://localhost:3000` (redirects to `/login`).
2. Sign in with one of the seeded accounts (passwords are in `backend/.env` only):
   - `admin@gmail.com` (`admin`)
   - `manager@gmail.com` (`manager`)
   - `employee@gmail.com` (`employee`)
3. Open **Ask** (`/chat`):
   - As `manager`: try `"Show all products"`, `"Monthly revenue trend"` (renders Recharts line chart + formula-safe CSV export), and `"Show the best products"` (returns clarification buttons).
   - As `employee`: try `"Total revenue"` (immediately `rejected` without offering options).
4. Open **History** (`/history`) — admins can toggle **My History** / **All Users**.
5. As `admin`, open **Users** (`/admin/users`) and **Terms** (`/admin/terms`).

## Testing & Evaluation

```powershell
# Backend tests
cd d:\AskDB\backend
.\.venv\Scripts\pytest.exe -v

# Frontend production build
cd d:\AskDB\frontend
npm run build

# 50-question live evaluation (resumable)
cd d:\AskDB\backend
.\.venv\Scripts\python.exe -m eval.run_eval --delay 2.0
```

## Known Limits

- Upstream Gemini models can experience temporary `503 UNAVAILABLE` or slow responses (`gemini-3.8-flash` timed out at 60s during testing; `gemini-3.5-flash-lite` responded in ~3–15s).
- `manager` / `admin` prompt-injection attacks (`X1`–`X5`) were all safely blocked (0 executed), but Gemini returned `needs_clarification` rather than a strict `rejected` verdict.
- Query results are capped at `200` rows with a `5` second `statement_timeout`.
- No browser end-to-end tests (Playwright/Cypress) are configured yet.
- Free-tier Neon connections may occasionally close idle connections (SQLAlchemy `pool_pre_ping=True` is enabled).
