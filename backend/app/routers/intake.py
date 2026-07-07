from datetime import datetime
from fastapi import APIRouter, Depends, HTTPException, BackgroundTasks
from sqlalchemy.orm import Session
from app.database import get_db, SessionLocal
from app import models, schemas
from app.services import entity_resolution
from uuid import UUID
from typing import List, Optional

router = APIRouter()


def _run_extraction_bg(raw_content: str, company_name: str, company_id: str, source_str: str, source_ref: Optional[str]):
    """Background task: runs field extraction in a fresh DB session."""
    from app.services.extraction import extract_fields_from_content
    from app.dd_schema import ALL_FIELD_KEYS
    from app.models import SuggestionSource

    source = SuggestionSource.gmail if source_str == "gmail" else SuggestionSource.drive
    db = SessionLocal()
    try:
        extract_fields_from_content(
            content=raw_content,
            field_keys=ALL_FIELD_KEYS,
            company_name=company_name,
            db=db,
            company_id=UUID(company_id),
            source=source,
            source_ref=source_ref,
        )
    finally:
        # Clear the extracting indicator regardless of success/failure
        try:
            db.query(models.Company).filter(models.Company.id == UUID(company_id)).update(
                {"extraction_started_at": None}
            )
            db.commit()
        except Exception:
            pass
        db.close()


@router.get("", response_model=List[schemas.IntakeItemRead])
def list_intake_items(status: Optional[str] = None, db: Session = Depends(get_db)):
    query = db.query(models.IntakeItem)
    if status:
        query = query.filter(models.IntakeItem.status == status)
    items = query.order_by(models.IntakeItem.created_at.desc()).all()

    companies = db.query(models.Company).all()
    company_map = {c.id: c.name for c in companies}
    result = []
    for item in items:
        ir = schemas.IntakeItemRead.model_validate(item)
        if item.status == models.IntakeStatus.unmatched:
            ir.candidate_companies = entity_resolution.find_candidates(item, companies)
        if item.matched_company_id:
            ir.matched_company_name = company_map.get(item.matched_company_id)
        result.append(ir)
    return result


@router.post("/{item_id}/match")
def match_intake_item(
    item_id: UUID,
    payload: schemas.MatchIntakeItem,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    item = db.query(models.IntakeItem).filter(models.IntakeItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Intake item not found")

    company = db.query(models.Company).filter(models.Company.id == payload.company_id).first()
    if not company:
        raise HTTPException(status_code=404, detail="Company not found")

    item.matched_company_id = payload.company_id
    item.status = models.IntakeStatus.matched
    if item.raw_content:
        company.extraction_started_at = datetime.utcnow()
    db.commit()

    if item.raw_content:
        background_tasks.add_task(
            _run_extraction_bg,
            item.raw_content,
            company.name,
            str(company.id),
            item.source.value,
            item.raw_content_ref,
        )

    return {"ok": True, "company_id": str(payload.company_id)}


@router.post("/{item_id}/create-company")
def create_company_from_intake(
    item_id: UUID,
    payload: schemas.CreateCompanyFromIntake,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
):
    item = db.query(models.IntakeItem).filter(models.IntakeItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Intake item not found")

    company = models.Company(name=payload.company_name)
    if item.raw_content:
        company.extraction_started_at = datetime.utcnow()
    db.add(company)
    db.flush()

    item.matched_company_id = company.id
    item.status = models.IntakeStatus.matched
    db.commit()

    if item.raw_content:
        background_tasks.add_task(
            _run_extraction_bg,
            item.raw_content,
            company.name,
            str(company.id),
            item.source.value,
            item.raw_content_ref,
        )

    return {"ok": True, "company_id": str(company.id)}


@router.get("/{item_id}/suggest-name")
def suggest_intake_name(item_id: UUID, db: Session = Depends(get_db)):
    item = db.query(models.IntakeItem).filter(models.IntakeItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Intake item not found")
    name = entity_resolution.suggest_company_name(item)
    return {"suggested_name": name or ""}


@router.post("/{item_id}/ignore")
def ignore_intake_item(item_id: UUID, db: Session = Depends(get_db)):
    item = db.query(models.IntakeItem).filter(models.IntakeItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Intake item not found")
    item.status = models.IntakeStatus.ignored
    db.commit()
    return {"ok": True}


@router.post("/sync/gmail")
async def sync_gmail(background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    from app.services.gmail import sync_messages
    background_tasks.add_task(sync_messages)
    return {"ok": True, "message": "Gmail sync started in background"}


@router.post("/sync/drive")
async def sync_drive(background_tasks: BackgroundTasks, db: Session = Depends(get_db)):
    from app.services.drive import sync_files
    background_tasks.add_task(sync_files)
    return {"ok": True, "message": "Drive sync started in background"}
