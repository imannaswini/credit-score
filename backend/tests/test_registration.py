"""Offline tests for Task A1: EmployeeRepository, RegistrationService, and POST /api/auth/register."""

from __future__ import annotations

import asyncio
from typing import Any, Optional
from unittest.mock import MagicMock

from fastapi.testclient import TestClient
import pytest
from pymongo.errors import DuplicateKeyError

from app.api.auth import get_employee_repository
from app.core.database import DatabaseManager
from app.core.security import verify_password
from app.core.verification import VerificationCheckStatus, VerificationState
from app.main import app
import app.main as main_module
from app.models.employee import EMPLOYEES_COLLECTION
from app.repositories.employee_repository import (
    DuplicateEmployeeError,
    EmployeeRepository,
    RepositoryUnavailableError,
)


class InMemoryEmployeesCollection:
    """In-memory mock of PyMongo AsyncCollection enforcing bank-scoped unique indexes."""

    def __init__(self) -> None:
        self.docs: list[dict[str, Any]] = []
        self.created_index_names: list[str] = []
        self.create_indexes_calls = 0

    async def create_indexes(self, indexes: list[Any]) -> list[str]:
        self.create_indexes_calls += 1
        names = [idx.document["name"] for idx in indexes]
        self.created_index_names = names
        return names

    async def find_one(
        self,
        filter_query: dict[str, Any],
        projection: Optional[dict[str, int]] = None,
    ) -> Optional[dict[str, Any]]:
        for doc in self.docs:
            if all(doc.get(k) == v for k, v in filter_query.items()):
                if projection and projection.get("_id") == 1:
                    return {"_id": doc["_id"]}
                return dict(doc)
        return None

    async def insert_one(self, document: dict[str, Any]) -> Any:
        bank_id = document["bank_id"]
        emp_id = document["employee_id"]
        email = document["work_email"]

        for existing in self.docs:
            if existing["bank_id"] == bank_id and existing["employee_id"] == emp_id:
                raise DuplicateKeyError("E11000 duplicate key error index: uq_bank_employee_id")
            if existing["bank_id"] == bank_id and existing["work_email"] == email:
                raise DuplicateKeyError("E11000 duplicate key error index: uq_bank_work_email")

        stored = dict(document)
        stored["_id"] = f"mock-id-{len(self.docs) + 1}"
        self.docs.append(stored)
        return MagicMock(inserted_id=stored["_id"])


def _make_mock_db_manager(collection: InMemoryEmployeesCollection) -> DatabaseManager:
    fake_db = {EMPLOYEES_COLLECTION: collection}
    manager = MagicMock(spec=DatabaseManager)
    manager.is_initialized = True
    manager.get_database.return_value = fake_db
    return manager


def _valid_registration_payload(**overrides: Any) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "employee_id": " mcb-4821 ",
        "full_name": "Ananya Deshmukh",
        "bank_id": " Meridian ",
        "designation": "Senior Underwriter",
        "department": "Retail & MSME Underwriting",
        "branch_code": "MUM-014",
        "work_email": "Ananya.Deshmukh@MeridianBank.Example",
        "phone": "+91 98201 55410",
        "password": "AvenorBank@2026",
        "confirm_password": "AvenorBank@2026",
        "liveness_metadata": {
            "mode": "camera",
            "camera_frame_captured": True,
            "face_centered": True,
            "blink_verified": True,
            "head_movement_verified": True,
        },
    }
    payload.update(overrides)
    return payload


@pytest.fixture()
def offline_client(monkeypatch: pytest.MonkeyPatch):
    """Provide a FastAPI TestClient wired to an in-memory mocked EmployeeRepository."""
    collection = InMemoryEmployeesCollection()
    mock_manager = _make_mock_db_manager(collection)
    repo = EmployeeRepository(database_manager=mock_manager)

    async def _noop_connect(*_args: Any, **_kwargs: Any) -> bool:
        return True

    async def _noop_close() -> None:
        return None

    monkeypatch.setattr(main_module, "connect_to_mongo", _noop_connect)
    monkeypatch.setattr(main_module, "close_mongo_connection", _noop_close)
    app.dependency_overrides[get_employee_repository] = lambda: repo

    try:
        with TestClient(app) as client:
            yield client, collection, repo
    finally:
        app.dependency_overrides.clear()


def test_repository_initializes_compound_indexes_idempotently() -> None:
    """EmployeeRepository must safely initialize compound indexes once and handle uninitialized DB."""
    uninit_repo = EmployeeRepository(database_manager=DatabaseManager())
    assert asyncio.run(uninit_repo.initialize()) is False

    collection = InMemoryEmployeesCollection()
    repo = EmployeeRepository(database_manager=_make_mock_db_manager(collection))
    assert asyncio.run(repo.initialize()) is True
    assert asyncio.run(repo.initialize()) is True
    assert collection.create_indexes_calls == 1
    assert collection.created_index_names == [
        "uq_bank_employee_id",
        "uq_bank_work_email",
        "idx_bank_verification_status",
    ]


def test_register_employee_success_normalizes_hashes_and_sets_pending(offline_client) -> None:
    """POST /api/auth/register normalizes identifiers, hashes password with Argon2, and returns safe data."""
    client, collection, repo = offline_client

    resp = client.post("/api/auth/register", json=_valid_registration_payload())
    assert resp.status_code == 201
    body = resp.json()

    assert (
        body["message"]
        == "Employee registration recorded. Verify your institutional work email via OTP to activate sign-in."
    )
    emp = body["employee"]
    assert emp["employee_id"] == "MCB-4821"
    assert emp["bank_id"] == "meridian"
    assert emp["work_email"] == "ananya.deshmukh@meridianbank.example"
    assert emp["account_status"] == "pending_email_verification"
    assert emp["verification_status"] == VerificationState.PENDING_REVIEW.value
    assert emp["email_verification_status"] == VerificationCheckStatus.PENDING.value
    assert emp["identity_verification_status"] == VerificationCheckStatus.PENDING.value
    assert emp["liveness_verification_status"] == VerificationCheckStatus.PENDING.value
    assert emp["face_match_verification_status"] == VerificationCheckStatus.PENDING.value
    assert emp["work_id_verification_status"] == VerificationCheckStatus.PENDING.value

    # Sensitive/internal fields must never be exposed in the public response
    assert "password" not in emp
    assert "password_hash" not in emp
    assert "backend_liveness_attestation" not in emp
    assert "liveness_metadata" not in emp

    # Verify persisted MongoDB record
    assert repo.indexes_initialized is True
    assert len(collection.docs) == 1
    stored = collection.docs[0]
    assert stored["password_hash"].startswith("$argon2")
    assert stored["password_hash"] != "AvenorBank@2026"
    assert verify_password("AvenorBank@2026", stored["password_hash"]) is True
    assert stored["backend_liveness_attestation"] is None
    assert stored["verification_status"] == "pending_review"
    assert stored["liveness_verification_status"] == "pending"


def test_register_validates_fields_and_password_confirmation(offline_client) -> None:
    """Invalid input fields, bank IDs, and mismatched passwords return 422 without DB writes."""
    client, collection, _repo = offline_client

    bad_payloads = [
        _valid_registration_payload(confirm_password="DifferentPassword@1"),
        _valid_registration_payload(password="short", confirm_password="short"),
        _valid_registration_payload(password="        ", confirm_password="        "),
        _valid_registration_payload(bank_id="null"),
        _valid_registration_payload(bank_id="bad$bank"),
        _valid_registration_payload(work_email="not-an-email"),
        _valid_registration_payload(phone="12345"),
        _valid_registration_payload(employee_id=" "),
    ]

    for bad_payload in bad_payloads:
        resp = client.post("/api/auth/register", json=bad_payload)
        assert resp.status_code == 422

    assert len(collection.docs) == 0


@pytest.mark.parametrize(
    "privileged_override",
    [
        {"verification_status": "verified"},
        {"email_verification_status": "verified"},
        {"identity_verification_status": "verified"},
        {"liveness_verification_status": "verified"},
        {"face_match_verification_status": "verified"},
        {"work_id_verification_status": "verified"},
        {"approved": True},
        {"kyc_verified": True},
        {
            "backend_liveness_attestation": {
                "authority": "backend_provider",
                "provider_name": "spoofed",
                "liveness_passed": True,
                "liveness_reference_id": "FAKE-1",
                "liveness_verified_at": "2026-12-13T12:00:00Z",
            }
        },
    ],
)
def test_register_rejects_client_supplied_verification_or_attestation_fields(
    offline_client,
    privileged_override: dict[str, Any],
) -> None:
    """Client-supplied verification statuses, attestations, or approval flags must be rejected (422)."""
    client, collection, _repo = offline_client
    payload = _valid_registration_payload(**privileged_override)
    resp = client.post("/api/auth/register", json=payload)
    assert resp.status_code == 422
    assert len(collection.docs) == 0


def test_register_enforces_bank_scoped_uniqueness_and_allows_cross_bank_reuse(
    offline_client,
) -> None:
    """Duplicate employee_id or email is rejected within the same bank, but permitted in another bank."""
    client, collection, _repo = offline_client

    first = client.post("/api/auth/register", json=_valid_registration_payload())
    assert first.status_code == 201

    # Same employee_id (different case) in same bank -> 409
    dup_id = client.post(
        "/api/auth/register",
        json=_valid_registration_payload(
            employee_id="MCB-4821",
            work_email="other.officer@meridianbank.example",
        ),
    )
    assert dup_id.status_code == 409
    assert "employee_id" in dup_id.json()["detail"]

    # Same work_email (different case) in same bank -> 409
    dup_email = client.post(
        "/api/auth/register",
        json=_valid_registration_payload(
            employee_id="MCB-9999",
            work_email="ANANYA.DESHMUKH@MERIDIANBANK.EXAMPLE",
        ),
    )
    assert dup_email.status_code == 409
    assert "work_email" in dup_email.json()["detail"]

    # Same employee_id in a different bank -> 201 (bank-level isolation preserved)
    other_bank = client.post(
        "/api/auth/register",
        json=_valid_registration_payload(
            bank_id="pinnacle",
            employee_id="MCB-4821",
            work_email="ananya.deshmukh@pinnaclenational.example",
        ),
    )
    assert other_bank.status_code == 201
    assert other_bank.json()["employee"]["bank_id"] == "pinnacle"
    assert len(collection.docs) == 2


def test_repository_handles_race_duplicate_key_error_and_unavailable_db(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Repository maps MongoDB DuplicateKeyError to DuplicateEmployeeError and handles uninit DB (503)."""
    # Uninitialized DB via endpoint returns 503 cleanly
    uninit_repo = EmployeeRepository(database_manager=DatabaseManager())

    async def _noop_connect(*_args: Any, **_kwargs: Any) -> bool:
        return False

    async def _noop_close() -> None:
        return None

    monkeypatch.setattr(main_module, "connect_to_mongo", _noop_connect)
    monkeypatch.setattr(main_module, "close_mongo_connection", _noop_close)
    app.dependency_overrides[get_employee_repository] = lambda: uninit_repo
    try:
        with TestClient(app) as client:
            resp = client.post("/api/auth/register", json=_valid_registration_payload())
            assert resp.status_code == 503
    finally:
        app.dependency_overrides.clear()

    # Simulated race-condition DuplicateKeyError on insert_one
    collection = InMemoryEmployeesCollection()

    async def _race_find_one(*_args: Any, **_kwargs: Any) -> None:
        return None

    async def _race_insert_one(*_args: Any, **_kwargs: Any) -> None:
        raise DuplicateKeyError("E11000 duplicate key error collection: uq_bank_employee_id")

    collection.find_one = _race_find_one  # type: ignore[method-assign]
    collection.insert_one = _race_insert_one  # type: ignore[method-assign]
    race_repo = EmployeeRepository(database_manager=_make_mock_db_manager(collection))

    from app.core.security import hash_password
    from app.models.employee import EmployeeDocument

    doc = EmployeeDocument(
        employee_id="MCB-4821",
        full_name="Ananya Deshmukh",
        bank_id="meridian",
        designation="Senior Underwriter",
        branch_code="MUM-014",
        work_email="ananya.deshmukh@meridianbank.example",
        phone="+91 98201 55410",
        password_hash=hash_password("AvenorBank@2026"),
    )
    with pytest.raises(DuplicateEmployeeError) as exc_info:
        asyncio.run(race_repo.create_employee(doc))
    assert exc_info.value.conflict_field == "employee_id"
