from pydantic import BaseModel
from typing import Optional, List
from datetime import datetime
from uuid import UUID
from app.models import FieldSource, SuggestionSource, SuggestionStatus, IntakeSource, IntakeStatus


class CompanyCreate(BaseModel):
    name: str
    sector: Optional[str] = None
    stage: Optional[str] = None


class CompanyRead(BaseModel):
    id: UUID
    name: str
    sector: Optional[str] = None
    stage: Optional[str] = None
    created_at: datetime
    pending_suggestions_count: int = 0
    description: Optional[str] = None
    decision: Optional[str] = None
    decision_rationale: Optional[str] = None
    sector_field: Optional[str] = None
    extraction_started_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class CompanyCommentRead(BaseModel):
    id: UUID
    company_id: UUID
    text: str
    created_at: datetime

    class Config:
        from_attributes = True


class CompanyCommentCreate(BaseModel):
    text: str


class FieldUpsert(BaseModel):
    value: Optional[str] = None
    updated_by: str = "manual"


class FieldRead(BaseModel):
    id: UUID
    company_id: UUID
    field_key: str
    value: Optional[str] = None
    source: FieldSource
    source_ref: Optional[str] = None
    confidence: Optional[float] = None
    updated_at: datetime
    updated_by: Optional[str] = None

    class Config:
        from_attributes = True


class SuggestionRead(BaseModel):
    id: UUID
    field_id: Optional[UUID] = None
    company_id: UUID
    field_key: str
    suggested_value: str
    source: SuggestionSource
    model_id: Optional[str] = None
    source_ref: Optional[str] = None
    confidence: Optional[float] = None
    status: SuggestionStatus
    created_at: datetime

    class Config:
        from_attributes = True


class IntakeItemRead(BaseModel):
    id: UUID
    source: IntakeSource
    external_id: str
    raw_content: Optional[str] = None
    raw_content_ref: Optional[str] = None
    matched_company_id: Optional[UUID] = None
    matched_company_name: Optional[str] = None
    match_confidence: Optional[float] = None
    status: IntakeStatus
    created_at: datetime
    candidate_companies: List[dict] = []

    class Config:
        from_attributes = True


class MatchIntakeItem(BaseModel):
    company_id: UUID


class CreateCompanyFromIntake(BaseModel):
    company_name: str
