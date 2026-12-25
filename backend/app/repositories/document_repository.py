"""Bank-scoped MongoDB repository for customer document metadata."""

from __future__ import annotations

import asyncio
from datetime import datetime
import logging
from typing import Any, Optional

from pymongo import ASCENDING, DESCENDING, ReturnDocument
from pymongo.asynchronous.collection import AsyncCollection
from pymongo.errors import DuplicateKeyError, PyMongoError

from app.core.database import DatabaseManager, db_manager
from app.models.document import (
    DOCUMENT_INDEX_MODELS,
    DOCUMENTS_COLLECTION,
    CustomerDocumentMetadata,
    ExtractedOcrField,
    OcrExtractionReviewStatus,
    document_bank_filter,
)
from app.repositories.employee_repository import RepositoryUnavailableError

logger = logging.getLogger("avenor.repositories.document")


class DuplicateDocumentError(ValueError):
    """Raised when a document_id or customer SHA-256 checksum already exists in a bank."""


def _deserialize_document(
    raw_doc: Optional[dict[str, Any]],
) -> Optional[CustomerDocumentMetadata]:
    """Strip MongoDB's internal _id before strict Pydantic model validation."""
    if raw_doc is None:
        return None
    cleaned = dict(raw_doc)
    cleaned.pop("_id", None)
    return CustomerDocumentMetadata.model_validate(cleaned)


class DocumentRepository:
    """Data access layer for bank-isolated customer document metadata in avenor_db.documents."""

    def __init__(self, database_manager: DatabaseManager = db_manager) -> None:
        self._db_manager = database_manager
        self._indexes_initialized = False
        self._index_lock = asyncio.Lock()

    def _get_collection(self) -> AsyncCollection:
        if not self._db_manager.is_initialized:
            raise RepositoryUnavailableError("MongoDB connection is not initialized.")
        try:
            db = self._db_manager.get_database()
        except RuntimeError as exc:
            raise RepositoryUnavailableError("MongoDB connection is not initialized.") from exc
        return db[DOCUMENTS_COLLECTION]

    async def ensure_indexes(self) -> None:
        """Create compound bank-scoped document indexes idempotently once per repository instance."""
        if self._indexes_initialized:
            return
        async with self._index_lock:
            if self._indexes_initialized:
                return
            collection = self._get_collection()
            try:
                await collection.create_indexes(DOCUMENT_INDEX_MODELS)
                self._indexes_initialized = True
                logger.info("Initialized document indexes on '%s'.", DOCUMENTS_COLLECTION)
            except PyMongoError as exc:
                logger.warning("Failed to initialize document indexes (%s).", type(exc).__name__)
                raise RepositoryUnavailableError(
                    f"Database index initialization failed ({type(exc).__name__})."
                ) from exc

    async def find_by_document_id(
        self,
        bank_id: str,
        document_id: str,
    ) -> Optional[CustomerDocumentMetadata]:
        """Fetch one document metadata record strictly scoped to bank_id."""
        await self.ensure_indexes()
        collection = self._get_collection()
        query = document_bank_filter(bank_id=bank_id, document_id=document_id)
        try:
            doc = await collection.find_one(query)
        except PyMongoError as exc:
            logger.warning("Document lookup failed (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database lookup failed ({type(exc).__name__})."
            ) from exc
        return _deserialize_document(doc)

    async def find_by_customer_and_checksum(
        self,
        bank_id: str,
        customer_id: str,
        sha256_checksum: str,
    ) -> Optional[CustomerDocumentMetadata]:
        """Check whether a customer within a bank already has an identical SHA-256 checksum."""
        await self.ensure_indexes()
        collection = self._get_collection()
        query = document_bank_filter(
            bank_id=bank_id,
            customer_id=customer_id,
            sha256_checksum=sha256_checksum,
        )
        try:
            doc = await collection.find_one(query)
        except PyMongoError as exc:
            logger.warning("Document checksum lookup failed (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database lookup failed ({type(exc).__name__})."
            ) from exc
        return _deserialize_document(doc)

    async def list_paginated_by_bank(
        self,
        bank_id: str,
        *,
        customer_id: Optional[str] = None,
        category: Optional[str] = None,
        verification_status: Optional[str] = None,
        page: int = 1,
        page_size: int = 50,
    ) -> tuple[list[CustomerDocumentMetadata], int]:
        """Return bank-scoped, filtered, paginated document metadata plus total matched count."""
        await self.ensure_indexes()
        collection = self._get_collection()

        query: dict[str, Any] = document_bank_filter(bank_id=bank_id, customer_id=customer_id)
        if category:
            query["category"] = category
        if verification_status:
            query["verification_status"] = verification_status

        skip = (max(1, page) - 1) * page_size
        try:
            total = int(await collection.count_documents(query))
            cursor = (
                collection.find(query)
                .sort([("uploaded_at", DESCENDING), ("document_id", ASCENDING)])
                .skip(skip)
                .limit(page_size)
            )
            docs = await cursor.to_list(length=page_size)
            return [
                model
                for raw in docs
                if (model := _deserialize_document(raw)) is not None
            ], total
        except PyMongoError as exc:
            logger.warning("Document paginated query failed (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database lookup failed ({type(exc).__name__})."
            ) from exc

    async def create_document(
        self,
        document: CustomerDocumentMetadata,
    ) -> CustomerDocumentMetadata:
        """Persist new customer document metadata scoped to document.bank_id."""
        await self.ensure_indexes()
        collection = self._get_collection()
        try:
            await collection.insert_one(document.to_mongo_document())
            return document
        except DuplicateKeyError as exc:
            raise DuplicateDocumentError(
                "An identical document file or document_id already exists for this customer."
            ) from exc
        except PyMongoError as exc:
            logger.warning("Document insert failed (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database write failed ({type(exc).__name__})."
            ) from exc

    async def update_review(
        self,
        bank_id: str,
        document_id: str,
        *,
        verification_status: str,
        reviewed_by_employee_id: str,
        reviewed_at: datetime,
        review_remarks: Optional[str],
    ) -> Optional[CustomerDocumentMetadata]:
        """Update verification status and audit metadata for a bank-scoped document."""
        await self.ensure_indexes()
        collection = self._get_collection()
        query = document_bank_filter(bank_id=bank_id, document_id=document_id)
        update = {
            "$set": {
                "verification_status": verification_status,
                "reviewed_by_employee_id": reviewed_by_employee_id.strip(),
                "reviewed_at": reviewed_at,
                "review_remarks": review_remarks,
            }
        }
        try:
            updated = await collection.find_one_and_update(
                query,
                update,
                return_document=ReturnDocument.AFTER,
            )
        except PyMongoError as exc:
            logger.warning("Document review update failed (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database update failed ({type(exc).__name__})."
            ) from exc
        return _deserialize_document(updated)

    async def update_ocr_result(
        self,
        bank_id: str,
        document_id: str,
        *,
        processing_status: str,
        ocr_engine: Optional[str],
        ocr_page_count: Optional[int],
        ocr_raw_text: Optional[str],
        ocr_extracted_fields: list[ExtractedOcrField],
        ocr_review_status: OcrExtractionReviewStatus,
        ocr_completed_at: Optional[datetime],
        ocr_error: Optional[str],
        ocr_processing_ms: Optional[int],
    ) -> Optional[CustomerDocumentMetadata]:
        """Persist real OCR extraction results onto a bank-scoped document record."""
        await self.ensure_indexes()
        collection = self._get_collection()
        query = document_bank_filter(bank_id=bank_id, document_id=document_id)
        update = {
            "$set": {
                "processing_status": processing_status,
                "ocr_engine": ocr_engine,
                "ocr_page_count": ocr_page_count,
                "ocr_raw_text": ocr_raw_text,
                "ocr_extracted_fields": [
                    field.model_dump(mode="python") for field in ocr_extracted_fields
                ],
                "ocr_review_status": ocr_review_status,
                "ocr_completed_at": ocr_completed_at,
                "ocr_reviewed_by_employee_id": None,
                "ocr_reviewed_at": None,
                "ocr_error": ocr_error,
                "ocr_processing_ms": ocr_processing_ms,
            }
        }
        try:
            updated = await collection.find_one_and_update(
                query,
                update,
                return_document=ReturnDocument.AFTER,
            )
        except PyMongoError as exc:
            logger.warning("Document OCR update failed (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database update failed ({type(exc).__name__})."
            ) from exc
        return _deserialize_document(updated)

    async def update_ocr_review(
        self,
        bank_id: str,
        document_id: str,
        *,
        ocr_extracted_fields: list[ExtractedOcrField],
        ocr_review_status: OcrExtractionReviewStatus,
        ocr_reviewed_by_employee_id: str,
        ocr_reviewed_at: datetime,
    ) -> Optional[CustomerDocumentMetadata]:
        """Persist officer edits and accept/reject dispositions for extracted OCR fields."""
        await self.ensure_indexes()
        collection = self._get_collection()
        query = document_bank_filter(bank_id=bank_id, document_id=document_id)
        update = {
            "$set": {
                "ocr_extracted_fields": [
                    field.model_dump(mode="python") for field in ocr_extracted_fields
                ],
                "ocr_review_status": ocr_review_status,
                "ocr_reviewed_by_employee_id": ocr_reviewed_by_employee_id.strip(),
                "ocr_reviewed_at": ocr_reviewed_at,
            }
        }
        try:
            updated = await collection.find_one_and_update(
                query,
                update,
                return_document=ReturnDocument.AFTER,
            )
        except PyMongoError as exc:
            logger.warning("Document OCR review update failed (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database update failed ({type(exc).__name__})."
            ) from exc
        return _deserialize_document(updated)

    async def delete_document(
        self,
        bank_id: str,
        document_id: str,
    ) -> Optional[CustomerDocumentMetadata]:
        """Delete one bank-scoped document metadata record atomically and return it."""
        await self.ensure_indexes()
        collection = self._get_collection()
        query = document_bank_filter(bank_id=bank_id, document_id=document_id)
        try:
            deleted = await collection.find_one_and_delete(query)
        except PyMongoError as exc:
            logger.warning("Document delete failed (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database delete failed ({type(exc).__name__})."
            ) from exc
        return _deserialize_document(deleted)
