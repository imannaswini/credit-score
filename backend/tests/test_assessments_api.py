"""Offline tests for bank-scoped Credit Assessment persistence and decision endpoints."""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
import secrets
from typing import Any, Optional
from unittest.mock import MagicMock

from fastapi.testclient import TestClient
import pytest
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.api.assessments import (
    get_assessment_repository,
    get_assessment_service,
)
from app.api.auth import get_auth_settings, get_employee_repository
from app.api.customers import get_customer_repository
from app.core.config import Settings
from app.core.database import DatabaseManager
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
from app.models.assessment import ASSESSMENTS_COLLECTION
from app.models.customer import (
    CUSTOMERS_COLLECTION,
    CustomerCreditHistory,
    CustomerDocument,
    CustomerFinancials,
    resolve_score_band,
)
from app.models.employee import EMPLOYEES_COLLECTION, EmployeeDocument
from app.repositories.assessment_repository import AssessmentRepository
from app.repositories.customer_repository import CustomerRepository
from app.repositories.employee_repository import EmployeeRepository
from app.schemas.ml import (
    DEFAULT_EXPERIMENTAL_NOTICE_DATA,
    ExperimentalNotice,
    LoanApprovalModelPrediction,
    LoanApprovalPredictionRequest,
    LoanApprovalPredictionResponse,
)
from app.services.assessment_service import AssessmentService
from app.services.ml_inference import PredictionServiceUnavailableError
from tests.test_auth_sessions import InMemoryAuthEmployeesCollection
from tests.test_customers import InMemoryCursor, InMemoryCustomersCollection, _matches_mongo_filter


class InMemoryAssessmentsCollection:
    """In-memory PyMongo collection mock for assessments with unique index enforcement."""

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
                    and existing["case_id"] == document["case_id"]
                ):
                    raise DuplicateKeyError("E11000 duplicate key error uq_bank_assessment_case_id")
            stored = dict(document)
            stored["_id"] = f"assess-oid-{len(self.docs) + 1}"
            self.docs.append(stored)
            return MagicMock(inserted_id=stored["_id"])

    async def find_one_and_update(
        self,
        query: dict[str, Any],
        update: dict[str, Any],
        return_document: Any = ReturnDocument.AFTER,
    ) -> Optional[dict[str, Any]]:
        async with self._lock:
            for doc in self.docs:
                if _matches_mongo_filter(doc, query):
                    before = dict(doc)
                    if "$set" in update:
                        doc.update(update["$set"])
                    return dict(doc) if return_document == ReturnDocument.AFTER else before
        return None


class _FakeLoanApprovalService:
    """Deterministic test stub for server-side ML prediction calls."""

    def __init__(self, available: bool = True) -> None:
        self.available = available
        self.calls: list[LoanApprovalPredictionRequest] = []

    async def predict(
        self, payload: LoanApprovalPredictionRequest
    ) -> LoanApprovalPredictionResponse:
        if not self.available:
            raise PredictionServiceUnavailableError("Models not loaded")
        self.calls.append(payload)
        approved = payload.cibil_score >= 550
        return LoanApprovalPredictionResponse(
            classification_threshold=0.5,
            residential_assets_clipped=payload.residential_assets_value < 0,
            catboost_approval=LoanApprovalModelPrediction(
                model_name="catboost_approval",
                approval_probability=0.91 if approved else 0.14,
                predicted_class=1 if approved else 0,
                predicted_status="Approved" if approved else "Rejected",
            ),
            ebm_approval=LoanApprovalModelPrediction(
                model_name="ebm_approval",
                approval_probability=0.88 if approved else 0.18,
                predicted_class=1 if approved else 0,
                predicted_status="Approved" if approved else "Rejected",
            ),
            experimental_notice=ExperimentalNotice(**DEFAULT_EXPERIMENTAL_NOTICE_DATA),
        )


def _register_and_login_employee(
    client: TestClient,
    emp_collection: InMemoryAuthEmployeesCollection,
    *,
    bank_id: str,
    employee_id: str,
) -> dict[str, str]:
    password = f"Avenor@{bank_id}2026"
    reg = client.post(
        "/api/auth/register",
        json={
            "employee_id": employee_id,
            "full_name": f"Officer {employee_id}",
            "bank_id": bank_id,
            "designation": "Credit Analyst",
            "branch_code": "BR-01",
            "work_email": f"{employee_id.lower()}@{bank_id}.example",
            "phone": "+91 98765 43210",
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
    return {"Authorization": f"Bearer {login.json()['access_token']}"}


def _seed_customer(
    cust_collection: InMemoryCustomersCollection,
    *,
    bank_id: str,
    customer_id: str,
    full_name: str,
    cibil: int = 760,
) -> None:
    customer = CustomerDocument(
        customer_id=customer_id,
        bank_id=bank_id,
        full_name=full_name,
        segment="Retail Salaried",
        source_type="employee_registered",
        registered_by_employee_id="SEED-01",
        registered_at="2026-12-14",
        financials=CustomerFinancials(monthly_income_inr=120000.0, annual_income_inr=1440000.0),
        credit_history=CustomerCreditHistory(
            bureau_score=cibil,
            score_band=resolve_score_band(cibil),
        ),
    )
    asyncio.run(cust_collection.insert_one(customer.to_mongo_document()))


@pytest.fixture
def assessment_test_env(monkeypatch: pytest.MonkeyPatch):
    emp_coll = InMemoryAuthEmployeesCollection()
    cust_coll = InMemoryCustomersCollection()
    assess_coll = InMemoryAssessmentsCollection()

    fake_db = {
        EMPLOYEES_COLLECTION: emp_coll,
        CUSTOMERS_COLLECTION: cust_coll,
        ASSESSMENTS_COLLECTION: assess_coll,
    }
    db_mgr = MagicMock(spec=DatabaseManager)
    db_mgr.is_initialized = True
    db_mgr.get_database.return_value = fake_db

    settings = Settings(
        _env_file=None,
        JWT_SECRET_KEY=secrets.token_urlsafe(48),
        JWT_ACCESS_TOKEN_EXPIRE_MINUTES=30,
        JWT_REFRESH_TOKEN_EXPIRE_MINUTES=120,
    )
    emp_repo = EmployeeRepository(database_manager=db_mgr)
    cust_repo = CustomerRepository(database_manager=db_mgr)
    assess_repo = AssessmentRepository(database_manager=db_mgr)
    ml_stub = _FakeLoanApprovalService(available=True)
    service = AssessmentService(
        assessment_repository=assess_repo,
        customer_repository=cust_repo,
        loan_approval_service=ml_stub,  # type: ignore[arg-type]
    )

    async def _noop(*args: Any, **kwargs: Any) -> None:
        return None

    monkeypatch.setattr(main_module, "connect_to_mongo", _noop)
    monkeypatch.setattr(main_module, "close_mongo_connection", _noop)
    monkeypatch.setattr(main_module.ml_loader, "load_all", lambda settings=None: None)
    monkeypatch.setattr(main_module.ml_loader, "reset", lambda: None)

    app.dependency_overrides[get_auth_settings] = lambda: settings
    app.dependency_overrides[get_employee_repository] = lambda: emp_repo
    app.dependency_overrides[get_customer_repository] = lambda: cust_repo
    app.dependency_overrides[get_assessment_repository] = lambda: assess_repo
    app.dependency_overrides[get_assessment_service] = lambda: service

    _seed_customer(cust_coll, bank_id="harbor", customer_id="HTC-1001", full_name="Aarav Mehta")
    _seed_customer(cust_coll, bank_id="meridian", customer_id="MCB-1001", full_name="Rohan Kapoor")

    try:
        with TestClient(app) as client:
            harbor_headers = _register_and_login_employee(
                client, emp_coll, bank_id="harbor", employee_id="HTC-2134"
            )
            meridian_headers = _register_and_login_employee(
                client, emp_coll, bank_id="meridian", employee_id="MCB-4001"
            )
            yield {
                "client": client,
                "ml_stub": ml_stub,
                "harbor_headers": harbor_headers,
                "meridian_headers": meridian_headers,
            }
    finally:
        app.dependency_overrides.clear()


_VALID_ML_INPUTS = {
    "no_of_dependents": 2,
    "education": "Graduate",
    "self_employed": "No",
    "income_annum": 1440000.0,
    "loan_amount": 2500000.0,
    "loan_term": 5,
    "cibil_score": 760.0,
    "residential_assets_value": 4500000.0,
    "commercial_assets_value": 0.0,
    "luxury_assets_value": 300000.0,
    "bank_asset_value": 650000.0,
}


def test_assessments_require_authentication(assessment_test_env: dict[str, Any]) -> None:
    client: TestClient = assessment_test_env["client"]
    assert client.get("/api/assessments").status_code == 401
    assert client.get("/api/assessments/CASE-12345").status_code == 401
    assert (
        client.post(
            "/api/assessments",
            json={
                "customer_id": "HTC-1001",
                "product_id": "HTC-HOME-01",
                "product_name": "Harbor Housing Loan",
                "requested_amount_inr": 2500000.0,
                "requested_tenure_months": 60,
                "ml_inputs": _VALID_ML_INPUTS,
            },
        ).status_code
        == 401
    )


def test_create_list_get_decide_and_bank_isolation(assessment_test_env: dict[str, Any]) -> None:
    client: TestClient = assessment_test_env["client"]
    ml_stub: _FakeLoanApprovalService = assessment_test_env["ml_stub"]
    harbor_headers: dict[str, str] = assessment_test_env["harbor_headers"]
    meridian_headers: dict[str, str] = assessment_test_env["meridian_headers"]

    # Create assessment for Harbor customer -> computes server-side ML predictions
    create_res = client.post(
        "/api/assessments",
        headers=harbor_headers,
        json={
            "customer_id": "htc-1001",
            "product_id": "htc-home-1",
            "product_name": "Harbor Home Equity",
            "requested_amount_inr": 2500000.0,
            "requested_tenure_months": 60,
            "policy_overall_status": "Eligible",
            "policy_projected_foir_percent": 36.2,
            "policy_estimated_emi_inr": 52400.0,
            "ml_inputs": _VALID_ML_INPUTS,
        },
    )
    assert create_res.status_code == 201
    payload = create_res.json()
    assessment = payload["assessment"]
    case_id = assessment["case_id"]
    assert case_id.startswith("CASE-")
    assert assessment["bank_id"] == "harbor"
    assert assessment["customer_id"] == "HTC-1001"
    assert assessment["pipeline"] == "indian_loan_approval"
    assert assessment["is_default_prediction"] is False
    assert assessment["production_ready"] is False
    assert assessment["catboost_approval_probability"] == pytest.approx(0.91)
    assert assessment["ebm_approval_probability"] == pytest.approx(0.88)
    assert assessment["experimental_notice"] is not None
    assert assessment["decision_status"] == "Pending Review"
    assert len(ml_stub.calls) == 1

    # Listing & retrieval scoped strictly to Harbor
    list_harbor = client.get("/api/assessments", headers=harbor_headers)
    assert list_harbor.status_code == 200
    assert list_harbor.json()["total"] == 1
    assert list_harbor.json()["assessments"][0]["case_id"] == case_id

    get_harbor = client.get(f"/api/assessments/{case_id}", headers=harbor_headers)
    assert get_harbor.status_code == 200
    assert get_harbor.json()["case_id"] == case_id

    # Meridian cannot create for Harbor customer, cannot see in list, cannot view or decide
    cross_create = client.post(
        "/api/assessments",
        headers=meridian_headers,
        json={
            "customer_id": "HTC-1001",
            "product_id": "mcb-prod-1",
            "product_name": "Meridian Loan",
            "requested_amount_inr": 2500000.0,
            "requested_tenure_months": 60,
            "ml_inputs": _VALID_ML_INPUTS,
        },
    )
    assert cross_create.status_code == 404

    list_meridian = client.get("/api/assessments", headers=meridian_headers)
    assert list_meridian.status_code == 200
    assert list_meridian.json()["total"] == 0

    assert client.get(f"/api/assessments/{case_id}", headers=meridian_headers).status_code == 404
    assert (
        client.patch(
            f"/api/assessments/{case_id}/decision",
            headers=meridian_headers,
            json={"decision_status": "Approved", "decision_remarks": "Cross bank attempt"},
        ).status_code
        == 404
    )

    # Owning bank officer records final decision cleanly
    decide_res = client.patch(
        f"/api/assessments/{case_id}/decision",
        headers=harbor_headers,
        json={
            "decision_status": "Approved",
            "decision_remarks": "  KYC and income docs verified. Approved subject to NACH. ",
        },
    )
    assert decide_res.status_code == 200
    decided = decide_res.json()["assessment"]
    assert decided["decision_status"] == "Approved"
    assert decided["decided_by_employee_id"] == "HTC-2134"
    assert decided["decision_remarks"] == "KYC and income docs verified. Approved subject to NACH."

    # Server ML unavailability fails loudly with 503 instead of inventing fallback scores
    ml_stub.available = False
    unavail_res = client.post(
        "/api/assessments",
        headers=harbor_headers,
        json={
            "customer_id": "HTC-1001",
            "product_id": "htc-home-1",
            "product_name": "Harbor Home Equity",
            "requested_amount_inr": 2500000.0,
            "requested_tenure_months": 60,
            "ml_inputs": _VALID_ML_INPUTS,
        },
    )
    assert unavail_res.status_code == 503
