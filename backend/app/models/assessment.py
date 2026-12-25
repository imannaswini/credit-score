"""Bank-scoped Credit Assessment MongoDB document model and index definitions."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator
from pymongo import ASCENDING, DESCENDING, IndexModel

from app.core.security import build_bank_scoped_query, normalize_bank_id

ASSESSMENTS_COLLECTION = "assessments"

AssessmentDecisionStatus = Literal[
    "Pending Review",
    "Approved",
    "Rejected",
    "Docs Requested",
]

ASSESSMENT_INDEX_MODELS: list[IndexModel] = [
    IndexModel(
        [("bank_id", ASCENDING), ("case_id", ASCENDING)],
        name="uq_bank_assessment_case_id",
        unique=True,
    ),
    IndexModel(
        [("bank_id", ASCENDING), ("customer_id", ASCENDING), ("created_at", DESCENDING)],
        name="idx_bank_customer_assessments",
    ),
    IndexModel(
        [("bank_id", ASCENDING), ("created_at", DESCENDING)],
        name="idx_bank_assessments_created_at",
    ),
]


def utc_now() -> datetime:
    """Return current timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


class AssessmentDocument(BaseModel):
    """Persisted bank-scoped credit assessment backed by authentic ML model outputs."""

    model_config = ConfigDict(extra="forbid")

    case_id: str = Field(..., min_length=5, max_length=64)
    bank_id: str = Field(..., min_length=2, max_length=64)
    customer_id: str = Field(..., min_length=3, max_length=64)
    customer_name: str = Field(..., min_length=2, max_length=160)
    product_id: str = Field(..., min_length=2, max_length=64)
    product_name: str = Field(..., min_length=2, max_length=160)
    requested_amount_inr: float = Field(..., gt=0.0)
    requested_tenure_months: int = Field(..., ge=6, le=360)

    pipeline: Literal["indian_loan_approval"] = "indian_loan_approval"
    is_default_prediction: Literal[False] = False
    production_ready: Literal[False] = False

    ml_inputs: dict[str, Any]
    catboost_approval_probability: float = Field(..., ge=0.0, le=1.0)
    catboost_predicted_status: Literal["Rejected", "Approved"]
    ebm_approval_probability: float = Field(..., ge=0.0, le=1.0)
    ebm_predicted_status: Literal["Rejected", "Approved"]
    residential_assets_clipped: bool

    policy_overall_status: Optional[str] = Field(default=None, max_length=64)
    policy_projected_foir_percent: Optional[float] = None
    policy_estimated_emi_inr: Optional[float] = None

    decision_status: AssessmentDecisionStatus = "Pending Review"
    decision_remarks: Optional[str] = Field(default=None, max_length=1000)

    assessed_by_employee_id: str = Field(..., min_length=2, max_length=64)
    assessed_by_name: str = Field(..., min_length=2, max_length=160)
    decided_by_employee_id: Optional[str] = Field(default=None, max_length=64)
    decided_at: Optional[datetime] = None

    created_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)

    @field_validator("bank_id")
    @classmethod
    def clean_bank_id(cls, value: str) -> str:
        return normalize_bank_id(value)

    @field_validator("customer_id", "case_id")
    @classmethod
    def clean_upper_identifier(cls, value: str) -> str:
        cleaned = value.strip().upper()
        if len(cleaned) < 3:
            raise ValueError("Identifier must contain at least 3 non-whitespace characters.")
        return cleaned

    def to_mongo_document(self) -> dict[str, Any]:
        """Serialize assessment metadata for MongoDB persistence."""
        return self.model_dump(mode="python")


def assessment_bank_filter(
    bank_id: Any,
    customer_id: Optional[str] = None,
    case_id: Optional[str] = None,
) -> dict[str, Any]:
    """Build a strict bank-scoped MongoDB query filter for assessment lookups."""
    extra: dict[str, Any] = {}
    if customer_id is not None:
        extra["customer_id"] = customer_id.strip().upper()
    if case_id is not None:
        extra["case_id"] = case_id.strip().upper()
    return build_bank_scoped_query(bank_id=bank_id, extra_filter=extra)
