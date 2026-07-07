from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.database import get_db, SessionLocal
from app import models, schemas
from uuid import UUID
from typing import List
from datetime import datetime

router = APIRouter()

_PIPELINE_FIELDS = {
    "company.description",
    "company.sector",
    "internal.decision",
    "internal.decision_rationale",
}


def _enrich_companies(companies, db: Session):
    """Batch-fetch pipeline fields and pending counts for a list of companies."""
    if not companies:
        return []

    company_ids = [c.id for c in companies]

    # One query for all relevant fields
    rows = (
        db.query(models.Field)
        .filter(
            models.Field.company_id.in_(company_ids),
            models.Field.field_key.in_(_PIPELINE_FIELDS),
        )
        .all()
    )
    fmap = {}
    for r in rows:
        fmap[(str(r.company_id), r.field_key)] = r.value

    # One query for all pending counts
    counts = dict(
        db.query(models.FieldSuggestion.company_id, func.count(models.FieldSuggestion.id))
        .filter(
            models.FieldSuggestion.company_id.in_(company_ids),
            models.FieldSuggestion.status == models.SuggestionStatus.pending,
        )
        .group_by(models.FieldSuggestion.company_id)
        .all()
    )

    result = []
    for c in companies:
        cid = str(c.id)
        cr = schemas.CompanyRead.model_validate(c)
        cr.pending_suggestions_count = counts.get(c.id, 0)
        cr.description = fmap.get((cid, "company.description"))
        cr.decision = fmap.get((cid, "internal.decision"))
        cr.decision_rationale = fmap.get((cid, "internal.decision_rationale"))
        cr.sector_field = fmap.get((cid, "company.sector"))
        cr.extraction_started_at = c.extraction_started_at
        result.append(cr)
    return result


@router.get("", response_model=List[schemas.CompanyRead])
def list_companies(db: Session = Depends(get_db)):
    companies = db.query(models.Company).order_by(models.Company.created_at.desc()).all()
    return _enrich_companies(companies, db)


@router.post("", response_model=schemas.CompanyRead, status_code=201)
def create_company(payload: schemas.CompanyCreate, db: Session = Depends(get_db)):
    company = models.Company(**payload.model_dump())
    db.add(company)
    db.commit()
    db.refresh(company)
    cr = schemas.CompanyRead.model_validate(company)
    cr.pending_suggestions_count = 0
    return cr


@router.get("/{company_id}", response_model=schemas.CompanyRead)
def get_company(company_id: UUID, db: Session = Depends(get_db)):
    company = db.query(models.Company).filter(models.Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    return _enrich_companies([company], db)[0]


@router.delete("/{company_id}", status_code=204)
def delete_company(company_id: UUID, db: Session = Depends(get_db)):
    company = db.query(models.Company).filter(models.Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    db.query(models.IntakeItem).filter(
        models.IntakeItem.matched_company_id == company_id
    ).update({"matched_company_id": None, "status": models.IntakeStatus.unmatched})
    db.delete(company)
    db.commit()


@router.post("/{company_id}/accept-all")
def accept_all_suggestions(company_id: UUID, db: Session = Depends(get_db)):
    if not db.query(models.Company).filter(models.Company.id == company_id).first():
        raise HTTPException(status_code=404, detail="Company not found")

    suggestions = (
        db.query(models.FieldSuggestion)
        .filter(
            models.FieldSuggestion.company_id == company_id,
            models.FieldSuggestion.status == models.SuggestionStatus.pending,
        )
        .all()
    )
    if not suggestions:
        return {"ok": True, "accepted": 0}

    field_keys = list({s.field_key for s in suggestions})
    existing = {
        f.field_key: f
        for f in db.query(models.Field).filter(
            models.Field.company_id == company_id,
            models.Field.field_key.in_(field_keys),
        ).all()
    }

    from app.services.entity_resolution import normalize_sector

    for s in suggestions:
        field = existing.get(s.field_key)
        if not field:
            field = models.Field(company_id=company_id, field_key=s.field_key)
            db.add(field)
            db.flush()
            existing[s.field_key] = field

        value = s.suggested_value
        if s.field_key == "company.sector":
            value = normalize_sector(value, db)
        field.value = value
        field.source = models.FieldSource.confirmed
        field.source_ref = s.source_ref
        field.confidence = s.confidence
        field.updated_at = datetime.utcnow()
        field.updated_by = f"accepted:{s.source}"

        s.status = models.SuggestionStatus.accepted
        s.field_id = field.id

    db.commit()
    return {"ok": True, "accepted": len(suggestions)}


@router.post("/{company_id}/reject-all")
def reject_all_suggestions(company_id: UUID, db: Session = Depends(get_db)):
    if not db.query(models.Company).filter(models.Company.id == company_id).first():
        raise HTTPException(status_code=404, detail="Company not found")

    rejected = (
        db.query(models.FieldSuggestion)
        .filter(
            models.FieldSuggestion.company_id == company_id,
            models.FieldSuggestion.status == models.SuggestionStatus.pending,
        )
        .update({"status": models.SuggestionStatus.rejected})
    )
    db.commit()
    return {"ok": True, "rejected": rejected}


def _re_extract_bg(company_id: str, company_name: str):
    from app.services.extraction import extract_fields_from_content
    from app.dd_schema import ALL_FIELD_KEYS

    db = SessionLocal()
    try:
        cid = UUID(company_id)
        db.query(models.FieldSuggestion).filter(
            models.FieldSuggestion.company_id == cid
        ).delete()
        db.commit()

        intake_items = db.query(models.IntakeItem).filter(
            models.IntakeItem.matched_company_id == cid
        ).all()

        for item in intake_items:
            if not item.raw_content:
                continue
            source = (
                models.SuggestionSource.gmail
                if item.source == models.IntakeSource.gmail
                else models.SuggestionSource.drive
            )
            extract_fields_from_content(
                content=item.raw_content,
                field_keys=ALL_FIELD_KEYS,
                company_name=company_name,
                db=db,
                company_id=cid,
                source=source,
                source_ref=item.raw_content_ref,
            )
    finally:
        # Clear extraction flag when all items are processed
        try:
            db.query(models.Company).filter(models.Company.id == UUID(company_id)).update(
                {"extraction_started_at": None}
            )
            db.commit()
        except Exception:
            pass
        db.close()


@router.post("/{company_id}/re-extract")
def re_extract(company_id: UUID, background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    company = db.query(models.Company).filter(models.Company.id == company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")
    intake_count = db.query(models.IntakeItem).filter(
        models.IntakeItem.matched_company_id == company_id
    ).count()
    if intake_count == 0:
        raise HTTPException(status_code=400, detail="No intake items matched to this company")
    company.extraction_started_at = datetime.utcnow()
    db.commit()
    background_tasks.add_task(_re_extract_bg, str(company_id), company.name)
    return {"ok": True, "intake_items": intake_count}


@router.post("/normalize-sectors")
def normalize_sectors(db: Session = Depends(get_db)):
    """
    Use LLM to cluster all existing sector labels and merge similar ones.
    Safe to call multiple times — idempotent.
    """
    from app.services.entity_resolution import cluster_existing_sectors

    mapping = cluster_existing_sectors(db)
    if not mapping:
        return {"updated": 0, "mapping": {}}

    # Only apply mappings that actually change the value
    changes = {k: v for k, v in mapping.items() if k != v}
    if not changes:
        return {"updated": 0, "mapping": mapping}

    fields = db.query(models.Field).filter(
        models.Field.field_key == "company.sector",
        models.Field.value.in_(changes.keys()),
    ).all()

    for f in fields:
        canonical = changes.get(f.value)
        if canonical:
            f.value = canonical

    db.commit()
    return {"updated": len(fields), "mapping": mapping, "merged": changes}


@router.get("/{company_id}/comments", response_model=List[schemas.CompanyCommentRead])
def list_comments(company_id: UUID, db: Session = Depends(get_db)):
    return (
        db.query(models.CompanyComment)
        .filter(models.CompanyComment.company_id == company_id)
        .order_by(models.CompanyComment.created_at.asc())
        .all()
    )


@router.post("/{company_id}/comments", response_model=schemas.CompanyCommentRead, status_code=201)
def add_comment(company_id: UUID, payload: schemas.CompanyCommentCreate, db: Session = Depends(get_db)):
    if not db.query(models.Company).filter(models.Company.id == company_id).first():
        raise HTTPException(status_code=404, detail="Company not found")
    comment = models.CompanyComment(company_id=company_id, text=payload.text.strip())
    db.add(comment)
    db.commit()
    db.refresh(comment)
    return comment
