"""Bank-scoped Document Management service coordinating metadata and GridFS storage."""

from __future__ import annotations

import asyncio
import logging
from typing import Optional
import uuid

from app.core.config import Settings, get_settings
from app.core.security import normalize_bank_id
from app.models.document import (
    ALLOWED_DOCUMENT_CATEGORIES,
    CustomerDocumentMetadata,
    DocumentCategory,
    DocumentVerificationStatus,
    ExtractedOcrField,
    OcrExtractionReviewStatus,
    utc_now,
)
from app.models.employee import EmployeeDocument
from app.repositories.customer_repository import CustomerRepository
from app.repositories.document_repository import DocumentRepository, DuplicateDocumentError
from app.schemas.document import (
    DocumentDeleteResponse,
    DocumentListResponse,
    DocumentOcrResponse,
    DocumentOcrReviewRequest,
    DocumentOcrReviewResponse,
    DocumentPublic,
    DocumentReviewRequest,
    DocumentReviewResponse,
    DocumentUploadResponse,
)
from app.services.document_ocr import extract_document_ocr
from app.services.document_storage import (
    DocumentFileNotFoundError,
    DocumentStorageError,
    DocumentValidationError,
    GridFSDocumentStorage,
    RetrievedStoredFile,
    validate_and_inspect_upload,
)

logger = logging.getLogger("avenor.services.document")


class DocumentNotFoundError(LookupError):
    """Raised when a document does not exist within the authenticated employee's bank."""


class DocumentCustomerNotFoundError(LookupError):
    """Raised when the target customer does not exist within the authenticated employee's bank."""


class DuplicateDocumentUploadError(ValueError):
    """Raised when a duplicate binary checksum is uploaded for the same customer and bank."""


def _derive_ocr_review_status(fields: list[ExtractedOcrField]) -> OcrExtractionReviewStatus:
    """Compute overall pre-verification OCR review state from field dispositions."""
    if not fields:
        return "not_applicable"
    actions = {field.review_action for field in fields}
    if actions == {"rejected"}:
        return "rejected"
    if "pending" in actions:
        return "pending_review"
    return "reviewed"


def to_document_public(doc: CustomerDocumentMetadata) -> DocumentPublic:
    """Convert internal document metadata into the sanitized public API representation."""
    return DocumentPublic(
        document_id=doc.document_id,
        bank_id=doc.bank_id,
        customer_id=doc.customer_id,
        category=doc.category,
        document_name=doc.document_name,
        original_filename=doc.original_filename,
        content_type=doc.content_type,
        file_size_bytes=doc.file_size_bytes,
        sha256_checksum=doc.sha256_checksum,
        storage_backend=doc.storage_backend,
        storage_key=doc.storage_key,
        processing_status=doc.processing_status,
        verification_status=doc.verification_status,
        uploaded_by_employee_id=doc.uploaded_by_employee_id,
        uploaded_at=doc.uploaded_at,
        reviewed_by_employee_id=doc.reviewed_by_employee_id,
        reviewed_at=doc.reviewed_at,
        review_remarks=doc.review_remarks,
        ocr_engine=doc.ocr_engine,
        ocr_page_count=doc.ocr_page_count,
        ocr_raw_text=doc.ocr_raw_text,
        ocr_extracted_fields=list(doc.ocr_extracted_fields),
        ocr_review_status=doc.ocr_review_status,
        ocr_completed_at=doc.ocr_completed_at,
        ocr_reviewed_by_employee_id=doc.ocr_reviewed_by_employee_id,
        ocr_reviewed_at=doc.ocr_reviewed_at,
        ocr_error=doc.ocr_error,
        ocr_processing_ms=doc.ocr_processing_ms,
    )


class DocumentService:
    """Business logic for bank-isolated borrower document upload, listing, download, review, and deletion."""

    def __init__(
        self,
        document_repository: DocumentRepository,
        customer_repository: CustomerRepository,
        storage: GridFSDocumentStorage,
        settings: Optional[Settings] = None,
    ) -> None:
        self._document_repository = document_repository
        self._customer_repository = customer_repository
        self._storage = storage
        self._settings = settings or get_settings()

    @staticmethod
    def _clean_identifier(value: str, label: str) -> str:
        cleaned = value.strip().upper()
        if len(cleaned) < 3:
            raise DocumentValidationError(
                f"{label} must contain at least 3 non-whitespace characters."
            )
        return cleaned

    async def upload_document(
        self,
        current_employee: EmployeeDocument,
        *,
        customer_id: str,
        category: DocumentCategory,
        document_name: str,
        filename: Optional[str],
        declared_content_type: Optional[str],
        data: bytes,
    ) -> DocumentUploadResponse:
        """Validate binary content, store it in GridFS, and persist bank-scoped metadata."""
        bank_id = normalize_bank_id(current_employee.bank_id)
        cleaned_customer_id = self._clean_identifier(customer_id, "customer_id")

        if category not in ALLOWED_DOCUMENT_CATEGORIES:
            raise DocumentValidationError(f"Unsupported document category '{category}'.")

        cleaned_name = document_name.strip()
        if len(cleaned_name) < 2 or len(cleaned_name) > 160:
            raise DocumentValidationError(
                "document_name must be between 2 and 160 non-whitespace characters."
            )

        customer = await self._customer_repository.find_by_customer_id(
            bank_id=bank_id,
            customer_id=cleaned_customer_id,
        )
        if customer is None:
            raise DocumentCustomerNotFoundError(
                f"Customer '{cleaned_customer_id}' was not found in your bank."
            )

        validated = validate_and_inspect_upload(
            filename=filename,
            declared_content_type=declared_content_type,
            data=data,
            settings=self._settings,
        )

        existing = await self._document_repository.find_by_customer_and_checksum(
            bank_id=bank_id,
            customer_id=cleaned_customer_id,
            sha256_checksum=validated.sha256_checksum,
        )
        if existing is not None:
            raise DuplicateDocumentUploadError(
                f"An identical file has already been uploaded for customer '{cleaned_customer_id}' "
                f"(document {existing.document_id})."
            )

        document_id = f"DOC-{uuid.uuid4().hex[:12].upper()}"
        storage_key = await self._storage.store_file(
            validated,
            bank_id=bank_id,
            customer_id=cleaned_customer_id,
            document_id=document_id,
            category=category,
            uploaded_by_employee_id=current_employee.employee_id,
        )

        if self._settings.ocr_enabled:
            ocr_result = await asyncio.to_thread(
                extract_document_ocr,
                data=validated.data,
                content_type=validated.content_type,
                category=category,
                max_pdf_pages=self._settings.ocr_max_pdf_pages,
                pdf_render_dpi=self._settings.ocr_pdf_render_dpi,
            )
            processing_status = ocr_result.processing_status
            ocr_engine = ocr_result.ocr_engine
            ocr_page_count = ocr_result.page_count
            ocr_raw_text = ocr_result.raw_text
            ocr_extracted_fields = ocr_result.extracted_fields
            ocr_review_status = (
                "pending_review" if ocr_extracted_fields else "not_applicable"
            )
            ocr_completed_at = utc_now() if processing_status == "ocr_completed" else None
            ocr_error = ocr_result.error_message
            ocr_processing_ms = ocr_result.processing_ms
        else:
            processing_status = "ocr_unavailable"
            ocr_engine = None
            ocr_page_count = None
            ocr_raw_text = None
            ocr_extracted_fields = []
            ocr_review_status = "not_applicable"
            ocr_completed_at = None
            ocr_error = "Automated OCR is disabled by backend configuration."
            ocr_processing_ms = None

        metadata = CustomerDocumentMetadata(
            document_id=document_id,
            bank_id=bank_id,
            customer_id=cleaned_customer_id,
            category=category,
            document_name=cleaned_name,
            original_filename=validated.safe_filename,
            content_type=validated.content_type,
            file_size_bytes=validated.file_size_bytes,
            sha256_checksum=validated.sha256_checksum,
            storage_backend="gridfs",
            storage_key=storage_key,
            processing_status=processing_status,
            verification_status="pending_review",
            uploaded_by_employee_id=current_employee.employee_id,
            uploaded_at=utc_now(),
            ocr_engine=ocr_engine,
            ocr_page_count=ocr_page_count,
            ocr_raw_text=ocr_raw_text,
            ocr_extracted_fields=ocr_extracted_fields,
            ocr_review_status=ocr_review_status,
            ocr_completed_at=ocr_completed_at,
            ocr_error=ocr_error,
            ocr_processing_ms=ocr_processing_ms,
        )

        try:
            created = await self._document_repository.create_document(metadata)
        except DuplicateDocumentError as exc:
            await self._cleanup_orphan_blob(storage_key=storage_key, bank_id=bank_id)
            raise DuplicateDocumentUploadError(str(exc)) from exc
        except Exception:
            await self._cleanup_orphan_blob(storage_key=storage_key, bank_id=bank_id)
            raise

        logger.info(
            "Stored document '%s' for bank '%s' customer '%s'.",
            created.document_id,
            bank_id,
            cleaned_customer_id,
        )
        return DocumentUploadResponse(
            message="Document uploaded and stored successfully.",
            document=to_document_public(created),
        )

    async def _cleanup_orphan_blob(self, *, storage_key: str, bank_id: str) -> None:
        """Best-effort GridFS cleanup if metadata insertion fails after binary storage."""
        try:
            await self._storage.delete_file(storage_key, expected_bank_id=bank_id)
        except (DocumentFileNotFoundError, DocumentStorageError) as exc:
            logger.warning(
                "Orphaned GridFS cleanup failed for storage_key '%s' (%s).",
                storage_key,
                type(exc).__name__,
            )

    async def list_documents(
        self,
        current_employee: EmployeeDocument,
        *,
        customer_id: Optional[str] = None,
        category: Optional[DocumentCategory] = None,
        verification_status: Optional[DocumentVerificationStatus] = None,
        page: int = 1,
        page_size: int = 50,
        verify_customer_exists: bool = False,
    ) -> DocumentListResponse:
        """List bank-scoped documents with optional customer, category, status, and page filters."""
        bank_id = normalize_bank_id(current_employee.bank_id)
        cleaned_customer_id: Optional[str] = None
        if customer_id is not None and customer_id.strip():
            cleaned_customer_id = self._clean_identifier(customer_id, "customer_id")
            if verify_customer_exists:
                customer = await self._customer_repository.find_by_customer_id(
                    bank_id=bank_id,
                    customer_id=cleaned_customer_id,
                )
                if customer is None:
                    raise DocumentCustomerNotFoundError(
                        f"Customer '{cleaned_customer_id}' was not found in your bank."
                    )

        docs, total = await self._document_repository.list_paginated_by_bank(
            bank_id=bank_id,
            customer_id=cleaned_customer_id,
            category=category,
            verification_status=verification_status,
            page=page,
            page_size=page_size,
        )
        return DocumentListResponse(
            bank_id=bank_id,
            customer_id=cleaned_customer_id,
            total=total,
            page=page,
            page_size=page_size,
            documents=[to_document_public(doc) for doc in docs],
        )

    async def get_document(
        self,
        current_employee: EmployeeDocument,
        document_id: str,
    ) -> DocumentPublic:
        """Fetch one document metadata record strictly scoped to the authenticated employee's bank."""
        bank_id = normalize_bank_id(current_employee.bank_id)
        cleaned_doc_id = self._clean_identifier(document_id, "document_id")
        doc = await self._document_repository.find_by_document_id(
            bank_id=bank_id,
            document_id=cleaned_doc_id,
        )
        if doc is None:
            raise DocumentNotFoundError(
                f"Document '{cleaned_doc_id}' was not found in your bank."
            )
        return to_document_public(doc)

    async def download_document(
        self,
        current_employee: EmployeeDocument,
        document_id: str,
    ) -> tuple[DocumentPublic, RetrievedStoredFile]:
        """Fetch metadata and verified binary payload from GridFS for the owning bank."""
        bank_id = normalize_bank_id(current_employee.bank_id)
        cleaned_doc_id = self._clean_identifier(document_id, "document_id")
        doc = await self._document_repository.find_by_document_id(
            bank_id=bank_id,
            document_id=cleaned_doc_id,
        )
        if doc is None:
            raise DocumentNotFoundError(
                f"Document '{cleaned_doc_id}' was not found in your bank."
            )
        stored = await self._storage.retrieve_file(
            doc.storage_key,
            expected_bank_id=bank_id,
        )
        return to_document_public(doc), stored

    async def review_document(
        self,
        current_employee: EmployeeDocument,
        document_id: str,
        payload: DocumentReviewRequest,
    ) -> DocumentReviewResponse:
        """Record officer verification decision and remarks for a bank-scoped document."""
        bank_id = normalize_bank_id(current_employee.bank_id)
        cleaned_doc_id = self._clean_identifier(document_id, "document_id")
        updated = await self._document_repository.update_review(
            bank_id=bank_id,
            document_id=cleaned_doc_id,
            verification_status=payload.verification_status,
            reviewed_by_employee_id=current_employee.employee_id,
            reviewed_at=utc_now(),
            review_remarks=payload.review_remarks,
        )
        if updated is None:
            raise DocumentNotFoundError(
                f"Document '{cleaned_doc_id}' was not found in your bank."
            )
        return DocumentReviewResponse(
            message=f"Document '{updated.document_id}' marked as {updated.verification_status}.",
            document=to_document_public(updated),
        )

    async def run_document_ocr(
        self,
        current_employee: EmployeeDocument,
        document_id: str,
    ) -> DocumentOcrResponse:
        """Fetch stored GridFS bytes and execute/re-run real Automated OCR on demand."""
        bank_id = normalize_bank_id(current_employee.bank_id)
        cleaned_doc_id = self._clean_identifier(document_id, "document_id")
        doc = await self._document_repository.find_by_document_id(
            bank_id=bank_id,
            document_id=cleaned_doc_id,
        )
        if doc is None:
            raise DocumentNotFoundError(
                f"Document '{cleaned_doc_id}' was not found in your bank."
            )

        stored = await self._storage.retrieve_file(
            doc.storage_key,
            expected_bank_id=bank_id,
        )

        if not self._settings.ocr_enabled:
            updated = await self._document_repository.update_ocr_result(
                bank_id=bank_id,
                document_id=cleaned_doc_id,
                processing_status="ocr_unavailable",
                ocr_engine=None,
                ocr_page_count=None,
                ocr_raw_text=None,
                ocr_extracted_fields=[],
                ocr_review_status="not_applicable",
                ocr_completed_at=None,
                ocr_error="Automated OCR is disabled by backend configuration.",
                ocr_processing_ms=None,
            )
            if updated is None:
                raise DocumentNotFoundError(
                    f"Document '{cleaned_doc_id}' was not found in your bank."
                )
            return DocumentOcrResponse(
                message="Automated OCR is disabled by backend configuration.",
                document=to_document_public(updated),
            )

        ocr_result = await asyncio.to_thread(
            extract_document_ocr,
            data=stored.data,
            content_type=doc.content_type,
            category=doc.category,
            max_pdf_pages=self._settings.ocr_max_pdf_pages,
            pdf_render_dpi=self._settings.ocr_pdf_render_dpi,
        )
        updated = await self._document_repository.update_ocr_result(
            bank_id=bank_id,
            document_id=cleaned_doc_id,
            processing_status=ocr_result.processing_status,
            ocr_engine=ocr_result.ocr_engine,
            ocr_page_count=ocr_result.page_count,
            ocr_raw_text=ocr_result.raw_text,
            ocr_extracted_fields=ocr_result.extracted_fields,
            ocr_review_status=(
                "pending_review" if ocr_result.extracted_fields else "not_applicable"
            ),
            ocr_completed_at=(
                utc_now() if ocr_result.processing_status == "ocr_completed" else None
            ),
            ocr_error=ocr_result.error_message,
            ocr_processing_ms=ocr_result.processing_ms,
        )
        if updated is None:
            raise DocumentNotFoundError(
                f"Document '{cleaned_doc_id}' was not found in your bank."
            )

        msg = (
            f"OCR extracted {len(updated.ocr_extracted_fields)} structured field(s)."
            if updated.processing_status == "ocr_completed"
            else (updated.ocr_error or "OCR processing did not complete.")
        )
        return DocumentOcrResponse(
            message=msg,
            document=to_document_public(updated),
        )

    async def review_document_ocr(
        self,
        current_employee: EmployeeDocument,
        document_id: str,
        payload: DocumentOcrReviewRequest,
    ) -> DocumentOcrReviewResponse:
        """Apply employee edits and accept/reject dispositions to OCR-extracted fields."""
        bank_id = normalize_bank_id(current_employee.bank_id)
        cleaned_doc_id = self._clean_identifier(document_id, "document_id")
        doc = await self._document_repository.find_by_document_id(
            bank_id=bank_id,
            document_id=cleaned_doc_id,
        )
        if doc is None:
            raise DocumentNotFoundError(
                f"Document '{cleaned_doc_id}' was not found in your bank."
            )
        if not doc.ocr_extracted_fields:
            raise DocumentValidationError(
                f"Document '{cleaned_doc_id}' has no OCR-extracted fields to review."
            )

        existing_keys = {field.field_key for field in doc.ocr_extracted_fields}
        patches_by_key = {}
        for patch in payload.fields:
            if patch.field_key not in existing_keys:
                raise DocumentValidationError(
                    f"Unknown OCR field '{patch.field_key}' for document '{cleaned_doc_id}'."
                )
            patches_by_key[patch.field_key] = patch

        updated_fields: list[ExtractedOcrField] = []
        for field in doc.ocr_extracted_fields:
            patch = patches_by_key.get(field.field_key)
            if patch is None:
                updated_fields.append(field)
                continue

            if "edited_value" in patch.model_fields_set:
                next_edited = patch.edited_value
                if next_edited is not None and next_edited != field.extracted_value:
                    was_edited = True
                    edited_value = next_edited
                    final_value = next_edited
                else:
                    was_edited = False
                    edited_value = None
                    final_value = field.extracted_value
            else:
                was_edited = field.was_edited
                edited_value = field.edited_value
                final_value = field.final_value

            updated_fields.append(
                field.model_copy(
                    update={
                        "edited_value": edited_value,
                        "final_value": final_value,
                        "review_action": patch.review_action,
                        "was_edited": was_edited,
                    }
                )
            )

        next_status = _derive_ocr_review_status(updated_fields)
        updated = await self._document_repository.update_ocr_review(
            bank_id=bank_id,
            document_id=cleaned_doc_id,
            ocr_extracted_fields=updated_fields,
            ocr_review_status=next_status,
            ocr_reviewed_by_employee_id=current_employee.employee_id,
            ocr_reviewed_at=utc_now(),
        )
        if updated is None:
            raise DocumentNotFoundError(
                f"Document '{cleaned_doc_id}' was not found in your bank."
            )
        return DocumentOcrReviewResponse(
            message=f"Saved OCR field review ({updated.ocr_review_status}) for '{updated.document_id}'.",
            document=to_document_public(updated),
        )

    async def delete_document(
        self,
        current_employee: EmployeeDocument,
        document_id: str,
    ) -> DocumentDeleteResponse:
        """Delete a document binary from GridFS and remove its bank-scoped metadata record."""
        bank_id = normalize_bank_id(current_employee.bank_id)
        cleaned_doc_id = self._clean_identifier(document_id, "document_id")
        existing = await self._document_repository.find_by_document_id(
            bank_id=bank_id,
            document_id=cleaned_doc_id,
        )
        if existing is None:
            raise DocumentNotFoundError(
                f"Document '{cleaned_doc_id}' was not found in your bank."
            )

        try:
            await self._storage.delete_file(
                existing.storage_key,
                expected_bank_id=bank_id,
            )
        except DocumentFileNotFoundError:
            logger.warning(
                "GridFS binary '%s' already missing while deleting metadata '%s'.",
                existing.storage_key,
                existing.document_id,
            )

        await self._document_repository.delete_document(
            bank_id=bank_id,
            document_id=existing.document_id,
        )
        return DocumentDeleteResponse(
            message="Document deleted successfully.",
            document_id=existing.document_id,
            customer_id=existing.customer_id,
            bank_id=bank_id,
        )
