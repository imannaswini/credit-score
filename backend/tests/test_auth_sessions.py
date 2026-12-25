"""Offline tests for Task A2.7: Login, JWT session rotation/revocation, password reset, and bank isolation."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
import logging
import logging.config
import re
import secrets
from typing import Any, Optional
from unittest.mock import MagicMock

from fastapi import Depends
from fastapi.testclient import TestClient
import httpx
import json
import pytest
import uvicorn.config

from app.api.auth import (
    get_auth_settings,
    get_email_provider,
    get_employee_repository,
)
from app.api.dependencies import enforce_employee_bank_scope, get_current_verified_employee
from app.core.config import Settings
from app.core.database import DatabaseManager
from app.core.logging import configure_avenor_logging
from app.core.security import create_access_token, create_refresh_token, verify_password
from app.core.verification import (
    AccountStatus,
    BackendLivenessAttestation,
    LivenessCaptureMode,
    LivenessVerificationMetadata,
    VerificationAuthority,
    VerificationCheckStatus,
    VerificationState,
)
from app.main import app
import app.main as main_module
from app.models.employee import EMPLOYEES_COLLECTION, EmployeeDocument
from app.repositories.employee_repository import EmployeeRepository
from app.services.email_service import BrevoEmailService, EmailDeliveryError, EmailDeliveryResult


def _get_nested(doc: dict[str, Any], dotted_key: str) -> Any:
    current: Any = doc
    for part in dotted_key.split("."):
        if not isinstance(current, dict) or part not in current:
            return None
        current = current[part]
    return current


def _set_nested(doc: dict[str, Any], dotted_key: str, value: Any) -> None:
    parts = dotted_key.split(".")
    current = doc
    for part in parts[:-1]:
        if part not in current or not isinstance(current[part], dict):
            current[part] = {}
        current = current[part]
    current[parts[-1]] = value


def _unset_nested(doc: dict[str, Any], dotted_key: str) -> None:
    parts = dotted_key.split(".")
    current = doc
    for part in parts[:-1]:
        if not isinstance(current, dict) or part not in current:
            return
        current = current[part]
    if isinstance(current, dict):
        current.pop(parts[-1], None)


def _inc_nested(doc: dict[str, Any], dotted_key: str, delta: int) -> None:
    current_val = _get_nested(doc, dotted_key) or 0
    _set_nested(doc, dotted_key, current_val + delta)


def _as_utc(value: Any) -> Any:
    if isinstance(value, datetime) and value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


def _matches_filter(doc: dict[str, Any], filter_query: dict[str, Any]) -> bool:
    for key, condition in filter_query.items():
        if key == "$and":
            if not all(_matches_filter(doc, sub) for sub in condition):
                return False
            continue
        if key == "$or":
            if not any(_matches_filter(doc, sub) for sub in condition):
                return False
            continue

        actual = _get_nested(doc, key)
        if isinstance(condition, dict):
            for op, expected in condition.items():
                if op == "$ne" and actual == expected:
                    return False
                if op == "$gt":
                    if actual is None or not (_as_utc(actual) > _as_utc(expected)):
                        return False
                if op == "$gte":
                    if actual is None or not (_as_utc(actual) >= _as_utc(expected)):
                        return False
                if op == "$lt":
                    if actual is None or not (_as_utc(actual) < _as_utc(expected)):
                        return False
                if op == "$lte":
                    if actual is None or not (_as_utc(actual) <= _as_utc(expected)):
                        return False
        else:
            if actual != condition:
                return False
    return True


def _deep_copy_doc(doc: dict[str, Any]) -> dict[str, Any]:
    copied: dict[str, Any] = {}
    for k, v in doc.items():
        if isinstance(v, dict):
            copied[k] = _deep_copy_doc(v)
        elif isinstance(v, list):
            copied[k] = [_deep_copy_doc(item) if isinstance(item, dict) else item for item in v]
        else:
            copied[k] = v
    return copied


def _apply_update(doc: dict[str, Any], update_doc: dict[str, Any]) -> None:
    if "$set" in update_doc:
        for dotted_key, val in update_doc["$set"].items():
            _set_nested(doc, dotted_key, _deep_copy_doc(val) if isinstance(val, dict) else val)
    if "$unset" in update_doc:
        for dotted_key in update_doc["$unset"].keys():
            _unset_nested(doc, dotted_key)
    if "$inc" in update_doc:
        for dotted_key, delta in update_doc["$inc"].items():
            _inc_nested(doc, dotted_key, delta)


class InMemoryAuthEmployeesCollection:
    """In-memory MongoDB AsyncCollection mock supporting auth lockouts, sessions, and OTP resets."""

    def __init__(self) -> None:
        self.docs: list[dict[str, Any]] = []
        self._lock = asyncio.Lock()

    async def create_indexes(self, indexes: list[Any]) -> list[str]:
        return [idx.document["name"] for idx in indexes]

    async def find_one(
        self,
        filter_query: dict[str, Any],
        projection: Optional[dict[str, int]] = None,
    ) -> Optional[dict[str, Any]]:
        async with self._lock:
            for doc in self.docs:
                if _matches_filter(doc, filter_query):
                    if projection and projection.get("_id") == 1:
                        return {"_id": doc["_id"]}
                    return _deep_copy_doc(doc)
        return None

    async def insert_one(self, document: dict[str, Any]) -> Any:
        async with self._lock:
            stored = _deep_copy_doc(document)
            stored["_id"] = f"mock-id-{len(self.docs) + 1}"
            self.docs.append(stored)
            return MagicMock(inserted_id=stored["_id"])

    async def update_one(self, filter_query: dict[str, Any], update_doc: dict[str, Any]) -> Any:
        async with self._lock:
            for doc in self.docs:
                if _matches_filter(doc, filter_query):
                    _apply_update(doc, update_doc)
                    return MagicMock(matched_count=1, modified_count=1)
        return MagicMock(matched_count=0, modified_count=0)

    async def find_one_and_update(
        self,
        filter_query: dict[str, Any],
        update_doc: dict[str, Any],
        return_document: Any = None,
    ) -> Optional[dict[str, Any]]:
        async with self._lock:
            for doc in self.docs:
                if _matches_filter(doc, filter_query):
                    _apply_update(doc, update_doc)
                    return _deep_copy_doc(doc)
        return None


def _make_mock_db_manager(collection: InMemoryAuthEmployeesCollection) -> DatabaseManager:
    fake_db = {EMPLOYEES_COLLECTION: collection}
    manager = MagicMock(spec=DatabaseManager)
    manager.is_initialized = True
    manager.get_database.return_value = fake_db
    return manager


def _make_settings(**overrides: Any) -> Settings:
    params: dict[str, Any] = {
        "_env_file": None,
        "JWT_SECRET_KEY": secrets.token_urlsafe(48),
        "JWT_ACCESS_TOKEN_EXPIRE_MINUTES": 15,
        "JWT_REFRESH_TOKEN_EXPIRE_MINUTES": 60,
        "LOGIN_MAX_FAILED_ATTEMPTS": 3,
        "LOGIN_LOCKOUT_SECONDS": 120,
        "BREVO_API_KEY": "mock-brevo-key-not-real",
        "BREVO_SENDER_EMAIL": "no-reply@avenor-verify.example",
        "BREVO_SENDER_NAME": "AVENOR Security",
        "OTP_RESEND_COOLDOWN_SECONDS": 30,
        "OTP_MAX_ATTEMPTS": 3,
        "PASSWORD_RESET_TOKEN_EXPIRE_MINUTES": 10,
    }
    params.update(overrides)
    return Settings(**params)


class FakeResetEmailProvider:
    """In-memory Brevo mock capturing OTP codes safely for offline password reset tests."""

    provider_name = "brevo"

    def __init__(self) -> None:
        self.sent_messages: list[dict[str, Any]] = []

    def ensure_configured(self) -> None:
        return None

    async def send_otp_email(
        self,
        *,
        recipient_email: str,
        recipient_name: str,
        otp_code: str,
        expires_minutes: int,
    ) -> EmailDeliveryResult:
        self.sent_messages.append(
            {
                "kind": "email_verify",
                "recipient_email": recipient_email,
                "otp_code": otp_code,
            }
        )
        return EmailDeliveryResult(provider="brevo", message_id="<mock-verify-id>", accepted=True)

    async def send_password_reset_otp_email(
        self,
        *,
        recipient_email: str,
        recipient_name: str,
        otp_code: str,
        expires_minutes: int,
    ) -> EmailDeliveryResult:
        self.sent_messages.append(
            {
                "kind": "password_reset",
                "recipient_email": recipient_email,
                "otp_code": otp_code,
            }
        )
        return EmailDeliveryResult(provider="brevo", message_id="<mock-reset-id>", accepted=True)


def _register_employee(
    client: TestClient,
    *,
    bank_id: str = "meridian",
    employee_id: str = "MCB-4821",
    email: str = "ananya.deshmukh@meridianbank.example",
    password: str = "AvenorBank@2026",
) -> None:
    resp = client.post(
        "/api/auth/register",
        json={
            "employee_id": employee_id,
            "full_name": "Ananya Deshmukh",
            "bank_id": bank_id,
            "designation": "Senior Underwriter",
            "branch_code": "MUM-014",
            "work_email": email,
            "phone": "+91 98201 55410",
            "password": password,
            "confirm_password": password,
        },
    )
    assert resp.status_code == 201


def _promote_employee_verified(
    collection: InMemoryAuthEmployeesCollection,
    *,
    bank_id: str = "meridian",
    employee_id: str = "MCB-4821",
) -> None:
    """Promote test fixture employee using trusted server-side attestation invariants."""
    now = datetime.now(timezone.utc)
    for doc in collection.docs:
        if doc["bank_id"] == bank_id and doc["employee_id"] == employee_id:
            attestation = BackendLivenessAttestation(
                authority=VerificationAuthority.BACKEND_PROVIDER,
                provider_name="avenor-test-kyc",
                liveness_passed=True,
                liveness_reference_id="LIV-TEST-01",
                liveness_verified_at=now,
                face_match_passed=True,
                face_match_reference_id="FM-TEST-01",
                face_match_verified_at=now,
            )
            doc["account_status"] = AccountStatus.ACTIVE.value
            doc["verification_status"] = VerificationState.VERIFIED.value
            doc["email_verification_status"] = VerificationCheckStatus.VERIFIED.value
            doc["identity_verification_status"] = VerificationCheckStatus.VERIFIED.value
            doc["liveness_verification_status"] = VerificationCheckStatus.VERIFIED.value
            doc["face_match_verification_status"] = VerificationCheckStatus.VERIFIED.value
            doc["work_id_verification_status"] = VerificationCheckStatus.VERIFIED.value
            doc["liveness_metadata"] = LivenessVerificationMetadata(
                mode=LivenessCaptureMode.CAMERA,
                camera_frame_captured=True,
                captured_at=now,
                face_centered=True,
                blink_verified=True,
                head_movement_verified=True,
            ).model_dump(mode="python")
            doc["backend_liveness_attestation"] = attestation.model_dump(mode="python")
            EmployeeDocument.model_validate(doc)
            return
    raise AssertionError("Employee fixture not found for verification promotion.")


def _with_mocked_app(
    monkeypatch: pytest.MonkeyPatch,
    settings: Optional[Settings] = None,
) -> tuple[InMemoryAuthEmployeesCollection, FakeResetEmailProvider, Settings]:
    collection = InMemoryAuthEmployeesCollection()
    repo = EmployeeRepository(database_manager=_make_mock_db_manager(collection))
    email_provider = FakeResetEmailProvider()
    resolved_settings = settings or _make_settings()

    async def fake_connect(settings: Any = None) -> bool:
        return True

    async def fake_close() -> None:
        return None

    monkeypatch.setattr(main_module, "connect_to_mongo", fake_connect)
    monkeypatch.setattr(main_module, "close_mongo_connection", fake_close)
    app.dependency_overrides[get_employee_repository] = lambda: repo
    app.dependency_overrides[get_email_provider] = lambda: email_provider
    app.dependency_overrides[get_auth_settings] = lambda: resolved_settings
    return collection, email_provider, resolved_settings


def test_successful_login_by_email_and_employee_id_and_sanitized_me(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Verified employees can sign in with work email or employee_id and inspect sanitized /me."""
    collection, _, _ = _with_mocked_app(monkeypatch)
    try:
        with TestClient(app) as client:
            _register_employee(client)
            _promote_employee_verified(collection)

            # Login using work email
            email_login = client.post(
                "/api/auth/login",
                json={
                    "bank_id": " Meridian ",
                    "identifier": " Ananya.Deshmukh@MeridianBank.Example ",
                    "password": "AvenorBank@2026",
                },
            )
            assert email_login.status_code == 200
            body = email_login.json()
            assert body["token_type"] == "bearer"
            assert body["access_token"]
            assert body["refresh_token"]
            assert body["employee"]["employee_id"] == "MCB-4821"
            assert body["employee"]["bank_id"] == "meridian"
            assert body["employee"]["verification_status"] == "verified"

            # Verify /api/auth/me exposes only safe EmployeePublic fields
            me_resp = client.get(
                "/api/auth/me",
                headers={"Authorization": f"Bearer {body['access_token']}"},
            )
            assert me_resp.status_code == 200
            me_data = me_resp.json()
            assert me_data["employee_id"] == "MCB-4821"
            for forbidden in (
                "password_hash",
                "email_otp",
                "password_reset_otp",
                "refresh_sessions",
                "backend_liveness_attestation",
            ):
                assert forbidden not in me_data

            # Login using employee_id (case-insensitive)
            id_login = client.post(
                "/api/auth/login",
                json={
                    "bank_id": "meridian",
                    "identifier": " mcb-4821 ",
                    "password": "AvenorBank@2026",
                },
            )
            assert id_login.status_code == 200
            assert id_login.json()["employee"]["work_email"] == "ananya.deshmukh@meridianbank.example"
    finally:
        app.dependency_overrides.clear()


def test_invalid_credentials_and_brute_force_lockout(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Wrong passwords trigger 401 and enforce brute-force lockout after max failed attempts."""
    collection, _, _ = _with_mocked_app(monkeypatch, _make_settings(LOGIN_MAX_FAILED_ATTEMPTS=3))
    try:
        with TestClient(app) as client:
            _register_employee(client)
            _promote_employee_verified(collection)

            # Unknown employee returns identical 401 error
            unknown = client.post(
                "/api/auth/login",
                json={
                    "bank_id": "meridian",
                    "identifier": "nobody@meridianbank.example",
                    "password": "WrongPassword@1",
                },
            )
            assert unknown.status_code == 401
            assert unknown.json()["detail"] == "Invalid corporate credentials."

            # Wrong passwords increment failed_login_attempts until threshold triggers 429
            bad1 = client.post(
                "/api/auth/login",
                json={
                    "bank_id": "meridian",
                    "identifier": "ananya.deshmukh@meridianbank.example",
                    "password": "WrongPassword@1",
                },
            )
            bad2 = client.post(
                "/api/auth/login",
                json={
                    "bank_id": "meridian",
                    "identifier": "MCB-4821",
                    "password": "WrongPassword@2",
                },
            )
            assert bad1.status_code == 401
            assert bad2.status_code == 401
            assert bad1.json()["detail"] == unknown.json()["detail"]

            bad3 = client.post(
                "/api/auth/login",
                json={
                    "bank_id": "meridian",
                    "identifier": "MCB-4821",
                    "password": "WrongPassword@3",
                },
            )
            assert bad3.status_code == 429
            assert "Retry-After" in bad3.headers

            # Even correct password is blocked while lockout window is active
            blocked_good = client.post(
                "/api/auth/login",
                json={
                    "bank_id": "meridian",
                    "identifier": "MCB-4821",
                    "password": "AvenorBank@2026",
                },
            )
            assert blocked_good.status_code == 429
    finally:
        app.dependency_overrides.clear()


def test_unverified_employee_cannot_login_or_receive_tokens(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Unverified employees receive 403 (with valid password) or 401 (with wrong password), never JWTs."""
    collection, _, _ = _with_mocked_app(monkeypatch)
    try:
        with TestClient(app) as client:
            _register_employee(client)

            # Wrong password on unverified user must still look identical to invalid credentials
            wrong_pw = client.post(
                "/api/auth/login",
                json={
                    "bank_id": "meridian",
                    "identifier": "ananya.deshmukh@meridianbank.example",
                    "password": "WrongPassword@1",
                },
            )
            assert wrong_pw.status_code == 401

            # Valid password on pending_email_verification employee must deny tokens cleanly
            pending_resp = client.post(
                "/api/auth/login",
                json={
                    "bank_id": "meridian",
                    "identifier": "ananya.deshmukh@meridianbank.example",
                    "password": "AvenorBank@2026",
                },
            )
            assert pending_resp.status_code == 403
            assert pending_resp.headers.get("X-Account-Status") == AccountStatus.PENDING_EMAIL_VERIFICATION.value
            assert pending_resp.headers.get("X-Verification-Status") == "pending_review"
            assert "access_token" not in pending_resp.json()

            # Declined/rejected, disabled, and suspended employees are denied even if email is verified
            collection.docs[0]["email_verification_status"] = VerificationCheckStatus.VERIFIED.value
            for blocked_field, blocked_val in [
                ("verification_status", VerificationState.REJECTED.value),
                ("account_status", AccountStatus.DISABLED.value),
                ("account_status", AccountStatus.SUSPENDED.value),
            ]:
                collection.docs[0]["verification_status"] = VerificationState.PENDING_REVIEW.value
                collection.docs[0]["account_status"] = AccountStatus.ACTIVE.value
                collection.docs[0][blocked_field] = blocked_val
                blocked_resp = client.post(
                    "/api/auth/login",
                    json={
                        "bank_id": "meridian",
                        "identifier": "MCB-4821",
                        "password": "AvenorBank@2026",
                    },
                )
                assert blocked_resp.status_code == 403
                assert "access_token" not in blocked_resp.json()
    finally:
        app.dependency_overrides.clear()


def test_expired_and_wrong_type_tokens_are_rejected(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Expired JWTs and mismatched token types (refresh as access or vice versa) are rejected."""
    collection, _, settings = _with_mocked_app(monkeypatch)
    try:
        with TestClient(app) as client:
            _register_employee(client)
            _promote_employee_verified(collection)

            login_resp = client.post(
                "/api/auth/login",
                json={
                    "bank_id": "meridian",
                    "identifier": "MCB-4821",
                    "password": "AvenorBank@2026",
                },
            )
            assert login_resp.status_code == 200
            tokens = login_resp.json()

            expired_access = create_access_token(
                subject="MCB-4821",
                bank_id="meridian",
                extra_claims={"sid": "some-session"},
                expires_delta=timedelta(seconds=-10),
                settings=settings,
            )
            expired_refresh = create_refresh_token(
                subject="MCB-4821",
                bank_id="meridian",
                extra_claims={"sid": "some-session"},
                expires_delta=timedelta(seconds=-10),
                settings=settings,
            )

            assert (
                client.get(
                    "/api/auth/me",
                    headers={"Authorization": f"Bearer {expired_access}"},
                ).status_code
                == 401
            )
            assert (
                client.post(
                    "/api/auth/refresh",
                    json={"refresh_token": expired_refresh},
                ).status_code
                == 401
            )
            # Token type separation: refresh rejected on /me, access rejected on /refresh
            assert (
                client.get(
                    "/api/auth/me",
                    headers={"Authorization": f"Bearer {tokens['refresh_token']}"},
                ).status_code
                == 401
            )
            assert (
                client.post(
                    "/api/auth/refresh",
                    json={"refresh_token": tokens["access_token"]},
                ).status_code
                == 401
            )
    finally:
        app.dependency_overrides.clear()


def test_refresh_token_rotation_and_replay_revocation(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Refresh rotates JTI atomically; replaying an already-rotated refresh token revokes the session."""
    collection, _, _ = _with_mocked_app(monkeypatch)
    try:
        with TestClient(app) as client:
            _register_employee(client)
            _promote_employee_verified(collection)

            login_resp = client.post(
                "/api/auth/login",
                json={
                    "bank_id": "meridian",
                    "identifier": "MCB-4821",
                    "password": "AvenorBank@2026",
                },
            )
            first_tokens = login_resp.json()

            rotate_resp = client.post(
                "/api/auth/refresh",
                json={"refresh_token": first_tokens["refresh_token"]},
            )
            assert rotate_resp.status_code == 200
            second_tokens = rotate_resp.json()
            assert second_tokens["refresh_token"] != first_tokens["refresh_token"]

            # New access token works
            assert (
                client.get(
                    "/api/auth/me",
                    headers={"Authorization": f"Bearer {second_tokens['access_token']}"},
                ).status_code
                == 200
            )

            # Replaying the stale first refresh token fails AND revokes the compromised session
            replay_resp = client.post(
                "/api/auth/refresh",
                json={"refresh_token": first_tokens["refresh_token"]},
            )
            assert replay_resp.status_code == 401

            # Subsequent use of the second refresh token & access token must now also fail
            assert (
                client.post(
                    "/api/auth/refresh",
                    json={"refresh_token": second_tokens["refresh_token"]},
                ).status_code
                == 401
            )
            assert (
                client.get(
                    "/api/auth/me",
                    headers={"Authorization": f"Bearer {second_tokens['access_token']}"},
                ).status_code
                == 401
            )
    finally:
        app.dependency_overrides.clear()


def test_logout_revokes_both_refresh_and_access_tokens(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Signing out revokes the session immediately so both access and refresh tokens stop working."""
    collection, _, _ = _with_mocked_app(monkeypatch)
    try:
        with TestClient(app) as client:
            _register_employee(client)
            _promote_employee_verified(collection)

            login_resp = client.post(
                "/api/auth/login",
                json={
                    "bank_id": "meridian",
                    "identifier": "MCB-4821",
                    "password": "AvenorBank@2026",
                },
            )
            tokens = login_resp.json()

            logout_resp = client.post(
                "/api/auth/logout",
                headers={"Authorization": f"Bearer {tokens['access_token']}"},
                json={"refresh_token": tokens["refresh_token"]},
            )
            assert logout_resp.status_code == 200
            assert logout_resp.json()["revoked"] is True

            assert (
                client.get(
                    "/api/auth/me",
                    headers={"Authorization": f"Bearer {tokens['access_token']}"},
                ).status_code
                == 401
            )
            assert (
                client.post(
                    "/api/auth/refresh",
                    json={"refresh_token": tokens["refresh_token"]},
                ).status_code
                == 401
            )
    finally:
        app.dependency_overrides.clear()


def test_forgot_password_and_reset_flow_with_session_revocation(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Password recovery requires Brevo OTP validation, updates Argon2 hash, and revokes sessions."""
    collection, email_provider, _ = _with_mocked_app(monkeypatch)
    try:
        with TestClient(app) as client:
            _register_employee(client)
            _promote_employee_verified(collection)

            # Log in first to establish an active session that should be revoked on reset
            prior_login = client.post(
                "/api/auth/login",
                json={
                    "bank_id": "meridian",
                    "identifier": "MCB-4821",
                    "password": "AvenorBank@2026",
                },
            )
            assert prior_login.status_code == 200
            prior_tokens = prior_login.json()

            # Unknown employee gets generic 200 (no account enumeration)
            unknown_req = client.post(
                "/api/auth/forgot-password",
                json={
                    "bank_id": "meridian",
                    "work_email": "unknown@meridianbank.example",
                    "employee_id": "MCB-9999",
                },
            )
            assert unknown_req.status_code == 200
            assert len(email_provider.sent_messages) == 0

            # Request recovery OTP for real employee
            reset_req = client.post(
                "/api/auth/forgot-password",
                json={
                    "bank_id": "meridian",
                    "work_email": "ananya.deshmukh@meridianbank.example",
                    "employee_id": "MCB-4821",
                },
            )
            assert reset_req.status_code == 200
            assert reset_req.json()["message"] == unknown_req.json()["message"]
            assert len(email_provider.sent_messages) == 1
            otp_code = email_provider.sent_messages[0]["otp_code"]
            assert re.fullmatch(r"\d{6}", otp_code)

            # Wrong OTP cannot unlock password reset
            bad_verify = client.post(
                "/api/auth/forgot-password/verify-otp",
                json={
                    "bank_id": "meridian",
                    "work_email": "ananya.deshmukh@meridianbank.example",
                    "employee_id": "MCB-4821",
                    "otp_code": "000000" if otp_code != "000000" else "111111",
                },
            )
            assert bad_verify.status_code == 400

            # Verify valid OTP -> returns short-lived reset_token
            good_verify = client.post(
                "/api/auth/forgot-password/verify-otp",
                json={
                    "bank_id": "meridian",
                    "work_email": "ananya.deshmukh@meridianbank.example",
                    "employee_id": "MCB-4821",
                    "otp_code": otp_code,
                },
            )
            assert good_verify.status_code == 200
            reset_token = good_verify.json()["reset_token"]
            assert reset_token

            # Access token cannot be abused as a password reset token
            forged_confirm = client.post(
                "/api/auth/reset-password",
                json={
                    "bank_id": "meridian",
                    "work_email": "ananya.deshmukh@meridianbank.example",
                    "employee_id": "MCB-4821",
                    "reset_token": prior_tokens["access_token"],
                    "new_password": "NewPassword@2026",
                    "confirm_password": "NewPassword@2026",
                },
            )
            assert forged_confirm.status_code == 400

            # Complete password reset
            confirm_resp = client.post(
                "/api/auth/reset-password",
                json={
                    "bank_id": "meridian",
                    "work_email": "ananya.deshmukh@meridianbank.example",
                    "employee_id": "MCB-4821",
                    "reset_token": reset_token,
                    "new_password": "NewPassword@2026",
                    "confirm_password": "NewPassword@2026",
                },
            )
            assert confirm_resp.status_code == 200
            assert verify_password("NewPassword@2026", collection.docs[0]["password_hash"])

            # Single-use reset token replay fails
            replay_confirm = client.post(
                "/api/auth/reset-password",
                json={
                    "bank_id": "meridian",
                    "work_email": "ananya.deshmukh@meridianbank.example",
                    "employee_id": "MCB-4821",
                    "reset_token": reset_token,
                    "new_password": "AnotherPassword@2026",
                    "confirm_password": "AnotherPassword@2026",
                },
            )
            assert replay_confirm.status_code == 400

            # Prior session tokens are revoked immediately
            assert (
                client.get(
                    "/api/auth/me",
                    headers={"Authorization": f"Bearer {prior_tokens['access_token']}"},
                ).status_code
                == 401
            )
            assert (
                client.post(
                    "/api/auth/refresh",
                    json={"refresh_token": prior_tokens["refresh_token"]},
                ).status_code
                == 401
            )

            # Old password rejected, new password succeeds
            assert (
                client.post(
                    "/api/auth/login",
                    json={
                        "bank_id": "meridian",
                        "identifier": "MCB-4821",
                        "password": "AvenorBank@2026",
                    },
                ).status_code
                == 401
            )
            new_login = client.post(
                "/api/auth/login",
                json={
                    "bank_id": "meridian",
                    "identifier": "MCB-4821",
                    "password": "NewPassword@2026",
                },
            )
            assert new_login.status_code == 200
    finally:
        app.dependency_overrides.clear()


def test_cross_bank_isolation_and_protected_dashboard_route_guards(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Verified employees cannot access another bank's protected routes, and unverified tokens are rejected."""
    collection, _, settings = _with_mocked_app(monkeypatch)

    route_path = "/api/test-protected-dashboard/{target_bank_id}"
    if not any(getattr(r, "path", None) == route_path for r in app.routes):

        @app.get(route_path)
        async def _protected_dashboard_probe(
            target_bank_id: str,
            employee: EmployeeDocument = Depends(get_current_verified_employee),
        ) -> dict[str, str]:
            enforce_employee_bank_scope(employee, target_bank_id)
            return {"bank_id": employee.bank_id, "employee_id": employee.employee_id}

    try:
        with TestClient(app) as client:
            _register_employee(
                client,
                bank_id="meridian",
                employee_id="EMP-100",
                email="officer@meridianbank.example",
            )
            _register_employee(
                client,
                bank_id="pinnacle",
                employee_id="EMP-100",
                email="officer@pinnaclenational.example",
                password="PinnaclePassword@2026",
            )
            _promote_employee_verified(collection, bank_id="meridian", employee_id="EMP-100")

            # Missing auth denied
            assert client.get("/api/test-protected-dashboard/meridian").status_code == 401

            # Cross-bank login rejected (Meridian password rejected on Pinnacle)
            cross_login = client.post(
                "/api/auth/login",
                json={
                    "bank_id": "pinnacle",
                    "identifier": "EMP-100",
                    "password": "AvenorBank@2026",
                },
            )
            assert cross_login.status_code == 401

            # Verified Meridian employee logs in
            meridian_login = client.post(
                "/api/auth/login",
                json={
                    "bank_id": "meridian",
                    "identifier": "EMP-100",
                    "password": "AvenorBank@2026",
                },
            )
            assert meridian_login.status_code == 200
            meridian_access = meridian_login.json()["access_token"]

            # Same-bank protected dashboard route succeeds
            same_bank = client.get(
                "/api/test-protected-dashboard/meridian",
                headers={"Authorization": f"Bearer {meridian_access}"},
            )
            assert same_bank.status_code == 200
            assert same_bank.json()["bank_id"] == "meridian"

            # Cross-bank protected dashboard route is strictly forbidden (403)
            cross_bank = client.get(
                "/api/test-protected-dashboard/pinnacle",
                headers={"Authorization": f"Bearer {meridian_access}"},
            )
            assert cross_bank.status_code == 403

            # Synthesized token for unverified Pinnacle employee is rejected with 403
            unverified_access = create_access_token(
                subject="EMP-100",
                bank_id="pinnacle",
                extra_claims={"sid": "unverified-session"},
                settings=settings,
            )
            unverified_probe = client.get(
                "/api/test-protected-dashboard/pinnacle",
                headers={"Authorization": f"Bearer {unverified_access}"},
            )
            assert unverified_probe.status_code == 403
    finally:
        app.dependency_overrides.clear()
        app.router.routes[:] = [
            r for r in app.router.routes if getattr(r, "path", None) != route_path
        ]


def test_avenor_logging_hierarchy_enables_info_under_uvicorn_config() -> None:
    """avenor.* loggers emit INFO even when Uvicorn's LOGGING_CONFIG leaves root unconfigured."""
    logging.config.dictConfig(uvicorn.config.LOGGING_CONFIG)
    avenor_logger = configure_avenor_logging()

    pw_logger = logging.getLogger("avenor.services.password_reset")
    email_logger = logging.getLogger("avenor.services.email")

    assert avenor_logger.level == logging.INFO
    assert pw_logger.isEnabledFor(logging.INFO) is True
    assert email_logger.isEnabledFor(logging.INFO) is True
    assert any(h.get_name() == "avenor_console" for h in avenor_logger.handlers)


def test_forgot_password_strict_matching_anti_enumeration_and_sanitized_logs(
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """Forgot-password requires exact bank+email+employee_id match and logs sanitized INFO events."""
    collection, email_provider, _ = _with_mocked_app(monkeypatch)
    harbor_email = "ria.menon@harbortrust.example"
    harbor_emp_id = "HTC-7744"

    try:
        with caplog.at_level(logging.INFO, logger="avenor"):
            with TestClient(app) as client:
                _register_employee(
                    client,
                    bank_id="harbor",
                    employee_id=harbor_emp_id,
                    email=harbor_email,
                )
                caplog.clear()

                # Empty bank_id is rejected before reaching lookup/dispatch
                empty_bank = client.post(
                    "/api/auth/forgot-password",
                    json={
                        "bank_id": "",
                        "work_email": harbor_email,
                        "employee_id": harbor_emp_id,
                    },
                )
                assert empty_bank.status_code == 422
                assert len(email_provider.sent_messages) == 0

                # Wrong bank_id with matching email+employee_id returns generic 200 and sends nothing
                wrong_bank = client.post(
                    "/api/auth/forgot-password",
                    json={
                        "bank_id": "meridian",
                        "work_email": harbor_email,
                        "employee_id": harbor_emp_id,
                    },
                )
                assert wrong_bank.status_code == 200
                assert len(email_provider.sent_messages) == 0
                assert "lookup missed" in caplog.text.lower()
                assert "otp dispatch not reserved" in caplog.text.lower()

                # Exact bank + work_email + employee_id matches, reserves, and delivers via Brevo
                caplog.clear()
                matched = client.post(
                    "/api/auth/forgot-password",
                    json={
                        "bank_id": "harbor",
                        "work_email": harbor_email,
                        "employee_id": harbor_emp_id,
                    },
                )
                assert matched.status_code == 200
                assert matched.json()["message"] == wrong_bank.json()["message"]
                assert len(email_provider.sent_messages) == 1
                issued_otp = email_provider.sent_messages[0]["otp_code"]

                log_text = caplog.text.lower()
                assert "lookup matched" in log_text
                assert "otp dispatch reserved" in log_text
                assert "brevo delivery succeeded" in log_text
                # Sensitive values and PII must never appear in operational logs
                assert issued_otp not in caplog.text
                assert harbor_email not in caplog.text.lower()
                assert harbor_emp_id not in caplog.text
                assert collection.docs[0]["password_hash"] not in caplog.text

                # Verify + confirm reset logs completion without leaking employee_id or reset token
                verified = client.post(
                    "/api/auth/forgot-password/verify-otp",
                    json={
                        "bank_id": "harbor",
                        "work_email": harbor_email,
                        "employee_id": harbor_emp_id,
                        "otp_code": issued_otp,
                    },
                )
                assert verified.status_code == 200
                reset_token = verified.json()["reset_token"]
                caplog.clear()
                confirmed = client.post(
                    "/api/auth/reset-password",
                    json={
                        "bank_id": "harbor",
                        "work_email": harbor_email,
                        "employee_id": harbor_emp_id,
                        "reset_token": reset_token,
                        "new_password": "HarborReset@2026",
                        "confirm_password": "HarborReset@2026",
                    },
                )
                assert confirmed.status_code == 200
                assert "completed password reset" in caplog.text.lower()
                assert harbor_emp_id not in caplog.text
                assert reset_token not in caplog.text
                assert "HarborReset@2026" not in caplog.text
    finally:
        app.dependency_overrides.clear()


def test_forgot_password_brevo_failure_logs_sanitized_warning_and_returns_generic_200(
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """Brevo delivery failures emit sanitized logs and preserve anti-enumeration HTTP 200."""
    collection, email_provider, _ = _with_mocked_app(monkeypatch)
    harbor_email = "kavya.nair@harbortrust.example"
    harbor_emp_id = "HTC-8821"

    async def _failing_send(**_kwargs: Any) -> EmailDeliveryResult:
        raise EmailDeliveryError("Brevo rejected message with status 502.")

    email_provider.send_password_reset_otp_email = _failing_send  # type: ignore[method-assign]

    try:
        with caplog.at_level(logging.INFO, logger="avenor"):
            with TestClient(app) as client:
                _register_employee(
                    client,
                    bank_id="harbor",
                    employee_id=harbor_emp_id,
                    email=harbor_email,
                )
                caplog.clear()

                resp = client.post(
                    "/api/auth/forgot-password",
                    json={
                        "bank_id": "harbor",
                        "work_email": harbor_email,
                        "employee_id": harbor_emp_id,
                    },
                )
                assert resp.status_code == 200
                log_text = caplog.text.lower()
                assert "lookup matched" in log_text
                assert "otp dispatch reserved" in log_text
                assert "brevo delivery failed" in log_text
                assert harbor_emp_id not in caplog.text
                assert harbor_email not in caplog.text.lower()
                assert collection.docs[0]["password_reset_otp"]["status"] == "failed"
    finally:
        app.dependency_overrides.clear()


def test_register_email_otp_activates_login_immediately_without_faking_kyc(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Email OTP activates sign-in without manual approval while keeping KYC checks pending."""
    collection, email_provider, _ = _with_mocked_app(monkeypatch)
    email = "nisha.patel@harbortrust.example"
    emp_id = "HTC-5510"

    try:
        with TestClient(app) as client:
            # 1. Basic registration leaves account inactive until email OTP verification
            reg = client.post(
                "/api/auth/register",
                json={
                    "employee_id": emp_id,
                    "full_name": "Nisha Patel",
                    "bank_id": "harbor",
                    "designation": "Credit Risk Analyst",
                    "branch_code": "CHE-02",
                    "work_email": email,
                    "phone": "+91 98400 12345",
                    "password": "AvenorBank@2026",
                    "confirm_password": "AvenorBank@2026",
                },
            )
            assert reg.status_code == 201
            reg_emp = reg.json()["employee"]
            assert reg_emp["account_status"] == AccountStatus.PENDING_EMAIL_VERIFICATION.value
            assert reg_emp["email_verification_status"] == VerificationCheckStatus.PENDING.value
            assert reg_emp["verification_status"] == VerificationState.PENDING_REVIEW.value

            # 2. Sign-in rejected before work email verification
            pre_login = client.post(
                "/api/auth/login",
                json={"bank_id": "harbor", "identifier": email, "password": "AvenorBank@2026"},
            )
            assert pre_login.status_code == 403

            # 3. Verify work email OTP -> activates account_status='active' ONLY (KYC stays pending)
            send_resp = client.post(
                "/api/auth/otp/send",
                json={"bank_id": "harbor", "work_email": email, "employee_id": emp_id},
            )
            assert send_resp.status_code == 200
            otp_code = email_provider.sent_messages[0]["otp_code"]

            verify_resp = client.post(
                "/api/auth/otp/verify",
                json={
                    "bank_id": "harbor",
                    "work_email": email,
                    "employee_id": emp_id,
                    "otp_code": otp_code,
                },
            )
            assert verify_resp.status_code == 200
            activated_emp = verify_resp.json()["employee"]
            assert activated_emp["email_verification_status"] == VerificationCheckStatus.VERIFIED.value
            assert activated_emp["account_status"] == AccountStatus.ACTIVE.value
            assert activated_emp["verification_status"] == VerificationState.PENDING_REVIEW.value
            assert activated_emp["identity_verification_status"] == VerificationCheckStatus.PENDING.value
            assert activated_emp["liveness_verification_status"] == VerificationCheckStatus.PENDING.value
            assert activated_emp["face_match_verification_status"] == VerificationCheckStatus.PENDING.value
            assert activated_emp["work_id_verification_status"] == VerificationCheckStatus.PENDING.value
            assert collection.docs[0]["backend_liveness_attestation"] is None

            # 4. Immediate login succeeds without compliance approval
            login_resp = client.post(
                "/api/auth/login",
                json={"bank_id": "harbor", "identifier": email, "password": "AvenorBank@2026"},
            )
            assert login_resp.status_code == 200
            tokens = login_resp.json()
            assert tokens["employee"]["account_status"] == AccountStatus.ACTIVE.value
            assert tokens["employee"]["verification_status"] == VerificationState.PENDING_REVIEW.value

            me_resp = client.get(
                "/api/auth/me",
                headers={"Authorization": f"Bearer {tokens['access_token']}"},
            )
            assert me_resp.status_code == 200
            assert me_resp.json()["employee_id"] == emp_id

            # 5. Disabling account blocks /me, refresh, and subsequent login immediately
            collection.docs[0]["account_status"] = AccountStatus.DISABLED.value
            assert (
                client.get(
                    "/api/auth/me",
                    headers={"Authorization": f"Bearer {tokens['access_token']}"},
                ).status_code
                == 403
            )
            assert (
                client.post(
                    "/api/auth/refresh",
                    json={"refresh_token": tokens["refresh_token"]},
                ).status_code
                == 403
            )
            assert (
                client.post(
                    "/api/auth/login",
                    json={"bank_id": "harbor", "identifier": emp_id, "password": "AvenorBank@2026"},
                ).status_code
                == 403
            )
    finally:
        app.dependency_overrides.clear()


def test_legacy_employee_records_compatibility_without_account_status_field(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Legacy DB docs missing account_status behave safely across all 5 verification_status states."""
    collection, _, _ = _with_mocked_app(monkeypatch)
    try:
        with TestClient(app) as client:
            _register_employee(client, bank_id="harbor", employee_id="HTC-100", email="l@harbortrust.example")
            # Simulate a pre-migration Atlas document lacking 'account_status'
            collection.docs[0].pop("account_status", None)
            collection.docs[0]["email_verification_status"] = VerificationCheckStatus.VERIFIED.value

            for legacy_state in [
                VerificationState.PENDING_REVIEW.value,
                VerificationState.UNDER_COMPLIANCE_REVIEW.value,
                VerificationState.ACTION_REQUIRED.value,
            ]:
                collection.docs[0]["verification_status"] = legacy_state
                resp = client.post(
                    "/api/auth/login",
                    json={
                        "bank_id": "harbor",
                        "identifier": "HTC-100",
                        "password": "AvenorBank@2026",
                    },
                )
                assert resp.status_code == 200
                assert resp.json()["employee"]["account_status"] == AccountStatus.ACTIVE.value

            # Rejected legacy record without account_status remains blocked
            collection.docs[0]["verification_status"] = VerificationState.REJECTED.value
            rejected = client.post(
                "/api/auth/login",
                json={
                    "bank_id": "harbor",
                    "identifier": "HTC-100",
                    "password": "AvenorBank@2026",
                },
            )
            assert rejected.status_code == 403
    finally:
        app.dependency_overrides.clear()


def test_password_reset_resend_replaces_challenge_invalidates_prior_otp_and_logs_sanitized(
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """Resending replaces active challenge so old OTP fails, latest OTP works, and logs omit secrets."""
    collection, email_provider, _ = _with_mocked_app(monkeypatch)
    harbor_email = "ria.menon@harbortrust.example"
    harbor_emp_id = "HTC-4490"

    try:
        with caplog.at_level(logging.INFO, logger="avenor"):
            with TestClient(app) as client:
                _register_employee(
                    client,
                    bank_id="harbor",
                    employee_id=harbor_emp_id,
                    email=harbor_email,
                )

                # First dispatch -> capture old OTP
                first_send = client.post(
                    "/api/auth/forgot-password",
                    json={
                        "bank_id": "harbor",
                        "work_email": harbor_email,
                        "employee_id": harbor_emp_id,
                    },
                )
                assert first_send.status_code == 200
                old_otp = email_provider.sent_messages[0]["otp_code"]

                # Simulate cooldown elapsed, resend to trigger challenge replacement
                collection.docs[0]["password_reset_otp"]["sent_at"] = datetime.now(
                    timezone.utc
                ) - timedelta(seconds=60)
                second_send = client.post(
                    "/api/auth/forgot-password",
                    json={
                        "bank_id": "harbor",
                        "work_email": harbor_email,
                        "employee_id": harbor_emp_id,
                    },
                )
                assert second_send.status_code == 200
                latest_otp = email_provider.sent_messages[1]["otp_code"]
                if latest_otp == old_otp:
                    # Extremely unlikely 1-in-10^6 collision guard for deterministic assertion
                    collection.docs[0]["password_reset_otp"]["sent_at"] = datetime.now(
                        timezone.utc
                    ) - timedelta(seconds=60)
                    client.post(
                        "/api/auth/forgot-password",
                        json={
                            "bank_id": "harbor",
                            "work_email": harbor_email,
                            "employee_id": harbor_emp_id,
                        },
                    )
                    latest_otp = email_provider.sent_messages[-1]["otp_code"]
                assert old_otp != latest_otp

                # Superseded old OTP is rejected with sanitized mismatch log
                caplog.clear()
                stale_verify = client.post(
                    "/api/auth/forgot-password/verify-otp",
                    json={
                        "bank_id": "harbor",
                        "work_email": harbor_email,
                        "employee_id": harbor_emp_id,
                        "otp_code": old_otp,
                    },
                )
                assert stale_verify.status_code == 400
                assert stale_verify.json()["detail"] == "Invalid or expired password recovery credentials."
                assert "password reset otp mismatch for bank 'harbor' (attempt 1 of 3)" in caplog.text.lower()
                assert old_otp not in caplog.text
                assert latest_otp not in caplog.text
                assert harbor_email not in caplog.text.lower()
                assert harbor_emp_id not in caplog.text

                # Latest OTP succeeds and returns reset_token
                caplog.clear()
                valid_verify = client.post(
                    "/api/auth/forgot-password/verify-otp",
                    json={
                        "bank_id": "harbor",
                        "work_email": harbor_email,
                        "employee_id": harbor_emp_id,
                        "otp_code": latest_otp,
                    },
                )
                assert valid_verify.status_code == 200
                reset_token = valid_verify.json()["reset_token"]
                assert "password reset otp verified for bank 'harbor' (attempt 2 of 3)" in caplog.text.lower()
                assert latest_otp not in caplog.text
                assert reset_token not in caplog.text
                assert harbor_emp_id not in caplog.text

                # Subsequent verify attempt hits verified/inactive challenge log cleanly
                caplog.clear()
                reuse_verify = client.post(
                    "/api/auth/forgot-password/verify-otp",
                    json={
                        "bank_id": "harbor",
                        "work_email": harbor_email,
                        "employee_id": harbor_emp_id,
                        "otp_code": latest_otp,
                    },
                )
                assert reuse_verify.status_code == 400
                assert "inactive or consumed challenge" in caplog.text.lower()

                # Expired challenge log distinguishes expiry without leaking secrets
                collection.docs[0]["password_reset_otp"]["status"] = "active"
                collection.docs[0]["password_reset_otp"]["expires_at"] = datetime.now(
                    timezone.utc
                ) - timedelta(minutes=1)
                caplog.clear()
                expired_verify = client.post(
                    "/api/auth/forgot-password/verify-otp",
                    json={
                        "bank_id": "harbor",
                        "work_email": harbor_email,
                        "employee_id": harbor_emp_id,
                        "otp_code": latest_otp,
                    },
                )
                assert expired_verify.status_code == 400
                assert "expired challenge" in caplog.text.lower()
                assert latest_otp not in caplog.text
                assert harbor_emp_id not in caplog.text

                # Missing challenge log distinguishes absent pw_reset_otp cleanly
                collection.docs[0]["password_reset_otp"] = None
                caplog.clear()
                missing_verify = client.post(
                    "/api/auth/forgot-password/verify-otp",
                    json={
                        "bank_id": "harbor",
                        "work_email": harbor_email,
                        "employee_id": harbor_emp_id,
                        "otp_code": latest_otp,
                    },
                )
                assert missing_verify.status_code == 400
                assert "missing challenge" in caplog.text.lower()
    finally:
        app.dependency_overrides.clear()


def test_brevo_password_reset_email_generates_unique_ref_per_dispatch_while_signup_unchanged() -> None:
    """Password recovery emails include unique per-dispatch Ref IDs while signup OTP format stays unchanged."""
    captured_payloads: list[dict[str, Any]] = []
    call_counter = 0

    def _handler(request: httpx.Request) -> httpx.Response:
        nonlocal call_counter
        call_counter += 1
        captured_payloads.append(json.loads(request.content.decode("utf-8")))
        return httpx.Response(201, json={"messageId": f"<mock-id-{call_counter}@brevo>"})

    settings = _make_settings()
    transport = httpx.MockTransport(_handler)

    async def _run() -> None:
        async with httpx.AsyncClient(transport=transport) as client:
            service = BrevoEmailService(settings=settings, http_client=client)
            await service.send_password_reset_otp_email(
                recipient_email="officer@harbortrust.example",
                recipient_name="Harbor Officer",
                otp_code="112233",
                expires_minutes=10,
            )
            await service.send_password_reset_otp_email(
                recipient_email="officer@harbortrust.example",
                recipient_name="Harbor Officer",
                otp_code="445566",
                expires_minutes=10,
            )
            await service.send_otp_email(
                recipient_email="officer@harbortrust.example",
                recipient_name="Harbor Officer",
                otp_code="778899",
                expires_minutes=10,
            )

    asyncio.run(_run())
    assert len(captured_payloads) == 3

    reset_1, reset_2, signup = captured_payloads
    m1 = re.fullmatch(r"AVENOR Password Recovery — Ref ([0-9A-F]{6})", reset_1["subject"])
    m2 = re.fullmatch(r"AVENOR Password Recovery — Ref ([0-9A-F]{6})", reset_2["subject"])
    assert m1 is not None and m2 is not None
    ref_1, ref_2 = m1.group(1), m2.group(1)
    assert ref_1 != ref_2

    assert f"Ref {ref_1}" in reset_1["subject"]
    assert ref_1 in reset_1["htmlContent"]
    assert ref_1 in reset_1["textContent"]
    assert ref_2 in reset_2["htmlContent"]
    assert ref_2 in reset_2["textContent"]
    assert "HTC-" not in reset_1["subject"]

    # Signup OTP format remains unchanged
    assert signup["subject"] == "AVENOR Corporate Email Verification Code"
    assert "Reference ID:" not in signup["textContent"]
