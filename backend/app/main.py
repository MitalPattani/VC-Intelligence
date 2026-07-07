import os
os.environ.setdefault("OAUTHLIB_INSECURE_TRANSPORT", "1")  # allow http:// for local dev

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.config import settings
from app.database import engine, Base
from app.routers import companies, fields, suggestions, intake, auth
from app.dd_schema import DD_SCHEMA

Base.metadata.create_all(bind=engine)

# Idempotent column additions for tables that pre-date a model change
from sqlalchemy import text as _text
with engine.connect() as _conn:
    _conn.execute(_text(
        "ALTER TABLE companies ADD COLUMN IF NOT EXISTS extraction_started_at TIMESTAMP"
    ))
    # Add new enum values without touching existing ones
    _conn.execute(_text(
        "ALTER TYPE suggestionstatus ADD VALUE IF NOT EXISTS 'noted'"
    ))
    _conn.commit()

app = FastAPI(title="VC DD Pipeline", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(companies.router, prefix="/api/companies", tags=["companies"])
app.include_router(fields.router, prefix="/api", tags=["fields"])
app.include_router(suggestions.router, prefix="/api/suggestions", tags=["suggestions"])
app.include_router(intake.router, prefix="/api/intake", tags=["intake"])
app.include_router(auth.router, prefix="/api/auth", tags=["auth"])


@app.get("/api/health")
def health():
    from app.services.extraction import _get_llm
    bedrock_ok = _get_llm() is not None
    return {"status": "ok", "bedrock": "connected" if bedrock_ok else "not configured"}


@app.get("/api/schema")
def get_schema():
    return DD_SCHEMA
