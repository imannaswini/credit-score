"""Pydantic schemas for employee login, JWT session refresh/logout, and password reset."""

from __future__ import annotations

import re
from typing import Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator, model_validator

from app.core.security import normalize_bank_id
from app.schemas.employee import EmployeePublic

_OTP_PATTERN = re.compile(r"^\d{6,8}$")


class EmployeeLoginRequest(BaseModel):
    """Bank-scoped employee authentication payload accepting work email or employee ID."""

    model_config = ConfigDict(extra="forbid")

    bank_id: str = Field(..., min_length=2, max_length=64)
    identifier: str = Field(..., min_length=2, max_length=254)
    password: str = Field(..., min_length=8, max_length=128)

    @field_validator("bank_id")
    @classmethod
    def clean_bank_id(cls, value: str) -> str:
        """Normalize and validate institutional bank identifier."""
        return normalize_bank_id(value)

    @field_validator("identifier")
    @classmethod
    def clean_identifier(cls, value: str) -> str:
        """Normalize work_email to lowercase or employee_id to uppercase."""
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("identifier must be at least 2 characters.")
        if "@" in cleaned:
            return cleaned.lower()
        return cleaned.upper()

    @field_validator("password")
    @classmethod
    def reject_blank_password(cls, value: str) -> str:
        """Reject whitespace-only passwords."""
        if not value.strip():
            raise ValueError("Password cannot be blank.")
        return value


class TokenResponse(BaseModel):
    """JWT access/refresh session bundle paired with sanitized EmployeePublic profile."""

    model_config = ConfigDict(extra="forbid")

    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    expires_in_seconds: int
    refresh_expires_in_seconds: int
    employee: EmployeePublic


class TokenRefreshRequest(BaseModel):
    """Request payload carrying an active refresh JWT for token rotation."""

    model_config = ConfigDict(extra="forbid")

    refresh_token: str = Field(..., min_length=20)


class LogoutRequest(BaseModel):
    """Optional refresh token body accompanying logout revocation."""

    model_config = ConfigDict(extra="forbid")

    refresh_token: Optional[str] = Field(default=None, min_length=20)


class LogoutResponse(BaseModel):
    """Confirmation of server-side session revocation."""

    model_config = ConfigDict(extra="forbid")

    message: str
    revoked: bool


class PasswordResetRequest(BaseModel):
    """Request payload to initiate bank-scoped password recovery via Brevo OTP."""

    model_config = ConfigDict(extra="forbid")

    bank_id: str = Field(..., min_length=2, max_length=64)
    work_email: EmailStr
    employee_id: str = Field(..., min_length=2, max_length=64)

    @field_validator("bank_id")
    @classmethod
    def clean_bank_id(cls, value: str) -> str:
        """Normalize and validate institutional bank identifier."""
        return normalize_bank_id(value)

    @field_validator("work_email")
    @classmethod
    def clean_email(cls, value: EmailStr) -> str:
        """Normalize corporate email to lowercase."""
        return str(value).strip().lower()

    @field_validator("employee_id")
    @classmethod
    def clean_employee_id(cls, value: str) -> str:
        """Normalize employee_id to uppercase."""
        cleaned = value.strip().upper()
        if len(cleaned) < 2:
            raise ValueError("employee_id must be at least 2 characters.")
        return cleaned


class PasswordResetVerifyOtpRequest(BaseModel):
    """Request payload validating a password-recovery OTP prior to setting a new password."""

    model_config = ConfigDict(extra="forbid")

    bank_id: str = Field(..., min_length=2, max_length=64)
    work_email: EmailStr
    employee_id: str = Field(..., min_length=2, max_length=64)
    otp_code: str = Field(..., min_length=6, max_length=8)

    @field_validator("bank_id")
    @classmethod
    def clean_bank_id(cls, value: str) -> str:
        """Normalize and validate institutional bank identifier."""
        return normalize_bank_id(value)

    @field_validator("work_email")
    @classmethod
    def clean_email(cls, value: EmailStr) -> str:
        """Normalize corporate email to lowercase."""
        return str(value).strip().lower()

    @field_validator("employee_id")
    @classmethod
    def clean_employee_id(cls, value: str) -> str:
        """Normalize employee_id to uppercase."""
        cleaned = value.strip().upper()
        if len(cleaned) < 2:
            raise ValueError("employee_id must be at least 2 characters.")
        return cleaned

    @field_validator("otp_code")
    @classmethod
    def validate_otp_code(cls, value: str) -> str:
        """Require a 6-to-8-digit numeric verification code."""
        cleaned = value.strip()
        if not _OTP_PATTERN.match(cleaned):
            raise ValueError("otp_code must be a 6 to 8 digit numeric code.")
        return cleaned


class PasswordResetVerifyOtpResponse(BaseModel):
    """Short-lived password-reset authorization token returned after OTP validation."""

    model_config = ConfigDict(extra="forbid")

    message: str
    reset_token: str
    expires_in_seconds: int


class PasswordResetConfirmRequest(BaseModel):
    """Final password update payload requiring verified reset_token and matching password confirmation."""

    model_config = ConfigDict(extra="forbid")

    bank_id: str = Field(..., min_length=2, max_length=64)
    work_email: EmailStr
    employee_id: str = Field(..., min_length=2, max_length=64)
    reset_token: str = Field(..., min_length=20)
    new_password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)

    @field_validator("bank_id")
    @classmethod
    def clean_bank_id(cls, value: str) -> str:
        """Normalize and validate institutional bank identifier."""
        return normalize_bank_id(value)

    @field_validator("work_email")
    @classmethod
    def clean_email(cls, value: EmailStr) -> str:
        """Normalize corporate email to lowercase."""
        return str(value).strip().lower()

    @field_validator("employee_id")
    @classmethod
    def clean_employee_id(cls, value: str) -> str:
        """Normalize employee_id to uppercase."""
        cleaned = value.strip().upper()
        if len(cleaned) < 2:
            raise ValueError("employee_id must be at least 2 characters.")
        return cleaned

    @field_validator("new_password")
    @classmethod
    def check_password_non_blank(cls, value: str) -> str:
        """Reject whitespace-only passwords."""
        if not value.strip():
            raise ValueError("Password cannot be blank or whitespace only.")
        return value

    @model_validator(mode="after")
    def verify_passwords_match(self) -> "PasswordResetConfirmRequest":
        """Ensure new password and confirmation match."""
        if self.new_password != self.confirm_password:
            raise ValueError("Passwords do not match.")
        return self


class PasswordResetConfirmResponse(BaseModel):
    """Response returned once employee password hash has been updated and old sessions revoked."""

    model_config = ConfigDict(extra="forbid")

    message: str
