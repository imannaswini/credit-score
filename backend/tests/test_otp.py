"""Offline tests for Task A2.2: enumeration-safe delivery failures, retry limits, concurrency, and timing parity."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
import json
import logging
import re
from typing import Any, Optional
from unittest.mock import MagicMock

from fastapi.testclient import TestClient
import httpx
import pytest
from pymongo.errors import PyMongoError

from app.api.auth import get_email_provider, get_employee_repository
from app.core.config import Settings
from app.core.database import DatabaseManager
from app.core.security import generate_secure_otp, verify_otp as real_verify_otp
from app.core.verification import VerificationCheckStatus, VerificationState
from app.main import app
import app.main as main_module
from app.models.employee import EMPLOYEES_COLLECTION, OtpChallengeStatus
from app.repositories.employee_repository import EmployeeRepository
from app.schemas.employee import EmployeeRegistrationInput
from app.schemas.otp import OtpSendRequest, OtpVerifyRequest
from app.services.email_service import (
    BrevoEmailService,
    EmailConfigurationError,
    EmailDeliveryError,
    EmailDeliveryResult,
)
from app.services.otp_service import (
    _DUMMY_OTP_HASH,
    EmailOtpService,
    OtpAttemptLimitError,
    OtpCooldownError,
    OtpVerificationError,
)
from app.services.registration_service import RegistrationService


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
                if op == "$lt":
                    if actual is None or not (actual < expected):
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
        else:
            copied[k] = v
    return copied


def _apply_update(doc: dict[str, Any], update_doc: dict[str, Any]) -> None:
    if "$set" in update_doc:
        for dotted_key, val in update_doc["$set"].items():
            _set_nested(doc, dotted_key, _deep_copy_doc(val) if isinstance(val, dict) else val)
    if "$inc" in update_doc:
        for dotted_key, delta in update_doc["$inc"].items():
            _inc_nested(doc, dotted_key, delta)


class InMemoryOtpEmployeesCollection:
    """Coroutine-safe in-memory MongoDB AsyncCollection mock with atomic locking."""

    def __init__(self) -> None:
        self.docs: list[dict[str, Any]] = []
        self._lock = asyncio.Lock()
        self.fail_next_confirm = False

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
            if (
                self.fail_next_confirm
                and update_doc.get("$set", {}).get("email_otp.status") == OtpChallengeStatus.ACTIVE.value
            ):
                self.fail_next_confirm = False
                raise PyMongoError("simulated confirmation persistence failure")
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


def _make_mock_db_manager(collection: InMemoryOtpEmployeesCollection) -> DatabaseManager:
    fake_db = {EMPLOYEES_COLLECTION: collection}
    manager = MagicMock(spec=DatabaseManager)
    manager.is_initialized = True
    manager.get_database.return_value = fake_db
    return manager


def _make_settings() -> Settings:
    return Settings(
        _env_file=None,
        BREVO_API_KEY="mock-brevo-key-not-real",
        BREVO_SENDER_EMAIL="no-reply@avenor-verify.example",
        BREVO_SENDER_NAME="AVENOR Security",
        OTP_EXPIRE_MINUTES=10,
        OTP_MAX_ATTEMPTS=5,
        OTP_MAX_FAILED_DISPATCHES=3,
        OTP_FAILED_DISPATCH_COOLDOWN_SECONDS=60,
        OTP_RESEND_COOLDOWN_SECONDS=30,
        OTP_DISPATCH_LEASE_SECONDS=30,
    )


def _register_sample_employee(
    client: TestClient,
    bank_id: str = "meridian",
    employee_id: str = "MCB-4821",
    email: str = "ananya.deshmukh@meridianbank.example",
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
            "password": "AvenorBank@2026",
            "confirm_password": "AvenorBank@2026",
        },
    )
    assert resp.status_code == 201


def _build_brevo_mock_service(
    sent_payloads: list[dict[str, Any]],
    *,
    status_code: int = 201,
    response_json: Optional[dict[str, Any]] = None,
    raise_transport: bool = False,
    api_key: Optional[str] = "mock-brevo-key-not-real",
    sender_email: Optional[str] = "no-reply@avenor-verify.example",
) -> BrevoEmailService:
    def _handler(request: httpx.Request) -> httpx.Response:
        if raise_transport:
            raise httpx.ConnectError("mock transport error", request=request)
        assert request.url == httpx.URL("https://api.brevo.com/v3/smtp/email")
        assert request.headers.get("api-key") == api_key
        sent_payloads.append(json.loads(request.content.decode("utf-8")))
        body = response_json if response_json is not None else {"messageId": "<mock-msg-001@brevo>"}
        return httpx.Response(status_code=status_code, json=body)

    client = httpx.AsyncClient(transport=httpx.MockTransport(_handler))
    settings = Settings(
        _env_file=None,
        BREVO_API_KEY=api_key,
        BREVO_SENDER_EMAIL=sender_email,
        BREVO_SENDER_NAME="AVENOR Security",
        OTP_EXPIRE_MINUTES=10,
        OTP_MAX_ATTEMPTS=5,
        OTP_MAX_FAILED_DISPATCHES=3,
        OTP_FAILED_DISPATCH_COOLDOWN_SECONDS=60,
        OTP_RESEND_COOLDOWN_SECONDS=30,
        OTP_DISPATCH_LEASE_SECONDS=30,
    )
    return BrevoEmailService(settings=settings, http_client=client)


class SlowAsyncMockEmailProvider:
    """Async email provider yielding to the event loop to test concurrent resend and retry locks."""

    provider_name = "brevo"

    def __init__(self, delay_seconds: float = 0.03, *, should_fail: bool = False) -> None:
        self.delay_seconds = delay_seconds
        self.should_fail = should_fail
        self.sent_otps: list[str] = []
        self.calls = 0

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
        self.calls += 1
        await asyncio.sleep(self.delay_seconds)
        if self.should_fail:
            raise EmailDeliveryError("Simulated Brevo failure.")
        self.sent_otps.append(otp_code)
        return EmailDeliveryResult(
            provider=self.provider_name,
            message_id=f"<mock-msg-{self.calls}@brevo>",
            accepted=True,
        )


def test_generate_secure_otp_and_brevo_client_behavior(caplog: pytest.LogCaptureFixture) -> None:
    """CSPRNG OTP generator and BrevoEmailService handle success, missing config, and errors safely."""
    otp = generate_secure_otp(6)
    assert len(otp) == 6 and otp.isdigit()

    sent_payloads: list[dict[str, Any]] = []
    service = _build_brevo_mock_service(sent_payloads)

    with caplog.at_level(logging.INFO):
        result = asyncio.run(
            service.send_otp_email(
                recipient_email="officer@meridianbank.example",
                recipient_name="Ananya Deshmukh",
                otp_code=otp,
                expires_minutes=10,
            )
        )

    assert result.provider == "brevo"
    assert result.message_id == "<mock-msg-001@brevo>"
    assert len(sent_payloads) == 1
    assert otp in sent_payloads[0]["textContent"]
    assert otp not in caplog.text
    assert "mock-brevo-key-not-real" not in caplog.text

    unconfigured = BrevoEmailService(
        settings=Settings(_env_file=None, BREVO_API_KEY=None, BREVO_SENDER_EMAIL=None)
    )
    with pytest.raises(EmailConfigurationError):
        asyncio.run(
            unconfigured.send_otp_email(
                recipient_email="officer@meridianbank.example",
                recipient_name="Ananya",
                otp_code=otp,
                expires_minutes=10,
            )
        )

    bad_status_service = _build_brevo_mock_service(
        [], status_code=401, response_json={"message": "unauthorized"}
    )
    with pytest.raises(EmailDeliveryError):
        asyncio.run(
            bad_status_service.send_otp_email(
                recipient_email="officer@meridianbank.example",
                recipient_name="Ananya",
                otp_code=otp,
                expires_minutes=10,
            )
        )

    transport_err_service = _build_brevo_mock_service([], raise_transport=True)
    with pytest.raises(EmailDeliveryError):
        asyncio.run(
            transport_err_service.send_otp_email(
                recipient_email="officer@meridianbank.example",
                recipient_name="Ananya",
                otp_code=otp,
                expires_minutes=10,
            )
        )


def test_concurrent_resend_requests_allow_only_single_brevo_dispatch() -> None:
    """Atomic DB dispatch lock allows only one concurrent send and blocks parallel resends."""
    collection = InMemoryOtpEmployeesCollection()
    repo = EmployeeRepository(database_manager=_make_mock_db_manager(collection))
    reg = RegistrationService(repo)
    provider = SlowAsyncMockEmailProvider(delay_seconds=0.05)
    otp_service = EmailOtpService(repo, provider, settings=_make_settings())

    async def _run() -> list[Any]:
        await reg.register_employee(
            EmployeeRegistrationInput(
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
        )
        req = OtpSendRequest(bank_id="meridian", work_email="ananya.deshmukh@meridianbank.example")
        return await asyncio.gather(
            otp_service.send_otp(req),
            otp_service.send_otp(req),
            otp_service.send_otp(req),
            return_exceptions=True,
        )

    outcomes = asyncio.run(_run())
    successes = [o for o in outcomes if not isinstance(o, BaseException)]
    cooldowns = [o for o in outcomes if isinstance(o, OtpCooldownError)]

    assert len(successes) == 1
    assert len(cooldowns) == 2
    assert provider.calls == 1
    assert collection.docs[0]["email_otp"]["status"] == OtpChallengeStatus.ACTIVE.value


def test_concurrent_invalid_attempts_strictly_capped_before_argon2(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """DB attempt reservation prevents concurrent invalid attempts from exceeding max_attempts."""
    collection = InMemoryOtpEmployeesCollection()
    repo = EmployeeRepository(database_manager=_make_mock_db_manager(collection))
    reg = RegistrationService(repo)
    provider = SlowAsyncMockEmailProvider(delay_seconds=0.0)
    settings = _make_settings()
    otp_service = EmailOtpService(repo, provider, settings=settings)

    argon2_calls = 0

    def _counting_verify(code: str, otp_hash: str) -> bool:
        nonlocal argon2_calls
        argon2_calls += 1
        return real_verify_otp(code, otp_hash)

    monkeypatch.setattr("app.services.otp_service.verify_otp", _counting_verify)

    async def _run() -> list[Any]:
        await reg.register_employee(
            EmployeeRegistrationInput(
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
        )
        await otp_service.send_otp(
            OtpSendRequest(bank_id="meridian", work_email="ananya.deshmukh@meridianbank.example")
        )
        real_otp = provider.sent_otps[0]
        wrong_otp = "000000" if real_otp != "000000" else "999999"
        req = OtpVerifyRequest(
            bank_id="meridian",
            work_email="ananya.deshmukh@meridianbank.example",
            otp_code=wrong_otp,
        )
        return await asyncio.gather(
            *[otp_service.verify_otp(req) for _ in range(10)], return_exceptions=True
        )

    outcomes = asyncio.run(_run())
    assert argon2_calls == settings.otp_max_attempts
    assert collection.docs[0]["email_otp"]["attempts"] == settings.otp_max_attempts
    assert all(isinstance(o, (OtpVerificationError, OtpAttemptLimitError)) for o in outcomes)
    assert sum(1 for o in outcomes if isinstance(o, OtpAttemptLimitError)) >= 6


def test_concurrent_correct_and_incorrect_otps_and_replay_prevention() -> None:
    """Correct OTP succeeds concurrently with wrong attempts; duplicate correct OTPs never replay."""
    collection = InMemoryOtpEmployeesCollection()
    repo = EmployeeRepository(database_manager=_make_mock_db_manager(collection))
    reg = RegistrationService(repo)
    provider = SlowAsyncMockEmailProvider(delay_seconds=0.0)
    otp_service = EmailOtpService(repo, provider, settings=_make_settings())

    async def _run() -> tuple[list[Any], list[Any]]:
        await reg.register_employee(
            EmployeeRegistrationInput(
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
        )
        await otp_service.send_otp(
            OtpSendRequest(bank_id="meridian", work_email="ananya.deshmukh@meridianbank.example")
        )
        real_otp = provider.sent_otps[0]
        wrong_otp = "000000" if real_otp != "000000" else "999999"

        wrong_req = OtpVerifyRequest(
            bank_id="meridian",
            work_email="ananya.deshmukh@meridianbank.example",
            otp_code=wrong_otp,
        )
        right_req = OtpVerifyRequest(
            bank_id="meridian",
            work_email="ananya.deshmukh@meridianbank.example",
            otp_code=real_otp,
        )
        mixed = await asyncio.gather(
            otp_service.verify_otp(wrong_req),
            otp_service.verify_otp(wrong_req),
            otp_service.verify_otp(right_req),
            otp_service.verify_otp(wrong_req),
            return_exceptions=True,
        )
        replays = await asyncio.gather(
            otp_service.verify_otp(right_req),
            otp_service.verify_otp(right_req),
            return_exceptions=True,
        )
        return mixed, replays

    mixed, replays = asyncio.run(_run())
    mixed_successes = [o for o in mixed if not isinstance(o, BaseException)]
    assert len(mixed_successes) == 1
    assert mixed_successes[0].employee.email_verification_status == VerificationCheckStatus.VERIFIED
    assert mixed_successes[0].employee.verification_status == VerificationState.PENDING_REVIEW

    assert all(isinstance(r, OtpVerificationError) for r in replays)
    assert collection.docs[0]["email_otp"]["status"] == OtpChallengeStatus.CONSUMED.value


def test_partial_failure_brevo_success_db_confirm_failure_and_lock_recovery(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """DB confirmation failure after Brevo 201 keeps challenge unusable and enforces cooldown."""
    collection = InMemoryOtpEmployeesCollection()
    repo = EmployeeRepository(database_manager=_make_mock_db_manager(collection))
    sent_payloads: list[dict[str, Any]] = []
    brevo_service = _build_brevo_mock_service(sent_payloads)

    async def _noop_connect(*_args: Any, **_kwargs: Any) -> bool:
        return True

    async def _noop_close() -> None:
        return None

    monkeypatch.setattr(main_module, "connect_to_mongo", _noop_connect)
    monkeypatch.setattr(main_module, "close_mongo_connection", _noop_close)
    app.dependency_overrides[get_employee_repository] = lambda: repo
    app.dependency_overrides[get_email_provider] = lambda: brevo_service

    try:
        with TestClient(app) as client:
            _register_sample_employee(client)

            collection.fail_next_confirm = True
            partial_resp = client.post(
                "/api/auth/otp/send",
                json={"bank_id": "meridian", "work_email": "ananya.deshmukh@meridianbank.example"},
            )
            assert partial_resp.status_code == 503
            challenge = collection.docs[0]["email_otp"]
            assert challenge["status"] == OtpChallengeStatus.DISPATCHING.value
            sent_otp = re.search(r"(\d{6})", sent_payloads[-1]["textContent"]).group(1)  # type: ignore[union-attr]

            verify_unconfirmed = client.post(
                "/api/auth/otp/verify",
                json={
                    "bank_id": "meridian",
                    "work_email": "ananya.deshmukh@meridianbank.example",
                    "otp_code": sent_otp,
                },
            )
            assert verify_unconfirmed.status_code == 400

            immediate_retry = client.post(
                "/api/auth/otp/send",
                json={"bank_id": "meridian", "work_email": "ananya.deshmukh@meridianbank.example"},
            )
            assert immediate_retry.status_code == 429

            collection.docs[0]["email_otp"]["dispatch_lock_expires_at"] = (
                datetime.now(timezone.utc) - timedelta(seconds=5)
            )
            still_cooldown = client.post(
                "/api/auth/otp/send",
                json={"bank_id": "meridian", "work_email": "ananya.deshmukh@meridianbank.example"},
            )
            assert still_cooldown.status_code == 429

            collection.docs[0]["email_otp"]["sent_at"] = datetime.now(timezone.utc) - timedelta(seconds=60)
            recovered = client.post(
                "/api/auth/otp/send",
                json={"bank_id": "meridian", "work_email": "ananya.deshmukh@meridianbank.example"},
            )
            assert recovered.status_code == 200
            assert collection.docs[0]["email_otp"]["status"] == OtpChallengeStatus.ACTIVE.value
    finally:
        app.dependency_overrides.clear()


def test_brevo_delivery_failure_does_not_reveal_account_existence_and_allows_allowed_retry(
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """Brevo failure returns identical 200 OK as unknown/verified accounts and recovers on allowed retry."""
    collection = InMemoryOtpEmployeesCollection()
    repo = EmployeeRepository(database_manager=_make_mock_db_manager(collection))
    sent_payloads: list[dict[str, Any]] = []

    async def _noop_connect(*_args: Any, **_kwargs: Any) -> bool:
        return True

    async def _noop_close() -> None:
        return None

    monkeypatch.setattr(main_module, "connect_to_mongo", _noop_connect)
    monkeypatch.setattr(main_module, "close_mongo_connection", _noop_close)
    app.dependency_overrides[get_employee_repository] = lambda: repo

    try:
        with TestClient(app) as client:
            _register_sample_employee(client)

            app.dependency_overrides[get_email_provider] = lambda: _build_brevo_mock_service(
                [],
                status_code=500,
                response_json={"message": "sensitive-brevo-error-body"},
            )
            unknown_resp = client.post(
                "/api/auth/otp/send",
                json={"bank_id": "meridian", "work_email": "ghost@meridianbank.example"},
            )
            with caplog.at_level(logging.WARNING):
                failed_real_resp = client.post(
                    "/api/auth/otp/send",
                    json={"bank_id": "meridian", "work_email": "ananya.deshmukh@meridianbank.example"},
                )

            # Indistinguishable 200 OK response; no Brevo internals leaked
            assert unknown_resp.status_code == 200
            assert failed_real_resp.status_code == 200
            assert unknown_resp.json() == failed_real_resp.json()
            assert "sensitive-brevo-error-body" not in json.dumps(failed_real_resp.json())
            assert "sensitive-brevo-error-body" not in caplog.text
            assert "Suppressed public delivery failure" in caplog.text

            challenge = collection.docs[0]["email_otp"]
            assert challenge["status"] == OtpChallengeStatus.FAILED.value
            assert challenge["failed_dispatches"] == 1
            assert challenge["dispatch_lock_expires_at"] is None

            # Failed OTP cannot verify
            verify_failed = client.post(
                "/api/auth/otp/verify",
                json={
                    "bank_id": "meridian",
                    "work_email": "ananya.deshmukh@meridianbank.example",
                    "otp_code": "123456",
                },
            )
            assert verify_failed.status_code == 400

            # Allowed retry when Brevo recovers issues a working OTP
            app.dependency_overrides[get_email_provider] = lambda: _build_brevo_mock_service(sent_payloads)
            recover_send = client.post(
                "/api/auth/otp/send",
                json={"bank_id": "meridian", "work_email": "ananya.deshmukh@meridianbank.example"},
            )
            assert recover_send.status_code == 200
            assert recover_send.json() == unknown_resp.json()
            assert collection.docs[0]["email_otp"]["status"] == OtpChallengeStatus.ACTIVE.value
            assert collection.docs[0]["email_otp"]["failed_dispatches"] == 0

            recovered_otp = re.search(r"(\d{6})", sent_payloads[0]["textContent"]).group(1)  # type: ignore[union-attr]
            ok_verify = client.post(
                "/api/auth/otp/verify",
                json={
                    "bank_id": "meridian",
                    "work_email": "ananya.deshmukh@meridianbank.example",
                    "otp_code": recovered_otp,
                },
            )
            assert ok_verify.status_code == 200
            assert ok_verify.json()["employee"]["email_verification_status"] == "verified"
            assert ok_verify.json()["employee"]["verification_status"] == "pending_review"
    finally:
        app.dependency_overrides.clear()


def test_repeated_failed_dispatches_are_rate_limited_and_recover_after_cooldown(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Exceeding otp_max_failed_dispatches locks retries until failed_dispatch_cooldown elapses."""
    collection = InMemoryOtpEmployeesCollection()
    repo = EmployeeRepository(database_manager=_make_mock_db_manager(collection))
    sent_payloads: list[dict[str, Any]] = []

    async def _noop_connect(*_args: Any, **_kwargs: Any) -> bool:
        return True

    async def _noop_close() -> None:
        return None

    monkeypatch.setattr(main_module, "connect_to_mongo", _noop_connect)
    monkeypatch.setattr(main_module, "close_mongo_connection", _noop_close)
    app.dependency_overrides[get_employee_repository] = lambda: repo
    app.dependency_overrides[get_email_provider] = lambda: _build_brevo_mock_service(
        [], status_code=500, response_json={"message": "brevo unavailable"}
    )

    try:
        with TestClient(app) as client:
            _register_sample_employee(client)

            # 3 failed dispatches allowed up to max_failed_dispatches=3
            for expected_count in range(1, 4):
                resp = client.post(
                    "/api/auth/otp/send",
                    json={"bank_id": "meridian", "work_email": "ananya.deshmukh@meridianbank.example"},
                )
                assert resp.status_code == 200
                assert collection.docs[0]["email_otp"]["failed_dispatches"] == expected_count

            # 4th attempt is rate-limited at DB level (429)
            throttled = client.post(
                "/api/auth/otp/send",
                json={"bank_id": "meridian", "work_email": "ananya.deshmukh@meridianbank.example"},
            )
            assert throttled.status_code == 429
            assert "Retry-After" in throttled.headers

            # Once failed cooldown window expires, recovery succeeds with fresh failure count
            collection.docs[0]["email_otp"]["last_failed_at"] = (
                datetime.now(timezone.utc) - timedelta(seconds=120)
            )
            app.dependency_overrides[get_email_provider] = lambda: _build_brevo_mock_service(sent_payloads)
            recovered = client.post(
                "/api/auth/otp/send",
                json={"bank_id": "meridian", "work_email": "ananya.deshmukh@meridianbank.example"},
            )
            assert recovered.status_code == 200
            assert collection.docs[0]["email_otp"]["status"] == OtpChallengeStatus.ACTIVE.value
            assert collection.docs[0]["email_otp"]["failed_dispatches"] == 0
    finally:
        app.dependency_overrides.clear()


def test_concurrent_failed_dispatch_retries_cannot_bypass_retry_limit() -> None:
    """Concurrent retries after transient failures cannot exceed otp_max_failed_dispatches."""
    collection = InMemoryOtpEmployeesCollection()
    repo = EmployeeRepository(database_manager=_make_mock_db_manager(collection))
    reg = RegistrationService(repo)
    failing_provider = SlowAsyncMockEmailProvider(delay_seconds=0.04, should_fail=True)
    settings = _make_settings()
    otp_service = EmailOtpService(repo, failing_provider, settings=settings)

    async def _run() -> tuple[list[Any], Any]:
        await reg.register_employee(
            EmployeeRegistrationInput(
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
        )
        req = OtpSendRequest(bank_id="meridian", work_email="ananya.deshmukh@meridianbank.example")
        # Consume 2 of 3 allowed failed dispatches sequentially
        await otp_service.send_otp(req)
        await otp_service.send_otp(req)
        assert collection.docs[0]["email_otp"]["failed_dispatches"] == 2

        # Launch 5 concurrent retries while only 1 retry slot remains
        burst = await asyncio.gather(*[otp_service.send_otp(req) for _ in range(5)], return_exceptions=True)

        # Follow-up retry after burst must also be blocked
        try:
            after = await otp_service.send_otp(req)
        except Exception as exc:  # noqa: BLE001
            after = exc
        return burst, after

    burst, after = asyncio.run(_run())
    burst_ok = [b for b in burst if not isinstance(b, BaseException)]
    burst_throttled = [b for b in burst if isinstance(b, OtpCooldownError)]

    assert len(burst_ok) == 1
    assert len(burst_throttled) == 4
    assert failing_provider.calls == 3
    assert collection.docs[0]["email_otp"]["failed_dispatches"] == 3
    assert isinstance(after, OtpCooldownError)


def test_account_enumeration_and_dummy_argon2_timing_parity(
    monkeypatch: pytest.MonkeyPatch,
    caplog: pytest.LogCaptureFixture,
) -> None:
    """Verify uniform responses and dummy Argon2 parity across unknown/expired/consumed/wrong paths."""
    collection = InMemoryOtpEmployeesCollection()
    repo = EmployeeRepository(database_manager=_make_mock_db_manager(collection))
    sent_payloads: list[dict[str, Any]] = []
    brevo_service = _build_brevo_mock_service(sent_payloads)

    dummy_checks = 0
    real_checks = 0

    def _spy_verify(code: str, otp_hash: str) -> bool:
        nonlocal dummy_checks, real_checks
        if otp_hash == _DUMMY_OTP_HASH:
            dummy_checks += 1
        else:
            real_checks += 1
        return real_verify_otp(code, otp_hash)

    monkeypatch.setattr("app.services.otp_service.verify_otp", _spy_verify)

    async def _noop_connect(*_args: Any, **_kwargs: Any) -> bool:
        return True

    async def _noop_close() -> None:
        return None

    monkeypatch.setattr(main_module, "connect_to_mongo", _noop_connect)
    monkeypatch.setattr(main_module, "close_mongo_connection", _noop_close)
    app.dependency_overrides[get_employee_repository] = lambda: repo
    app.dependency_overrides[get_email_provider] = lambda: brevo_service

    try:
        with TestClient(app) as client:
            _register_sample_employee(client)

            unknown_send = client.post(
                "/api/auth/otp/send",
                json={"bank_id": "meridian", "work_email": "ghost@meridianbank.example"},
            )
            wrong_bank_send = client.post(
                "/api/auth/otp/send",
                json={"bank_id": "pinnacle", "work_email": "ananya.deshmukh@meridianbank.example"},
            )
            with caplog.at_level(logging.INFO):
                real_send = client.post(
                    "/api/auth/otp/send",
                    json={"bank_id": "meridian", "work_email": "ananya.deshmukh@meridianbank.example"},
                )
            assert unknown_send.json() == wrong_bank_send.json() == real_send.json()
            assert "message_id" not in real_send.json()

            issued_otp = re.search(r"(\d{6})", sent_payloads[0]["textContent"]).group(1)  # type: ignore[union-attr]
            assert issued_otp not in caplog.text

            # Unknown employee verify -> triggers dummy Argon2
            unknown_verify = client.post(
                "/api/auth/otp/verify",
                json={
                    "bank_id": "meridian",
                    "work_email": "ghost@meridianbank.example",
                    "otp_code": "123456",
                },
            )
            assert unknown_verify.status_code == 400
            assert dummy_checks == 1

            # Cross-bank isolated verify -> triggers dummy Argon2
            wrong_bank_verify = client.post(
                "/api/auth/otp/verify",
                json={
                    "bank_id": "pinnacle",
                    "work_email": "ananya.deshmukh@meridianbank.example",
                    "otp_code": issued_otp,
                },
            )
            assert wrong_bank_verify.status_code == 400
            assert dummy_checks == 2

            # Expired OTP -> triggers dummy Argon2
            saved_exp = collection.docs[0]["email_otp"]["expires_at"]
            collection.docs[0]["email_otp"]["expires_at"] = datetime.now(timezone.utc) - timedelta(minutes=1)
            expired_verify = client.post(
                "/api/auth/otp/verify",
                json={
                    "bank_id": "meridian",
                    "work_email": "ananya.deshmukh@meridianbank.example",
                    "otp_code": issued_otp,
                },
            )
            assert expired_verify.status_code == 400
            assert dummy_checks == 3
            collection.docs[0]["email_otp"]["expires_at"] = saved_exp

            # Valid verification -> real Argon2 check, single-use
            ok_verify = client.post(
                "/api/auth/otp/verify",
                json={
                    "bank_id": "meridian",
                    "work_email": "ananya.deshmukh@meridianbank.example",
                    "otp_code": issued_otp,
                },
            )
            assert ok_verify.status_code == 200
            assert real_checks == 1

            # Replay / already-verified -> dummy Argon2, identical 400 payload
            replay_verify = client.post(
                "/api/auth/otp/verify",
                json={
                    "bank_id": "meridian",
                    "work_email": "ananya.deshmukh@meridianbank.example",
                    "otp_code": issued_otp,
                },
            )
            assert replay_verify.status_code == 400
            assert replay_verify.json() == unknown_verify.json() == expired_verify.json()
            assert dummy_checks == 4

            # Already-verified send matches generic 200 without calling Brevo
            verified_resend = client.post(
                "/api/auth/otp/send",
                json={"bank_id": "meridian", "work_email": "ananya.deshmukh@meridianbank.example"},
            )
            assert verified_resend.status_code == 200
            assert verified_resend.json() == real_send.json()
            assert len(sent_payloads) == 1
    finally:
        app.dependency_overrides.clear()
