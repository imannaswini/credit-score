"""Tests for Employee schemas, liveness/face-match trust boundaries, and bank isolation."""

from __future__ import annotations

from datetime import datetime, timedelta, timezone

import pytest
from pydantic import ValidationError

from app.core.security import BankIsolationError, hash_password
from app.core.verification import (
    BackendLivenessAttestation,
    LivenessCaptureMode,
    LivenessVerificationMetadata,
    RequiredVerificationChecks,
    VerificationAuthority,
    VerificationCheckStatus,
    VerificationState,
    evaluate_auto_approval,
)
from app.models.employee import (
    EMPLOYEE_INDEX_MODELS,
    EmployeeDocument,
    employee_bank_filter,
)
from app.schemas.employee import EmployeePublic, EmployeeRegistrationInput


def _base_employee_kwargs() -> dict:
    return {
        "employee_id": "mcb-4821",
        "full_name": "Ananya Deshmukh",
        "bank_id": "Meridian",
        "designation": "Senior Underwriter",
        "department": "Retail & MSME Underwriting",
        "branch_code": "MUM-014",
        "work_email": "Ananya.Deshmukh@MeridianBank.Example",
        "phone": "+91 98201 55410",
        "password_hash": hash_password("AvenorBank@2026"),
    }


def _real_camera_metadata() -> LivenessVerificationMetadata:
    return LivenessVerificationMetadata(
        mode=LivenessCaptureMode.CAMERA,
        camera_frame_captured=True,
        captured_at=datetime.now(timezone.utc),
        face_centered=True,
        blink_verified=True,
        head_movement_verified=True,
    )


def _trusted_attestation(
    *,
    liveness_passed: bool = True,
    face_match_passed: bool = True,
) -> BackendLivenessAttestation:
    now = datetime.now(timezone.utc)
    return BackendLivenessAttestation(
        authority=VerificationAuthority.BACKEND_PROVIDER,
        provider_name="avenor-biometric-verifier",
        liveness_passed=liveness_passed,
        liveness_reference_id="LIV-REF-9001" if liveness_passed else None,
        liveness_verified_at=now if liveness_passed else None,
        face_match_passed=face_match_passed,
        face_match_reference_id="FACE-REF-9002" if face_match_passed else None,
        face_match_verified_at=now if face_match_passed else None,
    )


def test_employee_document_defaults_and_normalization() -> None:
    """New employees default to pending_review with all independent checks pending."""
    employee = EmployeeDocument(**_base_employee_kwargs())

    assert employee.employee_id == "MCB-4821"
    assert employee.bank_id == "meridian"
    assert employee.work_email == "ananya.deshmukh@meridianbank.example"
    assert employee.verification_status == VerificationState.PENDING_REVIEW
    assert employee.email_verification_status == VerificationCheckStatus.PENDING
    assert employee.identity_verification_status == VerificationCheckStatus.PENDING
    assert employee.liveness_verification_status == VerificationCheckStatus.PENDING
    assert employee.face_match_verification_status == VerificationCheckStatus.PENDING
    assert employee.work_id_verification_status == VerificationCheckStatus.PENDING
    assert employee.backend_liveness_attestation is None
    assert employee.created_at.tzinfo is not None
    assert employee.updated_at >= employee.created_at


def test_employee_rejects_plaintext_password_and_invalid_fields() -> None:
    """EmployeeDocument must reject plain-text password_hash, bad phone, and inverted timestamps."""
    bad_hash_kwargs = _base_employee_kwargs()
    bad_hash_kwargs["password_hash"] = "AvenorBank@2026_plain_text"
    with pytest.raises(ValidationError):
        EmployeeDocument(**bad_hash_kwargs)

    bad_phone_kwargs = _base_employee_kwargs()
    bad_phone_kwargs["phone"] = "12345"
    with pytest.raises(ValidationError):
        EmployeeDocument(**bad_phone_kwargs)

    bad_time_kwargs = _base_employee_kwargs()
    now = datetime.now(timezone.utc)
    bad_time_kwargs["created_at"] = now
    bad_time_kwargs["updated_at"] = now - timedelta(minutes=1)
    with pytest.raises(ValidationError):
        EmployeeDocument(**bad_time_kwargs)


def test_frontend_camera_metadata_alone_cannot_verify_or_approve_employee() -> None:
    """Frontend-submitted camera metadata must never mark liveness/face match verified or approve."""
    camera_only_checks = RequiredVerificationChecks(
        email_verification_status=VerificationCheckStatus.VERIFIED,
        identity_verification_status=VerificationCheckStatus.VERIFIED,
        work_id_verification_status=VerificationCheckStatus.VERIFIED,
        liveness_metadata=_real_camera_metadata(),
        backend_liveness_attestation=None,
    )
    evaluation = evaluate_auto_approval(VerificationState.PENDING_REVIEW, camera_only_checks)
    assert evaluation.eligible_for_auto_approval is False
    assert "liveness_verification_status" in evaluation.missing_or_incomplete_checks
    assert "face_match_verification_status" in evaluation.missing_or_incomplete_checks

    # Trying to force liveness_verification_status=VERIFIED with only camera metadata fails
    with pytest.raises(ValidationError):
        RequiredVerificationChecks(
            email_verification_status=VerificationCheckStatus.VERIFIED,
            identity_verification_status=VerificationCheckStatus.VERIFIED,
            liveness_verification_status=VerificationCheckStatus.VERIFIED,
            work_id_verification_status=VerificationCheckStatus.VERIFIED,
            liveness_metadata=_real_camera_metadata(),
            backend_liveness_attestation=None,
        )

    # Trying to force face_match_verification_status=VERIFIED without backend attestation fails
    with pytest.raises(ValidationError):
        RequiredVerificationChecks(
            email_verification_status=VerificationCheckStatus.VERIFIED,
            identity_verification_status=VerificationCheckStatus.VERIFIED,
            face_match_verification_status=VerificationCheckStatus.VERIFIED,
            work_id_verification_status=VerificationCheckStatus.VERIFIED,
            liveness_metadata=_real_camera_metadata(),
            backend_liveness_attestation=None,
        )

    # Trying to create a VERIFIED EmployeeDocument with frontend camera metadata only fails
    with pytest.raises(ValidationError):
        EmployeeDocument(
            **_base_employee_kwargs(),
            verification_status=VerificationState.VERIFIED,
            email_verification_status=VerificationCheckStatus.VERIFIED,
            identity_verification_status=VerificationCheckStatus.VERIFIED,
            work_id_verification_status=VerificationCheckStatus.VERIFIED,
            liveness_metadata=_real_camera_metadata(),
            backend_liveness_attestation=None,
        )


def test_missing_or_invalid_backend_attestation_is_rejected() -> None:
    """Backend attestation rejects client authorities, missing refs/timestamps, and simulation."""
    # Client authority is not permitted
    with pytest.raises(ValidationError):
        BackendLivenessAttestation(
            authority="frontend_client",  # type: ignore[arg-type]
            provider_name="browser",
            liveness_passed=True,
            liveness_reference_id="REF-1",
            liveness_verified_at=datetime.now(timezone.utc),
        )

    # liveness_passed=True without reference or timestamp is invalid
    with pytest.raises(ValidationError):
        BackendLivenessAttestation(
            authority=VerificationAuthority.BACKEND_PROVIDER,
            provider_name="avenor-biometric-verifier",
            liveness_passed=True,
        )

    # face_match_passed=True without reference or timestamp is invalid
    with pytest.raises(ValidationError):
        BackendLivenessAttestation(
            authority=VerificationAuthority.BACKEND_PROVIDER,
            provider_name="avenor-biometric-verifier",
            face_match_passed=True,
        )

    # Simulated camera mode is blocked even if someone tries to mark liveness verified
    with pytest.raises(ValidationError):
        RequiredVerificationChecks(
            liveness_verification_status=VerificationCheckStatus.VERIFIED,
            liveness_metadata=LivenessVerificationMetadata(
                mode=LivenessCaptureMode.GUIDED_SIMULATION,
                camera_frame_captured=False,
            ),
            backend_liveness_attestation=_trusted_attestation(
                liveness_passed=True,
                face_match_passed=False,
            ),
        )


def test_failed_liveness_failed_face_match_and_incomplete_checks() -> None:
    """Auto-approval requires independent verification of all 5 pillars plus trusted attestations."""
    # Case 1: Liveness verified, face match failed
    face_failed = RequiredVerificationChecks(
        email_verification_status=VerificationCheckStatus.VERIFIED,
        identity_verification_status=VerificationCheckStatus.VERIFIED,
        liveness_verification_status=VerificationCheckStatus.VERIFIED,
        face_match_verification_status=VerificationCheckStatus.FAILED,
        work_id_verification_status=VerificationCheckStatus.VERIFIED,
        liveness_metadata=_real_camera_metadata(),
        backend_liveness_attestation=_trusted_attestation(
            liveness_passed=True,
            face_match_passed=False,
        ),
    )
    face_failed_eval = evaluate_auto_approval(VerificationState.PENDING_REVIEW, face_failed)
    assert face_failed_eval.eligible_for_auto_approval is False
    assert face_failed_eval.missing_or_incomplete_checks == ["face_match_verification_status"]
    assert face_failed_eval.recommended_state == VerificationState.ACTION_REQUIRED

    # Case 2: Face match verified, liveness failed
    liveness_failed = RequiredVerificationChecks(
        email_verification_status=VerificationCheckStatus.VERIFIED,
        identity_verification_status=VerificationCheckStatus.VERIFIED,
        liveness_verification_status=VerificationCheckStatus.FAILED,
        face_match_verification_status=VerificationCheckStatus.VERIFIED,
        work_id_verification_status=VerificationCheckStatus.VERIFIED,
        liveness_metadata=_real_camera_metadata(),
        backend_liveness_attestation=_trusted_attestation(
            liveness_passed=False,
            face_match_passed=True,
        ),
    )
    liveness_failed_eval = evaluate_auto_approval(VerificationState.PENDING_REVIEW, liveness_failed)
    assert liveness_failed_eval.eligible_for_auto_approval is False
    assert liveness_failed_eval.missing_or_incomplete_checks == ["liveness_verification_status"]
    assert liveness_failed_eval.recommended_state == VerificationState.ACTION_REQUIRED

    # Case 3: Incomplete work_id check with trusted liveness & face match
    incomplete = RequiredVerificationChecks(
        email_verification_status=VerificationCheckStatus.VERIFIED,
        identity_verification_status=VerificationCheckStatus.VERIFIED,
        liveness_verification_status=VerificationCheckStatus.VERIFIED,
        face_match_verification_status=VerificationCheckStatus.VERIFIED,
        work_id_verification_status=VerificationCheckStatus.IN_REVIEW,
        liveness_metadata=_real_camera_metadata(),
        backend_liveness_attestation=_trusted_attestation(),
    )
    incomplete_eval = evaluate_auto_approval(VerificationState.PENDING_REVIEW, incomplete)
    assert incomplete_eval.eligible_for_auto_approval is False
    assert incomplete_eval.missing_or_incomplete_checks == ["work_id_verification_status"]
    assert incomplete_eval.recommended_state == VerificationState.UNDER_COMPLIANCE_REVIEW

    # Case 4: Rejected accounts never auto-approve even when all checks + attestations pass
    all_passed = RequiredVerificationChecks(
        email_verification_status=VerificationCheckStatus.VERIFIED,
        identity_verification_status=VerificationCheckStatus.VERIFIED,
        liveness_verification_status=VerificationCheckStatus.VERIFIED,
        face_match_verification_status=VerificationCheckStatus.VERIFIED,
        work_id_verification_status=VerificationCheckStatus.VERIFIED,
        liveness_metadata=_real_camera_metadata(),
        backend_liveness_attestation=_trusted_attestation(),
    )
    rejected_eval = evaluate_auto_approval(VerificationState.REJECTED, all_passed)
    assert rejected_eval.eligible_for_auto_approval is False
    assert rejected_eval.recommended_state == VerificationState.REJECTED

    # Case 5: Valid full approval when all 5 checks + camera capture + trusted attestations pass
    approved_eval = evaluate_auto_approval(VerificationState.PENDING_REVIEW, all_passed)
    assert approved_eval.eligible_for_auto_approval is True
    assert approved_eval.recommended_state == VerificationState.VERIFIED

    verified_employee = EmployeeDocument(
        **_base_employee_kwargs(),
        verification_status=VerificationState.VERIFIED,
        email_verification_status=VerificationCheckStatus.VERIFIED,
        identity_verification_status=VerificationCheckStatus.VERIFIED,
        liveness_verification_status=VerificationCheckStatus.VERIFIED,
        face_match_verification_status=VerificationCheckStatus.VERIFIED,
        work_id_verification_status=VerificationCheckStatus.VERIFIED,
        liveness_metadata=_real_camera_metadata(),
        backend_liveness_attestation=_trusted_attestation(),
    )
    assert verified_employee.evaluate_verification().eligible_for_auto_approval is True


def test_supported_verification_states_and_registration_input() -> None:
    """All 5 verification states are supported and public schema excludes password_hash."""
    expected_states = {
        "pending_review",
        "under_compliance_review",
        "action_required",
        "verified",
        "rejected",
    }
    assert {state.value for state in VerificationState} == expected_states

    reg_input = EmployeeRegistrationInput(
        employee_id="MCB-4821",
        full_name="Ananya Deshmukh",
        bank_id="meridian",
        designation="Senior Underwriter",
        branch_code="MUM-014",
        work_email="ananya.deshmukh@meridianbank.example",
        phone="+91 98201 55410",
        password="AvenorBank@2026",
        confirm_password="AvenorBank@2026",
    )
    assert reg_input.bank_id == "meridian"

    with pytest.raises(ValidationError):
        EmployeeRegistrationInput(
            **{**reg_input.model_dump(), "confirm_password": "DifferentPassword@1"}
        )

    employee = EmployeeDocument(**_base_employee_kwargs())
    public = EmployeePublic.model_validate(employee.model_dump())
    assert "password_hash" not in public.model_dump()
    assert public.face_match_verification_status == VerificationCheckStatus.PENDING


def test_bank_isolation_and_unique_index_definitions() -> None:
    """Employee IDs must be uniquely indexed per bank and queries strictly scoped."""
    index_docs = {idx.document["name"]: idx.document for idx in EMPLOYEE_INDEX_MODELS}
    assert index_docs["uq_bank_employee_id"]["unique"] is True
    assert list(index_docs["uq_bank_employee_id"]["key"].items()) == [
        ("bank_id", 1),
        ("employee_id", 1),
    ]
    assert index_docs["uq_bank_work_email"]["unique"] is True

    scoped = employee_bank_filter("Meridian", employee_id="mcb-4821")
    assert scoped == {"bank_id": "meridian", "employee_id": "MCB-4821"}

    employee = EmployeeDocument(**_base_employee_kwargs())
    employee.assert_belongs_to_bank("MERIDIAN")
    with pytest.raises(BankIsolationError):
        employee.assert_belongs_to_bank("pinnacle")
