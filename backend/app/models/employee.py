"""Employee MongoDB document model, index specifications, and bank-isolation helpers."""

from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
import re
from typing import Any, Optional
import uuid

from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator
from pymongo import ASCENDING, IndexModel

from app.core.security import assert_bank_isolation, build_bank_scoped_query, normalize_bank_id
from app.core.verification import (
    AccountAccessEvaluation,
    AccountStatus,
    BackendLivenessAttestation,
    LivenessVerificationMetadata,
    RequiredVerificationChecks,
    VerificationCheckStatus,
    VerificationEvaluation,
    VerificationState,
    evaluate_account_access,
    evaluate_auto_approval,
    resolve_account_status,
)

EMPLOYEES_COLLECTION = "employees"

# Declared for future collection initialization without creating collections at startup.
EMPLOYEE_INDEX_MODELS: list[IndexModel] = [
    IndexModel(
        [("bank_id", ASCENDING), ("employee_id", ASCENDING)],
        name="uq_bank_employee_id",
        unique=True,
    ),
    IndexModel(
        [("bank_id", ASCENDING), ("work_email", ASCENDING)],
        name="uq_bank_work_email",
        unique=True,
    ),
    IndexModel(
        [("bank_id", ASCENDING), ("verification_status", ASCENDING)],
        name="idx_bank_verification_status",
    ),
]


def utc_now() -> datetime:
    """Return current timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


def ensure_utc_datetime(value: datetime) -> datetime:
    """Normalize naive MongoDB datetimes to timezone-aware UTC."""
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


class OtpChallengeStatus(str, Enum):
    """Lifecycle states for single-use OTP challenges stored in MongoDB."""

    DISPATCHING = "dispatching"
    ACTIVE = "active"
    VERIFIED = "verified"
    FAILED = "failed"
    CONSUMED = "consumed"


class RefreshSessionRecord(BaseModel):
    """Persisted refresh session metadata supporting token rotation and immediate revocation."""

    session_id: str = Field(..., min_length=8, max_length=64)
    current_jti: str = Field(..., min_length=8, max_length=128)
    issued_at: datetime
    expires_at: datetime
    last_used_at: Optional[datetime] = None
    revoked_at: Optional[datetime] = None
    revoked_reason: Optional[str] = Field(default=None, max_length=64)


class EmailOtpChallenge(BaseModel):
    """Hashed single-use OTP challenge embedded on an employee record."""

    challenge_id: str = Field(default_factory=lambda: uuid.uuid4().hex, min_length=8, max_length=64)
    status: OtpChallengeStatus = OtpChallengeStatus.DISPATCHING
    otp_hash: str = Field(..., min_length=20)
    sent_to_email: EmailStr
    sent_at: datetime
    expires_at: datetime
    dispatch_lock_expires_at: Optional[datetime] = None
    attempts: int = Field(default=0, ge=0)
    max_attempts: int = Field(default=5, ge=1)
    failed_dispatches: int = Field(default=0, ge=0)
    last_failed_at: Optional[datetime] = None
    verified_at: Optional[datetime] = None
    consumed_at: Optional[datetime] = None
    provider: str = Field(default="brevo", min_length=2, max_length=64)
    provider_message_id: Optional[str] = Field(default=None, max_length=256)

    @field_validator("otp_hash")
    @classmethod
    def validate_otp_hash(cls, value: str) -> str:
        """Reject plain-text OTPs; require Argon2 hash prefix."""
        cleaned = value.strip()
        if not cleaned.startswith("$argon2"):
            raise ValueError("otp_hash must be an Argon2 hash, never a plain-text OTP.")
        return cleaned

    @field_validator("sent_to_email")
    @classmethod
    def normalize_sent_to_email(cls, value: EmailStr) -> str:
        """Normalize recipient email to lowercase."""
        return str(value).strip().lower()


class EmployeeDocument(BaseModel):
    """Persisted employee record schema stored in MongoDB (never stores plain passwords)."""

    employee_id: str = Field(..., min_length=2, max_length=64)
    full_name: str = Field(..., min_length=3, max_length=120)
    bank_id: str = Field(..., min_length=2, max_length=64)
    designation: str = Field(..., min_length=2, max_length=120)
    department: Optional[str] = Field(default=None, max_length=120)
    branch_code: str = Field(..., min_length=2, max_length=32)
    work_email: EmailStr
    phone: str = Field(..., min_length=10, max_length=32)
    password_hash: str = Field(..., min_length=20)

    account_status: Optional[AccountStatus] = None
    verification_status: VerificationState = VerificationState.PENDING_REVIEW
    email_verification_status: VerificationCheckStatus = VerificationCheckStatus.PENDING
    identity_verification_status: VerificationCheckStatus = VerificationCheckStatus.PENDING
    liveness_verification_status: VerificationCheckStatus = VerificationCheckStatus.PENDING
    face_match_verification_status: VerificationCheckStatus = VerificationCheckStatus.PENDING
    work_id_verification_status: VerificationCheckStatus = VerificationCheckStatus.PENDING
    liveness_metadata: Optional[LivenessVerificationMetadata] = None
    backend_liveness_attestation: Optional[BackendLivenessAttestation] = None
    email_otp: Optional[EmailOtpChallenge] = None
    password_reset_otp: Optional[EmailOtpChallenge] = None
    failed_login_attempts: int = Field(default=0, ge=0)
    login_locked_until: Optional[datetime] = None
    last_login_at: Optional[datetime] = None
    refresh_sessions: dict[str, RefreshSessionRecord] = Field(default_factory=dict)

    created_at: datetime = Field(default_factory=utc_now)
    updated_at: datetime = Field(default_factory=utc_now)

    @field_validator("employee_id")
    @classmethod
    def validate_employee_id(cls, value: str) -> str:
        """Trim and normalize employee ID within its bank namespace."""
        cleaned = value.strip().upper()
        if len(cleaned) < 2:
            raise ValueError("employee_id must be at least 2 characters.")
        return cleaned

    @field_validator("full_name", "designation", "branch_code")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        """Strip whitespace and ensure required text fields are non-empty."""
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("department")
    @classmethod
    def clean_optional_department(cls, value: Optional[str]) -> Optional[str]:
        """Normalize optional department string."""
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @field_validator("bank_id")
    @classmethod
    def validate_bank_id(cls, value: str) -> str:
        """Normalize and validate institutional bank identifier."""
        return normalize_bank_id(value)

    @field_validator("work_email")
    @classmethod
    def normalize_work_email(cls, value: EmailStr) -> str:
        """Normalize corporate email to lowercase."""
        return str(value).strip().lower()

    @field_validator("phone")
    @classmethod
    def validate_phone(cls, value: str) -> str:
        """Require at least 10 numeric digits matching frontend validation rules."""
        cleaned = value.strip()
        digits = re.sub(r"\D", "", cleaned)
        if len(digits) < 10 or len(digits) > 15:
            raise ValueError("phone must contain between 10 and 15 digits.")
        return cleaned

    @field_validator("password_hash")
    @classmethod
    def validate_password_hash(cls, value: str) -> str:
        """Reject plain-text passwords; require an Argon2 hash prefix."""
        cleaned = value.strip()
        if not cleaned.startswith("$argon2"):
            raise ValueError("password_hash must be a valid Argon2 hash, never plain text.")
        return cleaned

    @model_validator(mode="after")
    def validate_verification_invariants(self) -> "EmployeeDocument":
        """Enforce trust-boundary verification invariants, account_status compatibility, and timestamps."""
        if ensure_utc_datetime(self.updated_at) < ensure_utc_datetime(self.created_at):
            raise ValueError("updated_at cannot be earlier than created_at.")

        if self.account_status is None:
            self.account_status = resolve_account_status(
                account_status=None,
                verification_status=self.verification_status,
                email_verification_status=self.email_verification_status,
            )

        checks = self.verification_checks()

        if self.verification_status == VerificationState.VERIFIED:
            evaluation = evaluate_auto_approval(VerificationState.PENDING_REVIEW, checks)
            if not evaluation.eligible_for_auto_approval:
                reasons = evaluation.missing_or_incomplete_checks + evaluation.blocking_reasons
                raise ValueError(
                    "Employee cannot be in 'verified' state until all required verification checks "
                    f"and trusted backend attestations succeed: {', '.join(reasons)}"
                )

        return self

    def verification_checks(self) -> RequiredVerificationChecks:
        """Build a RequiredVerificationChecks snapshot from this employee record."""
        return RequiredVerificationChecks(
            email_verification_status=self.email_verification_status,
            identity_verification_status=self.identity_verification_status,
            liveness_verification_status=self.liveness_verification_status,
            face_match_verification_status=self.face_match_verification_status,
            work_id_verification_status=self.work_id_verification_status,
            liveness_metadata=self.liveness_metadata,
            backend_liveness_attestation=self.backend_liveness_attestation,
        )

    def evaluate_verification(self) -> VerificationEvaluation:
        """Evaluate whether this employee currently qualifies for automatic approval."""
        return evaluate_auto_approval(self.verification_status, self.verification_checks())

    def evaluate_access(self) -> AccountAccessEvaluation:
        """Evaluate whether this employee account is active and email-verified for workspace access."""
        return evaluate_account_access(
            account_status=self.account_status,
            verification_status=self.verification_status,
            email_verification_status=self.email_verification_status,
        )

    def assert_belongs_to_bank(self, actor_bank_id: str) -> None:
        """Enforce bank-level isolation against an authenticated actor's bank_id."""
        assert_bank_isolation(actor_bank_id, self.bank_id)

    def to_mongo_document(self) -> dict[str, Any]:
        """Serialize employee document for MongoDB persistence."""
        return self.model_dump(mode="python")


def active_employee_access_filter() -> dict[str, Any]:
    """MongoDB filter matching active, email-verified employees (compatible with legacy records)."""
    return {
        "email_verification_status": VerificationCheckStatus.VERIFIED.value,
        "verification_status": {"$ne": VerificationState.REJECTED.value},
        "$or": [
            {"account_status": AccountStatus.ACTIVE.value},
            {"account_status": None},
        ],
    }


def employee_bank_filter(
    bank_id: Any,
    employee_id: Optional[str] = None,
    work_email: Optional[str] = None,
) -> dict[str, Any]:
    """Build a bank-isolated MongoDB query filter for employee lookups."""
    extra: dict[str, Any] = {}
    if employee_id is not None:
        extra["employee_id"] = employee_id.strip().upper()
    if work_email is not None:
        extra["work_email"] = work_email.strip().lower()
    return build_bank_scoped_query(bank_id=bank_id, extra_filter=extra)
