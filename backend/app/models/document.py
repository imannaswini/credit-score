"""Bank-scoped Customer Document metadata model and MongoDB index specifications."""

from __future__ import annotations

from datetime import datetime, timezone
import re
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator
from pymongo import ASCENDING, DESCENDING, IndexModel

from app.core.security import build_bank_scoped_query, normalize_bank_id

DOCUMENTS_COLLECTION = "documents"
DOCUMENT_GRIDFS_BUCKET = "customer_documents"
MAX_DOCUMENT_FILE_SIZE_BYTES = 10 * 1024 * 1024

DocumentCategory = Literal[
    "identity_proof",
    "address_proof",
    "income_proof",
    "bank_statement",
    "employment_proof",
    "other_supporting_documents",
]

ALLOWED_DOCUMENT_CATEGORIES: tuple[DocumentCategory, ...] = (
    "identity_proof",
    "address_proof",
    "income_proof",
    "bank_statement",
    "employment_proof",
    "other_supporting_documents",
)

DocumentStorageBackend = Literal["gridfs"]
DocumentProcessingStatus = Literal[
    "stored",
    "awaiting_ocr",
    "ocr_completed",
    "ocr_unavailable",
    "failed",
]
DocumentVerificationStatus = Literal["pending_review", "verified", "rejected"]
OcrConfidenceLevel = Literal["high", "medium", "low"]
OcrFieldReviewAction = Literal["pending", "accepted", "rejected"]
OcrExtractionReviewStatus = Literal[
    "not_applicable",
    "pending_review",
    "reviewed",
    "rejected",
]
AllowedDocumentMimeType = Literal[
    "application/pdf",
    "image/png",
    "image/jpeg",
    "image/webp",
]

DOCUMENT_INDEX_MODELS: list[IndexModel] = [
    IndexModel(
        [("bank_id", ASCENDING), ("document_id", ASCENDING)],
        name="uq_bank_document_id",
        unique=True,
    ),
    IndexModel(
        [("bank_id", ASCENDING), ("customer_id", ASCENDING), ("uploaded_at", DESCENDING)],
        name="idx_bank_customer_uploaded_at",
    ),
    IndexModel(
        [("bank_id", ASCENDING), ("customer_id", ASCENDING), ("sha256_checksum", ASCENDING)],
        name="uq_bank_customer_sha256",
        unique=True,
    ),
]

_SHA256_REGEX = re.compile(r"^[0-9a-f]{64}$")


def utc_now() -> datetime:
    """Return current timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


class ExtractedOcrField(BaseModel):
    """Single structured key-value field extracted from a customer document via OCR."""

    model_config = ConfigDict(extra="forbid")

    field_key: str = Field(..., min_length=2, max_length=64)
    label: str = Field(..., min_length=2, max_length=120)
    extracted_value: str = Field(..., min_length=1, max_length=500)
    edited_value: Optional[str] = Field(default=None, max_length=500)
    final_value: str = Field(..., min_length=1, max_length=500)
    confidence: float = Field(..., ge=0.0, le=1.0)
    confidence_level: OcrConfidenceLevel
    source_line: Optional[str] = Field(default=None, max_length=300)
    page_number: int = Field(default=1, ge=1)
    review_action: OcrFieldReviewAction = "pending"
    was_edited: bool = False

    @field_validator("field_key", "label", "extracted_value", "final_value")
    @classmethod
    def clean_required_strings(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("OCR field attribute cannot be blank.")
        return cleaned

    @field_validator("edited_value", "source_line")
    @classmethod
    def clean_optional_strings(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class CustomerDocumentMetadata(BaseModel):
    """Persisted bank-scoped customer document metadata referencing GridFS binary storage."""

    model_config = ConfigDict(extra="forbid")

    document_id: str = Field(..., min_length=3, max_length=64)
    bank_id: str = Field(..., min_length=2, max_length=64)
    customer_id: str = Field(..., min_length=3, max_length=64)
    category: DocumentCategory
    document_name: str = Field(..., min_length=2, max_length=160)
    original_filename: str = Field(..., min_length=1, max_length=255)
    content_type: AllowedDocumentMimeType
    file_size_bytes: int = Field(..., ge=1, le=MAX_DOCUMENT_FILE_SIZE_BYTES)
    sha256_checksum: str = Field(..., min_length=64, max_length=64)
    storage_backend: DocumentStorageBackend = "gridfs"
    storage_key: str = Field(..., min_length=4, max_length=128)
    processing_status: DocumentProcessingStatus = "stored"
    verification_status: DocumentVerificationStatus = "pending_review"
    uploaded_by_employee_id: str = Field(..., min_length=2, max_length=64)
    uploaded_at: datetime = Field(default_factory=utc_now)
    reviewed_by_employee_id: Optional[str] = Field(default=None, max_length=64)
    reviewed_at: Optional[datetime] = None
    review_remarks: Optional[str] = Field(default=None, max_length=1000)

    # Real Automated OCR extraction & employee pre-verification review fields
    ocr_engine: Optional[str] = Field(default=None, max_length=64)
    ocr_page_count: Optional[int] = Field(default=None, ge=1)
    ocr_raw_text: Optional[str] = Field(default=None, max_length=25000)
    ocr_extracted_fields: list[ExtractedOcrField] = Field(default_factory=list)
    ocr_review_status: OcrExtractionReviewStatus = "not_applicable"
    ocr_completed_at: Optional[datetime] = None
    ocr_reviewed_by_employee_id: Optional[str] = Field(default=None, max_length=64)
    ocr_reviewed_at: Optional[datetime] = None
    ocr_error: Optional[str] = Field(default=None, max_length=500)
    ocr_processing_ms: Optional[int] = Field(default=None, ge=0)

    @field_validator("bank_id")
    @classmethod
    def clean_bank_id(cls, value: str) -> str:
        return normalize_bank_id(value)

    @field_validator("customer_id", "document_id")
    @classmethod
    def clean_upper_identifier(cls, value: str) -> str:
        cleaned = value.strip().upper()
        if len(cleaned) < 3:
            raise ValueError("Identifier must contain at least 3 non-whitespace characters.")
        return cleaned

    @field_validator("document_name", "original_filename", "storage_key", "uploaded_by_employee_id")
    @classmethod
    def trim_non_blank(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("review_remarks", "reviewed_by_employee_id")
    @classmethod
    def trim_optional_text(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("sha256_checksum")
    @classmethod
    def validate_sha256(cls, value: str) -> str:
        cleaned = value.strip().lower()
        if not _SHA256_REGEX.match(cleaned):
            raise ValueError("sha256_checksum must be a 64-character lowercase hexadecimal digest.")
        return cleaned

    def to_mongo_document(self) -> dict[str, Any]:
        """Serialize document metadata for MongoDB persistence."""
        return self.model_dump(mode="python")


def document_bank_filter(
    bank_id: Any,
    customer_id: Optional[str] = None,
    document_id: Optional[str] = None,
    sha256_checksum: Optional[str] = None,
) -> dict[str, Any]:
    """Build a strict bank-scoped MongoDB query filter for document lookups."""
    extra: dict[str, Any] = {}
    if customer_id is not None:
        extra["customer_id"] = customer_id.strip().upper()
    if document_id is not None:
        extra["document_id"] = document_id.strip().upper()
    if sha256_checksum is not None:
        extra["sha256_checksum"] = sha256_checksum.strip().lower()
    return build_bank_scoped_query(bank_id=bank_id, extra_filter=extra)
