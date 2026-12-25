# AskDB

Ask business questions in English and get answers from PostgreSQL.

## Stack

- **Frontend (`/frontend`)**: Next.js (App Router), JavaScript, Tailwind CSS, Recharts (port `3000`)
- **Backend (`/backend`)**: FastAPI, SQLAlchemy, psycopg 3, Alembic, SQLGlot, `google-genai`, PyJWT, `pwdlib[argon2]` (port `8001`)

## Roles

- `admin`
- `manager`
- `employee`

Permissions are enforced in the backend.

## Project Structure

```text
AskDB/
├── backend/
│   ├── app/
│   │   ├── main.py          # FastAPI entry point (GET /api/health)
│   │   ├── auth/
│   │   ├── chat/
│   │   ├── ai/
│   │   ├── certify/
│   │   ├── execute/
│   │   ├── history/
│   │   └── db/
│   ├── tests/
│   │   └── test_health.py
│   └── requirements.txt
├── frontend/                # Next.js App Router app (rewrites /api/* -> :8001/api/*)
├── .env.example
├── .gitignore
└── README.md
```

## Setup

1. Copy `.env.example` to `.env` and fill in your values.
2. **Backend**:
   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8001
   ```
3. **Frontend**:
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
4. Open `http://localhost:3000` to see the `/api/health` response proxied from the backend.

## Testing

```powershell
cd backend
.\.venv\Scripts\pytest
```
