"""Offline unit tests for AVENOR Phase 2.1 document metadata models and GridFS storage foundation."""

from __future__ import annotations

import asyncio
from datetime import datetime, timezone
import hashlib
from types import SimpleNamespace
from typing import Any, Optional

from bson import ObjectId
from gridfs.errors import NoFile
from pydantic import ValidationError
import pytest
from pymongo.errors import PyMongoError

from app.core.config import Settings
from app.core.security import BankIsolationError
from app.models.document import (
    ALLOWED_DOCUMENT_CATEGORIES,
    DOCUMENTS_COLLECTION,
    DOCUMENT_GRIDFS_BUCKET,
    DOCUMENT_INDEX_MODELS,
    MAX_DOCUMENT_FILE_SIZE_BYTES,
    CustomerDocumentMetadata,
    document_bank_filter,
)
from app.schemas.document import (
    DocumentListResponse,
    DocumentPublic,
    DocumentReviewRequest,
    DocumentUploadResponse,
)
from app.services.document_storage import (
    DocumentFileNotFoundError,
    DocumentStorageError,
    DocumentValidationError,
    GridFSDocumentStorage,
    compute_sha256_checksum,
    detect_file_signature,
    is_duplicate_checksum,
    sanitize_filename,
    validate_and_inspect_upload,
)


_PDF_BYTES = b"%PDF-1.7\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n"
_PNG_BYTES = b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01"
_JPEG_BYTES = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00\xff\xd9"
_WEBP_BYTES = b"RIFF\x24\x00\x00\x00WEBPVP8 \x18\x00\x00\x00"


class _FakeGridOut:
    def __init__(self, *, filename: str, data: bytes, metadata: dict[str, Any]) -> None:
        self.filename = filename
        self._data = data
        self.metadata = metadata

    async def read(self) -> bytes:
        return self._data


class _FakeGridFSBucket:
    def __init__(self, database: Any, *, bucket_name: str) -> None:
        self.database = database
        self.bucket_name = bucket_name
        if not hasattr(database, "_gridfs_store"):
            database._gridfs_store = {}
        self.store: dict[ObjectId, _FakeGridOut] = database._gridfs_store

    async def upload_from_stream(
        self,
        filename: str,
        source: Any,
        *,
        metadata: Optional[dict[str, Any]] = None,
    ) -> ObjectId:
        file_id = ObjectId()
        payload = source.read()
        self.store[file_id] = _FakeGridOut(
            filename=filename,
            data=payload,
            metadata=dict(metadata or {}),
        )
        return file_id

    async def open_download_stream(self, file_id: ObjectId) -> _FakeGridOut:
        if file_id not in self.store:
            raise NoFile(f"Missing {file_id}")
        return self.store[file_id]

    async def delete(self, file_id: ObjectId) -> None:
        if file_id not in self.store:
            raise NoFile(f"Missing {file_id}")
        del self.store[file_id]


class _FakeDatabase:
    def __init__(self) -> None:
        self._gridfs_store: dict[ObjectId, _FakeGridOut] = {}


class _FakeDatabaseManager:
    def __init__(self, initialized: bool = True) -> None:
        self.is_initialized = initialized
        self._db = _FakeDatabase()

    def get_database(self) -> _FakeDatabase:
        if not self.is_initialized:
            raise RuntimeError("Database is not initialized.")
        return self._db


class _FailingGridFSBucket:
    def __init__(self, database: Any, *, bucket_name: str) -> None:
        pass

    async def upload_from_stream(self, *args: Any, **kwargs: Any) -> ObjectId:
        raise PyMongoError("Simulated Atlas outage")

    async def open_download_stream(self, file_id: ObjectId) -> Any:
        raise PyMongoError("Simulated Atlas read failure")


def test_document_settings_and_constants_defaults() -> None:
    settings = Settings()
    assert settings.document_max_file_size_bytes == 10 * 1024 * 1024
    assert MAX_DOCUMENT_FILE_SIZE_BYTES == 10 * 1024 * 1024
    assert settings.document_allowed_extensions == (".pdf", ".png", ".jpg", ".jpeg", ".webp")
    assert settings.document_allowed_mime_types == (
        "application/pdf",
        "image/png",
        "image/jpeg",
        "image/webp",
    )
    assert settings.document_gridfs_bucket_name == "customer_documents"
    assert DOCUMENTS_COLLECTION == "documents"
    assert DOCUMENT_GRIDFS_BUCKET == "customer_documents"


def test_document_metadata_categories_and_index_definitions() -> None:
    expected_categories = {
        "identity_proof",
        "address_proof",
        "income_proof",
        "bank_statement",
        "employment_proof",
        "other_supporting_documents",
    }
    assert set(ALLOWED_DOCUMENT_CATEGORIES) == expected_categories

    checksum = hashlib.sha256(_PDF_BYTES).hexdigest()
    for category in ALLOWED_DOCUMENT_CATEGORIES:
        doc = CustomerDocumentMetadata(
            document_id="doc-001",
            bank_id="Harbor",
            customer_id="htc-1001",
            category=category,
            document_name="PAN Card",
            original_filename="pan_card.pdf",
            content_type="application/pdf",
            file_size_bytes=len(_PDF_BYTES),
            sha256_checksum=checksum.upper(),
            storage_key=str(ObjectId()),
            uploaded_by_employee_id="HTC-2134",
        )
        assert doc.bank_id == "harbor"
        assert doc.customer_id == "HTC-1001"
        assert doc.document_id == "DOC-001"
        assert doc.sha256_checksum == checksum
        assert doc.storage_backend == "gridfs"
        assert doc.processing_status == "stored"
        assert doc.verification_status == "pending_review"

    with pytest.raises(ValidationError):
        CustomerDocumentMetadata(
            document_id="doc-bad-cat",
            bank_id="harbor",
            customer_id="HTC-1001",
            category="tax_audit_unknown",  # type: ignore[arg-type]
            document_name="Bad Category",
            original_filename="doc.pdf",
            content_type="application/pdf",
            file_size_bytes=len(_PDF_BYTES),
            sha256_checksum=checksum,
            storage_key=str(ObjectId()),
            uploaded_by_employee_id="HTC-2134",
        )

    index_names = {idx.document["name"]: idx.document for idx in DOCUMENT_INDEX_MODELS}
    assert set(index_names) == {
        "uq_bank_document_id",
        "idx_bank_customer_uploaded_at",
        "uq_bank_customer_sha256",
    }
    assert index_names["uq_bank_document_id"]["unique"] is True
    assert index_names["uq_bank_customer_sha256"]["unique"] is True
    assert "unique" not in index_names["idx_bank_customer_uploaded_at"]


def test_document_schemas_and_bank_filter() -> None:
    checksum = compute_sha256_checksum(_PDF_BYTES)
    now = datetime.now(timezone.utc)
    public = DocumentPublic(
        document_id="DOC-100",
        bank_id="meridian",
        customer_id="MCB-0001",
        category="income_proof",
        document_name="Salary Slip",
        original_filename="salary_slip.pdf",
        content_type="application/pdf",
        file_size_bytes=len(_PDF_BYTES),
        sha256_checksum=checksum,
        storage_backend="gridfs",
        storage_key=str(ObjectId()),
        processing_status="stored",
        verification_status="pending_review",
        uploaded_by_employee_id="MCB-101",
        uploaded_at=now,
    )
    list_resp = DocumentListResponse(
        bank_id="meridian",
        customer_id="MCB-0001",
        total=1,
        documents=[public],
    )
    upload_resp = DocumentUploadResponse(message="Stored", document=public)
    review_req = DocumentReviewRequest(verification_status="verified", review_remarks="  Looks good  ")

    assert list_resp.total == 1
    assert upload_resp.document.document_id == "DOC-100"
    assert review_req.review_remarks == "Looks good"

    scoped = document_bank_filter(
        "Harbor",
        customer_id="htc-001",
        document_id="doc-001",
        sha256_checksum=checksum.upper(),
    )
    assert scoped == {
        "bank_id": "harbor",
        "customer_id": "HTC-001",
        "document_id": "DOC-001",
        "sha256_checksum": checksum,
    }


def test_sanitize_filename_strips_paths_and_rejects_traversal() -> None:
    safe, ext = sanitize_filename(r"C:\fakepath\My Salary Slip (Jan 2026).PDF")
    assert safe == "My_Salary_Slip_Jan_2026.pdf"
    assert ext == ".pdf"

    safe_posix, ext_posix = sanitize_filename("/tmp/uploads/aadhaar front.png")
    assert safe_posix == "aadhaar_front.png"
    assert ext_posix == ".png"

    safe_posix_rel, ext_posix_rel = sanitize_filename("../../secret.pdf")
    assert safe_posix_rel == "secret.pdf"
    assert ext_posix_rel == ".pdf"

    for bad_name in [None, "", "   ", ".", "..", "../..", "evil..pdf", "doc\x00.pdf", "script.exe", "notes.txt"]:
        with pytest.raises(DocumentValidationError):
            sanitize_filename(bad_name)


def test_validate_and_inspect_upload_formats_sizes_and_spoofing() -> None:
    # Valid formats
    for fname, mime, payload in [
        ("kyc.pdf", "application/pdf", _PDF_BYTES),
        ("front.png", "image/png", _PNG_BYTES),
        ("photo.jpg", "image/jpeg", _JPEG_BYTES),
        ("photo.jpeg", "image/jpeg", _JPEG_BYTES),
        ("scan.webp", "image/webp", _WEBP_BYTES),
    ]:
        validated = validate_and_inspect_upload(
            filename=fname,
            declared_content_type=mime,
            data=payload,
        )
        assert validated.content_type == mime
        assert validated.file_size_bytes == len(payload)
        assert validated.sha256_checksum == compute_sha256_checksum(payload)

    # Empty upload rejected
    with pytest.raises(DocumentValidationError, match="empty"):
        validate_and_inspect_upload(filename="doc.pdf", declared_content_type="application/pdf", data=b"")

    # Size limit (> 10 MB) rejected, exact 10 MB accepted
    settings = Settings()
    max_pdf = b"%PDF-1.7\n" + b"A" * (settings.document_max_file_size_bytes - len(b"%PDF-1.7\n"))
    accepted_max = validate_and_inspect_upload(
        filename="max_limit.pdf",
        declared_content_type="application/pdf",
        data=max_pdf,
        settings=settings,
    )
    assert accepted_max.file_size_bytes == settings.document_max_file_size_bytes

    oversized = max_pdf + b"B"
    with pytest.raises(DocumentValidationError, match="10 MB"):
        validate_and_inspect_upload(
            filename="too_big.pdf",
            declared_content_type="application/pdf",
            data=oversized,
            settings=settings,
        )

    # MIME vs extension mismatch rejected
    with pytest.raises(DocumentValidationError, match="does not match extension"):
        validate_and_inspect_upload(
            filename="scan.png",
            declared_content_type="application/pdf",
            data=_PNG_BYTES,
        )

    # Disallowed declared MIME rejected
    with pytest.raises(DocumentValidationError, match="Unsupported declared MIME"):
        validate_and_inspect_upload(
            filename="scan.pdf",
            declared_content_type="text/html",
            data=_PDF_BYTES,
        )

    # Spoofed magic bytes rejected (EXE or plain text masquerading as PDF/PNG)
    with pytest.raises(DocumentValidationError, match="File signature does not match"):
        validate_and_inspect_upload(
            filename="malware.pdf",
            declared_content_type="application/pdf",
            data=b"MZ\x90\x00not_actually_a_pdf",
        )

    # Valid PNG bytes renamed as .pdf rejected
    with pytest.raises(DocumentValidationError, match="does not match expected format"):
        validate_and_inspect_upload(
            filename="fake.pdf",
            declared_content_type="application/pdf",
            data=_PNG_BYTES,
        )

    assert detect_file_signature(b"plain text") is None


def test_checksum_and_duplicate_detection() -> None:
    digest = compute_sha256_checksum(_PDF_BYTES)
    assert len(digest) == 64
    assert digest == compute_sha256_checksum(_PDF_BYTES)
    assert is_duplicate_checksum([digest.upper()], digest) is True
    assert is_duplicate_checksum([compute_sha256_checksum(_PNG_BYTES)], digest) is False


def test_gridfs_storage_roundtrip_isolation_and_error_handling() -> None:
    db_mgr = _FakeDatabaseManager(initialized=True)
    storage = GridFSDocumentStorage(database_manager=db_mgr, bucket_factory=_FakeGridFSBucket)

    validated = validate_and_inspect_upload(
        filename="../../my_pan_card.pdf",
        declared_content_type="application/pdf",
        data=_PDF_BYTES,
    )

    storage_key = asyncio.run(
        storage.store_file(
            validated,
            bank_id="Harbor",
            customer_id="htc-0001",
            document_id="doc-500",
            category="identity_proof",
            uploaded_by_employee_id="HTC-2134",
        )
    )
    assert ObjectId.is_valid(storage_key)

    retrieved = asyncio.run(storage.retrieve_file(storage_key, expected_bank_id="harbor"))
    assert retrieved.storage_key == storage_key
    assert retrieved.filename == "my_pan_card.pdf"
    assert retrieved.content_type == "application/pdf"
    assert retrieved.file_size_bytes == len(_PDF_BYTES)
    assert retrieved.sha256_checksum == validated.sha256_checksum
    assert retrieved.data == _PDF_BYTES

    # Cross-bank retrieval and deletion must fail with BankIsolationError
    with pytest.raises(BankIsolationError):
        asyncio.run(storage.retrieve_file(storage_key, expected_bank_id="meridian"))

    with pytest.raises(BankIsolationError):
        asyncio.run(storage.delete_file(storage_key, expected_bank_id="pinnacle"))

    # Owning bank can delete; subsequent retrieval raises DocumentFileNotFoundError
    asyncio.run(storage.delete_file(storage_key, expected_bank_id="harbor"))
    with pytest.raises(DocumentFileNotFoundError):
        asyncio.run(storage.retrieve_file(storage_key, expected_bank_id="harbor"))

    # Malformed or empty storage keys raise DocumentFileNotFoundError
    for bad_key in ["", "not-an-object-id"]:
        with pytest.raises(DocumentFileNotFoundError):
            asyncio.run(storage.retrieve_file(bad_key, expected_bank_id="harbor"))

    # Uninitialized database manager raises DocumentStorageError
    uninit_storage = GridFSDocumentStorage(
        database_manager=_FakeDatabaseManager(initialized=False),
        bucket_factory=_FakeGridFSBucket,
    )
    with pytest.raises(DocumentStorageError, match="not initialized"):
        asyncio.run(
            uninit_storage.store_file(
                validated,
                bank_id="harbor",
                customer_id="HTC-0001",
                document_id="DOC-501",
                category="identity_proof",
                uploaded_by_employee_id="HTC-2134",
            )
        )

    # PyMongo failure wraps cleanly into DocumentStorageError
    failing_storage = GridFSDocumentStorage(
        database_manager=db_mgr,
        bucket_factory=_FailingGridFSBucket,
    )
    with pytest.raises(DocumentStorageError, match="GridFS write failed"):
        asyncio.run(
            failing_storage.store_file(
                validated,
                bank_id="harbor",
                customer_id="HTC-0001",
                document_id="DOC-502",
                category="identity_proof",
                uploaded_by_employee_id="HTC-2134",
            )
        )
    with pytest.raises(DocumentStorageError, match="GridFS read failed"):
        asyncio.run(
            failing_storage.retrieve_file(str(ObjectId()), expected_bank_id="harbor")
        )
