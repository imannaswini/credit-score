"""Pydantic schemas for corporate email OTP dispatch and verification."""

from __future__ import annotations

import re
from typing import Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.core.security import normalize_bank_id
from app.schemas.employee import EmployeePublic

_OTP_PATTERN = re.compile(r"^\d{6,8}$")


class OtpSendRequest(BaseModel):
    """Request payload to dispatch an email verification OTP for a registered employee."""

    model_config = ConfigDict(extra="forbid")

    bank_id: str = Field(..., min_length=2, max_length=64)
    work_email: EmailStr
    employee_id: Optional[str] = Field(default=None, min_length=2, max_length=64)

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
    def clean_employee_id(cls, value: Optional[str]) -> Optional[str]:
        """Normalize optional employee_id to uppercase."""
        if value is None:
            return None
        cleaned = value.strip().upper()
        if len(cleaned) < 2:
            raise ValueError("employee_id must be at least 2 characters.")
        return cleaned


class OtpSendResponse(BaseModel):
    """Uniform non-enumerating response for OTP dispatch requests."""

    model_config = ConfigDict(extra="forbid")

    message: str
    expires_in_seconds: int
    cooldown_seconds: int
    provider: str


class OtpVerifyRequest(BaseModel):
    """Request payload to verify a 6-8 digit corporate email OTP."""

    model_config = ConfigDict(extra="forbid")

    bank_id: str = Field(..., min_length=2, max_length=64)
    work_email: EmailStr
    otp_code: str = Field(..., min_length=6, max_length=8)
    employee_id: Optional[str] = Field(default=None, min_length=2, max_length=64)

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

    @field_validator("otp_code")
    @classmethod
    def validate_otp_code(cls, value: str) -> str:
        """Require a 6-to-8-digit numeric verification code."""
        cleaned = value.strip()
        if not _OTP_PATTERN.match(cleaned):
            raise ValueError("otp_code must be a 6 to 8 digit numeric code.")
        return cleaned

    @field_validator("employee_id")
    @classmethod
    def clean_employee_id(cls, value: Optional[str]) -> Optional[str]:
        """Normalize optional employee_id to uppercase."""
        if value is None:
            return None
        cleaned = value.strip().upper()
        if len(cleaned) < 2:
            raise ValueError("employee_id must be at least 2 characters.")
        return cleaned


class OtpVerifyResponse(BaseModel):
    """Public response returned after single-use email OTP verification."""

    model_config = ConfigDict(extra="forbid")

    message: str
    employee: EmployeePublic
