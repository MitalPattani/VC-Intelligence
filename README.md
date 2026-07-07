# VC Due Diligence Pipeline

A standalone system for pulling founder communications from **Gmail** and documents from **Google Drive** into a structured, per-company due-diligence record — with AI-assisted extraction, field-level provenance, and human-in-the-loop conflict resolution.

Nothing is ever overwritten silently: extracted values arrive as **pending suggestions** shown in a GitHub-style inline diff, and new company records are only created after explicit human confirmation.

## Features

- **Structured DD schema** — 8 sections (Company Profile, Founders & Team, Cap Table & Deal Terms, Financials, Legal & Compliance, Market & Competition, Reference Calls, Internal Notes) covering ~50 fields.
- **Field-level provenance** — every field tracks its `source` (manual / extracted:gmail / extracted:drive / confirmed), a `source_ref`, and a `confidence` score.
- **Inline diff conflict resolution** — AI-extracted values never auto-overwrite existing data. They surface as red/green suggestions you accept or reject.
- **Entity resolution** — incoming intake items are fuzzy-matched to existing companies via a confirmation modal, preventing duplicate records.
- **AI extraction via AWS Bedrock** — Claude reads matched Gmail threads and Drive documents and proposes field values. Runs in a background task on match. Degrades gracefully: with no AWS credentials the app still works, extraction is simply skipped.
- **Google OAuth** — read-only Gmail and Drive access.

## Tech Stack

| Layer     | Technology |
|-----------|------------|
| Backend   | FastAPI, SQLAlchemy 2, Pydantic v2 |
| Database  | PostgreSQL 16 (Docker) |
| Frontend  | React 18, Vite 6, Tailwind CSS 3, React Router 6 |
| AI        | LangChain + AWS Bedrock (Claude) |
| Integrations | Gmail API, Google Drive API (OAuth 2.0) |

## Project Structure

```
vc-dd-pipeline/
├── backend/
│   ├── app/
│   │   ├── main.py             # FastAPI app + router wiring
│   │   ├── config.py           # Settings (env-driven)
│   │   ├── database.py         # SQLAlchemy engine/session
│   │   ├── models.py           # ORM models
│   │   ├── schemas.py          # Pydantic schemas
│   │   ├── dd_schema.py        # The DD field definitions
│   │   ├── routers/            # companies, fields, suggestions, intake, auth
│   │   └── services/           # gmail, drive, extraction, entity_resolution
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   └── src/
│       ├── pages/              # Dashboard, IntakePage, CompanyDetail
│       ├── components/         # FieldWithDiff, EntityResolutionModal
│       └── api/client.js
└── docker-compose.yml          # PostgreSQL
```

## Getting Started

### Prerequisites

- Python 3.11+
- Node.js 18+
- Docker (for PostgreSQL)
- *(Optional)* AWS credentials with Bedrock access, for AI extraction
- *(Optional)* Google OAuth 2.0 credentials, for Gmail/Drive integration

### 1. Start the database

```bash
docker compose up -d
```

### 2. Backend

```bash
cd backend
python -m venv venv
# Windows PowerShell:
venv\Scripts\Activate.ps1
# macOS/Linux:
# source venv/bin/activate

pip install -r requirements.txt

cp .env.example .env   # then fill in your values
uvicorn app.main:app --reload --port 8000
```

The API runs at `http://localhost:8000`. Interactive docs at `http://localhost:8000/docs`.

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
```

The app runs at `http://localhost:5173`.

## Configuration

Copy `backend/.env.example` to `backend/.env` and set:

| Variable | Description |
|----------|-------------|
| `DATABASE_URL` | Postgres connection string (defaults match `docker-compose.yml`) |
| `BEDROCK_MODEL_ID` | Bedrock model ID for extraction (leave AWS creds unset to run without AI) |
| `AWS_REGION` | AWS region for Bedrock |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | OAuth 2.0 Web credentials from Google Cloud Console |
| `GOOGLE_REDIRECT_URI` | `http://localhost:8000/api/auth/google/callback` |
| `SECRET_KEY` | Random secret for the app |
| `CORS_ORIGINS` | Allowed frontend origins, e.g. `["http://localhost:5173"]` |

**Google OAuth setup:** create an OAuth 2.0 Client ID (type *Web application*) at [console.cloud.google.com](https://console.cloud.google.com), and add `http://localhost:8000/api/auth/google/callback` as an authorized redirect URI.

## API Endpoints

| Route | Purpose |
|-------|---------|
| `GET /api/health` | Health check + Bedrock connectivity status |
| `GET /api/schema` | The DD field schema |
| `/api/companies` | Company CRUD |
| `/api/fields` | Per-field values and provenance |
| `/api/suggestions` | Pending AI suggestions (accept / reject) |
| `/api/intake` | Intake items and matching |
| `/api/auth` | Google OAuth flow |

## Notes & Limitations

- **Single-user MVP.** Google OAuth credentials are held in-memory; a production deployment would persist them per-user in the database.
- On startup the backend runs a couple of idempotent schema migrations directly against Postgres.

## License

Private / unlicensed.
