"""Pydantic request and response schemas for employee-managed bank customers."""

from __future__ import annotations

from datetime import datetime
import re
from typing import Any, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.models.customer import (
    CustomerAssessmentEntry,
    CustomerCreditHistory,
    CustomerFinancials,
    CustomerKycStatus,
    CustomerSegment,
    CustomerSourceType,
    DatasetFinancialAttributes,
    SyntheticCustomerProfile,
    reject_bool_and_non_finite,
)

_PAN_REGEX = re.compile(r"^[A-Z]{5}[0-9]{4}[A-Z]$")
_AADHAAR_LAST4_REGEX = re.compile(r"^[0-9]{4}$")


class CustomerCreateRequest(BaseModel):
    """Employee-submitted customer onboarding payload (never accepts bank_id or employee_id)."""

    model_config = ConfigDict(extra="forbid")

    full_name: str = Field(..., min_length=3, max_length=160)
    segment: CustomerSegment
    age: int = Field(..., ge=18, le=85)
    pan_number: str = Field(..., min_length=10, max_length=10)
    aadhaar_last4: str = Field(..., min_length=4, max_length=4)
    account_number: str = Field(..., min_length=6, max_length=32)
    city: str = Field(..., min_length=2, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=32)
    email: EmailStr
    employer_or_entity: str = Field(..., min_length=2, max_length=160)
    employment_years: float = Field(..., ge=0.0, le=70.0)
    relationship_years: float = Field(..., ge=0.0, le=70.0)
    monthly_income_inr: float = Field(..., gt=0.0)
    existing_monthly_debt_inr: float = Field(..., ge=0.0)
    declared_assets_inr: Optional[float] = Field(default=None, ge=0.0)
    liquid_savings_inr: Optional[float] = Field(default=None, ge=0.0)
    bureau_score: int = Field(..., ge=300, le=900)

    @field_validator("full_name", "city", "employer_or_entity", "account_number")
    @classmethod
    def trim_required_strings(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("phone")
    @classmethod
    def clean_phone(cls, value: Optional[str]) -> Optional[str]:
        if value is None:
            return None
        cleaned = value.strip()
        if not cleaned:
            return None
        digits = re.sub(r"\D", "", cleaned)
        if len(digits) < 10 or len(digits) > 15:
            raise ValueError("phone must contain between 10 and 15 digits.")
        return cleaned

    @field_validator("pan_number")
    @classmethod
    def validate_pan(cls, value: str) -> str:
        cleaned = value.strip().upper()
        if not _PAN_REGEX.match(cleaned):
            raise ValueError("pan_number must match valid 10-character PAN format (ABCDE1234F).")
        return cleaned

    @field_validator("aadhaar_last4")
    @classmethod
    def validate_aadhaar_last4(cls, value: str) -> str:
        cleaned = value.strip()
        if not _AADHAAR_LAST4_REGEX.match(cleaned):
            raise ValueError("aadhaar_last4 must contain exactly 4 digits.")
        return cleaned

    @field_validator("email")
    @classmethod
    def normalize_email(cls, value: EmailStr) -> str:
        return str(value).strip().lower()

    @field_validator(
        "age",
        "employment_years",
        "relationship_years",
        "monthly_income_inr",
        "existing_monthly_debt_inr",
        "declared_assets_inr",
        "liquid_savings_inr",
        "bureau_score",
        mode="before",
    )
    @classmethod
    def reject_invalid_numerics(cls, value: Any) -> Any:
        return reject_bool_and_non_finite(value)


class CustomerPublic(BaseModel):
    """Sanitized public customer record returned to verified bank officers."""

    model_config = ConfigDict(extra="forbid")

    customer_id: str
    bank_id: str
    full_name: str
    segment: CustomerSegment
    source_type: CustomerSourceType
    source_dataset: Optional[str] = None
    source_record_id: Optional[str] = None
    account_number_masked: Optional[str] = None
    pan_masked: Optional[str] = None
    aadhaar_last4: Optional[str] = None
    age: Optional[int] = None
    city: Optional[str] = None
    phone: Optional[str] = None
    email: Optional[EmailStr] = None
    employer_or_entity: Optional[str] = None
    employment_years: Optional[float] = None
    relationship_years: Optional[float] = None
    kyc_status: CustomerKycStatus
    registered_by_employee_id: str
    registered_at: str
    financials: CustomerFinancials
    dataset_attributes: Optional[DatasetFinancialAttributes] = None
    synthetic_profile: Optional[SyntheticCustomerProfile] = None
    credit_history: CustomerCreditHistory
    assessment_history: list[CustomerAssessmentEntry] = Field(default_factory=list)
    created_at: datetime
    updated_at: datetime


class CustomerListResponse(BaseModel):
    """Bank-scoped paginated list response for borrower records."""

    model_config = ConfigDict(extra="forbid")

    bank_id: str
    total: int
    page: int = 1
    page_size: int = 50
    total_pages: int = 0
    demo_records_imported: int = 0
    customers: list[CustomerPublic]


class CustomerCreateResponse(BaseModel):
    """Confirmation payload returned upon registering a new bank customer."""

    model_config = ConfigDict(extra="forbid")

    message: str
    customer: CustomerPublic
