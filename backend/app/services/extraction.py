import logging
from datetime import datetime
from typing import Optional
from uuid import UUID
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session
from app import models
from app.config import settings

logger = logging.getLogger(__name__)


class _FieldResult(BaseModel):
    field_key: str
    extracted_value: Optional[str] = None
    confidence: float = Field(ge=0.0, le=1.0, default=0.0)


class _BulkExtractionResult(BaseModel):
    """Bulk extraction of due-diligence fields from a document. Return one entry per requested field_key, even when the value is null."""
    results: list[_FieldResult]


_SOURCE_TO_FIELD_SOURCE = {
    models.SuggestionSource.gmail:  models.FieldSource.extracted_gmail,
    models.SuggestionSource.drive:  models.FieldSource.extracted_drive,
}


def _get_llm():
    try:
        import boto3
        from langchain_aws import ChatBedrockConverse

        session_kwargs = {"region_name": settings.aws_region}
        if settings.aws_access_key_id and settings.aws_secret_access_key:
            session_kwargs["aws_access_key_id"] = settings.aws_access_key_id
            session_kwargs["aws_secret_access_key"] = settings.aws_secret_access_key

        session = boto3.Session(**session_kwargs)
        session.client("sts").get_caller_identity()

        return ChatBedrockConverse(
            model=settings.bedrock_model_id,
            region_name=settings.aws_region,
            credentials_profile_name=None,
            aws_access_key_id=settings.aws_access_key_id,
            aws_secret_access_key=settings.aws_secret_access_key,
            temperature=0,
        )
    except Exception as exc:
        logger.warning("Bedrock unavailable (%s) — extraction disabled", exc)
        return None


def extract_fields_from_content(
    content: str,
    field_keys: list[str],
    company_name: str,
    db: Session,
    company_id: UUID,
    source: models.SuggestionSource,
    source_ref: Optional[str] = None,
) -> int:
    """
    Extract all requested DD fields in a single Bedrock call.

    First sync (no existing field value): auto-accept directly into the fields table.
    Subsequent syncs (field already has a value): create a pending suggestion for human review.

    Returns the total number of fields written or staged.
    """
    llm = _get_llm()
    if llm is None:
        return 0

    from langchain_core.messages import HumanMessage
    from app.dd_schema import DD_SCHEMA

    field_labels = {f["key"]: f["label"] for s in DD_SCHEMA for f in s["fields"]}
    field_list = "\n".join(
        f'  - "{key}": {field_labels.get(key, key)}' for key in field_keys
    )

    prompt = (
        f"You are extracting structured data for VC due diligence on the company '{company_name}'.\n\n"
        f"Extract values for every field listed below from the document content.\n"
        f"For each field return field_key, extracted_value (string or null), and confidence (0.0–1.0).\n"
        f"Set extracted_value to null and confidence to 0 when the field cannot be determined from the content.\n\n"
        f"Fields:\n{field_list}\n\n"
        f"Document content:\n{content[:8000]}"
    )

    structured_llm = llm.with_structured_output(_BulkExtractionResult)
    total = 0

    try:
        bulk: _BulkExtractionResult = structured_llm.invoke([HumanMessage(content=prompt)])

        valid_keys = set(field_keys)

        # Fields that already have a confirmed/manual value — changes need review
        existing_fields: dict[str, models.Field] = {
            f.field_key: f
            for f in db.query(models.Field).filter(
                models.Field.company_id == company_id,
                models.Field.field_key.in_(valid_keys),
            ).all()
        }

        # Pending suggestions already staged — deduplicate
        existing_pending = {
            (row.field_key, row.suggested_value)
            for row in db.query(
                models.FieldSuggestion.field_key,
                models.FieldSuggestion.suggested_value,
            ).filter(
                models.FieldSuggestion.company_id == company_id,
                models.FieldSuggestion.status == models.SuggestionStatus.pending,
            ).all()
        }

        field_source = _SOURCE_TO_FIELD_SOURCE[source]

        for r in bulk.results:
            if r.field_key not in valid_keys:
                continue
            if not r.extracted_value or r.confidence < 0.3:
                continue

            existing = existing_fields.get(r.field_key)

            # Normalise sector to avoid creating duplicate groups
            field_value = r.extracted_value
            if r.field_key == "company.sector":
                from app.services.entity_resolution import normalize_sector
                field_value = normalize_sector(field_value, db)

            if existing is None or existing.value is None:
                # No prior value — write directly (auto-accept)
                if existing is None:
                    new_field = models.Field(
                        company_id=company_id,
                        field_key=r.field_key,
                        value=field_value,
                        source=field_source,
                        source_ref=source_ref,
                        confidence=r.confidence,
                        updated_at=datetime.utcnow(),
                        updated_by=f"auto:{source.value}",
                    )
                    db.add(new_field)
                    existing_fields[r.field_key] = new_field
                else:
                    existing.value = field_value
                    existing.source = field_source
                    existing.source_ref = source_ref
                    existing.confidence = r.confidence
                    existing.updated_at = datetime.utcnow()
                    existing.updated_by = f"auto:{source.value}"
                total += 1
            else:
                # Field already has a value — only create a suggestion if the value actually changed
                if field_value == existing.value:
                    continue
                if (r.field_key, field_value) in existing_pending:
                    continue
                existing_pending.add((r.field_key, field_value))
                db.add(
                    models.FieldSuggestion(
                        company_id=company_id,
                        field_key=r.field_key,
                        suggested_value=field_value,
                        source=source,
                        model_id=settings.bedrock_model_id,
                        source_ref=source_ref,
                        confidence=r.confidence,
                        status=models.SuggestionStatus.pending,
                    )
                )
                total += 1

    except Exception:
        logger.exception("Bulk extraction failed for company %s", company_id)

    if total:
        still_exists = db.query(models.Company).filter(models.Company.id == company_id).count()
        if still_exists:
            db.commit()
        else:
            db.rollback()
            logger.warning("Company %s deleted before results could be saved — discarding", company_id)
            return 0

    logger.info("Extraction wrote/staged %d fields for company %s", total, company_id)
    return total
