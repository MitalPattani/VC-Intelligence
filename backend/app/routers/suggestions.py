from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session
from app.database import get_db
from app import models, schemas
from uuid import UUID
from datetime import datetime
from typing import Optional

router = APIRouter()


@router.post("/{suggestion_id}/accept", response_model=schemas.FieldRead)
def accept_suggestion(suggestion_id: UUID, db: Session = Depends(get_db)):
    suggestion = (
        db.query(models.FieldSuggestion)
        .filter(models.FieldSuggestion.id == suggestion_id)
        .first()
    )
    if not suggestion:
        raise HTTPException(status_code=404, detail="Suggestion not found")
    if suggestion.status != models.SuggestionStatus.pending:
        raise HTTPException(status_code=400, detail="Suggestion already resolved")

    field = (
        db.query(models.Field)
        .filter(
            models.Field.company_id == suggestion.company_id,
            models.Field.field_key == suggestion.field_key,
        )
        .first()
    )
    if not field:
        field = models.Field(
            company_id=suggestion.company_id,
            field_key=suggestion.field_key,
        )
        db.add(field)
        db.flush()

    field.value = suggestion.suggested_value
    field.source = models.FieldSource.confirmed
    field.source_ref = suggestion.source_ref
    field.confidence = suggestion.confidence
    field.updated_at = datetime.utcnow()
    field.updated_by = f"accepted:{suggestion.source}"

    suggestion.status = models.SuggestionStatus.accepted
    suggestion.field_id = field.id

    db.commit()
    db.refresh(field)
    return field


@router.post("/{suggestion_id}/reject")
def reject_suggestion(suggestion_id: UUID, db: Session = Depends(get_db)):
    suggestion = (
        db.query(models.FieldSuggestion)
        .filter(models.FieldSuggestion.id == suggestion_id)
        .first()
    )
    if not suggestion:
        raise HTTPException(status_code=404, detail="Suggestion not found")

    suggestion.status = models.SuggestionStatus.rejected
    db.commit()
    return {"ok": True}


class _NoteBody(BaseModel):
    note: Optional[str] = None


@router.post("/{suggestion_id}/note")
def note_suggestion(suggestion_id: UUID, body: _NoteBody, db: Session = Depends(get_db)):
    """
    Save the suggestion as a company comment without applying it to the field.
    Marks the suggestion as 'noted' so it no longer appears in pending.
    """
    suggestion = (
        db.query(models.FieldSuggestion)
        .filter(models.FieldSuggestion.id == suggestion_id)
        .first()
    )
    if not suggestion:
        raise HTTPException(status_code=404, detail="Suggestion not found")
    if suggestion.status != models.SuggestionStatus.pending:
        raise HTTPException(status_code=400, detail="Suggestion already resolved")

    suggestion.status = models.SuggestionStatus.noted
    db.commit()
    return {"ok": True}
