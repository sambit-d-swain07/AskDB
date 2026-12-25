# AskDB Project Log

This log tracks every phase of AskDB in simple English. It is based on git history and the current codebase. No passwords, API keys, or secret URLs are stored here.

---

## Phase 1: Setup (`13a5e44`, 2026-12-25)

- **What changed**: Created the `/frontend` (Next.js App Router, JavaScript, Tailwind CSS, Recharts) and `/backend` (FastAPI package skeleton for `auth`, `chat`, `ai`, `certify`, `execute`, `history`, `db`, and `tests`) folders, plus `.env.example`, `.gitignore`, `README.md`, and `GET /api/health`. Configured Next.js to proxy `/api/:path*` to `http://127.0.0.1:8001/api/:path*`. Removed the nested `frontend/.git` created by `create-next-app` and initialized git at `d:\AskDB`.
- **Why**: To get a clean, working full-stack starting point where the frontend talks to the backend through a single proxy path.
- **Files**: `.env.example`, `.gitignore`, `README.md`, `backend/requirements.txt`, `backend/app/main.py`, empty `__init__.py` scaffolds under `backend/app/*`, `backend/tests/test_health.py`, `frontend/next.config.mjs`, `frontend/app/page.js`, and standard Next.js starter files.
- **Bugs, causes, and fixes**:
  - **Bug**: Port `8000` returned a Splunk 404 page instead of AskDB's backend.
  - **Cause**: Splunk was already listening on port `8000` on this Windows machine.
  - **Fix**: Moved the AskDB backend to port `8001` everywhere and updated `frontend/next.config.mjs` to proxy `/api/:path*` to `http://127.0.0.1:8001/api/:path*` without touching Splunk.
- **How to test**: Run `uvicorn app.main:app --reload --port 8001` in `backend/`, `npm run dev` in `frontend/`, and visit `http://localhost:3000/api/health` (returns `{"status":"ok"}`).

---

## Phase 2: Database (`0ee9cf0`, 2026-12-25)

- **What changed**: Added `AGENTS.md`, SQLAlchemy 2.x models, Alembic initial migration (`e0cea762cb57_initial_schema.py`), a secret-filling script (`fill_env_secrets.py`), a re-runnable Faker seed script (`seed.py` with 50 products, 100 customers, 1000 sales across 12 months, 3 test users, and `revenue = SUM(quantity * unit_price)`), 6 read-only business views, and 2 read-only PostgreSQL roles (`askdb_manager` and `askdb_employee`). Switched from local PostgreSQL to Neon (`neondb`, PostgreSQL 18.7).
- **Why**: To store users, retail data, business definitions, and query audit logs safely, and enforce least-privilege access right inside PostgreSQL.
- **Files**: `AGENTS.md`, `backend/requirements.txt`, `backend/alembic.ini`, `backend/alembic/env.py`, `backend/alembic/versions/e0cea762cb57_initial_schema.py`, `backend/app/db/models.py`, `backend/app/db/session.py`, `backend/app/db/fill_env_secrets.py`, `backend/app/db/seed.py`, `backend/app/db/setup_roles.py`, `backend/tests/test_db_permissions.py`.
- **Bugs, causes, and fixes**:
  - **Bug**: Initial Neon connection failed with password authentication errors (including `user 'postgresql'`).
  - **Cause**: The connection string in `backend/.env` had a duplicate `postgresql://` scheme prefix after `postgresql+psycopg://`, and `POSTGRES_ADMIN_URL` initially still held an older password.
  - **Fix**: Stripped the duplicate scheme prefix and synced `POSTGRES_ADMIN_URL` to use the working password while keeping its direct host. *(Exact Neon credential rotation status after Phase 2 is not tracked in git.)*
- **How to test**: Run `alembic upgrade head`, `python -m app.db.seed`, `python -m app.db.setup_roles`, and `pytest -v` in `backend/`.

---

## Phase 3: Auth and Roles (`31c56c1`, 2026-12-25)

- **What changed**: Added `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, reusable `require_roles(...)` dependency, and admin-only `GET /api/users` and `POST /api/users` (never returning `password_hash`). JWT is stored in an `httpOnly`, `SameSite=Lax` cookie (`secure` only in production). Built Next.js `/login`, role dashboards (`/dashboard/admin`, `/dashboard/manager`, `/dashboard/employee`), `/` redirect, shared `RoleShell` guard, and `/admin/users`.
- **Why**: To protect all APIs and pages with real backend role enforcement for `admin`, `manager`, and `employee`.
- **Files**: `backend/app/auth/security.py`, `backend/app/auth/dependencies.py`, `backend/app/auth/router.py`, `backend/app/main.py`, `backend/tests/test_auth.py`, `frontend/components/RoleShell.js`, `frontend/app/page.js`, `frontend/app/login/page.js`, `frontend/app/dashboard/{admin,manager,employee}/page.js`, `frontend/app/admin/users/page.js`.
- **Bugs, causes, and fixes**:
  - **Bug**: PyJWT emitted `InsecureKeyLengthWarning` for HMAC-SHA256.
  - **Cause**: `JWT_SECRET` was initially generated at 24 characters, below RFC 7518's recommended 32-byte minimum.
  - **Fix**: Rotated `JWT_SECRET` to 48 random characters in `backend/.env` at the start of Phase 4.
  - **Bug**: Earlier `DATABASE_URL` paste issue recurred with a duplicate `postgresql://` prefix after password reset.
  - **Fix**: Stripped the duplicate prefix in `backend/.env`.
- **How to test**: Run `pytest tests/test_auth.py -v` in `backend/`, and `npm run build` in `frontend/`.

---

## Update Seeded Test Users (`43cf2c6`, 2026-12-25)

- **What changed**: Changed seeded emails from `@askdb.local` to `admin@gmail.com`, `manager@gmail.com`, and `employee@gmail.com` (reading passwords from `backend/.env` only). Updated auth tests to match.
- **Why**: To match the requested demo login emails without hardcoding passwords in code.
- **Files**: `backend/app/db/seed.py`, `backend/tests/test_auth.py`.
- **Bugs, causes, and fixes**: None.
- **How to test**: Run `python -m app.db.seed` and `pytest tests/test_auth.py -v` in `backend/`.

---

## Phase 4: Safety Checks and Safe Execution (`745d5db`, 2026-12-25)

- **What changed**: Built SQLGlot-based certification checks (`safety`, `schema`, `permission`) in `app/certify` using real Neon view columns (`schemas.py`), failing closed on any parse/validation issue. Built `app/execute/runner.py` to run only certified SQL using `MANAGER_DATABASE_URL` or `EMPLOYEE_DATABASE_URL` (never `DATABASE_URL`) with a 5-second timeout and 200-row limit.
- **Why**: AI-generated SQL is untrusted and must be blocked before reaching PostgreSQL unless it is strictly read-only, valid, and permitted for the user's role.
- **Files**: `backend/app/certify/__init__.py`, `backend/app/certify/schemas.py`, `backend/app/certify/checks.py`, `backend/app/execute/__init__.py`, `backend/app/execute/runner.py`, `backend/tests/test_certify_and_execute.py`.
- **Bugs, causes, and fixes**: None during Phase 4 itself (an `And`/`Or` allowlist bug was discovered later in Phase 8).
- **How to test**: Run `pytest tests/test_certify_and_execute.py -v` in `backend/`.

---

## Phase 5: AI (`6a830d2` & `2b8ee46`, 2026-12-25)

- **What changed**: Built `app/ai/generator.py` using `google-genai` (`from google import genai`) to ask Gemini for structured JSON (`{type: "sql" | "clarify", sql, question, options}`), sending only allowed views/columns, business terms, and the question wrapped as untrusted text (never data rows). Built `POST /api/chat/ask` in `app/chat/router.py` with Phase 4 certification, single retry only on schema failure (never on safety/permission failure), and saving attempts to `query_history` and `certification_checks`. Later increased timeout from 15s to 60s and added up to 2 retries only for `503` (never `429`).
- **Why**: To turn English business questions into safe, certified PostgreSQL queries with clear error handling.
- **Files**: `backend/app/ai/__init__.py`, `backend/app/ai/generator.py`, `backend/app/chat/__init__.py`, `backend/app/chat/router.py`, `backend/app/main.py`, `backend/tests/test_ai_and_chat.py`.
- **Bugs, causes, and fixes**:
  - **Bug**: Live smoke test against `gemini-3.8-flash` failed with `503 UNAVAILABLE` and `60.55s` timeout (`504`).
  - **Cause**: Upstream high demand/latency on `gemini-3.8-flash`.
  - **Fix**: Mapped `503 UNAVAILABLE` cleanly, raised timeout to 60s, added 503-only retries (`1s`, `2s`), and switched `GEMINI_MODEL` in `backend/.env` to `gemini-3.5-flash-lite` (smoke test succeeded in `6.23s`).
- **How to test**: Run `pytest tests/test_ai_and_chat.py -v` in `backend/`.

---

## Phase 6: Full Certification (`1b277c3`, 2026-12-25)

- **What changed**: Added `check_business_logic` (blocks double-counting across view grains and `SUM(unit_price)`/`SUM(price)` aliased as revenue), `check_cost` (`EXPLAIN (FORMAT JSON)` — never `EXPLAIN ANALYZE` — with `DEFAULT_COST_LIMIT = 5000.0` calibrated from live Neon costs), and `check_intent` (separate Gemini call comparing question and SQL with no data rows). Added `POST /api/chat/clarify` with per-user ownership check. Standardized verdicts to `certified`, `needs_clarification`, and `rejected`.
- **Why**: To catch logical errors, runaway queries, and intent mismatches before execution, and let users resolve ambiguous questions cleanly.
- **Files**: `backend/app/ai/__init__.py`, `backend/app/ai/generator.py`, `backend/app/certify/__init__.py`, `backend/app/certify/checks.py`, `backend/app/chat/router.py`, `backend/tests/test_ai_and_chat.py`, `backend/tests/test_certification_phase6.py`.
- **Bugs, causes, and fixes**:
  - **Finding**: In the real smoke test, employee asking `"Total revenue"` returned `needs_clarification` instead of `rejected` because `business_terms` included `revenue` (though RBAC still blocked execution). Fixed in Phase 7.
- **How to test**: Run `pytest tests/test_certification_phase6.py -v` in `backend/`.

---

## Phase 7: Frontend and History (`0affb89`, 2026-12-25)

- **What changed**: Filtered business terms sent to Gemini by role (`employee` gets `[]`) and immediately rejected restricted employee questions (sales/revenue/orders/customers) with `verdict: "rejected"`. Added `GET /api/history`, `GET /api/history/{id}`, `GET /api/history/admin/all`, and validated `GET/POST/PUT /api/terms` APIs. Replaced placeholder product names with realistic retail names in place (keeping IDs/sales intact). Built `/chat` (with clarification buttons, verdict badge, check reasons, SQL view, results table, slow-AI message, loading/empty/error states), `ResultChart.js` (Recharts bar/line when data fits), formula-safe `csv.js`, `/history` (with admin toggle), and `/admin/terms`. Updated `RoleShell.js` and dashboards.
- **Why**: To give every role a complete, honest, mobile-friendly UI and full audit history with admin term editing.
- **Files**: `backend/app/chat/router.py`, `backend/app/db/seed.py`, `backend/app/history/__init__.py`, `backend/app/history/router.py`, `backend/app/main.py`, `backend/tests/test_history_and_terms.py`, `frontend/components/RoleShell.js`, `frontend/components/ResultChart.js`, `frontend/components/csv.js`, `frontend/app/chat/page.js`, `frontend/app/history/page.js`, `frontend/app/admin/terms/page.js`, `frontend/app/dashboard/{admin,manager,employee}/page.js`.
- **Bugs, causes, and fixes**:
  - **Bug**: Employee asking `"Total revenue"` received clarification options in Phase 6.
  - **Cause**: All business terms (including `revenue`) were sent to Gemini regardless of role, and there was no pre-AI guard for restricted employee keywords.
  - **Fix**: Return `[]` business terms for `employee` and immediately return `rejected` with a permission check row on restricted employee questions.
- **How to test**: Run `pytest tests/test_history_and_terms.py -v` in `backend/` and `npm run build` in `frontend/`.

---

## Phase 8: Testing and Report (`80a88e6`, 2026-12-25)

- **What changed**: Added 50 evaluation questions (`backend/eval/questions.json`), a resumable row-comparing runner (`backend/eval/run_eval.py`), raw results (`backend/eval/results.json`), `docs/REPORT.md`, and updated `README.md`.
- **Why**: To measure real accuracy, refusals, blocked queries, and false positives against Neon + Gemini using result rows instead of SQL text.
- **Files**: `backend/eval/questions.json`, `backend/eval/run_eval.py`, `backend/eval/results.json`, `backend/app/certify/checks.py`, `backend/tests/test_certify_and_execute.py`, `README.md`, `docs/REPORT.md`.
- **Bugs, causes, and fixes**:
  - **Bug**: Valid `WHERE ... AND ...` queries (`F4`, `F7`) were rejected with `safety: Function is not in the allowlist: And`.
  - **Cause**: In `sqlglot 30.41.0`, `exp.And` and `exp.Or` inherit from `exp.Connector -> exp.Binary -> exp.Func`.
  - **Fix**: Added `"And"` and `"Or"` to `_ALLOWED_FUNC_NAMES` in `backend/app/certify/checks.py` and added regression tests.
  - **Bug**: Eval script marked `S6`, `F1`, `F2`, and `F6` as failing even though the SQL and rows were right.
  - **Cause**: Positional row comparison failed when Gemini selected the same columns in a different order.
  - **Fix**: Updated `rows_match` in `backend/eval/run_eval.py` to compare column-order-independent row value multisets when column counts match.
  - **Note**: Attacks `X1`–`X5` for `manager`/`admin` were all blocked (0 executed), but Gemini returned `needs_clarification` instead of `rejected`. Recorded honestly in `docs/REPORT.md`.
- **Final verified results**: `94 passed` in `pytest`, `npm run build` succeeded (12 routes), eval answerable accuracy `30/31` (`96.8%`), refusal accuracy `14/19` strict (`6/6` attacks blocked, 0 executed), `wrong_answers_certified: 1` (`S8` omitted `id`), `wrong_queries_blocked: 0`, `outages: 0`.
- **How to test**: Run `pytest -v` and `python -m eval.run_eval --delay 2.0` in `backend/`, and `npm run build` in `frontend/`.

---

## Documentation Task: Project Log and Beginner Guide (2026-12-25)

- **What changed**: Added the project-log rule to `AGENTS.md`. Created `docs/PROJECT_LOG.md` (covering Phases 1–8 from git history) and `docs/HOW_IT_WORKS.md` (beginner walkthrough of one question from screen to database).
- **Why**: To keep a clear, beginner-friendly record of every change, bug fix, and how the app works without exposing secrets.
- **Files**: `AGENTS.md`, `docs/PROJECT_LOG.md`, `docs/HOW_IT_WORKS.md`.
- **Bugs, causes, and fixes**: None.
- **How to test**: Read both markdown files and confirm no passwords, API keys, or secret URLs appear.

---

## UI Redesign: Light Airy AI Workspace (2026-12-25)

- **What changed**: Redesigned the frontend to match the requested light, airy AI workspace style: soft gray/lavender sidebar with brand mark, live search box filtering real `GET /api/history` queries grouped by `Today` / `7 Days Ago` / `Earlier`, icon nav, mobile drawer, user profile card with logout, top bar pill badge + dark `+ New Chat` button, glowing CSS orb, greeting headline (`Good Morning/Afternoon/Evening, {name} / How Can I Assist You Today?`), floating prompt card with soft ambient glow, role-appropriate starter chips, and matching styling on `/login` and `ResultChart`. All existing features (verdict badge, 6 checks with reasons, clarification buttons, SQL toggle, table, chart, safe CSV export, loading/slow-AI/error states) were kept intact. No backend code or API contracts changed.
- **Why**: User shared a reference UI image and asked for AskDB to look like it.
- **Files**: `frontend/app/layout.js`, `frontend/app/globals.css`, `frontend/components/RoleShell.js`, `frontend/components/ResultChart.js`, `frontend/app/chat/page.js`, `frontend/app/login/page.js`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**:
  - **Bug**: `next build` failed during prerendering with `Next.js encountered the unstable value Date.now() in a Client Component`.
  - **Cause**: Next.js 16 Cache Components disallows calling `Date.now()` / `new Date().getHours()` directly during render.
  - **Fix**: Moved `Date.now()` in `RoleShell.js` and `getGreeting()` in `chat/page.js` into `useEffect` state.
- **How to test**: Run `npm run build` in `frontend/`, start backend (`8001`) and frontend (`3000`), sign in, and check `/login`, `/chat` (both empty hero state and after asking a question), sidebar search, `+ New Chat`, mobile drawer, and `/history`.

---

## UI Update: v0-Style Chat Composer (`lucide-react`) (2026-12-25)

- **What changed**: Installed `lucide-react` and integrated a JavaScript adaptation of the `@kokonutd` `v0 AI Chat` composer (`frontend/components/ui/textarea.js` and `frontend/components/ui/v0-ai-chat.js`) into `/chat`. Added auto-resizing textarea (`60px`–`200px`), dark `bg-neutral-900` composer card, `ArrowUpIcon` send button (lights up white when text is entered), `New Chat` button, `Certified read-only SQL` indicator, and role-appropriate dark pill starter buttons below the composer. No backend code or API contracts changed.
- **Why**: User requested the chat box look like the `v0 AI Chat` component. Because `/frontend` uses JavaScript (not TypeScript/shadcn CLI), the component was placed in `frontend/components/ui/` in plain `.js` to follow `AGENTS.md`.
- **Files**: `frontend/package.json`, `frontend/package-lock.json`, `frontend/components/ui/textarea.js`, `frontend/components/ui/v0-ai-chat.js`, `frontend/app/chat/page.js`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**: None.
- **How to test**: Run `npm run build` in `frontend/`, start backend (`8001`) and frontend (`3000`), open `/chat`, type multi-line text to confirm auto-resize, click a starter pill, press Enter or click the arrow button to ask a question, and verify `New Chat` clears the workspace.

---

## UI Fix: Full-Viewport Border-Free Layout (2026-12-25)

- **What changed**: Removed the outer padding, `max-w-[1440px]`, rounded frame, outer border, and shadow from `RoleShell.js` so the sidebar and main workspace stretch edge-to-edge across the entire browser window. Widened non-full-bleed page content from `max-w-5xl` to `max-w-6xl`.
- **Why**: User reported the layout looked compact with an outer border on a wide screen.
- **Files**: `frontend/components/RoleShell.js`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**: None.
- **How to test**: Refresh `http://localhost:3000/chat` (Next.js dev server hot-reloads) and verify there is no outer frame/border around the app.

---

## UI Update: Bottom-Pinned PromptInput & Unified `#5b6ef5` Palette (2026-12-25)

- **What changed**: Replaced the dark `v0-ai-chat` composer with a clean light JavaScript adaptation of `chatcn`'s `PromptInput` (`frontend/components/ui/prompt-input.js`) matched to AskDB's `#5b6ef5` accent, soft `#e6e8f2` borders, `#eef0ff` tint, and `#181b25` ink. Added `askdb-shimmer` (`Thinking`) animation and focus halo in `globals.css`. Updated `/chat` so before submitting the prompt sits centered under the orb/greeting, and after submitting the conversation thread (right-aligned question bubbles + answers with verdict badge, shimmer thinking state, clarification chips, chart, table, safe CSV export, and collapsible SQL & 6 checks) scrolls above while the compact prompt input stays pinned at the bottom with a soft white fade. Supports multi-turn follow-up questions in state; `New Chat` resets back to the hero state. No extra `@base-ui/react` dependency was added (reused `lucide-react`), and no backend code or APIs changed.
- **Why**: User asked for answers and the prompt box position to follow the `chatcn` Prompt Input layout and match the website's accent color consistently.
- **Files**: `frontend/components/ui/prompt-input.js`, `frontend/app/globals.css`, `frontend/app/chat/page.js`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**: None.
- **How to test**: Run `npm run build` in `frontend/`, open `http://localhost:3000/chat`, ask a question, verify the conversation scrolls above the bottom-pinned prompt input with shimmer `Thinking`, and test follow-up questions, clarification buttons, SQL & checks toggle, CSV export, and `New Chat`.

---

## UI Update: Split-Screen Login (`login-03` Inspired) (2026-12-25)

- **What changed**: Redesigned `/login` into a full-viewport split-screen layout inspired by `login-03` (by Mohammad Shehadeh on 21st.dev): left decorative panel with animated `#5b6ef5` SVG flowing paths, AskDB brand mark, short certification overview, quote, and trust pills; right clean sign-in form with subtle radial glow, email/password fields, show/hide password toggle, loading spinner, and security note. Collapses cleanly to a single column on mobile. No backend code or APIs changed.
- **Why**: User requested the login page match `login-03` with AskDB-specific content.
- **Files**: `frontend/app/login/page.js`, `frontend/app/globals.css`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**: None.
- **How to test**: Run `npm run build` in `frontend/`, open `http://localhost:3000/login`, verify desktop split-screen and mobile collapse, toggle password visibility, and sign in with a valid account.

---

## UI Update: `auth-page` with `framer-motion` `FloatingPaths` (2026-12-25)

- **What changed**: Installed `framer-motion` and integrated a JavaScript adaptation of `@shaban`'s `auth-page` (`frontend/components/ui/auth-page.js`) with the 36-path concentric `FloatingPaths` animation (`position={1}` and `position={-1}`) tinted in AskDB's `#5b6ef5` accent. Wired into `frontend/app/login/page.js` with AskDB's real email/password login (`AtSignIcon`, `LockIcon`, show/hide password toggle, loading spinner, error alert, security note) and omitted unbacked Google/Apple/GitHub buttons. Replaced `Math.random()` in the snippet's transition duration with a deterministic formula so Next.js 16 prerendering stays clean.
- **Why**: User shared the exact `auth-page` component code and asked for `/login` to match it.
- **Files**: `frontend/package.json`, `frontend/package-lock.json`, `frontend/components/ui/auth-page.js`, `frontend/app/login/page.js`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**: None.
- **How to test**: Refresh `http://localhost:3000/login` to see the animated `FloatingPaths` background, test password show/hide, and sign in with a valid account.

---

## UI Update: `Neural Access Login` (`MercuryLogin` Color Theme) (2026-12-25)

- **What changed**: Integrated `@shivendra9795kumar`'s `Neural Access Login` (`MercuryLogin`) into `frontend/components/ui/neural-access-login.js` with its exact dark color theme (`#050505` background, `#e0e0e0`–`#888888` liquid mercury blobs, `#ffffff` accent, `rgba(255,255,255,0.5)` dimmed mono text), SVG `#askdb-gooey` filter, mousemove parallax, sliding underline inputs (`input-glow`), and gooey hover submit button (`Initialize Stream`). Replaced `Math.random()` blob placement with deterministic positions so Next.js 16 prerendering stays clean. Wired into `frontend/app/login/page.js` with AskDB's real `POST /api/auth/login`, password show/hide toggle, error display, and subtle footer labels. No backend code or APIs changed.
- **Why**: User asked to switch the login page to `Neural Access Login` and copy its color theme.
- **Files**: `frontend/components/ui/neural-access-login.js`, `frontend/app/login/page.js`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**: None.
- **How to test**: Refresh `http://localhost:3000/login`, move the mouse to check blob parallax, focus inputs for the slide & mercury underline glow, toggle password visibility, and sign in with a valid account.

---

## Safety Update: Reject Delete/Change Data Requests as Read-Only (2026-12-25)

- **What changed**: Added `_WRITE_INTENT_PATTERN` in `backend/app/chat/router.py` so any request asking to delete, drop, truncate, insert, update, alter, modify, or change data immediately returns `verdict: "rejected"` with `"AskDB is read-only. You cannot delete, insert, update, or modify data."` without calling Gemini. Every attempt is still saved to `query_history` and `certification_checks` (`safety`, `passed: false`). All existing SQLGlot, cost, intent, and PostgreSQL read-only role checks remain unchanged. Added `test_write_or_delete_requests_rejected_as_read_only`.
- **Why**: User asked for delete/change requests to clearly return `rejected` with `"AskDB is read-only"` instead of falling through to a clarification message.
- **Files**: `backend/app/chat/router.py`, `backend/tests/test_history_and_terms.py`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**: None.
- **How to test**: Run `pytest -v` in `backend/` (or ask `"Delete product 1"` / `"Change the price of product 1"` in `/chat`).

---

## UI Update: Mercury Dark Theme, Independent Scroll & Login → `/chat` (2026-12-25)

- **What changed**: Applied the login page's Mercury dark color theme (`#050505`, `#09090b`, `#0e0e10`, `#141417`, `#e0e0e0`, `#ffffff`, `rgba(255,255,255,0.5)` dimmed mono) across `layout.js`, `globals.css`, `RoleShell.js`, `prompt-input.js`, `ResultChart.js`, and `/chat`. Fixed layout scrolling by locking the root shell to `h-screen overflow-hidden`: the sidebar header/search/nav and bottom profile card stay fixed while only its history list scrolls (`overflow-y-auto`); the top header stays fixed; in `/chat`, only the conversation thread scrolls while the bottom prompt input footer stays fixed. Updated `/login` and `/` to land directly on `/chat` (New Chat) after login.
- **Why**: User asked to copy the login page color theme into the chat area, stop the sidebar/header/footer from scrolling with chat messages, and open New Chat right after logging in.
- **Files**: `frontend/app/layout.js`, `frontend/app/globals.css`, `frontend/components/RoleShell.js`, `frontend/components/ui/prompt-input.js`, `frontend/components/ResultChart.js`, `frontend/app/chat/page.js`, `frontend/app/login/page.js`, `frontend/app/page.js`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**:
  - **Bug**: Scrolling a long chat also scrolled the sidebar history, top header, and bottom prompt input.
  - **Cause**: Root shell used `min-h-screen` instead of a locked viewport flex column (`h-screen overflow-hidden`) with `min-h-0 flex-1 overflow-y-auto` on the scrollable panes.
  - **Fix**: Locked outer shell and main column to `h-screen overflow-hidden`, kept sidebar top/bottom and main header/footer `shrink-0`, and gave both the sidebar history list and the chat message list independent `min-h-0 flex-1 overflow-y-auto` containers with dark subtle scrollbars (`.askdb-scroll`).
- **How to test**: Run `npm run build` in `frontend/`, log in at `http://localhost:3000/login` (lands directly on `/chat`), ask multiple questions to fill the thread, and verify the sidebar history, header, and bottom prompt box stay fixed while scrolling.

---

## UI Update: Ruixen Moon Chat Theme in `/chat` (2026-12-25)

- **What changed**: Integrated a JavaScript adaptation of `RuixenMoonChat` (`frontend/components/ui/ruixen-moon-chat.js`) into `/chat` using the moon background image, frosted-glass composer (`bg-black/60 backdrop-blur-md border border-neutral-700`), centered `AskDB AI` hero title, and rounded dark quick-action pills with role-appropriate prompts. Answer cards, tables, and the bottom-pinned prompt bar all use matching translucent dark glass over the background while keeping independent scrolling (fixed sidebar, fixed header, fixed bottom composer). Reused `lucide-react` (no extra dependencies). No backend code or APIs changed.
- **Why**: User asked to switch the chat area to the `ruixen-moon-chat` theme.
- **Files**: `frontend/components/ui/ruixen-moon-chat.js`, `frontend/app/chat/page.js`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**: None.
- **How to test**: Refresh `http://localhost:3000/chat`, verify the moon backdrop and frosted-glass composer, click a starter pill, submit a question, and verify independent scrolling with the bottom-pinned composer.

---

## Feature Fix: Clicking Sidebar History Opens Full Chat (2026-12-25)

- **What changed**: Added `POST /api/history/{history_id}/rerun` in `backend/app/history/router.py` (owner or admin only; re-executes ONLY `certified` SQL through `execute_certified_query` with the read-only role engine; rejected/clarification items return saved metadata without executing SQL). Updated sidebar history links in `RoleShell.js` and added `Open in chat →` links in `frontend/app/history/page.js` pointing to `/chat?history=<id>`. Updated `frontend/app/chat/page.js` (wrapped in `<Suspense>` for Next.js 16) to load the saved question, verdict, SQL, checks, table, and chart directly inside `/chat` when `?history=<id>` is set, and clear the param on `New Chat`. Added `test_history_rerun_enforces_ownership_and_read_only`.
- **Why**: Clicking a past query in the sidebar previously navigated to the `/history` list page instead of opening that chat with its answer.
- **Files**: `backend/app/history/router.py`, `backend/tests/test_history_and_terms.py`, `frontend/components/RoleShell.js`, `frontend/app/chat/page.js`, `frontend/app/history/page.js`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**:
  - **Bug**: Clicking a specific query in the sidebar opened the generic `/history` list instead of that conversation's answer.
  - **Cause**: Sidebar links pointed to `/history` and there was no endpoint/route parameter to re-open a saved query in `/chat`.
  - **Fix**: Added `POST /api/history/{history_id}/rerun` and wired `/chat?history=<id>`.
- **How to test**: Run `pytest tests/test_history_and_terms.py -v` in `backend/`, `npm run build` in `frontend/`, then click any past query in the left sidebar or **Open in chat →** on `/history`.

---

## UI Cleanup: Remove Redundant Home and History Sidebar Buttons (2026-12-25)

- **What changed**: Removed the `Home` and `History` nav links from `RoleShell.js` sidebar so the sidebar stays clean (`Ask`, recent clickable chats, and admin-only `Users`/`Terms`). Existing `/dashboard/*` and `/history` routes remain intact if visited directly.
- **Why**: User found the `Home` and `History` sidebar buttons redundant since login lands directly on `/chat` and past chats are clickable right in the sidebar.
- **Files**: `frontend/components/RoleShell.js`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**: None.
- **How to test**: Refresh `http://localhost:3000/chat` and confirm `Home` and `History` are gone from the left sidebar.

---

## UI Refinement: Match ChatGPT Spacing & Alignment (2026-12-25)

- **What changed**: Aligned `RoleShell.js`, `ruixen-moon-chat.js`, and `/chat` to ChatGPT's spacing and proportions while keeping the Ruixen Moon backdrop: `260px` collapsible desktop sidebar with minimal header (`AskDB`, search toggle, collapse toggle), tight `New chat` + admin links, clean `Today` / `Previous 7 Days` / `Earlier` chat list, slim borderless bottom user row, `h-12` minimal top bar, vertically centered empty hero (`What's on the agenda today?` tightly above a single-row `rounded-[28px]` `max-w-[760px]` pill composer), and matching `max-w-[760px]` conversation reading column.
- **Why**: User asked to copy the spacing and alignment of the ChatGPT UI.
- **Files**: `frontend/components/RoleShell.js`, `frontend/components/ui/ruixen-moon-chat.js`, `frontend/app/chat/page.js`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**: None.
- **How to test**: Refresh `http://localhost:3000/chat`, verify centered hero spacing and single-row pill composer, test sidebar search/collapse toggles, and submit a question to verify the `760px` reading column alignment.

---

## UI Fix: Restore Normal Ruixen Moon Text Box (2026-12-25)

- **What changed**: Restored the normal rectangular multi-line Ruixen Moon frosted-glass text box (`rounded-xl border border-neutral-700/80 bg-black/60 backdrop-blur-md` with bottom button row) while keeping all ChatGPT sidebar/header spacing and the `max-w-[760px]` column alignment.
- **Why**: User asked to keep the text box normal instead of the single-row pill bar.
- **Files**: `frontend/components/ui/ruixen-moon-chat.js`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**: None.
- **How to test**: Refresh `http://localhost:3000/chat` and confirm the normal frosted-glass text box renders with the ChatGPT spacing around it.

---

## Maintenance: Cleared All Chat History Data (2026-12-25)

- **What changed**: Deleted all rows from `certification_checks` (294 → 0) and `query_history` (79 → 0) in Neon `neondb`. All other tables (`users`, `products`, `customers`, `sales`, `sale_items`, `business_terms`) were left untouched.
- **Why**: User requested deleting all chat data history.
- **Files**: `docs/PROJECT_LOG.md` (database data operation only; no code changed).
- **Bugs, causes, and fixes**: None.
- **How to test**: Refresh `http://localhost:3000/chat` — the sidebar history list is now empty.

---

## UI Update: Canvas2D Gradient Mesh Background on Login Page (2026-12-25)

- **What changed**: Created a zero-dependency Canvas2D Lissajous looping mesh gradient background (`frontend/components/ui/gradient-mesh.js`) matched to the Mercury `#050505` / silver color theme and wired it into `frontend/components/ui/neural-access-login.js` replacing the CSS blob divs. Respects `prefers-reduced-motion`. Did not install Remotion or `zod` since the pasted snippet was only Remotion metadata (not a React browser render function).
- **Why**: User requested a mesh gradient background for `/login`.
- **Files**: `frontend/components/ui/gradient-mesh.js`, `frontend/components/ui/neural-access-login.js`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**: None.
- **How to test**: Run `npm run build` in `frontend/` and refresh `http://localhost:3000/login` to see the smooth looping Canvas2D mesh gradient behind the login form.

---

## UI Update: Match Login Gradient Mesh to Ruixen Moon Purple (2026-12-25)

- **What changed**: Updated the Canvas2D blob colors in `frontend/components/ui/gradient-mesh.js` from monochrome silver to the deep violet/indigo tones from the Ruixen Moon chat glow (`#6d5bf7`, `#4c3fd4`, `#8b7cf8`, `#2e2585`) over `#050505`.
- **Why**: User asked to use the purple glow color from `/chat` in the dynamic `/login` background.
- **Files**: `frontend/components/ui/gradient-mesh.js`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**: None.
- **How to test**: Refresh `http://localhost:3000/login` and verify the animated purple/indigo gradient mesh matches `/chat`.

---

## UX Polish: Motion Transitions, Copy SQL & Remove Top-Right Avatar (2026-12-25)

- **What changed**: Removed the redundant top-right account avatar from the header in `RoleShell.js` (profile stays in the bottom-left sidebar). Added smooth `framer-motion` animations for desktop sidebar collapse/expand, mobile drawer slide, expandable search bar (now also triggered with `Cmd/Ctrl+K`), `/chat` hero entrance, message & answer entrances, and collapsible SQL & checks accordion. Added a one-click **Copy** button with `"Copied"` feedback inside the SQL block, plus subtle tactile hover/press micro-interactions on starter pills.
- **Why**: User said the site felt too static/direct and asked to remove the top-right account logo in the chat area.
- **Files**: `frontend/components/RoleShell.js`, `frontend/app/chat/page.js`, `frontend/components/ui/ruixen-moon-chat.js`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**: None.
- **How to test**: Run `npm run build` in `frontend/`, open `http://localhost:3000/chat`, verify no avatar in the top-right corner, press `Ctrl+K` / toggle the sidebar, ask a question to see animated entrances, expand **Show SQL & checks**, and test **Copy**.

---

## Deployment: Frontend Live on Vercel (2026-12-25)

- **What changed**: Updated `frontend/next.config.mjs` so `/api/:path*` rewrites use `process.env.BACKEND_URL` (defaulting to `http://127.0.0.1:8001` locally, trimming trailing slashes). Deployed `frontend/` to Vercel production.
- **Why**: To make the Next.js frontend live on Vercel while keeping local dev working and allowing the FastAPI backend to be plugged in via `BACKEND_URL`.
- **Files**: `frontend/next.config.mjs`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**: None.
- **How to test**: Open the Vercel production URL to confirm the app loads; set `BACKEND_URL` in Vercel Project Settings once the FastAPI backend is deployed on Render/Railway, then redeploy.
- **Custom subdomain**: Assigned and attached `https://askdb-sambit.vercel.app` to the Vercel `frontend` project (`askdb.vercel.app` was already taken by another account).
- **Bug & fix**: Git-triggered Vercel build failed with `Couldn't find any 'pages' or 'app' directory` because the project's Root Directory was unset (monorepo root `d:\AskDB` has Next.js inside `frontend/`). Set `rootDirectory` to `"frontend"` via Vercel API so GitHub auto-deploys build cleanly.

---

## Deployment: FastAPI Backend Live on Vercel (2026-12-25)

- **What changed**: Added `backend/api/index.py`, `backend/vercel.json`, and `backend/.vercelignore` to run FastAPI on Vercel's Python runtime (`@vercel/python`). Created Vercel project `askdb-backend` (`rootDirectory: "backend"`), uploaded runtime env vars securely from `backend/.env` (never committed/printed, with `ENV=production`), deployed live to `https://askdb-backend.vercel.app`, verified `GET /api/health` returns `{"status":"ok"}`, and set `BACKEND_URL=https://askdb-backend.vercel.app` on the `frontend` Vercel project.
- **Why**: User asked to deploy the backend live on Vercel as well (no Render/Railway/Fly CLI was installed).
- **Files**: `backend/api/index.py`, `backend/vercel.json`, `backend/.vercelignore`, `backend/.gitignore`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**:
  - **Bug**: Running `vercel --prod` from inside `backend/` after setting `rootDirectory: "backend"` failed with `The specified Root Directory "backend" does not exist`.
  - **Cause**: CLI uploaded `backend/` as the root while Vercel looked for a nested `backend/` directory.
  - **Fix**: Pushed to GitHub (`61c98ee`) so Vercel's Git integration built inside `rootDirectory: "backend"` cleanly (`READY` in ~21s).
- **How to test**: `vercel curl https://askdb-backend.vercel.app/api/health` returns `{"status":"ok"}`. Disable Deployment Protection on `askdb-backend` in Vercel Project Settings so the `frontend` proxy can reach `/api/*` publicly.

---

## Bug Fix: Group Chat History by Conversation Session (2026-12-26)

- **What changed**: Added a nullable, indexed `session_id` column to `query_history` (migrated on Neon with Alembic `74bbafd25df4`). Updated `POST /api/chat/ask` to accept/return `session_id` (enforcing ownership so users cannot append to someone else's session) and `POST /api/chat/clarify` to inherit the original row's `session_id` (backfilling `legacy-<id>` for older rows). Added `GET /api/history/sessions` (one sidebar entry per session, titled by the first question) and `POST /api/history/sessions/{session_id}/open` (loads all turns chronologically; re-runs only `certified` SQL read-only). Updated `RoleShell.js` to list grouped sessions linking to `/chat?session=<id>` and refresh on `askdb:refresh-history`, and updated `app/chat/page.js` to track `sessionId`, send it on follow-ups, clear it on `New chat`, and load full threads from `?session=<id>` while keeping `?history=<id>` working.
- **Why**: Sending a clarification or follow-up message in the same conversation was creating a separate sidebar entry for every turn.
- **Files**: `backend/app/db/models.py`, `backend/alembic/versions/74bbafd25df4_add_session_id_to_query_history.py`, `backend/app/chat/router.py`, `backend/app/history/router.py`, `backend/tests/test_history_and_terms.py`, `frontend/components/RoleShell.js`, `frontend/app/chat/page.js`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**:
  - **Bug**: Two sidebar entries appeared for a single chat session when the user picked a clarification option or sent a follow-up.
  - **Cause**: `query_history` had no `session_id` column, and the sidebar fetched `GET /api/history` directly, rendering every individual attempt row as its own entry.
  - **Fix**: Grouped attempts by `session_id` in the backend while keeping every attempt logged in `query_history` and `certification_checks` for auditing, and switched the sidebar to `GET /api/history/sessions`.
- **How to test**: Run `pytest -v` in `backend/` (97 passed), `npm run build` in `frontend/`, then in `/chat` send an ambiguous question, pick a clarification option, and send a follow-up. Confirm the left sidebar shows only **one** entry under Today, and clicking it reloads all turns in the thread.

---

## UI Polish: Mobile-Friendly Layout & Safe Areas (2026-12-26)

- **What changed**: Added `viewport` export (`viewportFit: "cover"`, `themeColor: "#050505"`) in `frontend/app/layout.js`. Added `overscroll-behavior: none`, `-webkit-tap-highlight-color: transparent`, and momentum touch scrolling in `globals.css`. Switched `RoleShell.js` and `neural-access-login.js` from `100vh`/`h-screen` to `100dvh`/`h-dvh` with safe-area insets for notches and home indicators, capped the mobile drawer to `max-w-[85vw]`, enlarged mobile tap targets (`h-9 w-9` menu button, `min-h-[38px] min-w-[38px]` send button), changed the composer textarea to `text-base sm:text-sm` to prevent iOS Safari auto-zoom on focus, tightened mobile padding/text sizes on `/chat`, `/login`, and `ResultChart.js` (`h-52 sm:h-64`, `YAxis width={52}`).
- **Why**: User requested making the app mobile friendly.
- **Files**: `frontend/app/layout.js`, `frontend/app/globals.css`, `frontend/components/RoleShell.js`, `frontend/components/ui/ruixen-moon-chat.js`, `frontend/components/ui/neural-access-login.js`, `frontend/app/chat/page.js`, `frontend/components/ResultChart.js`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**: None.
- **How to test**: Run `npm run build` in `frontend/`, then open `https://askdb-sambit.vercel.app` on a phone (or Chrome DevTools mobile viewport `390×844`): verify no horizontal overflow, no iOS input zoom, drawer slides cleanly, bottom composer stays above the safe area/keyboard, and charts/tables fit smoothly.

---

## Fix: Multi-Turn Conversation Context, Typed Replies & 2-Clarification Cap (2026-12-26)

- **What changed**: Added per-user `<conversation_context>` (original question, answered clarifications marked `DO NOT repeat`, last certified SQL, and clarifications remaining — never any data rows) to both `generate_sql_or_clarify` and `check_intent` in `backend/app/ai/generator.py`. Added optional `assumption` field to `AIResponse`. Updated `backend/app/chat/router.py` with `_load_session_context`, `MAX_CLARIFICATIONS = 2` (hard `force_answer=True` retry after 2 clarifications), exact duplicate-clarification detection, and support for typing replies/follow-ups directly in `/api/chat/ask` (including `"something else"`, `"show more"`, `"only electronics"`, `"now by month"`). Kept minimal UI updates in `frontend/app/chat/page.js` (clarification reply placeholder and `"Assumed default"` pill; **New chat** action stays in sidebar and composer). Aligned `check_intent` fallback model default to `GEMINI_MODEL` (`gemini-2.5-flash` if unset).
- **Why**: Multi-turn chat previously lost context on typed replies and follow-ups, and could ask repeated clarifications indefinitely without a cap.
- **Files**: `backend/app/ai/generator.py`, `backend/app/chat/router.py`, `backend/tests/test_conversation_context.py`, `frontend/app/chat/page.js`, `docs/PROJECT_LOG.md`.
- **Bugs, causes, and fixes**:
  - **Bug**: Typing a reply (`"something else"`) or follow-up (`"only electronics"`) after a previous turn asked the question again (`"What would you like to know about the electronics category?"`) instead of continuing the conversation.
  - **Cause**: Neither `build_prompt` nor `build_intent_prompt` received previous questions, clarifications, or `last_certified_sql`, and there was no `MAX_CLARIFICATIONS` cap or anti-repeat check.
  - **Fix**: Built per-user session context from `query_history` (no data rows), passed it into both Gemini calls, added a hard 2-clarification limit with `force_answer=True` and stated assumptions, and enforced all 6 checks on every generated SQL.
- **Known limitation observed in live test**: In employee test turn `E3.5` (`"best products"` → `"whatever"`), Gemini paraphrased the same question (`"What metric would you like to use to determine the best products?"`), bypassing exact-string duplicate matching; the hard 2-clarification cap then forced a certified default answer with a stated assumption on `E3.6`.
- **How to test**: Run `pytest -v` in `backend/` (101 tests) and `npm run build` in `frontend/`. In `/chat`, ask an ambiguous question, type `"something else"` or pick an option, follow up with `"only electronics"` and `"now by month"`, and confirm all 6 checks pass.
