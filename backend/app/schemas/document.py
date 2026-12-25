"""Pydantic API schemas for bank-scoped customer document management."""

from __future__ import annotations

from datetime import datetime
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.document import (
    AllowedDocumentMimeType,
    DocumentCategory,
    DocumentProcessingStatus,
    DocumentStorageBackend,
    DocumentVerificationStatus,
    ExtractedOcrField,
    OcrExtractionReviewStatus,
    OcrFieldReviewAction,
)


class DocumentPublic(BaseModel):
    """Sanitized document metadata returned to authenticated employees of the owning bank."""

    model_config = ConfigDict(extra="forbid")

    document_id: str
    bank_id: str
    customer_id: str
    category: DocumentCategory
    document_name: str
    original_filename: str
    content_type: AllowedDocumentMimeType
    file_size_bytes: int
    sha256_checksum: str
    storage_backend: DocumentStorageBackend
    storage_key: str
    processing_status: DocumentProcessingStatus
    verification_status: DocumentVerificationStatus
    uploaded_by_employee_id: str
    uploaded_at: datetime
    reviewed_by_employee_id: Optional[str] = None
    reviewed_at: Optional[datetime] = None
    review_remarks: Optional[str] = None
    ocr_engine: Optional[str] = None
    ocr_page_count: Optional[int] = None
    ocr_raw_text: Optional[str] = None
    ocr_extracted_fields: list[ExtractedOcrField] = Field(default_factory=list)
    ocr_review_status: OcrExtractionReviewStatus = "not_applicable"
    ocr_completed_at: Optional[datetime] = None
    ocr_reviewed_by_employee_id: Optional[str] = None
    ocr_reviewed_at: Optional[datetime] = None
    ocr_error: Optional[str] = None
    ocr_processing_ms: Optional[int] = None


class DocumentListResponse(BaseModel):
    """Bank-scoped list response for uploaded customer documents."""

    model_config = ConfigDict(extra="forbid")

    bank_id: str
    customer_id: Optional[str] = None
    total: int
    page: int = 1
    page_size: int = 50
    documents: list[DocumentPublic]


class DocumentUploadResponse(BaseModel):
    """Confirmation payload returned after storing a validated document."""

    model_config = ConfigDict(extra="forbid")

    message: str
    document: DocumentPublic


class DocumentReviewRequest(BaseModel):
    """Officer review payload to verify, reject, or return a document to review."""

    model_config = ConfigDict(extra="forbid")

    verification_status: DocumentVerificationStatus
    review_remarks: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("review_remarks")
    @classmethod
    def trim_remarks(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class DocumentReviewResponse(BaseModel):
    """Confirmation payload returned after updating a document's verification review."""

    model_config = ConfigDict(extra="forbid")

    message: str
    document: DocumentPublic


class DocumentDeleteResponse(BaseModel):
    """Confirmation payload returned after deleting a document binary and metadata record."""

    model_config = ConfigDict(extra="forbid")

    message: str
    document_id: str
    customer_id: str
    bank_id: str


class OcrFieldReviewPatch(BaseModel):
    """Officer edit and accept/reject decision for one OCR-extracted field."""

    model_config = ConfigDict(extra="forbid")

    field_key: str = Field(..., min_length=2, max_length=64)
    edited_value: Optional[str] = Field(default=None, max_length=500)
    review_action: OcrFieldReviewAction

    @field_validator("field_key")
    @classmethod
    def clean_field_key(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("field_key cannot be blank.")
        return cleaned

    @field_validator("edited_value")
    @classmethod
    def clean_edited_value(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class DocumentOcrReviewRequest(BaseModel):
    """Employee edits and accept/reject dispositions on extracted OCR fields before verification."""

    model_config = ConfigDict(extra="forbid")

    fields: list[OcrFieldReviewPatch] = Field(..., min_length=1, max_length=50)


class DocumentOcrResponse(BaseModel):
    """Response payload returned after running or re-running real Automated OCR."""

    model_config = ConfigDict(extra="forbid")

    message: str
    document: DocumentPublic


class DocumentOcrReviewResponse(BaseModel):
    """Response payload returned after saving employee edits or accept/reject OCR reviews."""

    model_config = ConfigDict(extra="forbid")

    message: str
    document: DocumentPublic
