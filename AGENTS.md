# AskDB Project Rules

- **Frontend (`/frontend`)**: Next.js App Router, JavaScript, Tailwind CSS, Recharts on port `3000`.
- **Backend (`/backend`)**: FastAPI, SQLAlchemy, psycopg 3, Alembic, SQLGlot, `google-genai`, PyJWT, `pwdlib[argon2]` on port `8001`.
- **Proxy**: Next.js rewrites `/api/:path*` to `http://127.0.0.1:8001/api/:path*`.
- **Roles**: `admin`, `manager`, `employee`. Permissions are enforced in the backend.
- **SQL Safety**: AI-generated SQL is untrusted. It runs only after certification, using a read-only PostgreSQL role.
- **Secrets**: Keep all secrets in `.env` (never hardcode, print, or commit them).
- **Workflow**: Do only the current phase. Read existing files before editing. Check installed package versions. Run code and tests and show real output before marking work done.
- **Project Log**: After every task, update `docs/PROJECT_LOG.md` in simple English: what changed, why, which files, any bug, its cause and its fix, and how to test it. Never include passwords or keys.
