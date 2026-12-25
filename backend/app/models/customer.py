"""Bank-scoped Customer MongoDB document model and index specifications."""

from __future__ import annotations

from datetime import date, datetime, timezone
import math
import re
from typing import Any, Literal, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator
from pymongo import ASCENDING, DESCENDING, IndexModel

from app.core.security import build_bank_scoped_query, normalize_bank_id

CUSTOMERS_COLLECTION = "customers"

CUSTOMER_INDEX_MODELS: list[IndexModel] = [
    IndexModel(
        [("bank_id", ASCENDING), ("customer_id", ASCENDING)],
        name="uq_bank_customer_id",
        unique=True,
    ),
    IndexModel(
        [("bank_id", ASCENDING), ("created_at", DESCENDING)],
        name="idx_bank_customers_created_at",
    ),
    IndexModel(
        [("bank_id", ASCENDING), ("source_dataset", ASCENDING), ("source_record_id", ASCENDING)],
        name="uq_bank_dataset_record",
        unique=True,
        partialFilterExpression={"source_record_id": {"$type": "string"}},
    ),
]

CustomerSegment = Literal[
    "Retail Salaried",
    "Self-Employed Professional",
    "MSME / Corporate",
]
CustomerKycStatus = Literal["Verified", "Pending Update", "Incomplete"]
CustomerSourceType = Literal["dataset_demo", "employee_registered"]
ScoreBand = Literal["Prime (750+)", "Good (700-749)", "Moderate (650-699)", "Subprime (<650)"]


def utc_now() -> datetime:
    """Return current timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


def resolve_score_band(score: int) -> ScoreBand:
    """Resolve institutional CIBIL bureau score band cleanly."""
    if score >= 750:
        return "Prime (750+)"
    if score >= 700:
        return "Good (700-749)"
    if score >= 650:
        return "Moderate (650-699)"
    return "Subprime (<650)"


def mask_pan(raw_pan: str) -> str:
    """Mask PAN keeping non-sensitive prefix and suffix check letter only."""
    clean = raw_pan.strip().upper()
    if len(clean) == 10:
        return f"{clean[:5]}****{clean[-1]}"
    return clean


def mask_account_number(raw_account: str) -> str:
    """Mask bank account number preserving last 4 digits only."""
    clean = raw_account.strip()
    if len(clean) <= 4:
        return clean
    return f"XXXXXX{clean[-4:]}"


class CustomerFinancials(BaseModel):
    """Customer financial profile preserving original units and nullable unavailable fields."""

    annual_income_inr: Optional[float] = Field(default=None, ge=0.0)
    monthly_income_inr: float = Field(..., ge=0.0)
    existing_monthly_debt_inr: Optional[float] = Field(default=None, ge=0.0)
    declared_assets_inr: Optional[float] = Field(default=None, ge=0.0)
    liquid_savings_inr: Optional[float] = Field(default=None, ge=0.0)
    bank_avg_balance_inr: Optional[float] = Field(default=None, ge=0.0)


_PINCODE_REGEX = re.compile(r"^\d{6}$")


def reject_bool_and_non_finite(value: Any) -> Any:
    """Reject boolean values and NaN/Inf floats for numeric schema fields."""
    if value is None:
        return None
    if isinstance(value, bool):
        raise ValueError("Numeric field must not be a boolean.")
    if isinstance(value, float) and (math.isnan(value) or math.isinf(value)):
        raise ValueError("Numeric field must be finite.")
    return value


class SyntheticCustomerProfile(BaseModel):
    """Extended INR underwriting & provenance metadata for synthetic demo customer records."""

    model_config = ConfigDict(extra="forbid")

    date_of_birth: Optional[str] = Field(default=None, min_length=10, max_length=10)
    gender: Optional[Literal["Male", "Female", "Non-Binary"]] = None
    state: Optional[str] = Field(default=None, max_length=120)
    pincode: Optional[str] = Field(default=None, min_length=6, max_length=6)
    employment_type: Optional[Literal["salaried", "self-employed", "business owner"]] = None
    occupation: Optional[str] = Field(default=None, max_length=120)
    additional_income_inr: Optional[float] = Field(default=None, ge=0.0)
    outstanding_debt_inr: Optional[float] = Field(default=None, ge=0.0)
    repayment_history: Optional[str] = Field(default=None, max_length=64)
    monthly_expenses_inr: Optional[float] = Field(default=None, ge=0.0)
    total_liabilities_inr: Optional[float] = Field(default=None, ge=0.0)
    loan_type: Optional[str] = Field(default=None, max_length=64)
    requested_loan_amount_inr: Optional[float] = Field(default=None, gt=0.0)
    loan_tenure_months: Optional[int] = Field(default=None, ge=1, le=480)
    loan_purpose: Optional[str] = Field(default=None, max_length=160)
    foir: Optional[float] = Field(default=None, ge=0.0, le=5.0)
    debt_to_income_ratio: Optional[float] = Field(default=None, ge=0.0, le=20.0)
    internal_risk_segment: Optional[
        Literal["Low Risk", "Moderate Risk", "Elevated Risk", "High Risk"]
    ] = None
    is_demo: Literal[True] = True
    data_source: str = Field(default="synthetic_demo", min_length=2, max_length=64)

    @field_validator("date_of_birth")
    @classmethod
    def validate_date_of_birth(cls, value: Optional[str]) -> Optional[str]:
        """Require valid ISO-8601 YYYY-MM-DD date string when provided."""
        if value is None:
            return None
        cleaned = value.strip()
        try:
            date.fromisoformat(cleaned)
        except ValueError as exc:
            raise ValueError("date_of_birth must be a valid ISO YYYY-MM-DD date.") from exc
        return cleaned

    @field_validator("pincode")
    @classmethod
    def validate_pincode(cls, value: Optional[str]) -> Optional[str]:
        """Require 6-digit Indian PIN code when provided."""
        if value is None:
            return None
        cleaned = value.strip()
        if not _PINCODE_REGEX.match(cleaned):
            raise ValueError("pincode must be a 6-digit numeric Indian PIN code.")
        return cleaned

    @field_validator(
        "state",
        "occupation",
        "repayment_history",
        "loan_type",
        "loan_purpose",
        "gender",
        "internal_risk_segment",
        mode="before",
    )
    @classmethod
    def clean_optional_strings(cls, value: Any) -> Any:
        """Trim optional text fields and convert blank strings to None."""
        if value is None:
            return None
        if isinstance(value, str):
            cleaned = value.strip()
            return cleaned or None
        return value

    @field_validator("employment_type", mode="before")
    @classmethod
    def normalize_employment_type(cls, value: Any) -> Any:
        """Normalize employment_type to lowercase trimmed form when provided."""
        if value is None:
            return None
        if isinstance(value, str):
            cleaned = value.strip().lower()
            return cleaned or None
        return value

    @field_validator("data_source")
    @classmethod
    def validate_data_source(cls, value: str) -> str:
        """Ensure provenance source label is non-blank."""
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("data_source must be a non-empty provenance identifier.")
        return cleaned

    @field_validator(
        "additional_income_inr",
        "outstanding_debt_inr",
        "monthly_expenses_inr",
        "total_liabilities_inr",
        "requested_loan_amount_inr",
        "loan_tenure_months",
        "foir",
        "debt_to_income_ratio",
        mode="before",
    )
    @classmethod
    def reject_invalid_numerics(cls, value: Any) -> Any:
        """Reject boolean values and non-finite floats across synthetic numeric fields."""
        return reject_bool_and_non_finite(value)

    @model_validator(mode="after")
    def validate_liability_consistency(self) -> "SyntheticCustomerProfile":
        """Ensure total liabilities are at least outstanding debt when both are provided."""
        if (
            self.total_liabilities_inr is not None
            and self.outstanding_debt_inr is not None
            and self.total_liabilities_inr < self.outstanding_debt_inr
        ):
            raise ValueError("total_liabilities_inr cannot be less than outstanding_debt_inr.")
        return self


class DatasetFinancialAttributes(BaseModel):
    """Optional legacy household financial attributes retained for read compatibility."""

    education: Optional[str] = None
    self_employed: Optional[str] = None
    no_of_dependents: Optional[int] = Field(default=None, ge=0)
    residential_assets_value_inr: Optional[float] = None
    commercial_assets_value_inr: Optional[float] = None
    luxury_assets_value_inr: Optional[float] = None
    bank_asset_value_inr: Optional[float] = None


class CustomerCreditFacility(BaseModel):
    """Reported external credit facility line."""

    id: str
    facility_type: str
    lender_type: Literal["Bank", "NBFC"]
    sanctioned_limit_inr: float = Field(..., ge=0.0)
    current_balance_inr: float = Field(..., ge=0.0)
    dpd_status: Literal["000 (Standard)", "030 (SMA-0)", "Closed - Settled"]


class CustomerCreditHistory(BaseModel):
    """Bureau summary where unavailable historical metrics remain None rather than fabricated."""

    bureau_provider: str = "TransUnion CIBIL"
    bureau_score: int = Field(..., ge=300, le=900)
    score_band: ScoreBand
    active_accounts: Optional[int] = Field(default=None, ge=0)
    closed_accounts: Optional[int] = Field(default=None, ge=0)
    credit_utilization_percent: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    recent_inquiries_6m: Optional[int] = Field(default=None, ge=0)
    delinquencies_24m: Optional[int] = Field(default=None, ge=0)
    facilities: list[CustomerCreditFacility] = Field(default_factory=list)


class CustomerAssessmentEntry(BaseModel):
    """Summary entry of prior completed AVENOR assessments on a customer."""

    case_id: str
    date: str
    loan_product: str
    requested_amount_inr: float
    predicted_pd_percent: float
    risk_tier: str
    decision: str
    assessed_by: str
    remarks: str


class CustomerDocument(BaseModel):
    """Persisted bank-scoped customer record stored in avenor_db.customers."""

    customer_id: str = Field(..., min_length=3, max_length=64)
    bank_id: str = Field(..., min_length=2, max_length=64)
    full_name: str = Field(..., min_length=3, max_length=160)
    segment: CustomerSegment
    source_type: CustomerSourceType = "employee_registered"
    source_dataset: Optional[str] = Field(default=None, max_length=64)
    source_record_id: Optional[str] = Field(default=None, max_length=64)

    account_number_masked: Optional[str] = Field(default=None, max_length=32)
    pan_masked: Optional[str] = Field(default=None, max_length=32)
    aadhaar_last4: Optional[str] = Field(default=None, max_length=4)
    age: Optional[int] = Field(default=None, ge=18, le=100)
    city: Optional[str] = Field(default=None, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=32)
    email: Optional[EmailStr] = None
    employer_or_entity: Optional[str] = Field(default=None, max_length=160)
    employment_years: Optional[float] = Field(default=None, ge=0.0, le=70.0)
    relationship_years: Optional[float] = Field(default=None, ge=0.0, le=70.0)

    kyc_status: CustomerKycStatus = "Pending Update"
    registered_by_employee_id: str = Field(..., min_length=2, max_length=64)
    registered_at: str = Field(..., min_length=2, max_length=64)

    financials: CustomerFinancials
    dataset_attributes: Optional[DatasetFinancialAttributes] = None
    synthetic_profile: Optional[SyntheticCustomerProfile] = None
    credit_history: CustomerCreditHistory
    assessment_history: list[CustomerAssessmentEntry] = Field(default_factory=list)

    created_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)

    @model_validator(mode="after")
    def enforce_synthetic_demo_boundary(self) -> "CustomerDocument":
        """Prevent synthetic demo profiles from masquerading as verified real customers."""
        if self.synthetic_profile is not None:
            if self.source_type != "dataset_demo":
                raise ValueError(
                    "Customers carrying synthetic_profile must have source_type='dataset_demo'."
                )
            if self.kyc_status == "Verified":
                raise ValueError(
                    "Synthetic demo customer records cannot be marked with kyc_status='Verified'."
                )
        return self

    @field_validator("bank_id")
    @classmethod
    def clean_bank_id(cls, value: str) -> str:
        return normalize_bank_id(value)

    @field_validator("customer_id")
    @classmethod
    def clean_customer_id(cls, value: str) -> str:
        cleaned = value.strip().upper()
        if len(cleaned) < 3:
            raise ValueError("customer_id must be at least 3 characters.")
        return cleaned

    def to_mongo_document(self) -> dict[str, Any]:
        """Serialize customer document for MongoDB persistence."""
        return self.model_dump(mode="python")


def customer_bank_filter(
    bank_id: Any,
    customer_id: Optional[str] = None,
) -> dict[str, Any]:
    """Build a strict bank-scoped MongoDB query filter for customer lookups."""
    extra: dict[str, Any] = {}
    if customer_id is not None:
        extra["customer_id"] = customer_id.strip().upper()
    return build_bank_scoped_query(bank_id=bank_id, extra_filter=extra)
