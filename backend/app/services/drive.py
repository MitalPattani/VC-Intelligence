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
    return build("drive", "v3", credentials=creds)


def sync_files(max_results: int = 50) -> None:
    """Poll Drive for recently modified files and write new ones to intake_items."""
    try:
        service = _build_service()
    except RuntimeError as e:
        logger.warning("Drive sync skipped: %s", e)
        return

    db = SessionLocal()
    try:
        result = service.files().list(
            pageSize=max_results,
            orderBy="modifiedTime desc",
            fields="files(id,name,mimeType,webViewLink,modifiedTime,owners)",
        ).execute()

        for f in result.get("files", []):
            ext_id = f"drive:{f['id']}"

            if db.query(models.IntakeItem).filter(models.IntakeItem.external_id == ext_id).first():
                continue

            raw_content = json.dumps(
                {
                    "name": f.get("name", ""),
                    "mime_type": f.get("mimeType", ""),
                    "modified_time": f.get("modifiedTime", ""),
                    "owners": [o.get("emailAddress", "") for o in f.get("owners", [])],
                }
            )

            db.add(
                models.IntakeItem(
                    source=models.IntakeSource.drive,
                    external_id=ext_id,
                    raw_content=raw_content,
                    raw_content_ref=f.get("webViewLink"),
                )
            )

        db.commit()
        logger.info("Drive sync complete")
    except Exception:
        logger.exception("Drive sync failed")
        db.rollback()
    finally:
        db.close()
