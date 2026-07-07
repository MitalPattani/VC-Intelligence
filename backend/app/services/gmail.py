import base64
import json
import logging
from app import models
from app.database import SessionLocal
from app.routers.auth import get_credentials

logger = logging.getLogger(__name__)


def _build_service():
    from googleapiclient.discovery import build
    from google.oauth2.credentials import Credentials

    creds_data = get_credentials()
    if not creds_data:
        raise RuntimeError("Google credentials not configured — visit /api/auth/google first")

    creds = Credentials(
        token=creds_data["token"],
        refresh_token=creds_data.get("refresh_token"),
        token_uri=creds_data["token_uri"],
        client_id=creds_data["client_id"],
        client_secret=creds_data["client_secret"],
        scopes=creds_data["scopes"],
    )
    return build("gmail", "v1", credentials=creds)


def _extract_body(payload: dict) -> str:
    """Recursively extract plain-text body from a Gmail message payload."""
    mime = payload.get("mimeType", "")

    if mime == "text/plain":
        data = payload.get("body", {}).get("data", "")
        if data:
            return base64.urlsafe_b64decode(data + "==").decode("utf-8", errors="replace")

    if mime == "text/html":
        # Fall back to HTML only if we find nothing better
        data = payload.get("body", {}).get("data", "")
        if data:
            raw = base64.urlsafe_b64decode(data + "==").decode("utf-8", errors="replace")
            # Strip tags crudely — good enough for LLM input
            import re
            return re.sub(r"<[^>]+>", " ", raw)

    # Recurse into multipart parts, prefer plain text
    parts = payload.get("parts", [])
    plain = next((p for p in parts if p.get("mimeType") == "text/plain"), None)
    if plain:
        return _extract_body(plain)
    for part in parts:
        result = _extract_body(part)
        if result.strip():
            return result

    return ""


def sync_messages(max_results: int = 50) -> None:
    """Poll Gmail for recent inbox messages and write new ones to intake_items."""
    try:
        service = _build_service()
    except RuntimeError as e:
        logger.warning("Gmail sync skipped: %s", e)
        return

    db = SessionLocal()
    try:
        result = service.users().messages().list(
            userId="me", maxResults=max_results, labelIds=["INBOX"]
        ).execute()

        for meta in result.get("messages", []):
            msg_id = meta["id"]
            ext_id = f"gmail:{msg_id}"

            if db.query(models.IntakeItem).filter(models.IntakeItem.external_id == ext_id).first():
                continue

            msg = service.users().messages().get(userId="me", id=msg_id, format="full").execute()
            payload = msg.get("payload", {})
            headers = {h["name"]: h["value"] for h in payload.get("headers", [])}
            body = _extract_body(payload)

            raw_content = json.dumps(
                {
                    "subject": headers.get("Subject", ""),
                    "from": headers.get("From", ""),
                    "date": headers.get("Date", ""),
                    "internal_date": msg.get("internalDate", ""),  # Unix ms — most reliable
                    "snippet": msg.get("snippet", ""),
                    "body": body[:8000],  # cap at 8k chars — plenty for extraction
                    "thread_id": msg.get("threadId", ""),
                }
            )

            db.add(
                models.IntakeItem(
                    source=models.IntakeSource.gmail,
                    external_id=ext_id,
                    raw_content=raw_content,
                    raw_content_ref=f"https://mail.google.com/mail/#inbox/{msg_id}",
                )
            )

        db.commit()
        logger.info("Gmail sync complete")
    except Exception:
        logger.exception("Gmail sync failed")
        db.rollback()
    finally:
        db.close()
