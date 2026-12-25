"""Offline API and integration tests for AVENOR bank-scoped Document Management."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta, timezone
import secrets
from typing import Any, Optional
from unittest.mock import MagicMock

from fastapi.testclient import TestClient
import pytest
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError, PyMongoError

from app.api.auth import get_auth_settings, get_employee_repository
from app.api.customers import get_customer_repository
from app.api.documents import (
    get_document_repository,
    get_document_service,
    get_document_storage,
)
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
    resolve_score_band,
)
from app.models.document import DOCUMENTS_COLLECTION
from app.models.employee import EMPLOYEES_COLLECTION, EmployeeDocument, RefreshSessionRecord
from app.repositories.customer_repository import CustomerRepository
from app.repositories.document_repository import DocumentRepository
from app.repositories.employee_repository import EmployeeRepository, RepositoryUnavailableError
from app.services.document_service import DocumentService
from app.services.document_storage import GridFSDocumentStorage
from tests.test_auth_sessions import InMemoryAuthEmployeesCollection
from tests.test_customers import InMemoryCursor, InMemoryCustomersCollection, _matches_mongo_filter
from tests.test_document_storage import _FakeGridFSBucket, _JPEG_BYTES, _PDF_BYTES, _PNG_BYTES


class InMemoryDocumentsCollection:
    """In-memory PyMongo collection mock enforcing document unique indexes and atomic updates."""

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
                    and existing["document_id"] == document["document_id"]
                ):
                    raise DuplicateKeyError("E11000 duplicate key error uq_bank_document_id")
                if (
                    existing["bank_id"] == document["bank_id"]
                    and existing["customer_id"] == document["customer_id"]
                    and existing["sha256_checksum"] == document["sha256_checksum"]
                ):
                    raise DuplicateKeyError("E11000 duplicate key error uq_bank_customer_sha256")
            stored = dict(document)
            stored["_id"] = f"doc-oid-{len(self.docs) + 1}"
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

    async def find_one_and_delete(self, query: dict[str, Any]) -> Optional[dict[str, Any]]:
        async with self._lock:
            for idx, doc in enumerate(self.docs):
                if _matches_mongo_filter(doc, query):
                    removed = self.docs.pop(idx)
                    return dict(removed)
        return None


class _FakeDatabase(dict):
    """Dict-like fake database supporting both collection indexing and GridFS store attribute."""

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        self._gridfs_store: dict[Any, Any] = {}


def _make_mock_db_manager(
    emp_collection: InMemoryAuthEmployeesCollection,
    cust_collection: InMemoryCustomersCollection,
    doc_collection: InMemoryDocumentsCollection,
) -> DatabaseManager:
    fake_db = _FakeDatabase(
        {
            EMPLOYEES_COLLECTION: emp_collection,
            CUSTOMERS_COLLECTION: cust_collection,
            DOCUMENTS_COLLECTION: doc_collection,
        }
    )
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


def _register_and_login_employee(
    client: TestClient,
    emp_collection: InMemoryAuthEmployeesCollection,
    *,
    bank_id: str,
    employee_id: str,
) -> dict[str, str]:
    password = f"Avenor@{bank_id}2026"
    email = f"{employee_id.lower()}@{bank_id}.example"
    reg = client.post(
        "/api/auth/register",
        json={
            "employee_id": employee_id,
            "full_name": f"Officer {employee_id}",
            "bank_id": bank_id,
            "designation": "Senior Credit Officer",
            "branch_code": "BR-01",
            "work_email": email,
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
    token = login.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}


def _seed_customer(
    cust_collection: InMemoryCustomersCollection,
    *,
    bank_id: str,
    customer_id: str,
    full_name: str,
    uploaded_by: str,
) -> CustomerDocument:
    customer = CustomerDocument(
        customer_id=customer_id,
        bank_id=bank_id,
        full_name=full_name,
        segment="Retail Salaried",
        source_type="employee_registered",
        registered_by_employee_id=uploaded_by,
        registered_at=datetime.now(timezone.utc).date().isoformat(),
        financials=CustomerFinancials(monthly_income_inr=85000.0),
        credit_history=CustomerCreditHistory(
            bureau_score=745,
            score_band=resolve_score_band(745),
        ),
    )
    asyncio.run(cust_collection.insert_one(customer.to_mongo_document()))
    return customer


@pytest.fixture
def document_test_env(monkeypatch: pytest.MonkeyPatch):
    emp_coll = InMemoryAuthEmployeesCollection()
    cust_coll = InMemoryCustomersCollection()
    doc_coll = InMemoryDocumentsCollection()
    db_mgr = _make_mock_db_manager(emp_coll, cust_coll, doc_coll)
    settings = _make_settings()

    emp_repo = EmployeeRepository(database_manager=db_mgr)
    cust_repo = CustomerRepository(database_manager=db_mgr)
    doc_repo = DocumentRepository(database_manager=db_mgr)
    storage = GridFSDocumentStorage(
        database_manager=db_mgr,
        settings=settings,
        bucket_factory=_FakeGridFSBucket,
    )
    service = DocumentService(
        document_repository=doc_repo,
        customer_repository=cust_repo,
        storage=storage,
        settings=settings,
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
    app.dependency_overrides[get_document_repository] = lambda: doc_repo
    app.dependency_overrides[get_document_storage] = lambda: storage
    app.dependency_overrides[get_document_service] = lambda: service

    _seed_customer(
        cust_coll,
        bank_id="harbor",
        customer_id="HTC-CUST-01",
        full_name="Aarav Mehta",
        uploaded_by="HTC-2134",
    )
    _seed_customer(
        cust_coll,
        bank_id="harbor",
        customer_id="HTC-CUST-02",
        full_name="Priya Nair",
        uploaded_by="HTC-2134",
    )
    _seed_customer(
        cust_coll,
        bank_id="meridian",
        customer_id="MCB-CUST-01",
        full_name="Rohan Kapoor",
        uploaded_by="MCB-1001",
    )

    try:
        with TestClient(app) as client:
            harbor_headers = _register_and_login_employee(
                client, emp_coll, bank_id="harbor", employee_id="HTC-2134"
            )
            meridian_headers = _register_and_login_employee(
                client, emp_coll, bank_id="meridian", employee_id="MCB-1001"
            )
            yield {
                "client": client,
                "db_mgr": db_mgr,
                "doc_coll": doc_coll,
                "doc_repo": doc_repo,
                "harbor_headers": harbor_headers,
                "meridian_headers": meridian_headers,
            }
    finally:
        app.dependency_overrides.clear()


def test_documents_endpoints_require_authentication(document_test_env: dict[str, Any]) -> None:
    client: TestClient = document_test_env["client"]

    assert client.get("/api/documents").status_code == 401
    assert client.get("/api/documents/customer/HTC-CUST-01").status_code == 401
    assert client.get("/api/documents/DOC-ANY123").status_code == 401
    assert client.get("/api/documents/DOC-ANY123/download").status_code == 401
    assert (
        client.patch(
            "/api/documents/DOC-ANY123/review",
            json={"verification_status": "verified"},
        ).status_code
        == 401
    )
    assert client.post("/api/documents/DOC-ANY123/ocr").status_code == 401
    assert (
        client.patch(
            "/api/documents/DOC-ANY123/ocr-review",
            json={
                "fields": [
                    {
                        "field_key": "pan_number",
                        "edited_value": None,
                        "review_action": "accepted",
                    }
                ]
            },
        ).status_code
        == 401
    )
    assert client.delete("/api/documents/DOC-ANY123").status_code == 401
    assert (
        client.post(
            "/api/documents/upload",
            data={
                "customer_id": "HTC-CUST-01",
                "category": "identity_proof",
                "document_name": "PAN Card",
            },
            files={"file": ("pan.pdf", _PDF_BYTES, "application/pdf")},
        ).status_code
        == 401
    )


def test_upload_list_get_download_review_and_delete_lifecycle(
    document_test_env: dict[str, Any],
) -> None:
    client: TestClient = document_test_env["client"]
    harbor_headers: dict[str, str] = document_test_env["harbor_headers"]
    db_mgr: DatabaseManager = document_test_env["db_mgr"]

    # 1. Upload valid PDF for Harbor customer
    upload_res = client.post(
        "/api/documents/upload",
        headers=harbor_headers,
        data={
            "customer_id": "htc-cust-01",
            "category": "identity_proof",
            "document_name": "Applicant PAN Card",
        },
        files={"file": ("../pan_card.pdf", _PDF_BYTES, "application/pdf")},
    )
    assert upload_res.status_code == 201
    body = upload_res.json()
    doc = body["document"]
    document_id = doc["document_id"]
    assert document_id.startswith("DOC-")
    assert doc["bank_id"] == "harbor"
    assert doc["customer_id"] == "HTC-CUST-01"
    assert doc["category"] == "identity_proof"
    assert doc["document_name"] == "Applicant PAN Card"
    assert doc["original_filename"] == "pan_card.pdf"
    assert doc["content_type"] == "application/pdf"
    assert doc["file_size_bytes"] == len(_PDF_BYTES)
    assert doc["storage_backend"] == "gridfs"
    assert doc["processing_status"] == "failed"
    assert doc["ocr_error"] is not None
    assert doc["verification_status"] == "pending_review"
    assert doc["uploaded_by_employee_id"] == "HTC-2134"
    assert len(db_mgr.get_database()._gridfs_store) == 1

    # 2. Duplicate checksum for the same customer must return 409 Conflict
    dup_res = client.post(
        "/api/documents/upload",
        headers=harbor_headers,
        data={
            "customer_id": "HTC-CUST-01",
            "category": "address_proof",
            "document_name": "Duplicate PAN Copy",
        },
        files={"file": ("pan_copy.pdf", _PDF_BYTES, "application/pdf")},
    )
    assert dup_res.status_code == 409
    assert len(db_mgr.get_database()._gridfs_store) == 1

    # 3. Same PDF uploaded for a *different* Harbor customer succeeds
    other_cust_res = client.post(
        "/api/documents/upload",
        headers=harbor_headers,
        data={
            "customer_id": "HTC-CUST-02",
            "category": "income_proof",
            "document_name": "Salary Certificate",
        },
        files={"file": ("salary.png", _PNG_BYTES, "image/png")},
    )
    assert other_cust_res.status_code == 201
    second_doc_id = other_cust_res.json()["document"]["document_id"]

    # 4. List documents with filters & pagination
    list_all = client.get("/api/documents", headers=harbor_headers)
    assert list_all.status_code == 200
    assert list_all.json()["total"] == 2

    list_cust1 = client.get(
        "/api/documents/customer/HTC-CUST-01",
        headers=harbor_headers,
        params={"category": "identity_proof"},
    )
    assert list_cust1.status_code == 200
    assert list_cust1.json()["total"] == 1
    assert list_cust1.json()["documents"][0]["document_id"] == document_id

    # 5. Get metadata & download binary (attachment and inline)
    get_res = client.get(f"/api/documents/{document_id}", headers=harbor_headers)
    assert get_res.status_code == 200
    assert get_res.json()["document_id"] == document_id

    dl_res = client.get(f"/api/documents/{document_id}/download", headers=harbor_headers)
    assert dl_res.status_code == 200
    assert dl_res.content == _PDF_BYTES
    assert dl_res.headers["content-type"] == "application/pdf"
    assert dl_res.headers["x-content-type-options"] == "nosniff"
    assert dl_res.headers["cache-control"] == "no-store"
    assert dl_res.headers["content-disposition"] == 'attachment; filename="pan_card.pdf"'

    inline_res = client.get(
        f"/api/documents/{document_id}/download?inline=true",
        headers=harbor_headers,
    )
    assert inline_res.status_code == 200
    assert inline_res.headers["content-disposition"] == 'inline; filename="pan_card.pdf"'

    # 6. Officer review (verify + reject)
    review_res = client.patch(
        f"/api/documents/{document_id}/review",
        headers=harbor_headers,
        json={"verification_status": "verified", "review_remarks": "  PAN matched clearly  "},
    )
    assert review_res.status_code == 200
    reviewed = review_res.json()["document"]
    assert reviewed["verification_status"] == "verified"
    assert reviewed["reviewed_by_employee_id"] == "HTC-2134"
    assert reviewed["review_remarks"] == "PAN matched clearly"
    assert reviewed["reviewed_at"] is not None

    verified_filter = client.get(
        "/api/documents",
        headers=harbor_headers,
        params={"verification_status": "verified"},
    )
    assert verified_filter.status_code == 200
    assert verified_filter.json()["total"] == 1

    # 7. Delete removes GridFS binary + metadata
    del_res = client.delete(f"/api/documents/{document_id}", headers=harbor_headers)
    assert del_res.status_code == 200
    assert del_res.json()["document_id"] == document_id
    assert len(db_mgr.get_database()._gridfs_store) == 1

    assert client.get(f"/api/documents/{document_id}", headers=harbor_headers).status_code == 404
    assert client.get(f"/api/documents/{document_id}/download", headers=harbor_headers).status_code == 404

    # Clean up remaining second document
    assert client.delete(f"/api/documents/{second_doc_id}", headers=harbor_headers).status_code == 200
    assert len(db_mgr.get_database()._gridfs_store) == 0


def test_cross_bank_isolation_across_all_document_endpoints(
    document_test_env: dict[str, Any],
) -> None:
    client: TestClient = document_test_env["client"]
    harbor_headers: dict[str, str] = document_test_env["harbor_headers"]
    meridian_headers: dict[str, str] = document_test_env["meridian_headers"]

    # Harbor uploads a document for its own customer
    up = client.post(
        "/api/documents/upload",
        headers=harbor_headers,
        data={
            "customer_id": "HTC-CUST-01",
            "category": "bank_statement",
            "document_name": "Harbor 6M Statement",
        },
        files={"file": ("stmt.jpg", _JPEG_BYTES, "image/jpeg")},
    )
    assert up.status_code == 201
    harbor_doc_id = up.json()["document"]["document_id"]

    # Meridian cannot upload against Harbor's customer (404)
    cross_up = client.post(
        "/api/documents/upload",
        headers=meridian_headers,
        data={
            "customer_id": "HTC-CUST-01",
            "category": "bank_statement",
            "document_name": "Unauthorized Upload",
        },
        files={"file": ("stmt.jpg", _JPEG_BYTES, "image/jpeg")},
    )
    assert cross_up.status_code == 404

    # Meridian sees 0 documents in /api/documents and 404 on Harbor customer
    meridian_list = client.get("/api/documents", headers=meridian_headers)
    assert meridian_list.status_code == 200
    assert meridian_list.json()["total"] == 0

    assert (
        client.get("/api/documents/customer/HTC-CUST-01", headers=meridian_headers).status_code
        == 404
    )
    assert client.get(f"/api/documents/{harbor_doc_id}", headers=meridian_headers).status_code == 404
    assert (
        client.get(f"/api/documents/{harbor_doc_id}/download", headers=meridian_headers).status_code
        == 404
    )
    assert (
        client.patch(
            f"/api/documents/{harbor_doc_id}/review",
            headers=meridian_headers,
            json={"verification_status": "rejected", "review_remarks": "Tamper"},
        ).status_code
        == 404
    )
    assert (
        client.delete(f"/api/documents/{harbor_doc_id}", headers=meridian_headers).status_code
        == 404
    )

    # Confirm Harbor's document is untouched
    harbor_get = client.get(f"/api/documents/{harbor_doc_id}", headers=harbor_headers)
    assert harbor_get.status_code == 200
    assert harbor_get.json()["verification_status"] == "pending_review"


def test_upload_validation_errors_and_gridfs_rollback(
    document_test_env: dict[str, Any],
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    client: TestClient = document_test_env["client"]
    harbor_headers: dict[str, str] = document_test_env["harbor_headers"]
    db_mgr: DatabaseManager = document_test_env["db_mgr"]
    doc_repo: DocumentRepository = document_test_env["doc_repo"]

    # Oversized > 10 MB returns 413 Payload Too Large
    too_big = b"%PDF-1.7\n" + (b"X" * (10 * 1024 * 1024 + 50))
    big_res = client.post(
        "/api/documents/upload",
        headers=harbor_headers,
        data={
            "customer_id": "HTC-CUST-01",
            "category": "income_proof",
            "document_name": "Huge PDF",
        },
        files={"file": ("huge.pdf", too_big, "application/pdf")},
    )
    assert big_res.status_code == 413

    # Spoofed magic bytes return 400 Bad Request
    spoof_res = client.post(
        "/api/documents/upload",
        headers=harbor_headers,
        data={
            "customer_id": "HTC-CUST-01",
            "category": "income_proof",
            "document_name": "Spoofed PDF",
        },
        files={"file": ("fake.pdf", b"not-a-real-pdf", "application/pdf")},
    )
    assert spoof_res.status_code == 400
    assert len(db_mgr.get_database()._gridfs_store) == 0

    # Rollback safety: if metadata insert fails after GridFS write, GridFS blob is cleaned up
    async def _fail_insert(*args: Any, **kwargs: Any) -> Any:
        raise RepositoryUnavailableError("Simulated Atlas timeout during metadata insert")

    monkeypatch.setattr(doc_repo, "create_document", _fail_insert)
    rollback_res = client.post(
        "/api/documents/upload",
        headers=harbor_headers,
        data={
            "customer_id": "HTC-CUST-01",
            "category": "employment_proof",
            "document_name": "Employment Letter",
        },
        files={"file": ("emp.pdf", _PDF_BYTES, "application/pdf")},
    )
    assert rollback_res.status_code == 503
    assert len(db_mgr.get_database()._gridfs_store) == 0


def test_automated_ocr_and_pre_verification_review_api(
    document_test_env: dict[str, Any],
) -> None:
    import pymupdf

    client: TestClient = document_test_env["client"]
    harbor_headers: dict[str, str] = document_test_env["harbor_headers"]
    meridian_headers: dict[str, str] = document_test_env["meridian_headers"]

    pdf_doc = pymupdf.open()
    page = pdf_doc.new_page(width=595, height=842)
    y = 60
    for line in [
        "INCOME TAX PAN VERIFICATION RECORD",
        "Name: Aarav Mehta",
        "Father Name: Rajesh Mehta",
        "Date of Birth: 14/08/1992",
        "PAN: ABCDE1234F",
    ]:
        page.insert_text((48, y), line, fontsize=12)
        y += 22
    real_pdf = pdf_doc.tobytes()
    pdf_doc.close()

    upload_res = client.post(
        "/api/documents/upload",
        headers=harbor_headers,
        data={
            "customer_id": "HTC-CUST-01",
            "category": "identity_proof",
            "document_name": "Real PAN PDF",
        },
        files={"file": ("real_pan.pdf", real_pdf, "application/pdf")},
    )
    assert upload_res.status_code == 201
    uploaded_doc = upload_res.json()["document"]
    doc_id = uploaded_doc["document_id"]
    assert uploaded_doc["processing_status"] == "ocr_completed"
    assert uploaded_doc["ocr_review_status"] == "pending_review"
    assert len(uploaded_doc["ocr_extracted_fields"]) >= 3

    # Cross-bank OCR triggers and OCR review patches must return 404
    assert (
        client.post(f"/api/documents/{doc_id}/ocr", headers=meridian_headers).status_code
        == 404
    )
    assert (
        client.patch(
            f"/api/documents/{doc_id}/ocr-review",
            headers=meridian_headers,
            json={
                "fields": [
                    {
                        "field_key": "pan_number",
                        "edited_value": None,
                        "review_action": "accepted",
                    }
                ]
            },
        ).status_code
        == 404
    )

    # Employee edits one field, accepts and rejects others before verification
    review_ocr_res = client.patch(
        f"/api/documents/{doc_id}/ocr-review",
        headers=harbor_headers,
        json={
            "fields": [
                {
                    "field_key": "full_name",
                    "edited_value": "Aarav R. Mehta",
                    "review_action": "accepted",
                },
                {
                    "field_key": "pan_number",
                    "edited_value": None,
                    "review_action": "accepted",
                },
                {
                    "field_key": "date_of_birth",
                    "edited_value": None,
                    "review_action": "rejected",
                },
            ]
        },
    )
    assert review_ocr_res.status_code == 200
    reviewed_doc = review_ocr_res.json()["document"]
    by_key = {f["field_key"]: f for f in reviewed_doc["ocr_extracted_fields"]}
    assert by_key["full_name"]["final_value"] == "Aarav R. Mehta"
    assert by_key["full_name"]["was_edited"] is True
    assert by_key["full_name"]["review_action"] == "accepted"
    assert by_key["date_of_birth"]["review_action"] == "rejected"

    # Re-run OCR on demand from GridFS
    rerun_res = client.post(f"/api/documents/{doc_id}/ocr", headers=harbor_headers)
    assert rerun_res.status_code == 200
    assert rerun_res.json()["document"]["processing_status"] == "ocr_completed"
    assert rerun_res.json()["document"]["ocr_review_status"] == "pending_review"
