"""Bank-scoped MongoDB repository for credit assessment records."""

from __future__ import annotations

import asyncio
from datetime import datetime
import logging
from typing import Any, Optional

from pymongo import ASCENDING, DESCENDING, ReturnDocument
from pymongo.asynchronous.collection import AsyncCollection
from pymongo.errors import DuplicateKeyError, PyMongoError

from app.core.database import DatabaseManager, db_manager
from app.models.assessment import (
    ASSESSMENT_INDEX_MODELS,
    ASSESSMENTS_COLLECTION,
    AssessmentDocument,
    assessment_bank_filter,
)
from app.repositories.employee_repository import RepositoryUnavailableError

logger = logging.getLogger("avenor.repositories.assessment")


class DuplicateAssessmentError(ValueError):
    """Raised when an assessment case_id already exists within a bank."""


def _deserialize_assessment(
    raw_doc: Optional[dict[str, Any]],
) -> Optional[AssessmentDocument]:
    """Strip MongoDB's internal _id before strict Pydantic model validation."""
    if raw_doc is None:
        return None
    cleaned = dict(raw_doc)
    cleaned.pop("_id", None)
    return AssessmentDocument.model_validate(cleaned)


class AssessmentRepository:
    """Data access layer for bank-isolated credit assessments in avenor_db.assessments."""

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
        return db[ASSESSMENTS_COLLECTION]

    async def ensure_indexes(self) -> None:
        """Create compound bank-scoped assessment indexes idempotently once per instance."""
        if self._indexes_initialized:
            return
        async with self._index_lock:
            if self._indexes_initialized:
                return
            collection = self._get_collection()
            try:
                await collection.create_indexes(ASSESSMENT_INDEX_MODELS)
                self._indexes_initialized = True
                logger.info("Initialized assessment indexes on '%s'.", ASSESSMENTS_COLLECTION)
            except PyMongoError as exc:
                logger.warning("Failed to initialize assessment indexes (%s).", type(exc).__name__)
                raise RepositoryUnavailableError(
                    f"Database index initialization failed ({type(exc).__name__})."
                ) from exc

    async def create_assessment(
        self,
        assessment: AssessmentDocument,
    ) -> AssessmentDocument:
        """Persist a new bank-scoped assessment record."""
        await self.ensure_indexes()
        collection = self._get_collection()
        try:
            await collection.insert_one(assessment.to_mongo_document())
            return assessment
        except DuplicateKeyError as exc:
            raise DuplicateAssessmentError(
                "An assessment with this case_id already exists in this bank."
            ) from exc
        except PyMongoError as exc:
            logger.warning("Assessment insert failed (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database write failed ({type(exc).__name__})."
            ) from exc

    async def find_by_case_id(
        self,
        bank_id: str,
        case_id: str,
    ) -> Optional[AssessmentDocument]:
        """Fetch one assessment strictly scoped to bank_id."""
        await self.ensure_indexes()
        collection = self._get_collection()
        query = assessment_bank_filter(bank_id=bank_id, case_id=case_id)
        try:
            doc = await collection.find_one(query)
        except PyMongoError as exc:
            logger.warning("Assessment lookup failed (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database lookup failed ({type(exc).__name__})."
            ) from exc
        return _deserialize_assessment(doc)

    async def list_paginated_by_bank(
        self,
        bank_id: str,
        *,
        customer_id: Optional[str] = None,
        decision_status: Optional[str] = None,
        page: int = 1,
        page_size: int = 50,
    ) -> tuple[list[AssessmentDocument], int]:
        """Return bank-scoped paginated assessments sorted newest-first plus total matched count."""
        await self.ensure_indexes()
        collection = self._get_collection()

        query: dict[str, Any] = assessment_bank_filter(
            bank_id=bank_id, customer_id=customer_id
        )
        if decision_status:
            query["decision_status"] = decision_status

        skip = (max(1, page) - 1) * page_size
        try:
            total = int(await collection.count_documents(query))
            cursor = (
                collection.find(query)
                .sort([("created_at", DESCENDING), ("case_id", ASCENDING)])
                .skip(skip)
                .limit(page_size)
            )
            docs = await cursor.to_list(length=page_size)
            return [
                model
                for raw in docs
                if (model := _deserialize_assessment(raw)) is not None
            ], total
        except PyMongoError as exc:
            logger.warning("Assessment paginated query failed (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database lookup failed ({type(exc).__name__})."
            ) from exc

    async def update_decision(
        self,
        bank_id: str,
        case_id: str,
        *,
        decision_status: str,
        decision_remarks: Optional[str],
        decided_by_employee_id: str,
        decided_at: datetime,
    ) -> Optional[AssessmentDocument]:
        """Update final underwriting decision fields strictly within bank_id."""
        await self.ensure_indexes()
        collection = self._get_collection()
        query = assessment_bank_filter(bank_id=bank_id, case_id=case_id)
        update = {
            "$set": {
                "decision_status": decision_status,
                "decision_remarks": decision_remarks,
                "decided_by_employee_id": decided_by_employee_id.strip(),
                "decided_at": decided_at,
                "updated_at": decided_at,
            }
        }
        try:
            updated = await collection.find_one_and_update(
                query,
                update,
                return_document=ReturnDocument.AFTER,
            )
        except PyMongoError as exc:
            logger.warning("Assessment decision update failed (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database update failed ({type(exc).__name__})."
            ) from exc
        return _deserialize_assessment(updated)
