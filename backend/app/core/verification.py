"""Employee verification states, check statuses, and trust-boundary approval rules."""

from __future__ import annotations

from datetime import datetime
from enum import Enum
from typing import Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator


class AccountStatus(str, Enum):
    """Workspace sign-in access state for an employee account, independent of KYC review."""

    PENDING_EMAIL_VERIFICATION = "pending_email_verification"
    ACTIVE = "active"
    SUSPENDED = "suspended"
    DISABLED = "disabled"
    REJECTED = "rejected"


class VerificationState(str, Enum):
    """Canonical employee onboarding KYC review states (separate from sign-in eligibility)."""

    PENDING_REVIEW = "pending_review"
    UNDER_COMPLIANCE_REVIEW = "under_compliance_review"
    ACTION_REQUIRED = "action_required"
    VERIFIED = "verified"
    REJECTED = "rejected"


class VerificationCheckStatus(str, Enum):
    """Granular status for each required employee KYC verification pillar."""

    PENDING = "pending"
    IN_REVIEW = "in_review"
    VERIFIED = "verified"
    ACTION_REQUIRED = "action_required"
    FAILED = "failed"


class LivenessCaptureMode(str, Enum):
    """Capture mode recorded by the frontend face liveness component."""

    CAMERA = "camera"
    GUIDED_SIMULATION = "guided_simulation"


class VerificationAuthority(str, Enum):
    """Trusted server-side authorities permitted to attest liveness/face-match results."""

    BACKEND_PROVIDER = "backend_provider"
    COMPLIANCE_REVIEWER = "compliance_reviewer"


class LivenessVerificationMetadata(BaseModel):
    """Client-submitted capture telemetry recorded during onboarding.

    Security boundary: This metadata originates from the frontend client and must
    NEVER by itself mark liveness or face matching as VERIFIED.
    """

    model_config = ConfigDict(extra="forbid")

    mode: Optional[LivenessCaptureMode] = None
    camera_frame_captured: bool = False
    captured_at: Optional[datetime] = None
    face_centered: bool = False
    blink_verified: bool = False
    head_movement_verified: bool = False

    def has_non_simulated_camera_capture(self) -> bool:
        """Return True when client capture telemetry used a live camera frame (not simulation)."""
        return self.mode == LivenessCaptureMode.CAMERA and self.camera_frame_captured is True


class BackendLivenessAttestation(BaseModel):
    """Backend-controlled verification result for real liveness and separate 1:1 face matching.

    Only populated by trusted server-side provider callbacks or compliance workflows.
    All verification flags strictly default to False.
    """

    model_config = ConfigDict(extra="forbid")

    authority: VerificationAuthority
    provider_name: str = Field(..., min_length=2, max_length=100)
    liveness_passed: bool = False
    liveness_reference_id: Optional[str] = Field(default=None, max_length=128)
    liveness_verified_at: Optional[datetime] = None
    face_match_passed: bool = False
    face_match_reference_id: Optional[str] = Field(default=None, max_length=128)
    face_match_verified_at: Optional[datetime] = None

    @field_validator("provider_name")
    @classmethod
    def validate_provider_name(cls, value: str) -> str:
        """Ensure provider or reviewer system identifier is non-blank."""
        cleaned = value.strip()
        if len(cleaned) < 2:
            raise ValueError("provider_name must be at least 2 non-whitespace characters.")
        return cleaned

    @field_validator("liveness_reference_id", "face_match_reference_id")
    @classmethod
    def clean_reference_id(cls, value: Optional[str]) -> Optional[str]:
        """Strip whitespace from verification reference IDs."""
        if value is None:
            return None
        cleaned = value.strip()
        return cleaned or None

    @model_validator(mode="after")
    def validate_attestation_evidence(self) -> "BackendLivenessAttestation":
        """Require audit references and timestamps whenever a check is marked passed."""
        if self.liveness_passed:
            if not self.liveness_reference_id or self.liveness_verified_at is None:
                raise ValueError(
                    "Trusted liveness attestation requires liveness_reference_id and liveness_verified_at."
                )
        if self.face_match_passed:
            if not self.face_match_reference_id or self.face_match_verified_at is None:
                raise ValueError(
                    "Trusted face-match attestation requires face_match_reference_id and face_match_verified_at."
                )
        return self

    def is_trusted_liveness_verified(self) -> bool:
        """Return True only when backend/reviewer attestation confirms liveness passed."""
        return (
            self.authority in {VerificationAuthority.BACKEND_PROVIDER, VerificationAuthority.COMPLIANCE_REVIEWER}
            and self.liveness_passed is True
            and bool(self.liveness_reference_id)
            and self.liveness_verified_at is not None
        )

    def is_trusted_face_match_verified(self) -> bool:
        """Return True only when backend/reviewer attestation confirms face match passed."""
        return (
            self.authority in {VerificationAuthority.BACKEND_PROVIDER, VerificationAuthority.COMPLIANCE_REVIEWER}
            and self.face_match_passed is True
            and bool(self.face_match_reference_id)
            and self.face_match_verified_at is not None
        )


class RequiredVerificationChecks(BaseModel):
    """Tracks all independent verification checks required before an employee is verified."""

    email_verification_status: VerificationCheckStatus = VerificationCheckStatus.PENDING
    identity_verification_status: VerificationCheckStatus = VerificationCheckStatus.PENDING
    liveness_verification_status: VerificationCheckStatus = VerificationCheckStatus.PENDING
    face_match_verification_status: VerificationCheckStatus = VerificationCheckStatus.PENDING
    work_id_verification_status: VerificationCheckStatus = VerificationCheckStatus.PENDING
    liveness_metadata: Optional[LivenessVerificationMetadata] = None
    backend_liveness_attestation: Optional[BackendLivenessAttestation] = None

    @model_validator(mode="after")
    def enforce_liveness_and_face_match_trust_boundary(self) -> "RequiredVerificationChecks":
        """Block frontend-only or simulated liveness/face-match promotion to VERIFIED."""
        if self.liveness_verification_status == VerificationCheckStatus.VERIFIED:
            if (
                self.liveness_metadata is None
                or not self.liveness_metadata.has_non_simulated_camera_capture()
            ):
                raise ValueError(
                    "Liveness cannot be marked verified without non-simulated camera capture metadata."
                )
            if (
                self.backend_liveness_attestation is None
                or not self.backend_liveness_attestation.is_trusted_liveness_verified()
            ):
                raise ValueError(
                    "Liveness cannot be marked verified without a trusted backend verification attestation."
                )

        if self.face_match_verification_status == VerificationCheckStatus.VERIFIED:
            if (
                self.backend_liveness_attestation is None
                or not self.backend_liveness_attestation.is_trusted_face_match_verified()
            ):
                raise ValueError(
                    "Face match cannot be marked verified without a trusted backend face-match attestation."
                )

        return self


class AccountAccessEvaluation(BaseModel):
    """Evaluation of whether an employee account is eligible for sign-in and workspace access."""

    eligible: bool
    account_status: AccountStatus
    code: str
    reason: Optional[str] = None


def resolve_account_status(
    account_status: Optional[AccountStatus],
    verification_status: VerificationState,
    email_verification_status: VerificationCheckStatus,
) -> AccountStatus:
    """Resolve effective account_status with read-time compatibility for legacy records.

    Legacy documents created before ``account_status`` existed omit the field (``None``).
    We resolve them safely without bulk-modifying live records:
    - ``rejected`` verification_status -> ``rejected`` (blocked)
    - verified corporate email -> ``active`` (eligible for immediate sign-in)
    - unverified corporate email -> ``pending_email_verification`` (blocked)
    """
    if verification_status == VerificationState.REJECTED or account_status == AccountStatus.REJECTED:
        return AccountStatus.REJECTED
    if account_status is not None:
        return account_status
    if email_verification_status == VerificationCheckStatus.VERIFIED:
        return AccountStatus.ACTIVE
    return AccountStatus.PENDING_EMAIL_VERIFICATION


def evaluate_account_access(
    *,
    account_status: Optional[AccountStatus],
    verification_status: VerificationState,
    email_verification_status: VerificationCheckStatus,
) -> AccountAccessEvaluation:
    """Evaluate active workspace access eligibility without requiring manual compliance approval."""
    effective_status = resolve_account_status(
        account_status=account_status,
        verification_status=verification_status,
        email_verification_status=email_verification_status,
    )

    if effective_status == AccountStatus.REJECTED:
        return AccountAccessEvaluation(
            eligible=False,
            account_status=AccountStatus.REJECTED,
            code="account_rejected",
            reason="This employee account is inactive or rejected. Contact your institutional administrator.",
        )

    if effective_status in {AccountStatus.DISABLED, AccountStatus.SUSPENDED}:
        return AccountAccessEvaluation(
            eligible=False,
            account_status=effective_status,
            code=f"account_{effective_status.value}",
            reason=f"This employee account is {effective_status.value}. Contact your institutional administrator.",
        )

    if email_verification_status != VerificationCheckStatus.VERIFIED:
        return AccountAccessEvaluation(
            eligible=False,
            account_status=AccountStatus.PENDING_EMAIL_VERIFICATION,
            code="email_not_verified",
            reason="Verify your institutional work email using OTP before signing in.",
        )

    if effective_status != AccountStatus.ACTIVE:
        return AccountAccessEvaluation(
            eligible=False,
            account_status=effective_status,
            code="account_not_active",
            reason="Employee account activation is pending work email verification.",
        )

    return AccountAccessEvaluation(
        eligible=True,
        account_status=AccountStatus.ACTIVE,
        code="active",
        reason=None,
    )


class VerificationEvaluation(BaseModel):
    """Result of evaluating whether an employee satisfies automatic verification rules."""

    eligible_for_auto_approval: bool
    missing_or_incomplete_checks: list[str] = Field(default_factory=list)
    blocking_reasons: list[str] = Field(default_factory=list)
    recommended_state: VerificationState


def evaluate_auto_approval(
    current_state: VerificationState,
    checks: RequiredVerificationChecks,
) -> VerificationEvaluation:
    """Evaluate if an employee meets every requirement for automatic approval.

    Automatic approval is allowed ONLY when:
    1. The account is not in ``rejected`` state.
    2. Email, identity, liveness, face match, and work ID checks are all ``verified``.
    3. Non-simulated camera capture metadata is present (``mode == 'camera'`` and
       ``camera_frame_captured == True``).
    4. A trusted backend/compliance attestation confirms BOTH real liveness and
       1:1 face matching independently.
    """
    missing_checks: list[str] = []
    blocking_reasons: list[str] = []

    if current_state == VerificationState.REJECTED:
        blocking_reasons.append("Rejected accounts cannot be automatically approved.")

    check_map = {
        "email_verification_status": checks.email_verification_status,
        "identity_verification_status": checks.identity_verification_status,
        "liveness_verification_status": checks.liveness_verification_status,
        "face_match_verification_status": checks.face_match_verification_status,
        "work_id_verification_status": checks.work_id_verification_status,
    }

    for field_name, status in check_map.items():
        if status != VerificationCheckStatus.VERIFIED:
            missing_checks.append(field_name)

    if checks.liveness_metadata is None:
        blocking_reasons.append(
            "Real camera liveness capture metadata is required for automatic approval."
        )
    elif not checks.liveness_metadata.has_non_simulated_camera_capture():
        blocking_reasons.append(
            "Simulated or uncaptured liveness cannot satisfy real camera liveness verification."
        )

    if checks.backend_liveness_attestation is None:
        blocking_reasons.append(
            "Trusted backend liveness and face-match attestation is required for automatic approval."
        )
    else:
        if not checks.backend_liveness_attestation.is_trusted_liveness_verified():
            blocking_reasons.append(
                "Trusted backend attestation has not verified real camera liveness."
            )
        if not checks.backend_liveness_attestation.is_trusted_face_match_verified():
            blocking_reasons.append(
                "Trusted backend attestation has not verified face matching."
            )

    has_action_required = any(
        status in {VerificationCheckStatus.ACTION_REQUIRED, VerificationCheckStatus.FAILED}
        for status in check_map.values()
    )

    eligible = (
        len(missing_checks) == 0
        and len(blocking_reasons) == 0
        and current_state != VerificationState.REJECTED
    )

    if current_state == VerificationState.REJECTED:
        recommended_state = VerificationState.REJECTED
    elif eligible:
        recommended_state = VerificationState.VERIFIED
    elif has_action_required:
        recommended_state = VerificationState.ACTION_REQUIRED
    elif any(status == VerificationCheckStatus.IN_REVIEW for status in check_map.values()):
        recommended_state = VerificationState.UNDER_COMPLIANCE_REVIEW
    else:
        recommended_state = VerificationState.PENDING_REVIEW

    return VerificationEvaluation(
        eligible_for_auto_approval=eligible,
        missing_or_incomplete_checks=missing_checks,
        blocking_reasons=blocking_reasons,
        recommended_state=recommended_state,
    )
