"""Bank-scoped MongoDB repository for customer records."""

from __future__ import annotations

import asyncio
import logging
import re
from typing import Any, Optional

from pymongo import ASCENDING, DESCENDING
from pymongo.asynchronous.collection import AsyncCollection
from pymongo.errors import DuplicateKeyError, PyMongoError

from app.core.database import DatabaseManager, db_manager
from app.core.security import build_bank_scoped_query
from app.models.customer import (
    CUSTOMER_INDEX_MODELS,
    CUSTOMERS_COLLECTION,
    CustomerDocument,
    customer_bank_filter,
)
from app.repositories.employee_repository import RepositoryUnavailableError

logger = logging.getLogger("avenor.repositories.customer")


class DuplicateCustomerError(ValueError):
    """Raised when a customer_id or source dataset record already exists within a bank."""


class CustomerRepository:
    """Data access layer for bank-isolated customer documents stored in avenor_db.customers."""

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
        return db[CUSTOMERS_COLLECTION]

    async def ensure_indexes(self) -> None:
        """Create compound bank-scoped customer indexes idempotently once per repository instance."""
        if self._indexes_initialized:
            return
        async with self._index_lock:
            if self._indexes_initialized:
                return
            collection = self._get_collection()
            try:
                await collection.create_indexes(CUSTOMER_INDEX_MODELS)
                self._indexes_initialized = True
                logger.info("Initialized customer indexes on '%s'.", CUSTOMERS_COLLECTION)
            except PyMongoError as exc:
                logger.warning("Failed to initialize customer indexes (%s).", type(exc).__name__)
                raise RepositoryUnavailableError(
                    f"Database index initialization failed ({type(exc).__name__})."
                ) from exc

    async def list_by_bank(
        self,
        bank_id: str,
        *,
        limit: int = 200,
    ) -> list[CustomerDocument]:
        """Return bank-scoped customers sorted newest-first."""
        records, _total = await self.list_paginated_by_bank(
            bank_id=bank_id,
            page=1,
            page_size=limit,
        )
        return records

    async def list_paginated_by_bank(
        self,
        bank_id: str,
        *,
        page: int = 1,
        page_size: int = 50,
        search: Optional[str] = None,
        risk_segment: Optional[str] = None,
        segment: Optional[str] = None,
        source_type: Optional[str] = None,
    ) -> tuple[list[CustomerDocument], int]:
        """Return bank-scoped, filtered, paginated customer records plus total matched count."""
        await self.ensure_indexes()
        collection = self._get_collection()

        extra: dict[str, Any] = {}
        if segment:
            extra["segment"] = segment
        if source_type:
            extra["source_type"] = source_type
        if risk_segment:
            extra["synthetic_profile.internal_risk_segment"] = risk_segment
        if search and search.strip():
            escaped = re.escape(search.strip())
            regex_filter = {"$regex": escaped, "$options": "i"}
            extra["$or"] = [
                {"full_name": regex_filter},
                {"customer_id": regex_filter},
                {"pan_masked": regex_filter},
                {"city": regex_filter},
                {"employer_or_entity": regex_filter},
                {"synthetic_profile.occupation": regex_filter},
            ]

        # Strict bank_id isolation is applied at the top level before any search or facet filter.
        query = build_bank_scoped_query(bank_id=bank_id, extra_filter=extra)
        skip = (max(1, page) - 1) * page_size
        try:
            total = int(await collection.count_documents(query))
            cursor = (
                collection.find(query)
                .sort([("created_at", DESCENDING), ("customer_id", ASCENDING)])
                .skip(skip)
                .limit(page_size)
            )
            docs = await cursor.to_list(length=page_size)
            return [CustomerDocument.model_validate(doc) for doc in docs], total
        except PyMongoError as exc:
            logger.warning("Customer paginated query failed (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database lookup failed ({type(exc).__name__})."
            ) from exc

    async def find_by_customer_id(
        self,
        bank_id: str,
        customer_id: str,
    ) -> Optional[CustomerDocument]:
        """Fetch one customer strictly scoped to bank_id."""
        await self.ensure_indexes()
        collection = self._get_collection()
        query = customer_bank_filter(bank_id=bank_id, customer_id=customer_id)
        try:
            doc = await collection.find_one(query)
        except PyMongoError as exc:
            logger.warning("Customer lookup failed (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database lookup failed ({type(exc).__name__})."
            ) from exc
        return CustomerDocument.model_validate(doc) if doc is not None else None

    async def create_customer(self, customer: CustomerDocument) -> CustomerDocument:
        """Persist a new employee-registered customer scoped to customer.bank_id."""
        await self.ensure_indexes()
        collection = self._get_collection()
        try:
            await collection.insert_one(customer.to_mongo_document())
            return customer
        except DuplicateKeyError as exc:
            raise DuplicateCustomerError(
                "A customer with this customer_id already exists in this bank."
            ) from exc
        except PyMongoError as exc:
            logger.warning("Customer insert failed (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database write failed ({type(exc).__name__})."
            ) from exc
