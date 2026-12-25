"""Automated tests for real OCR extraction, structured field parsing, and pre-verification review."""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
import io
import secrets
from typing import Any, Optional
from unittest.mock import MagicMock

from PIL import Image, ImageDraw
import pymupdf
import pytest
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.core.config import Settings
from app.core.database import DatabaseManager
from app.core.security import normalize_bank_id
from app.core.verification import (
    AccountStatus,
    BackendLivenessAttestation,
    LivenessCaptureMode,
    LivenessVerificationMetadata,
    VerificationAuthority,
    VerificationCheckStatus,
    VerificationState,
)
from app.models.customer import (
    CUSTOMERS_COLLECTION,
    CustomerCreditHistory,
    CustomerDocument,
    CustomerFinancials,
    resolve_score_band,
)
from app.models.document import DOCUMENTS_COLLECTION, CustomerDocumentMetadata
from app.models.employee import EmployeeDocument
from app.repositories.customer_repository import CustomerRepository
from app.repositories.document_repository import DocumentRepository
from app.schemas.document import DocumentOcrReviewRequest, OcrFieldReviewPatch
from app.services.document_ocr import extract_document_ocr, resolve_confidence_level
from app.services.document_service import (
    DocumentNotFoundError,
    DocumentService,
)
from app.services.document_storage import DocumentValidationError, GridFSDocumentStorage
from tests.test_customers import InMemoryCursor, InMemoryCustomersCollection, _matches_mongo_filter
from tests.test_document_storage import _FakeGridFSBucket


def _render_text_png(lines: list[str], size: tuple[int, int] = (920, 320)) -> bytes:
    image = Image.new("RGB", size, "white")
    draw = ImageDraw.Draw(image)
    y = 28
    for line in lines:
        draw.text((28, y), line, fill="black")
        y += 38
    buf = io.BytesIO()
    image.save(buf, format="PNG")
    return buf.getvalue()


def _render_digital_pdf(lines: list[str]) -> bytes:
    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    y = 60
    for line in lines:
        page.insert_text((48, y), line, fontsize=12)
        y += 22
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


def _render_scanned_image_pdf(lines: list[str]) -> bytes:
    png_bytes = _render_text_png(lines, size=(1000, 340))
    doc = pymupdf.open()
    page = doc.new_page(width=595, height=842)
    page.insert_image(pymupdf.Rect(36, 48, 560, 230), stream=png_bytes)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


class _OcrInMemoryDocumentsCollection:
    def __init__(self) -> None:
        self.docs: list[dict[str, Any]] = []

    async def create_indexes(self, indexes: list[Any]) -> list[str]:
        return [idx.document["name"] for idx in indexes]

    async def count_documents(self, query: dict[str, Any]) -> int:
        return sum(1 for doc in self.docs if _matches_mongo_filter(doc, query))

    def find(self, query: dict[str, Any]) -> InMemoryCursor:
        return InMemoryCursor([dict(doc) for doc in self.docs if _matches_mongo_filter(doc, query)])

    async def find_one(self, query: dict[str, Any]) -> Optional[dict[str, Any]]:
        for doc in self.docs:
            if _matches_mongo_filter(doc, query):
                return dict(doc)
        return None

    async def insert_one(self, document: dict[str, Any]) -> Any:
        for existing in self.docs:
            if (
                existing["bank_id"] == document["bank_id"]
                and existing["document_id"] == document["document_id"]
            ):
                raise DuplicateKeyError("duplicate document_id")
            if (
                existing["bank_id"] == document["bank_id"]
                and existing["customer_id"] == document["customer_id"]
                and existing["sha256_checksum"] == document["sha256_checksum"]
            ):
                raise DuplicateKeyError("duplicate sha256")
        stored = dict(document)
        stored["_id"] = f"oid-{len(self.docs) + 1}"
        self.docs.append(stored)
        return MagicMock(inserted_id=stored["_id"])

    async def find_one_and_update(
        self,
        query: dict[str, Any],
        update: dict[str, Any],
        return_document: ReturnDocument = ReturnDocument.AFTER,
    ) -> Optional[dict[str, Any]]:
        for idx, doc in enumerate(self.docs):
            if _matches_mongo_filter(doc, query):
                updated = dict(doc)
                updated.update(update.get("$set", {}))
                self.docs[idx] = updated
                return dict(updated if return_document == ReturnDocument.AFTER else doc)
        return None

    async def find_one_and_delete(self, query: dict[str, Any]) -> Optional[dict[str, Any]]:
        for idx, doc in enumerate(self.docs):
            if _matches_mongo_filter(doc, query):
                return dict(self.docs.pop(idx))
        return None


class _FakeDatabase:
    def __init__(self, cust_coll: InMemoryCustomersCollection, doc_coll: _OcrInMemoryDocumentsCollection) -> None:
        self._collections = {
            CUSTOMERS_COLLECTION: cust_coll,
            DOCUMENTS_COLLECTION: doc_coll,
        }
        self._gridfs_store: dict[Any, Any] = {}

    def __getitem__(self, name: str) -> Any:
        return self._collections[name]


def _make_db_manager(
    cust_coll: InMemoryCustomersCollection,
    doc_coll: _OcrInMemoryDocumentsCollection,
) -> DatabaseManager:
    db = _FakeDatabase(cust_coll, doc_coll)
    mgr = MagicMock(spec=DatabaseManager)
    mgr.is_initialized = True
    mgr.get_database.return_value = db
    return mgr


def _make_employee(bank_id: str, employee_id: str) -> EmployeeDocument:
    now = datetime.now(timezone.utc)
    return EmployeeDocument(
        employee_id=employee_id,
        full_name=f"Officer {employee_id}",
        bank_id=normalize_bank_id(bank_id),
        designation="Credit Officer",
        branch_code="BR-01",
        work_email=f"{employee_id.lower()}@{bank_id}.example",
        phone="+91 98765 43210",
        password_hash="$argon2id$v=19$m=65536,t=3,p=4$dummy$dummy",
        account_status=AccountStatus.ACTIVE,
        verification_status=VerificationState.VERIFIED,
        email_verification_status=VerificationCheckStatus.VERIFIED,
        identity_verification_status=VerificationCheckStatus.VERIFIED,
        liveness_verification_status=VerificationCheckStatus.VERIFIED,
        face_match_verification_status=VerificationCheckStatus.VERIFIED,
        work_id_verification_status=VerificationCheckStatus.VERIFIED,
        liveness_metadata=LivenessVerificationMetadata(
            mode=LivenessCaptureMode.CAMERA,
            camera_frame_captured=True,
            captured_at=now,
            face_centered=True,
            blink_verified=True,
            head_movement_verified=True,
        ),
        backend_liveness_attestation=BackendLivenessAttestation(
            authority=VerificationAuthority.BACKEND_PROVIDER,
            provider_name="avenor-test",
            liveness_passed=True,
            liveness_reference_id="LIV-1",
            liveness_verified_at=now,
            face_match_passed=True,
            face_match_reference_id="FM-1",
            face_match_verified_at=now,
        ),
        created_at=now,
        updated_at=now,
    )


def _seed_customer(cust_coll: InMemoryCustomersCollection, bank_id: str, customer_id: str) -> None:
    customer = CustomerDocument(
        customer_id=customer_id,
        bank_id=bank_id,
        full_name="Aarav Mehta",
        segment="Retail Salaried",
        source_type="employee_registered",
        registered_by_employee_id="HTC-2134",
        registered_at=datetime.now(timezone.utc).date().isoformat(),
        financials=CustomerFinancials(monthly_income_inr=90000.0),
        credit_history=CustomerCreditHistory(
            bureau_score=760,
            score_band=resolve_score_band(760),
        ),
    )
    cust_coll.docs.append(customer.to_mongo_document())


def test_real_image_ocr_extracts_pan_identity_fields_with_confidence() -> None:
    png_bytes = _render_text_png(
        [
            "INCOME TAX DEPARTMENT",
            "Name: AARAV MEHTA",
            "Father Name: RAJESH MEHTA",
            "Date of Birth: 14/08/1992",
            "PAN: ABCDE1234F",
        ]
    )

    result = extract_document_ocr(
        data=png_bytes,
        content_type="image/png",
        category="identity_proof",
    )

    assert result.processing_status == "ocr_completed"
    assert result.ocr_engine == "rapidocr_onnxruntime"
    assert result.page_count == 1
    assert result.raw_text is not None
    assert "ABCDE1234F" in result.raw_text.upper()

    by_key = {field.field_key: field for field in result.extracted_fields}
    assert "pan_number" in by_key
    assert by_key["pan_number"].final_value == "ABCDE1234F"
    assert 0.5 <= by_key["pan_number"].confidence <= 1.0
    assert by_key["pan_number"].confidence_level == resolve_confidence_level(
        by_key["pan_number"].confidence
    )
    assert "full_name" in by_key
    assert "MEHTA" in by_key["full_name"].final_value.upper()
    assert "date_of_birth" in by_key
    assert "14/08/1992" in by_key["date_of_birth"].final_value


def test_real_digital_pdf_and_aadhaar_masking_extraction() -> None:
    pdf_bytes = _render_digital_pdf(
        [
            "HARBOR TRUST & CREDIT - ACCOUNT STATEMENT",
            "Account Holder: Priya Nair",
            "Bank Name: Harbor Trust & Credit",
            "Account Number: 123456789012",
            "IFSC: HDFC0001234",
            "Statement Period: 01/06/2026 to 30/11/2026",
            "Opening Balance: Rs. 1,45,000.00",
            "Closing Balance: Rs. 2,84,500.50",
            "Average Balance: Rs. 1,92,400.00",
        ]
    )

    result = extract_document_ocr(
        data=pdf_bytes,
        content_type="application/pdf",
        category="bank_statement",
    )

    assert result.processing_status == "ocr_completed"
    assert result.ocr_engine == "pymupdf_text"
    assert result.page_count == 1
    by_key = {field.field_key: field for field in result.extracted_fields}
    assert by_key["ifsc_code"].final_value == "HDFC0001234"
    assert by_key["account_number_masked"].final_value == "XXXX-XXXX-9012"
    assert by_key["closing_balance_inr"].final_value == "284,500.50"
    assert by_key["average_balance_inr"].final_value == "192,400.00"

    aadhaar_pdf = _render_digital_pdf(
        [
            "Unique Identification Authority of India",
            "Name: Aarav Mehta",
            "Aadhaar No: 5432 8765 4321",
            "Address: 42 MG Road, Indiranagar, Bengaluru 560038",
        ]
    )
    addr_result = extract_document_ocr(
        data=aadhaar_pdf,
        content_type="application/pdf",
        category="address_proof",
    )
    addr_fields = {field.field_key: field for field in addr_result.extracted_fields}
    assert addr_fields["aadhaar_masked"].final_value == "XXXX-XXXX-4321"
    assert addr_fields["pincode"].final_value == "560038"


def test_scanned_pdf_triggers_rapidocr_hybrid_fallback() -> None:
    scanned_pdf = _render_scanned_image_pdf(
        [
            "PAYSLIP - OCTOBER 2026",
            "Employee Name: Rohan Kapoor",
            "Employer Name: Crestline Tech Pvt Ltd",
            "Gross Salary: Rs. 1,20,000",
            "Net Pay: Rs. 98,500",
        ]
    )

    result = extract_document_ocr(
        data=scanned_pdf,
        content_type="application/pdf",
        category="income_proof",
    )

    assert result.processing_status == "ocr_completed"
    assert result.ocr_engine == "rapidocr_onnxruntime"
    assert result.raw_text is not None
    by_key = {field.field_key: field for field in result.extracted_fields}
    assert "gross_monthly_income_inr" in by_key
    assert "net_monthly_income_inr" in by_key
    assert "98,500" in by_key["net_monthly_income_inr"].final_value


def test_corrupt_image_degrades_gracefully_without_throwing() -> None:
    result = extract_document_ocr(
        data=b"\x89PNG\r\n\x1a\ncorrupt-payload",
        content_type="image/png",
        category="identity_proof",
    )
    assert result.processing_status == "failed"
    assert result.extracted_fields == []
    assert result.error_message is not None


def test_document_service_ocr_edit_accept_reject_and_bank_isolation() -> None:
    async def _run() -> None:
        cust_coll = InMemoryCustomersCollection()
        doc_coll = _OcrInMemoryDocumentsCollection()
        _seed_customer(cust_coll, "harbor", "HTC-CUST-01")
        db_mgr = _make_db_manager(cust_coll, doc_coll)
        settings = Settings(_env_file=None, JWT_SECRET_KEY=secrets.token_urlsafe(32))

        service = DocumentService(
            document_repository=DocumentRepository(database_manager=db_mgr),
            customer_repository=CustomerRepository(database_manager=db_mgr),
            storage=GridFSDocumentStorage(
                database_manager=db_mgr,
                settings=settings,
                bucket_factory=_FakeGridFSBucket,
            ),
            settings=settings,
        )

        harbor_emp = _make_employee("harbor", "HTC-2134")
        meridian_emp = _make_employee("meridian", "MCB-1001")

        pdf_bytes = _render_digital_pdf(
            [
                "Employer Name: Pinnacle Systems India",
                "Employee Name: Aarav Mehta",
                "Gross Salary: Rs. 1,10,000",
                "Net Pay: Rs. 92,400",
                "PAN: ABCDE1234F",
            ]
        )

        uploaded = await service.upload_document(
            harbor_emp,
            customer_id="HTC-CUST-01",
            category="income_proof",
            document_name="October Payslip",
            filename="payslip.pdf",
            declared_content_type="application/pdf",
            data=pdf_bytes,
        )
        doc = uploaded.document
        assert doc.processing_status == "ocr_completed"
        assert doc.ocr_review_status == "pending_review"
        assert len(doc.ocr_extracted_fields) >= 3

        # Cross-bank OCR re-run or review must fail with DocumentNotFoundError
        with pytest.raises(DocumentNotFoundError):
            await service.run_document_ocr(meridian_emp, doc.document_id)

        with pytest.raises(DocumentNotFoundError):
            await service.review_document_ocr(
                meridian_emp,
                doc.document_id,
                DocumentOcrReviewRequest(
                    fields=[
                        OcrFieldReviewPatch(
                            field_key="pan_number",
                            edited_value=None,
                            review_action="accepted",
                        )
                    ]
                ),
            )

        # Unknown field_key raises DocumentValidationError
        with pytest.raises(DocumentValidationError):
            await service.review_document_ocr(
                harbor_emp,
                doc.document_id,
                DocumentOcrReviewRequest(
                    fields=[
                        OcrFieldReviewPatch(
                            field_key="nonexistent_field",
                            edited_value="abc",
                            review_action="accepted",
                        )
                    ]
                ),
            )

        # Edit net salary, accept all others except reject pan_number
        patches = []
        for field in doc.ocr_extracted_fields:
            if field.field_key == "net_monthly_income_inr":
                patches.append(
                    OcrFieldReviewPatch(
                        field_key=field.field_key,
                        edited_value="93,000",
                        review_action="accepted",
                    )
                )
            elif field.field_key == "pan_number":
                patches.append(
                    OcrFieldReviewPatch(
                        field_key=field.field_key,
                        edited_value=None,
                        review_action="rejected",
                    )
                )
            else:
                patches.append(
                    OcrFieldReviewPatch(
                        field_key=field.field_key,
                        edited_value=None,
                        review_action="accepted",
                    )
                )

        reviewed = await service.review_document_ocr(
            harbor_emp,
            doc.document_id,
            DocumentOcrReviewRequest(fields=patches),
        )
        reviewed_doc = reviewed.document
        assert reviewed_doc.ocr_review_status == "reviewed"
        assert reviewed_doc.ocr_reviewed_by_employee_id == "HTC-2134"
        assert reviewed_doc.ocr_reviewed_at is not None

        reviewed_by_key = {f.field_key: f for f in reviewed_doc.ocr_extracted_fields}
        assert reviewed_by_key["net_monthly_income_inr"].was_edited is True
        assert reviewed_by_key["net_monthly_income_inr"].final_value == "93,000"
        assert reviewed_by_key["net_monthly_income_inr"].review_action == "accepted"
        assert reviewed_by_key["pan_number"].review_action == "rejected"

        # Re-running OCR from GridFS resets field review to pending_review with fresh extraction
        rerun = await service.run_document_ocr(harbor_emp, doc.document_id)
        assert rerun.document.processing_status == "ocr_completed"
        assert rerun.document.ocr_review_status == "pending_review"
        assert rerun.document.ocr_reviewed_by_employee_id is None

    asyncio.run(_run())


def test_legacy_document_without_ocr_fields_deserializes_cleanly() -> None:
    doc = CustomerDocumentMetadata.model_validate(
        {
            "document_id": "DOC-LEGACY01",
            "bank_id": "harbor",
            "customer_id": "HTC-CUST-01",
            "category": "identity_proof",
            "document_name": "Legacy PAN",
            "original_filename": "pan.pdf",
            "content_type": "application/pdf",
            "file_size_bytes": 1200,
            "sha256_checksum": "a" * 64,
            "storage_backend": "gridfs",
            "storage_key": "507f1f77bcf86cd799439011",
            "processing_status": "stored",
            "verification_status": "pending_review",
            "uploaded_by_employee_id": "HTC-2134",
            "uploaded_at": datetime.now(timezone.utc),
        }
    )
    assert doc.processing_status == "stored"
    assert doc.ocr_extracted_fields == []
    assert doc.ocr_review_status == "not_applicable"
