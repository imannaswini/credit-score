"""Pydantic schemas for employee onboarding data and non-sensitive projections."""

from __future__ import annotations

from datetime import datetime
import re
from typing import Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.core.security import normalize_bank_id
from app.core.verification import (
    AccountStatus,
    LivenessVerificationMetadata,
    VerificationCheckStatus,
    VerificationEvaluation,
    VerificationState,
)


class EmployeeRegistrationInput(BaseModel):
    """Transient input schema carrying password in memory before Argon2 hashing.

    Rejects unknown or privileged verification/approval fields via extra='forbid'.
    """

    model_config = ConfigDict(extra="forbid")

    employee_id: str = Field(..., min_length=2, max_length=64)
    full_name: str = Field(..., min_length=3, max_length=120)
    bank_id: str = Field(..., min_length=2, max_length=64)
    designation: str = Field(..., min_length=2, max_length=120)
    department: Optional[str] = Field(default=None, max_length=120)
    branch_code: str = Field(..., min_length=2, max_length=32)
    work_email: EmailStr
    phone: str = Field(..., min_length=10, max_length=32)
    password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)
    liveness_metadata: Optional[LivenessVerificationMetadata] = None

    @field_validator("employee_id")
    @classmethod
    def clean_employee_id(cls, value: str) -> str:
        """Trim and normalize employee_id to uppercase within the bank namespace."""
        cleaned = value.strip().upper()
        if len(cleaned) < 2:
            raise ValueError("employee_id must be at least 2 characters.")
        return cleaned

    @field_validator("full_name")
    @classmethod
    def clean_full_name(cls, value: str) -> str:
        """Trim and validate full_name length."""
        cleaned = value.strip()
        if len(cleaned) < 3:
            raise ValueError("full_name must be at least 3 characters.")
        return cleaned

    @field_validator("designation", "branch_code")
    @classmethod
    def clean_required_text(cls, value: str) -> str:
        """Trim and ensure required text fields have at least 2 characters."""
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("Field must be at least 2 non-whitespace characters.")
        return cleaned

    @field_validator("department")
    @classmethod
    def clean_optional_department(cls, value: Optional[str]) -> Optional[str]:
        """Normalize optional department value."""
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("bank_id")
    @classmethod
    def clean_bank_id(cls, value: str) -> str:
        """Normalize and validate bank_id."""
        return normalize_bank_id(value)

    @field_validator("work_email")
    @classmethod
    def clean_email(cls, value: EmailStr) -> str:
        """Normalize corporate email to lowercase."""
        return str(value).strip().lower()

    @field_validator("phone")
    @classmethod
    def check_phone_digits(cls, value: str) -> str:
        """Ensure phone contains between 10 and 15 digits."""
        digits = re.sub(r"\D", "", value)
        if len(digits) < 10 or len(digits) > 15:
            raise ValueError("phone must contain between 10 and 15 digits.")
        return value.strip()

    @field_validator("password")
    @classmethod
    def check_password_non_blank(cls, value: str) -> str:
        """Reject whitespace-only passwords."""
        if not value.strip():
            raise ValueError("Password cannot be blank or whitespace only.")
        return value

    @model_validator(mode="after")
    def verify_passwords_match(self) -> "EmployeeRegistrationInput":
        """Ensure password and confirmation match."""
        if self.password != self.confirm_password:
            raise ValueError("Passwords do not match.")
        return self


class EmployeePublic(BaseModel):
    """Non-sensitive employee projection safe for API responses (excludes password_hash)."""

    employee_id: str
    full_name: str
    bank_id: str
    designation: str
    department: Optional[str] = None
    branch_code: str
    work_email: EmailStr
    phone: str
    account_status: AccountStatus = AccountStatus.PENDING_EMAIL_VERIFICATION
    verification_status: VerificationState
    email_verification_status: VerificationCheckStatus
    identity_verification_status: VerificationCheckStatus
    liveness_verification_status: VerificationCheckStatus
    face_match_verification_status: VerificationCheckStatus
    work_id_verification_status: VerificationCheckStatus
    created_at: datetime
    updated_at: datetime


class EmployeeRegistrationResponse(BaseModel):
    """Safe public response returned after employee registration."""

    message: str
    employee: EmployeePublic


class EmployeeVerificationSummary(BaseModel):
    """Summary of verification pillar states and auto-approval eligibility."""

    employee_id: str
    bank_id: str
    verification_status: VerificationState
    evaluation: VerificationEvaluation
