from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session
from app.database import get_db
from app import models, schemas
from uuid import UUID
from datetime import datetime
from typing import List

router = APIRouter()


@router.get("/companies/{company_id}/fields", response_model=List[schemas.FieldRead])
def get_company_fields(company_id: UUID, db: Session = Depends(get_db)):
    if not db.query(models.Company).filter(models.Company.id == company_id).first():
        raise HTTPException(status_code=404, detail="Company not found")
    return (
        db.query(models.Field)
        .filter(models.Field.company_id == company_id)
        .all()
    )


@router.put("/companies/{company_id}/fields/{field_key:path}", response_model=schemas.FieldRead)
def upsert_field(
    company_id: UUID,
    field_key: str,
    payload: schemas.FieldUpsert,
    db: Session = Depends(get_db),
):
    if not db.query(models.Company).filter(models.Company.id == company_id).first():
        raise HTTPException(status_code=404, detail="Company not found")

    field = (
        db.query(models.Field)
        .filter(
            models.Field.company_id == company_id,
            models.Field.field_key == field_key,
        )
        .first()
    )

    if field:
        field.value = payload.value
        field.source = models.FieldSource.manual
        field.updated_at = datetime.utcnow()
        field.updated_by = payload.updated_by
        field.confidence = None
        field.source_ref = None
    else:
        field = models.Field(
            company_id=company_id,
            field_key=field_key,
            value=payload.value,
            source=models.FieldSource.manual,
            updated_by=payload.updated_by,
        )
        db.add(field)

    db.commit()
    db.refresh(field)
    return field


@router.get("/companies/{company_id}/suggestions", response_model=List[schemas.SuggestionRead])
def get_company_suggestions(company_id: UUID, db: Session = Depends(get_db)):
    if not db.query(models.Company).filter(models.Company.id == company_id).first():
        raise HTTPException(status_code=404, detail="Company not found")
    return (
        db.query(models.FieldSuggestion)
        .filter(
            models.FieldSuggestion.company_id == company_id,
            models.FieldSuggestion.status.in_([
                models.SuggestionStatus.pending,
                models.SuggestionStatus.noted,
            ]),
        )
        .order_by(models.FieldSuggestion.created_at.desc())
        .all()
    )
