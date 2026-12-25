"""Pydantic API schemas for bank-scoped persisted Credit Assessments."""

from __future__ import annotations

from datetime import datetime
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.models.assessment import AssessmentDecisionStatus
from app.schemas.ml import ExperimentalNotice, LoanApprovalPredictionRequest


class AssessmentCreateRequest(BaseModel):
    """Input payload to compute real server-side ML predictions and persist an assessment."""

    model_config = ConfigDict(extra="forbid")

    customer_id: str = Field(..., min_length=3, max_length=64)
    product_id: str = Field(..., min_length=2, max_length=64)
    product_name: str = Field(..., min_length=2, max_length=160)
    requested_amount_inr: float = Field(..., gt=0.0, allow_inf_nan=False)
    requested_tenure_months: int = Field(..., ge=6, le=360)
    ml_inputs: LoanApprovalPredictionRequest

    policy_overall_status: Optional[str] = Field(default=None, max_length=64)
    policy_projected_foir_percent: Optional[float] = Field(default=None, ge=0.0, allow_inf_nan=False)
    policy_estimated_emi_inr: Optional[float] = Field(default=None, ge=0.0, allow_inf_nan=False)
    decision_remarks: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("customer_id", "product_id", "product_name")
    @classmethod
    def strip_required(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("decision_remarks", "policy_overall_status")
    @classmethod
    def strip_optional(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class AssessmentDecisionUpdateRequest(BaseModel):
    """Officer decision update payload for a persisted bank-scoped assessment."""

    model_config = ConfigDict(extra="forbid")

    decision_status: AssessmentDecisionStatus
    decision_remarks: Optional[str] = Field(default=None, max_length=1000)

    @field_validator("decision_remarks")
    @classmethod
    def trim_remarks(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None


class AssessmentPublic(BaseModel):
    """Sanitized persisted assessment record returned to authenticated employees of the owning bank."""

    model_config = ConfigDict(extra="forbid")

    case_id: str
    bank_id: str
    customer_id: str
    customer_name: str
    product_id: str
    product_name: str
    requested_amount_inr: float
    requested_tenure_months: int

    pipeline: Literal["indian_loan_approval"] = "indian_loan_approval"
    is_default_prediction: Literal[False] = False
    production_ready: Literal[False] = False

    ml_inputs: dict[str, Any]
    catboost_approval_probability: float
    catboost_predicted_status: Literal["Rejected", "Approved"]
    ebm_approval_probability: float
    ebm_predicted_status: Literal["Rejected", "Approved"]
    residential_assets_clipped: bool
    experimental_notice: Optional[ExperimentalNotice] = None

    policy_overall_status: Optional[str] = None
    policy_projected_foir_percent: Optional[float] = None
    policy_estimated_emi_inr: Optional[float] = None

    decision_status: AssessmentDecisionStatus
    decision_remarks: Optional[str] = None

    assessed_by_employee_id: str
    assessed_by_name: str
    decided_by_employee_id: Optional[str] = None
    decided_at: Optional[datetime] = None

    created_at: datetime
    updated_at: datetime


class AssessmentCreateResponse(BaseModel):
    """Confirmation payload returned after computing ML predictions and persisting an assessment."""

    model_config = ConfigDict(extra="forbid")

    message: str
    assessment: AssessmentPublic


class AssessmentListResponse(BaseModel):
    """Bank-scoped paginated list response for persisted credit assessments."""

    model_config = ConfigDict(extra="forbid")

    bank_id: str
    customer_id: Optional[str] = None
    total: int
    page: int = 1
    page_size: int = 50
    assessments: list[AssessmentPublic]
