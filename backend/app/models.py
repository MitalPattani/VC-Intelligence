import uuid
import enum
from datetime import datetime
from sqlalchemy import Column, String, Float, ForeignKey, DateTime, Text, Enum as SAEnum
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from app.database import Base


class FieldSource(str, enum.Enum):
    manual = "manual"
    extracted_gmail = "extracted:gmail"
    extracted_drive = "extracted:drive"
    confirmed = "confirmed"


class SuggestionSource(str, enum.Enum):
    gmail = "gmail"
    drive = "drive"


class SuggestionStatus(str, enum.Enum):
    pending = "pending"
    accepted = "accepted"
    rejected = "rejected"
    noted = "noted"      # saved as a company comment, not applied to the field


class IntakeSource(str, enum.Enum):
    gmail = "gmail"
    drive = "drive"


class IntakeStatus(str, enum.Enum):
    unmatched = "unmatched"
    matched = "matched"
    ignored = "ignored"


class Company(Base):
    __tablename__ = "companies"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String(255), nullable=False)
    sector = Column(String(100))
    stage = Column(String(50))
    created_at = Column(DateTime, default=datetime.utcnow)
    extraction_started_at = Column(DateTime, nullable=True)

    fields = relationship("Field", back_populates="company", cascade="all, delete-orphan")
    intake_items = relationship("IntakeItem", back_populates="matched_company")
    suggestions = relationship("FieldSuggestion", back_populates="company", cascade="all, delete-orphan")
    comments = relationship("CompanyComment", back_populates="company", cascade="all, delete-orphan")


class Field(Base):
    __tablename__ = "fields"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    company_id = Column(UUID(as_uuid=True), ForeignKey("companies.id"), nullable=False)
    field_key = Column(String(255), nullable=False)
    value = Column(Text)
    source = Column(SAEnum(FieldSource), default=FieldSource.manual)
    source_ref = Column(String(500))
    confidence = Column(Float)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    updated_by = Column(String(255))

    company = relationship("Company", back_populates="fields")
    suggestions = relationship("FieldSuggestion", back_populates="field", foreign_keys="FieldSuggestion.field_id")


class FieldSuggestion(Base):
    __tablename__ = "field_suggestions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    field_id = Column(UUID(as_uuid=True), ForeignKey("fields.id"), nullable=True)
    company_id = Column(UUID(as_uuid=True), ForeignKey("companies.id"), nullable=False)
    field_key = Column(String(255), nullable=False)
    suggested_value = Column(Text, nullable=False)
    source = Column(SAEnum(SuggestionSource), nullable=False)
    model_id = Column(String(255))
    source_ref = Column(String(500))
    confidence = Column(Float)
    status = Column(SAEnum(SuggestionStatus), default=SuggestionStatus.pending)
    created_at = Column(DateTime, default=datetime.utcnow)

    field = relationship("Field", back_populates="suggestions", foreign_keys=[field_id])
    company = relationship("Company", back_populates="suggestions")


class CompanyComment(Base):
    __tablename__ = "company_comments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    company_id = Column(UUID(as_uuid=True), ForeignKey("companies.id"), nullable=False)
    text = Column(Text, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    company = relationship("Company", back_populates="comments")


class IntakeItem(Base):
    __tablename__ = "intake_items"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    source = Column(SAEnum(IntakeSource), nullable=False)
    external_id = Column(String(500), unique=True, nullable=False)
    raw_content = Column(Text)
    raw_content_ref = Column(String(500))
    matched_company_id = Column(UUID(as_uuid=True), ForeignKey("companies.id"), nullable=True)
    match_confidence = Column(Float)
    status = Column(SAEnum(IntakeStatus), default=IntakeStatus.unmatched)
    created_at = Column(DateTime, default=datetime.utcnow)

    matched_company = relationship("Company", back_populates="intake_items")
