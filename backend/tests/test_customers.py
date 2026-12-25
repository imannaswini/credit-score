"""Offline tests for bank-scoped Customer Management, archit_loan demo import, and persistence."""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
import math
import re
import secrets
from typing import Any, Optional
from unittest.mock import MagicMock

from fastapi.testclient import TestClient
from pydantic import ValidationError
import pytest
from pymongo.errors import DuplicateKeyError

from app.api.auth import get_auth_settings, get_employee_repository
from app.api.customers import get_customer_repository
from app.core.config import Settings
from app.core.database import DatabaseManager
from app.core.security import create_access_token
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
from app.models.customer import (
    CUSTOMERS_COLLECTION,
    CustomerCreditHistory,
    CustomerDocument,
    CustomerFinancials,
    DatasetFinancialAttributes,
    SyntheticCustomerProfile,
)
from app.schemas.customer import CustomerPublic
from app.models.employee import EMPLOYEES_COLLECTION, EmployeeDocument
from app.repositories.customer_repository import CustomerRepository
from app.repositories.employee_repository import EmployeeRepository
from tests.test_auth_sessions import InMemoryAuthEmployeesCollection


def _get_nested_value(doc: dict[str, Any], dotted_key: str) -> Any:
    current: Any = doc
    for part in dotted_key.split("."):
        if isinstance(current, dict):
            current = current.get(part)
        else:
            return None
    return current


def _matches_mongo_filter(doc: dict[str, Any], query: dict[str, Any]) -> bool:
    for key, expected in query.items():
        if key == "$or":
            if not any(_matches_mongo_filter(doc, clause) for clause in expected):
                return False
        else:
            actual = _get_nested_value(doc, key)
            if isinstance(expected, dict) and "$regex" in expected:
                if not isinstance(actual, str):
                    return False
                flags = re.IGNORECASE if "i" in expected.get("$options", "") else 0
                if not re.search(expected["$regex"], actual, flags):
                    return False
            elif actual != expected:
                return False
    return True


class InMemoryCursor:
    """Async cursor mock supporting .sort().skip().limit().to_list()."""

    def __init__(self, docs: list[dict[str, Any]]) -> None:
        self._docs = docs

    def sort(self, key_or_list: Any, direction: Optional[int] = None) -> "InMemoryCursor":
        if isinstance(key_or_list, str):
            specs = [(key_or_list, direction or 1)]
        else:
            specs = list(key_or_list)
        docs = list(self._docs)
        for key, dir_val in reversed(specs):
            reverse = dir_val < 0
            docs.sort(key=lambda d: d.get(key) or "", reverse=reverse)
        self._docs = docs
        return self

    def skip(self, count: int) -> "InMemoryCursor":
        self._docs = self._docs[count:]
        return self

    def limit(self, count: int) -> "InMemoryCursor":
        self._docs = self._docs[:count]
        return self

    async def to_list(self, length: Optional[int] = None) -> list[dict[str, Any]]:
        if length is None:
            return [dict(d) for d in self._docs]
        return [dict(d) for d in self._docs[:length]]


class InMemoryCustomersCollection:
    """In-memory PyMongo collection mock supporting upserts, filtering, pagination, and bank indexes."""

    def __init__(self) -> None:
        self.docs: list[dict[str, Any]] = []
        self.created_index_names: list[str] = []
        self._lock = asyncio.Lock()

    async def create_indexes(self, indexes: list[Any]) -> list[str]:
        self.created_index_names = [idx.document["name"] for idx in indexes]
        return self.created_index_names

    async def count_documents(self, query: dict[str, Any]) -> int:
        async with self._lock:
            return sum(1 for doc in self.docs if _matches_mongo_filter(doc, query))

    def find(self, query: dict[str, Any]) -> InMemoryCursor:
        matched = [dict(doc) for doc in self.docs if _matches_mongo_filter(doc, query)]
        return InMemoryCursor(matched)

    async def find_one(self, query: dict[str, Any]) -> Optional[dict[str, Any]]:
        async with self._lock:
            for doc in self.docs:
                if _matches_mongo_filter(doc, query):
                    return dict(doc)
        return None

    async def insert_one(self, document: dict[str, Any]) -> Any:
        async with self._lock:
            for existing in self.docs:
                if (
                    existing["bank_id"] == document["bank_id"]
                    and existing["customer_id"] == document["customer_id"]
                ):
                    raise DuplicateKeyError("E11000 duplicate key error uq_bank_customer_id")
            stored = dict(document)
            stored["_id"] = f"cust-oid-{len(self.docs) + 1}"
            self.docs.append(stored)
            return MagicMock(inserted_id=stored["_id"])

    async def update_one(
        self,
        filter_query: dict[str, Any],
        update_doc: dict[str, Any],
        upsert: bool = False,
    ) -> Any:
        async with self._lock:
            for doc in self.docs:
                if all(doc.get(k) == v for k, v in filter_query.items()):
                    return MagicMock(matched_count=1, modified_count=0, upserted_id=None)

            if upsert and "$setOnInsert" in update_doc:
                stored = dict(update_doc["$setOnInsert"])
                stored["_id"] = f"cust-oid-{len(self.docs) + 1}"
                self.docs.append(stored)
                return MagicMock(matched_count=0, modified_count=0, upserted_id=stored["_id"])
            return MagicMock(matched_count=0, modified_count=0, upserted_id=None)


def _make_mock_db_manager(
    emp_collection: InMemoryAuthEmployeesCollection,
    cust_collection: InMemoryCustomersCollection,
) -> DatabaseManager:
    fake_db = {
        EMPLOYEES_COLLECTION: emp_collection,
        CUSTOMERS_COLLECTION: cust_collection,
    }
    manager = MagicMock(spec=DatabaseManager)
    manager.is_initialized = True
    manager.get_database.return_value = fake_db
    return manager


def _make_settings() -> Settings:
    return Settings(
        _env_file=None,
        JWT_SECRET_KEY=secrets.token_urlsafe(48),
        JWT_ACCESS_TOKEN_EXPIRE_MINUTES=30,
        JWT_REFRESH_TOKEN_EXPIRE_MINUTES=120,
    )


def _register_verified_employee(
    client: TestClient,
    emp_collection: InMemoryAuthEmployeesCollection,
    *,
    bank_id: str,
    employee_id: str,
    email: str,
    password: str = "AvenorBank@2026",
) -> dict[str, str]:
    reg = client.post(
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
    assert reg.status_code == 201
    now = datetime.now(timezone.utc)
    for doc in emp_collection.docs:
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

    login = client.post(
        "/api/auth/login",
        json={
            "bank_id": bank_id,
            "identifier": employee_id,
            "password": password,
        },
    )
    assert login.status_code == 200
    return login.json()


def _setup_app(
    monkeypatch: pytest.MonkeyPatch,
    emp_collection: InMemoryAuthEmployeesCollection,
    cust_collection: InMemoryCustomersCollection,
    settings: Settings,
) -> tuple[EmployeeRepository, CustomerRepository]:
    db_mgr = _make_mock_db_manager(emp_collection, cust_collection)
    emp_repo = EmployeeRepository(database_manager=db_mgr)
    cust_repo = CustomerRepository(database_manager=db_mgr)

    async def fake_connect(settings: Any = None) -> bool:
        return True

    async def fake_close() -> None:
        return None

    monkeypatch.setattr(main_module, "connect_to_mongo", fake_connect)
    monkeypatch.setattr(main_module, "close_mongo_connection", fake_close)
    app.dependency_overrides[get_employee_repository] = lambda: emp_repo
    app.dependency_overrides[get_customer_repository] = lambda: cust_repo
    app.dependency_overrides[get_auth_settings] = lambda: settings
    return emp_repo, cust_repo


def test_list_customers_returns_empty_without_legacy_archit_loan_seeding(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """GET /api/customers must return empty list and never auto-import archit_loan.csv records."""
    emp_col = InMemoryAuthEmployeesCollection()
    cust_col = InMemoryCustomersCollection()
    settings = _make_settings()
    _setup_app(monkeypatch, emp_col, cust_col, settings)

    try:
        with TestClient(app) as client:
            tokens = _register_verified_employee(
                client,
                emp_col,
                bank_id="meridian",
                employee_id="MCB-4821",
                email="ananya@meridianbank.example",
            )
            headers = {"Authorization": f"Bearer {tokens['access_token']}"}

            first = client.get("/api/customers", headers=headers)
            assert first.status_code == 200
            body1 = first.json()
            assert body1["bank_id"] == "meridian"
            assert body1["demo_records_imported"] == 0
            assert body1["total"] == 0
            assert body1["customers"] == []
            assert len(cust_col.docs) == 0

            # Logout and re-login still must not trigger any legacy demo seeding
            assert client.post("/api/auth/logout", headers=headers).status_code == 200
            relogin = client.post(
                "/api/auth/login",
                json={
                    "bank_id": "meridian",
                    "identifier": "MCB-4821",
                    "password": "AvenorBank@2026",
                },
            ).json()
            second = client.get(
                "/api/customers",
                headers={"Authorization": f"Bearer {relogin['access_token']}"},
            )
            assert second.status_code == 200
            assert second.json()["demo_records_imported"] == 0
            assert second.json()["total"] == 0
            assert len(cust_col.docs) == 0
    finally:
        app.dependency_overrides.clear()


def test_existing_harbor_legacy_demo_records_remain_compatible_and_isolated(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Pre-existing Harbor archit_loan.csv demo rows deserialize cleanly and obey bank isolation."""
    emp_col = InMemoryAuthEmployeesCollection()
    cust_col = InMemoryCustomersCollection()
    now = datetime.now(timezone.utc)
    legacy_harbor_doc = CustomerDocument(
        customer_id="DEMO-LA-0001",
        bank_id="harbor",
        full_name="Dataset Demo Applicant #1",
        segment="Retail Salaried",
        source_type="dataset_demo",
        source_dataset="archit_loan.csv",
        source_record_id="1",
        kyc_status="Pending Update",
        registered_by_employee_id="SYSTEM_DATASET_IMPORT",
        registered_at="Dataset Import (archit_loan.csv)",
        financials=CustomerFinancials(
            annual_income_inr=9600000.0,
            monthly_income_inr=800000.0,
            declared_assets_inr=12000000.0,
            liquid_savings_inr=2000000.0,
        ),
        dataset_attributes=DatasetFinancialAttributes(
            education="Graduate",
            self_employed="No",
            no_of_dependents=2,
            residential_assets_value_inr=5000000.0,
            commercial_assets_value_inr=2000000.0,
            luxury_assets_value_inr=3000000.0,
            bank_asset_value_inr=2000000.0,
        ),
        credit_history=CustomerCreditHistory(
            bureau_score=778,
            score_band="Prime (750+)",
        ),
        created_at=now,
        updated_at=now,
    ).to_mongo_document()
    cust_col.docs.append({**legacy_harbor_doc, "_id": "harbor-legacy-1"})

    settings = _make_settings()
    _setup_app(monkeypatch, emp_col, cust_col, settings)

    try:
        with TestClient(app) as client:
            harbor_tokens = _register_verified_employee(
                client,
                emp_col,
                bank_id="harbor",
                employee_id="HTC-101",
                email="officer@harbortrust.example",
            )
            meridian_tokens = _register_verified_employee(
                client,
                emp_col,
                bank_id="meridian",
                employee_id="MCB-4821",
                email="ananya@meridianbank.example",
            )

            harbor_headers = {"Authorization": f"Bearer {harbor_tokens['access_token']}"}
            meridian_headers = {"Authorization": f"Bearer {meridian_tokens['access_token']}"}

            # Unauthenticated access remains rejected
            assert client.get("/api/customers").status_code == 401

            # Harbor retrieves its existing legacy demo record cleanly without extra seeding
            harbor_list = client.get("/api/customers", headers=harbor_headers)
            assert harbor_list.status_code == 200
            assert harbor_list.json()["demo_records_imported"] == 0
            assert harbor_list.json()["total"] == 1
            demo_row = harbor_list.json()["customers"][0]
            assert demo_row["customer_id"] == "DEMO-LA-0001"
            assert demo_row["synthetic_profile"] is None
            assert demo_row["dataset_attributes"]["education"] == "Graduate"

            detail = client.get("/api/customers/DEMO-LA-0001", headers=harbor_headers)
            assert detail.status_code == 200
            assert detail.json()["customer_id"] == "DEMO-LA-0001"

            # Meridian sees empty list (no auto-seed) and cannot fetch Harbor's customer
            meridian_list = client.get("/api/customers", headers=meridian_headers)
            assert meridian_list.status_code == 200
            assert meridian_list.json()["total"] == 0
            assert meridian_list.json()["demo_records_imported"] == 0
            assert client.get("/api/customers/DEMO-LA-0001", headers=meridian_headers).status_code == 404
    finally:
        app.dependency_overrides.clear()


def test_customer_creation_retrieval_masking_and_restart_persistence(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Creating a customer masks sensitive IDs, rejects invalid/extra inputs, and persists across app restarts."""
    emp_col = InMemoryAuthEmployeesCollection()
    cust_col = InMemoryCustomersCollection()
    settings = _make_settings()
    _setup_app(monkeypatch, emp_col, cust_col, settings)

    valid_payload = {
        "full_name": "Priya Venkatesh",
        "segment": "Retail Salaried",
        "age": 33,
        "pan_number": "DMKPV4829N",
        "aadhaar_last4": "8820",
        "account_number": "00291040008142",
        "city": "Bengaluru",
        "phone": "+91 98450 22319",
        "email": "priya.venkatesh@example.in",
        "employer_or_entity": "Infosys Finacle Systems",
        "employment_years": 6.5,
        "relationship_years": 4.0,
        "monthly_income_inr": 175000.0,
        "existing_monthly_debt_inr": 24000.0,
        "declared_assets_inr": 5800000.0,
        "liquid_savings_inr": 940000.0,
        "bureau_score": 768,
    }

    created_id = ""
    access_token = ""
    try:
        with TestClient(app) as client:
            tokens = _register_verified_employee(
                client,
                emp_col,
                bank_id="meridian",
                employee_id="MCB-4821",
                email="ananya@meridianbank.example",
            )
            access_token = tokens["access_token"]
            headers = {"Authorization": f"Bearer {access_token}"}

            # Reject client-supplied bank_id
            bad_bank = dict(valid_payload)
            bad_bank["bank_id"] = "pinnacle"
            assert client.post("/api/customers", headers=headers, json=bad_bank).status_code == 422

            # Reject invalid PAN & out-of-range bureau score
            bad_pan = dict(valid_payload)
            bad_pan["pan_number"] = "BADPAN"
            assert client.post("/api/customers", headers=headers, json=bad_pan).status_code == 422

            bad_score = dict(valid_payload)
            bad_score["bureau_score"] = 950
            assert client.post("/api/customers", headers=headers, json=bad_score).status_code == 422

            # Create customer
            created = client.post("/api/customers", headers=headers, json=valid_payload)
            assert created.status_code == 201
            cust = created.json()["customer"]
            created_id = cust["customer_id"]
            assert cust["bank_id"] == "meridian"
            assert cust["registered_by_employee_id"] == "MCB-4821"
            assert cust["pan_masked"] == "DMKPV****N"
            assert cust["account_number_masked"] == "XXXXXX8142"
            assert "DMKPV4829N" not in created.text
            assert "00291040008142" not in created.text
    finally:
        app.dependency_overrides.clear()

    # Simulate application restart with fresh repositories pointing to same persisted collections
    _setup_app(monkeypatch, emp_col, cust_col, settings)
    try:
        with TestClient(app) as restarted_client:
            headers = {"Authorization": f"Bearer {access_token}"}
            listed = restarted_client.get("/api/customers", headers=headers)
            assert listed.status_code == 200
            ids = [item["customer_id"] for item in listed.json()["customers"]]
            assert created_id in ids

            fetched = restarted_client.get(f"/api/customers/{created_id}", headers=headers)
            assert fetched.status_code == 200
            assert fetched.json()["full_name"] == "Priya Venkatesh"
    finally:
        app.dependency_overrides.clear()


def test_cross_bank_customer_isolation_and_auth_enforcement(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Bank A cannot access Bank B customers, and unauthenticated/unverified callers are rejected."""
    emp_col = InMemoryAuthEmployeesCollection()
    cust_col = InMemoryCustomersCollection()
    settings = _make_settings()
    _setup_app(monkeypatch, emp_col, cust_col, settings)

    try:
        with TestClient(app) as client:
            # Unauthenticated denied
            assert client.get("/api/customers").status_code == 401

            # Unverified forged/pending token denied with 403
            pending_reg = client.post(
                "/api/auth/register",
                json={
                    "employee_id": "PNB-900",
                    "full_name": "Pending Officer",
                    "bank_id": "pinnacle",
                    "designation": "Credit Analyst",
                    "branch_code": "DEL-01",
                    "work_email": "pending@pinnaclenational.example",
                    "phone": "+91 98111 22334",
                    "password": "AvenorBank@2026",
                    "confirm_password": "AvenorBank@2026",
                },
            )
            assert pending_reg.status_code == 201
            unverified_tok = create_access_token(
                subject="PNB-900",
                bank_id="pinnacle",
                extra_claims={"sid": "pending-sid"},
                settings=settings,
            )
            assert (
                client.get(
                    "/api/customers",
                    headers={"Authorization": f"Bearer {unverified_tok}"},
                ).status_code
                == 403
            )

            meridian_tokens = _register_verified_employee(
                client,
                emp_col,
                bank_id="meridian",
                employee_id="MCB-4821",
                email="ananya@meridianbank.example",
            )
            pinnacle_tokens = _register_verified_employee(
                client,
                emp_col,
                bank_id="pinnacle",
                employee_id="PNB-101",
                email="rohit@pinnaclenational.example",
            )

            meridian_headers = {"Authorization": f"Bearer {meridian_tokens['access_token']}"}
            pinnacle_headers = {"Authorization": f"Bearer {pinnacle_tokens['access_token']}"}

            # Pinnacle registers a private customer
            pinnacle_create = client.post(
                "/api/customers",
                headers=pinnacle_headers,
                json={
                    "full_name": "Pinnacle Exclusive Borrower",
                    "segment": "MSME / Corporate",
                    "age": 41,
                    "pan_number": "ABCDE1234F",
                    "aadhaar_last4": "4321",
                    "account_number": "998877665544",
                    "city": "New Delhi",
                    "phone": "+91 98100 11223",
                    "email": "msme@pinnacle-borrower.example",
                    "employer_or_entity": "Pinnacle Industries",
                    "employment_years": 9,
                    "relationship_years": 5,
                    "monthly_income_inr": 350000,
                    "existing_monthly_debt_inr": 50000,
                    "declared_assets_inr": 15000000,
                    "liquid_savings_inr": 2500000,
                    "bureau_score": 780,
                },
            )
            assert pinnacle_create.status_code == 201
            pinnacle_cust_id = pinnacle_create.json()["customer"]["customer_id"]

            # Meridian list must NOT include Pinnacle's private customer
            meridian_list = client.get("/api/customers", headers=meridian_headers)
            assert meridian_list.status_code == 200
            meridian_ids = {c["customer_id"] for c in meridian_list.json()["customers"]}
            assert pinnacle_cust_id not in meridian_ids

            # Meridian direct lookup of Pinnacle's customer_id must return 404
            cross_bank_get = client.get(
                f"/api/customers/{pinnacle_cust_id}",
                headers=meridian_headers,
            )
            assert cross_bank_get.status_code == 404
    finally:
        app.dependency_overrides.clear()


def test_email_verified_active_employee_without_kyc_approval_accesses_customers(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Employees with verified email & active account_status access /api/customers even with KYC pending."""
    emp_col = InMemoryAuthEmployeesCollection()
    cust_col = InMemoryCustomersCollection()
    settings = _make_settings()
    _setup_app(monkeypatch, emp_col, cust_col, settings)

    try:
        with TestClient(app) as client:
            reg = client.post(
                "/api/auth/register",
                json={
                    "employee_id": "HTC-330",
                    "full_name": "Arjun Menon",
                    "bank_id": "harbor",
                    "designation": "Credit Risk Analyst",
                    "branch_code": "CHE-09",
                    "work_email": "arjun@harbortrust.example",
                    "phone": "+91 98400 77889",
                    "password": "AvenorBank@2026",
                    "confirm_password": "AvenorBank@2026",
                },
            )
            assert reg.status_code == 201
            # Activate via email verification only; verification_status stays pending_review
            emp_col.docs[0]["email_verification_status"] = VerificationCheckStatus.VERIFIED.value
            emp_col.docs[0]["account_status"] = AccountStatus.ACTIVE.value

            login = client.post(
                "/api/auth/login",
                json={
                    "bank_id": "harbor",
                    "identifier": "arjun@harbortrust.example",
                    "password": "AvenorBank@2026",
                },
            )
            assert login.status_code == 200
            token = login.json()["access_token"]
            headers = {"Authorization": f"Bearer {token}"}

            listed = client.get("/api/customers", headers=headers)
            assert listed.status_code == 200

            created = client.post(
                "/api/customers",
                headers=headers,
                json={
                    "full_name": "Harbor Demo Applicant",
                    "segment": "Retail Salaried",
                    "age": 34,
                    "pan_number": "ABCDE1234F",
                    "aadhaar_last4": "8899",
                    "account_number": "112233445566",
                    "city": "Chennai",
                    "phone": "+91 98400 55667",
                    "email": "applicant@example.org",
                    "employer_or_entity": "Southern Tech",
                    "employment_years": 6,
                    "relationship_years": 3,
                    "monthly_income_inr": 180000,
                    "existing_monthly_debt_inr": 25000,
                    "declared_assets_inr": 4500000,
                    "liquid_savings_inr": 900000,
                    "bureau_score": 745,
                },
            )
            assert created.status_code == 201
    finally:
        app.dependency_overrides.clear()


def _sample_synthetic_profile(**overrides: Any) -> dict[str, Any]:
    data: dict[str, Any] = {
        "date_of_birth": "1991-06-18",
        "gender": "Female",
        "state": " Maharashtra ",
        "pincode": "400021",
        "employment_type": " Salaried ",
        "occupation": "Senior Financial Analyst",
        "additional_income_inr": 12500.0,
        "outstanding_debt_inr": 450000.0,
        "repayment_history": "Excellent (0 DPD)",
        "monthly_expenses_inr": 48000.0,
        "total_liabilities_inr": 510000.0,
        "loan_type": "Home Loan",
        "requested_loan_amount_inr": 4200000.0,
        "loan_tenure_months": 240,
        "loan_purpose": "Residential Apartment Purchase",
        "foir": 0.3482,
        "debt_to_income_ratio": 0.3125,
        "internal_risk_segment": "Low Risk",
        "is_demo": True,
        "data_source": "synthetic_demo",
    }
    data.update(overrides)
    return data


def _sample_synthetic_customer_doc(
    *,
    customer_id: str = "MCB-CUST-00001",
    bank_id: str = "meridian",
    **profile_overrides: Any,
) -> CustomerDocument:
    now = datetime.now(timezone.utc)
    return CustomerDocument(
        customer_id=customer_id,
        bank_id=bank_id,
        full_name="Madhuri Sethi",
        segment="Retail Salaried",
        source_type="dataset_demo",
        source_dataset="meridian_customers.csv",
        source_record_id=customer_id,
        age=35,
        city="Mumbai",
        phone="+91-9000000001",
        email="madhuri.sethi.mcb00001@demo-avenor.example",
        employer_or_entity="Sahyadri InfoSystems Pvt Ltd",
        employment_years=8.5,
        kyc_status="Pending Update",
        registered_by_employee_id="SYSTEM_SEED_IMPORT",
        registered_at="Synthetic Seed Import",
        financials=CustomerFinancials(
            annual_income_inr=1440000.0,
            monthly_income_inr=120000.0,
            existing_monthly_debt_inr=9900.0,
            declared_assets_inr=3650000.0,
            liquid_savings_inr=450000.0,
        ),
        synthetic_profile=SyntheticCustomerProfile(**_sample_synthetic_profile(**profile_overrides)),
        credit_history=CustomerCreditHistory(
            bureau_score=782,
            score_band="Prime (750+)",
            active_accounts=1,
            credit_utilization_percent=18.5,
        ),
        created_at=now,
        updated_at=now,
    )


def test_synthetic_customer_profile_validation_and_demo_boundaries() -> None:
    """SyntheticCustomerProfile validates types/ranges and blocks verified real-customer conflation."""
    profile = SyntheticCustomerProfile(**_sample_synthetic_profile())
    assert profile.state == "Maharashtra"
    assert profile.employment_type == "salaried"
    assert profile.is_demo is True
    assert profile.data_source == "synthetic_demo"

    invalid_cases = [
        {"date_of_birth": "18-06-1991"},
        {"date_of_birth": "1991-02-30"},
        {"pincode": "40002"},
        {"pincode": "40002A"},
        {"employment_type": "contractor"},
        {"additional_income_inr": -1.0},
        {"outstanding_debt_inr": -100.0},
        {"monthly_expenses_inr": True},
        {"total_liabilities_inr": 200000.0, "outstanding_debt_inr": 450000.0},
        {"requested_loan_amount_inr": 0.0},
        {"loan_tenure_months": 0},
        {"foir": math.nan},
        {"debt_to_income_ratio": math.inf},
        {"internal_risk_segment": "Approved"},
        {"is_demo": False},
        {"unexpected_field": "forbidden"},
    ]
    for bad in invalid_cases:
        with pytest.raises(ValidationError):
            SyntheticCustomerProfile(**_sample_synthetic_profile(**bad))

    # Synthetic profile cannot be stored as an employee-registered or KYC-Verified customer
    valid_doc = _sample_synthetic_customer_doc()
    raw = valid_doc.to_mongo_document()
    with pytest.raises(ValidationError):
        CustomerDocument.model_validate({**raw, "source_type": "employee_registered"})
    with pytest.raises(ValidationError):
        CustomerDocument.model_validate({**raw, "kyc_status": "Verified"})


def test_synthetic_profile_mongo_and_api_serialization_and_legacy_compatibility(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Synthetic profiles round-trip via MongoDB/API while preserving compatibility without synthetic_profile."""
    doc = _sample_synthetic_customer_doc()
    mongo_payload = doc.to_mongo_document()
    assert mongo_payload["synthetic_profile"]["foir"] == 0.3482
    assert mongo_payload["synthetic_profile"]["is_demo"] is True

    reloaded_doc = CustomerDocument.model_validate(mongo_payload)
    assert reloaded_doc.synthetic_profile is not None
    assert reloaded_doc.synthetic_profile.loan_purpose == "Residential Apartment Purchase"

    # Legacy document omitting synthetic_profile altogether remains 100% valid
    legacy_payload = doc.to_mongo_document()
    legacy_payload.pop("synthetic_profile", None)
    legacy_payload["source_type"] = "employee_registered"
    legacy_payload["kyc_status"] = "Verified"
    legacy_doc = CustomerDocument.model_validate(legacy_payload)
    assert legacy_doc.synthetic_profile is None
    legacy_public = CustomerPublic.model_validate(legacy_doc.model_dump())
    assert legacy_public.synthetic_profile is None

    # API serialization via GET /api/customers and GET /api/customers/{customer_id}
    emp_col = InMemoryAuthEmployeesCollection()
    cust_col = InMemoryCustomersCollection()
    cust_col.docs.append({**mongo_payload, "_id": "cust-synth-1"})
    settings = _make_settings()
    _setup_app(monkeypatch, emp_col, cust_col, settings)

    try:
        with TestClient(app) as client:
            tokens = _register_verified_employee(
                client,
                emp_col,
                bank_id="meridian",
                employee_id="MCB-4821",
                email="ananya@meridianbank.example",
            )
            headers = {"Authorization": f"Bearer {tokens['access_token']}"}

            listed = client.get("/api/customers", headers=headers)
            assert listed.status_code == 200
            body = listed.json()
            assert body["total"] == 1
            api_item = body["customers"][0]
            assert api_item["customer_id"] == "MCB-CUST-00001"
            assert api_item["kyc_status"] == "Pending Update"
            assert api_item["synthetic_profile"]["state"] == "Maharashtra"
            assert api_item["synthetic_profile"]["requested_loan_amount_inr"] == 4200000.0
            assert api_item["synthetic_profile"]["internal_risk_segment"] == "Low Risk"
            assert api_item["synthetic_profile"]["is_demo"] is True

            fetched = client.get("/api/customers/MCB-CUST-00001", headers=headers)
            assert fetched.status_code == 200
            assert fetched.json()["synthetic_profile"]["data_source"] == "synthetic_demo"

            # Employee registration endpoint must still reject client-supplied synthetic_profile (extra='forbid')
            forged = client.post(
                "/api/customers",
                headers=headers,
                json={
                    "full_name": "Real Applicant",
                    "segment": "Retail Salaried",
                    "age": 31,
                    "pan_number": "ABCDE1234F",
                    "aadhaar_last4": "1234",
                    "account_number": "998877665544",
                    "city": "Mumbai",
                    "phone": "+91 98200 11223",
                    "email": "real.applicant@example.in",
                    "employer_or_entity": "Deccan FinServe",
                    "employment_years": 4,
                    "relationship_years": 2,
                    "monthly_income_inr": 150000,
                    "existing_monthly_debt_inr": 15000,
                    "declared_assets_inr": 3500000,
                    "liquid_savings_inr": 600000,
                    "bureau_score": 760,
                    "synthetic_profile": _sample_synthetic_profile(),
                },
            )
            assert forged.status_code == 422

            # Normal customer registration still works and returns synthetic_profile=None
            created = client.post(
                "/api/customers",
                headers=headers,
                json={
                    "full_name": "Real Applicant",
                    "segment": "Retail Salaried",
                    "age": 31,
                    "pan_number": "ABCDE1234F",
                    "aadhaar_last4": "1234",
                    "account_number": "998877665544",
                    "city": "Mumbai",
                    "phone": "+91 98200 11223",
                    "email": "real.applicant@example.in",
                    "employer_or_entity": "Deccan FinServe",
                    "employment_years": 4,
                    "relationship_years": 2,
                    "monthly_income_inr": 150000,
                    "existing_monthly_debt_inr": 15000,
                    "declared_assets_inr": 3500000,
                    "liquid_savings_inr": 600000,
                    "bureau_score": 760,
                },
            )
            assert created.status_code == 201
            assert created.json()["customer"]["synthetic_profile"] is None
    finally:
        app.dependency_overrides.clear()


def test_registration_leaves_unavailable_fields_null_and_pending_kyc(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Employee registration never fabricates bank_avg_balance, credit accounts, or KYC Verified."""
    emp_col = InMemoryAuthEmployeesCollection()
    cust_col = InMemoryCustomersCollection()
    settings = _make_settings()
    _setup_app(monkeypatch, emp_col, cust_col, settings)

    try:
        with TestClient(app) as client:
            tokens = _register_verified_employee(
                client,
                emp_col,
                bank_id="crestline",
                employee_id="CCB-3108",
                email="meera@crestlinebank.example",
            )
            headers = {"Authorization": f"Bearer {tokens['access_token']}"}
            res = client.post(
                "/api/customers",
                headers=headers,
                json={
                    "full_name": "Neha Subramanian",
                    "segment": "Self-Employed Professional",
                    "age": 38,
                    "pan_number": "ABCDE4321K",
                    "aadhaar_last4": "4412",
                    "account_number": "112233445566",
                    "city": "Bengaluru",
                    "phone": None,
                    "email": "neha.subramanian@example.in",
                    "employer_or_entity": "Subramanian Advisory LLP",
                    "employment_years": 9.0,
                    "relationship_years": 2.5,
                    "monthly_income_inr": 210000.0,
                    "existing_monthly_debt_inr": 30000.0,
                    "declared_assets_inr": None,
                    "liquid_savings_inr": None,
                    "bureau_score": 748,
                },
            )
            assert res.status_code == 201
            cust = res.json()["customer"]
            assert cust["bank_id"] == "crestline"
            assert cust["kyc_status"] == "Pending Update"
            assert cust["phone"] is None
            assert cust["financials"]["declared_assets_inr"] is None
            assert cust["financials"]["liquid_savings_inr"] is None
            assert cust["financials"]["bank_avg_balance_inr"] is None
            assert cust["credit_history"]["active_accounts"] is None
            assert cust["credit_history"]["closed_accounts"] is None
            assert cust["credit_history"]["recent_inquiries_6m"] is None
            assert cust["credit_history"]["delinquencies_24m"] is None
    finally:
        app.dependency_overrides.clear()


def test_pagination_filtering_and_all_four_bank_isolation(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Server pagination, search, filters, and strict 4-bank isolation work across MCB, PNB, CCB, HTC."""
    emp_col = InMemoryAuthEmployeesCollection()
    cust_col = InMemoryCustomersCollection()
    now = datetime.now(timezone.utc)

    # Seed 5 harbor rows (including one without PAN/Aadhaar/account), plus 1 each for meridian, pinnacle, crestline
    for idx in range(1, 6):
        risk = "High Risk" if idx == 5 else "Low Risk"
        seg = "MSME / Corporate" if idx % 2 == 0 else "Retail Salaried"
        doc = CustomerDocument(
            customer_id=f"HTC-CUST-0000{idx}",
            bank_id="harbor",
            full_name=f"Harbor Applicant {idx}" if idx != 3 else "Karthik Chennai Foods",
            segment=seg,  # type: ignore[arg-type]
            source_type="dataset_demo",
            source_dataset="harbor_customers.csv",
            source_record_id=f"HTC-CUST-0000{idx}",
            pan_masked=None,
            aadhaar_last4=None,
            account_number_masked=None,
            city="Chennai" if idx != 2 else "Coimbatore",
            kyc_status="Pending Update",
            registered_by_employee_id="SYSTEM_SYNTHETIC_SEED",
            registered_at="Synthetic Demo",
            financials=CustomerFinancials(
                annual_income_inr=1200000.0,
                monthly_income_inr=100000.0,
                declared_assets_inr=2500000.0,
                liquid_savings_inr=300000.0,
            ),
            synthetic_profile=SyntheticCustomerProfile(
                **_sample_synthetic_profile(
                    internal_risk_segment=risk,
                    occupation="Marine Supply Director" if idx == 4 else "Senior Analyst",
                )
            ),
            credit_history=CustomerCreditHistory(bureau_score=740, score_band="Good (700-749)"),
            created_at=now,
            updated_at=now,
        ).to_mongo_document()
        cust_col.docs.append({**doc, "_id": f"htc-{idx}"})

    for b_id, c_id, name in [
        ("meridian", "MCB-CUST-00001", "Harbor Named Meridian Borrower"),
        ("pinnacle", "PNB-CUST-00001", "Pinnacle Borrower"),
        ("crestline", "CCB-CUST-00001", "Crestline Borrower"),
    ]:
        doc = CustomerDocument(
            customer_id=c_id,
            bank_id=b_id,
            full_name=name,
            segment="Retail Salaried",
            source_type="dataset_demo",
            source_dataset=f"{b_id}_customers.csv",
            source_record_id=c_id,
            city="Mumbai",
            kyc_status="Pending Update",
            registered_by_employee_id="SYSTEM_SYNTHETIC_SEED",
            registered_at="Synthetic Demo",
            financials=CustomerFinancials(
                annual_income_inr=1200000.0,
                monthly_income_inr=100000.0,
            ),
            synthetic_profile=SyntheticCustomerProfile(**_sample_synthetic_profile()),
            credit_history=CustomerCreditHistory(bureau_score=750, score_band="Prime (750+)"),
            created_at=now,
            updated_at=now,
        ).to_mongo_document()
        cust_col.docs.append({**doc, "_id": f"other-{b_id}"})

    settings = _make_settings()
    _setup_app(monkeypatch, emp_col, cust_col, settings)

    try:
        with TestClient(app) as client:
            bank_headers: dict[str, dict[str, str]] = {}
            for b_id, emp_id, email in [
                ("harbor", "HTC-2134", "karthik@harbortrust.example"),
                ("meridian", "MCB-4821", "ananya@meridianbank.example"),
                ("pinnacle", "PNB-2190", "rohan@pinnaclenational.example"),
                ("crestline", "CCB-3108", "meera@crestlinebank.example"),
            ]:
                tok = _register_verified_employee(
                    client, emp_col, bank_id=b_id, employee_id=emp_id, email=email
                )
                bank_headers[b_id] = {"Authorization": f"Bearer {tok['access_token']}"}

            # Verify strict 4-bank isolation
            assert client.get("/api/customers", headers=bank_headers["harbor"]).json()["total"] == 5
            mcb_list = client.get("/api/customers", headers=bank_headers["meridian"]).json()
            assert mcb_list["total"] == 1
            assert mcb_list["customers"][0]["customer_id"] == "MCB-CUST-00001"
            pnb_list = client.get("/api/customers", headers=bank_headers["pinnacle"]).json()
            assert pnb_list["total"] == 1
            assert pnb_list["customers"][0]["customer_id"] == "PNB-CUST-00001"
            ccb_list = client.get("/api/customers", headers=bank_headers["crestline"]).json()
            assert ccb_list["total"] == 1
            assert ccb_list["customers"][0]["customer_id"] == "CCB-CUST-00001"

            # Pagination verification on Harbor
            p1 = client.get("/api/customers?page=1&page_size=2", headers=bank_headers["harbor"])
            assert p1.status_code == 200
            b1 = p1.json()
            assert b1["total"] == 5
            assert b1["page"] == 1
            assert b1["page_size"] == 2
            assert b1["total_pages"] == 3
            assert [c["customer_id"] for c in b1["customers"]] == ["HTC-CUST-00001", "HTC-CUST-00002"]

            p3 = client.get("/api/customers?page=3&page_size=2", headers=bank_headers["harbor"])
            assert p3.status_code == 200
            assert [c["customer_id"] for c in p3.json()["customers"]] == ["HTC-CUST-00005"]

            # Enforce page_size <= 200 bound
            assert client.get("/api/customers?page_size=201", headers=bank_headers["harbor"]).status_code == 422

            # Search with $or must NEVER leak Meridian's "Harbor Named Meridian Borrower" into Harbor
            search_res = client.get("/api/customers?search=Harbor", headers=bank_headers["harbor"]).json()
            assert search_res["total"] == 4
            assert all(c["bank_id"] == "harbor" for c in search_res["customers"])

            # Filter by risk_segment, segment, source_type, occupation search
            high_risk = client.get(
                "/api/customers?risk_segment=High%20Risk", headers=bank_headers["harbor"]
            ).json()
            assert high_risk["total"] == 1
            assert high_risk["customers"][0]["customer_id"] == "HTC-CUST-00005"

            msme = client.get(
                "/api/customers?segment=MSME%20%2F%20Corporate&source_type=dataset_demo",
                headers=bank_headers["harbor"],
            ).json()
            assert msme["total"] == 2

            occ = client.get(
                "/api/customers?search=Marine%20Supply", headers=bank_headers["harbor"]
            ).json()
            assert occ["total"] == 1
            assert occ["customers"][0]["customer_id"] == "HTC-CUST-00004"

            # Cross-bank direct customer ID lookup blocked
            assert client.get("/api/customers/MCB-CUST-00001", headers=bank_headers["harbor"]).status_code == 404
            assert client.get("/api/customers/HTC-CUST-00001", headers=bank_headers["meridian"]).status_code == 404
            assert client.get("/api/customers/HTC-CUST-00001", headers=bank_headers["pinnacle"]).status_code == 404
            assert client.get("/api/customers/HTC-CUST-00001", headers=bank_headers["crestline"]).status_code == 404
    finally:
        app.dependency_overrides.clear()
