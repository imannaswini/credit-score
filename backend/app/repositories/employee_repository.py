"""MongoDB repository for employee records with bank-scoped isolation and safe index setup."""

from __future__ import annotations

import asyncio
from datetime import datetime, timedelta
import logging
from typing import Literal, Optional

from pymongo import ReturnDocument
from pymongo.asynchronous.collection import AsyncCollection
from pymongo.errors import DuplicateKeyError, PyMongoError

from app.core.database import DatabaseManager, db_manager
from app.core.verification import AccountStatus, VerificationCheckStatus, VerificationState
from app.models.employee import (
    EMPLOYEE_INDEX_MODELS,
    EMPLOYEES_COLLECTION,
    EmailOtpChallenge,
    EmployeeDocument,
    OtpChallengeStatus,
    RefreshSessionRecord,
    active_employee_access_filter,
    employee_bank_filter,
    ensure_utc_datetime,
)

logger = logging.getLogger("avenor.repositories.employee")


class RepositoryUnavailableError(RuntimeError):
    """Raised when MongoDB is not initialized or fails during a repository operation."""


class DuplicateEmployeeError(ValueError):
    """Raised when an employee_id or work_email already exists within the same bank."""

    def __init__(
        self,
        conflict_field: Literal["employee_id", "work_email", "duplicate_key"],
        message: str,
    ) -> None:
        super().__init__(message)
        self.conflict_field = conflict_field


class EmployeeRepository:
    """Data access layer for employee documents scoped strictly by bank_id."""

    def __init__(self, database_manager: DatabaseManager = db_manager) -> None:
        self._db_manager = database_manager
        self._indexes_initialized = False
        self._index_lock = asyncio.Lock()

    @property
    def indexes_initialized(self) -> bool:
        """Return True once compound indexes have been ensured by this repository instance."""
        return self._indexes_initialized

    def _get_collection(self) -> AsyncCollection:
        """Return the employees AsyncCollection or raise RepositoryUnavailableError."""
        if not self._db_manager.is_initialized:
            raise RepositoryUnavailableError("MongoDB connection is not initialized.")
        try:
            db = self._db_manager.get_database()
        except RuntimeError as exc:
            raise RepositoryUnavailableError("MongoDB connection is not initialized.") from exc
        return db[EMPLOYEES_COLLECTION]

    async def initialize(self) -> bool:
        """Initialize compound indexes safely when DatabaseManager is connected."""
        if not self._db_manager.is_initialized:
            return False
        await self.ensure_indexes()
        return True

    async def ensure_indexes(self) -> None:
        """Safely create compound unique indexes on the employees collection once."""
        if self._indexes_initialized:
            return
        async with self._index_lock:
            if self._indexes_initialized:
                return
            collection = self._get_collection()
            try:
                await collection.create_indexes(EMPLOYEE_INDEX_MODELS)
                self._indexes_initialized = True
                logger.info("Initialized employee compound indexes on '%s'.", EMPLOYEES_COLLECTION)
            except PyMongoError as exc:
                logger.warning("Failed to initialize employee indexes (%s).", type(exc).__name__)
                raise RepositoryUnavailableError(
                    f"Database index initialization failed ({type(exc).__name__})."
                ) from exc

    async def find_by_employee_id(
        self,
        bank_id: str,
        employee_id: str,
    ) -> Optional[EmployeeDocument]:
        """Look up an employee by bank_id and employee_id using bank-scoped filtering."""
        await self.ensure_indexes()
        collection = self._get_collection()
        query = employee_bank_filter(bank_id=bank_id, employee_id=employee_id)
        try:
            doc = await collection.find_one(query)
        except PyMongoError as exc:
            logger.warning("Employee lookup by ID failed (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database lookup failed ({type(exc).__name__})."
            ) from exc
        return EmployeeDocument.model_validate(doc) if doc is not None else None

    async def find_by_work_email(
        self,
        bank_id: str,
        work_email: str,
    ) -> Optional[EmployeeDocument]:
        """Look up an employee by bank_id and work_email using bank-scoped filtering."""
        await self.ensure_indexes()
        collection = self._get_collection()
        query = employee_bank_filter(bank_id=bank_id, work_email=work_email)
        try:
            doc = await collection.find_one(query)
        except PyMongoError as exc:
            logger.warning("Employee lookup by email failed (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database lookup failed ({type(exc).__name__})."
            ) from exc
        return EmployeeDocument.model_validate(doc) if doc is not None else None

    async def create_employee(self, employee: EmployeeDocument) -> EmployeeDocument:
        """Persist a new employee document enforcing per-bank employee_id and work_email uniqueness."""
        await self.ensure_indexes()
        collection = self._get_collection()

        id_query = employee_bank_filter(bank_id=employee.bank_id, employee_id=employee.employee_id)
        email_query = employee_bank_filter(bank_id=employee.bank_id, work_email=employee.work_email)

        try:
            existing_id = await collection.find_one(id_query, {"_id": 1})
            if existing_id is not None:
                raise DuplicateEmployeeError(
                    "employee_id",
                    "An employee with this employee_id is already registered for this bank.",
                )

            existing_email = await collection.find_one(email_query, {"_id": 1})
            if existing_email is not None:
                raise DuplicateEmployeeError(
                    "work_email",
                    "An employee with this corporate work_email is already registered for this bank.",
                )

            await collection.insert_one(employee.to_mongo_document())
            return employee
        except DuplicateEmployeeError:
            raise
        except DuplicateKeyError as exc:
            detail = str(exc)
            if "work_email" in detail or "uq_bank_work_email" in detail:
                raise DuplicateEmployeeError(
                    "work_email",
                    "An employee with this corporate work_email is already registered for this bank.",
                ) from exc
            if "employee_id" in detail or "uq_bank_employee_id" in detail:
                raise DuplicateEmployeeError(
                    "employee_id",
                    "An employee with this employee_id is already registered for this bank.",
                ) from exc
            raise DuplicateEmployeeError(
                "duplicate_key",
                "An employee with matching credentials already exists for this bank.",
            ) from exc
        except PyMongoError as exc:
            logger.warning("Employee insert failed (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database write failed ({type(exc).__name__})."
            ) from exc

    async def find_by_email_for_otp(
        self,
        bank_id: str,
        work_email: str,
        employee_id: Optional[str] = None,
    ) -> Optional[EmployeeDocument]:
        """Look up an employee strictly scoped to bank_id by work_email and optional employee_id."""
        await self.ensure_indexes()
        collection = self._get_collection()
        query = employee_bank_filter(
            bank_id=bank_id,
            employee_id=employee_id,
            work_email=work_email,
        )
        try:
            doc = await collection.find_one(query)
        except PyMongoError as exc:
            logger.warning("Employee OTP lookup failed (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database lookup failed ({type(exc).__name__})."
            ) from exc
        return EmployeeDocument.model_validate(doc) if doc is not None else None

    async def find_by_identifier(
        self,
        bank_id: str,
        identifier: str,
    ) -> Optional[EmployeeDocument]:
        """Look up an employee strictly scoped to bank_id by work_email or employee_id."""
        cleaned = identifier.strip()
        if "@" in cleaned:
            return await self.find_by_work_email(bank_id=bank_id, work_email=cleaned)
        return await self.find_by_employee_id(bank_id=bank_id, employee_id=cleaned)

    async def record_failed_login(
        self,
        *,
        bank_id: str,
        employee_id: str,
        now: datetime,
        max_attempts: int,
        lockout_seconds: int,
    ) -> Optional[EmployeeDocument]:
        """Atomically record a failed password check and apply lockout once threshold is reached."""
        await self.ensure_indexes()
        collection = self._get_collection()
        scoped = employee_bank_filter(bank_id=bank_id, employee_id=employee_id)
        try:
            # If a previous lockout has already expired, restart the counter cleanly at 1.
            restarted = await collection.find_one_and_update(
                {**scoped, "login_locked_until": {"$lte": now}},
                {
                    "$set": {
                        "failed_login_attempts": 1,
                        "login_locked_until": None,
                        "updated_at": now,
                    }
                },
                return_document=ReturnDocument.AFTER,
            )
            if restarted is not None:
                return EmployeeDocument.model_validate(restarted)

            doc = await collection.find_one_and_update(
                scoped,
                {
                    "$inc": {"failed_login_attempts": 1},
                    "$set": {"updated_at": now},
                },
                return_document=ReturnDocument.AFTER,
            )
            if doc is None:
                return None

            if int(doc.get("failed_login_attempts", 0)) >= max_attempts:
                lock_until = now + timedelta(seconds=lockout_seconds)
                locked_doc = await collection.find_one_and_update(
                    {
                        **scoped,
                        "failed_login_attempts": {"$gte": max_attempts},
                        "$or": [
                            {"login_locked_until": None},
                            {"login_locked_until": {"$lte": now}},
                        ],
                    },
                    {
                        "$set": {
                            "login_locked_until": lock_until,
                            "updated_at": now,
                        }
                    },
                    return_document=ReturnDocument.AFTER,
                )
                if locked_doc is not None:
                    doc = locked_doc

            return EmployeeDocument.model_validate(doc)
        except PyMongoError as exc:
            logger.warning("Failed to record failed login (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database write failed ({type(exc).__name__})."
            ) from exc

    async def create_login_session(
        self,
        *,
        bank_id: str,
        employee_id: str,
        session: RefreshSessionRecord,
        now: datetime,
        max_sessions: int,
    ) -> Optional[EmployeeDocument]:
        """Persist a new refresh session, clear login failures, and cap retained sessions."""
        await self.ensure_indexes()
        collection = self._get_collection()
        scoped = employee_bank_filter(bank_id=bank_id, employee_id=employee_id)
        try:
            existing_raw = await collection.find_one(scoped)
            if existing_raw is None:
                return None
            existing = EmployeeDocument.model_validate(existing_raw)

            update_doc: dict[str, object] = {
                "$set": {
                    f"refresh_sessions.{session.session_id}": session.model_dump(mode="python"),
                    "failed_login_attempts": 0,
                    "login_locked_until": None,
                    "last_login_at": now,
                    "updated_at": now,
                }
            }

            if len(existing.refresh_sessions) >= max_sessions:
                ordered = sorted(
                    existing.refresh_sessions.items(),
                    key=lambda item: (
                        0 if item[1].revoked_at is not None else 1,
                        ensure_utc_datetime(item[1].issued_at),
                    ),
                )
                excess = len(existing.refresh_sessions) - max_sessions + 1
                unset_map = {
                    f"refresh_sessions.{sid}": "" for sid, _ in ordered[:excess]
                }
                if unset_map:
                    update_doc["$unset"] = unset_map

            updated = await collection.find_one_and_update(
                {**scoped, **active_employee_access_filter()},
                update_doc,
                return_document=ReturnDocument.AFTER,
            )
            return EmployeeDocument.model_validate(updated) if updated is not None else None
        except PyMongoError as exc:
            logger.warning("Failed to persist login session (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database write failed ({type(exc).__name__})."
            ) from exc

    async def rotate_refresh_session(
        self,
        *,
        bank_id: str,
        employee_id: str,
        session_id: str,
        expected_jti: str,
        new_jti: str,
        new_expires_at: datetime,
        now: datetime,
    ) -> Optional[EmployeeDocument]:
        """Atomically rotate an active unrevoked refresh session from expected_jti to new_jti."""
        await self.ensure_indexes()
        collection = self._get_collection()
        query = {
            **employee_bank_filter(bank_id=bank_id, employee_id=employee_id),
            **active_employee_access_filter(),
            f"refresh_sessions.{session_id}.current_jti": expected_jti,
            f"refresh_sessions.{session_id}.revoked_at": None,
            f"refresh_sessions.{session_id}.expires_at": {"$gt": now},
        }
        update_doc = {
            "$set": {
                f"refresh_sessions.{session_id}.current_jti": new_jti,
                f"refresh_sessions.{session_id}.expires_at": new_expires_at,
                f"refresh_sessions.{session_id}.last_used_at": now,
                "updated_at": now,
            }
        }
        try:
            doc = await collection.find_one_and_update(
                query,
                update_doc,
                return_document=ReturnDocument.AFTER,
            )
            return EmployeeDocument.model_validate(doc) if doc is not None else None
        except PyMongoError as exc:
            logger.warning("Failed to rotate refresh session (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database write failed ({type(exc).__name__})."
            ) from exc

    async def revoke_refresh_session(
        self,
        *,
        bank_id: str,
        employee_id: str,
        session_id: str,
        now: datetime,
        reason: str = "logout",
    ) -> bool:
        """Revoke one refresh session by session_id within bank scope."""
        await self.ensure_indexes()
        collection = self._get_collection()
        query = {
            **employee_bank_filter(bank_id=bank_id, employee_id=employee_id),
            f"refresh_sessions.{session_id}.revoked_at": None,
        }
        update_doc = {
            "$set": {
                f"refresh_sessions.{session_id}.revoked_at": now,
                f"refresh_sessions.{session_id}.revoked_reason": reason,
                "updated_at": now,
            }
        }
        try:
            result = await collection.update_one(query, update_doc)
            return result.matched_count == 1
        except PyMongoError as exc:
            logger.warning("Failed to revoke refresh session (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database write failed ({type(exc).__name__})."
            ) from exc

    async def revoke_all_refresh_sessions(
        self,
        *,
        bank_id: str,
        employee_id: str,
        now: datetime,
        reason: str = "password_reset",
    ) -> bool:
        """Revoke every active refresh session belonging to an employee."""
        employee = await self.find_by_employee_id(bank_id=bank_id, employee_id=employee_id)
        if employee is None:
            return False
        active_sids = [
            sid for sid, record in employee.refresh_sessions.items() if record.revoked_at is None
        ]
        if not active_sids:
            return True

        collection = self._get_collection()
        set_doc: dict[str, object] = {"updated_at": now}
        for sid in active_sids:
            set_doc[f"refresh_sessions.{sid}.revoked_at"] = now
            set_doc[f"refresh_sessions.{sid}.revoked_reason"] = reason
        try:
            result = await collection.update_one(
                employee_bank_filter(bank_id=bank_id, employee_id=employee_id),
                {"$set": set_doc},
            )
            return result.matched_count == 1
        except PyMongoError as exc:
            logger.warning("Failed to revoke all refresh sessions (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database write failed ({type(exc).__name__})."
            ) from exc

    async def _reserve_otp_dispatch(
        self,
        *,
        otp_field: Literal["email_otp", "password_reset_otp"],
        eligibility_filter: dict[str, object],
        bank_id: str,
        work_email: str,
        employee_id: Optional[str],
        challenge: EmailOtpChallenge,
        now: datetime,
        cooldown_seconds: int,
        max_failed_dispatches: int,
        failed_dispatch_cooldown_seconds: int,
    ) -> Optional[EmployeeDocument]:
        """Atomically acquire a dispatch lock and store a pending OTP challenge before Brevo."""
        await self.ensure_indexes()
        collection = self._get_collection()
        cooldown_cutoff = now - timedelta(seconds=cooldown_seconds)
        failed_cooldown_cutoff = now - timedelta(seconds=failed_dispatch_cooldown_seconds)

        base_filter = {
            **employee_bank_filter(
                bank_id=bank_id,
                employee_id=employee_id,
                work_email=work_email,
            ),
            **eligibility_filter,
        }

        lock_free_clause = {
            "$or": [
                {otp_field: None},
                {f"{otp_field}.status": {"$ne": OtpChallengeStatus.DISPATCHING.value}},
                {f"{otp_field}.dispatch_lock_expires_at": {"$lte": now}},
            ]
        }

        reset_query = {
            **base_filter,
            "$and": [
                lock_free_clause,
                {
                    "$or": [
                        {otp_field: None},
                        {
                            f"{otp_field}.status": {"$ne": OtpChallengeStatus.FAILED.value},
                            f"{otp_field}.sent_at": {"$lte": cooldown_cutoff},
                        },
                        {
                            f"{otp_field}.status": OtpChallengeStatus.FAILED.value,
                            f"{otp_field}.last_failed_at": {"$lte": failed_cooldown_cutoff},
                        },
                    ]
                },
            ],
        }
        reset_update = {
            "$set": {
                otp_field: challenge.model_dump(mode="python"),
                "updated_at": now,
            }
        }

        retry_query = {
            **base_filter,
            "$and": [
                lock_free_clause,
                {f"{otp_field}.status": OtpChallengeStatus.FAILED.value},
                {f"{otp_field}.failed_dispatches": {"$lt": max_failed_dispatches}},
                {
                    "$or": [
                        {f"{otp_field}.last_failed_at": None},
                        {f"{otp_field}.last_failed_at": {"$gt": failed_cooldown_cutoff}},
                    ]
                },
            ],
        }
        retry_update = {
            "$set": {
                f"{otp_field}.challenge_id": challenge.challenge_id,
                f"{otp_field}.status": challenge.status.value,
                f"{otp_field}.otp_hash": challenge.otp_hash,
                f"{otp_field}.sent_to_email": challenge.sent_to_email,
                f"{otp_field}.sent_at": challenge.sent_at,
                f"{otp_field}.expires_at": challenge.expires_at,
                f"{otp_field}.dispatch_lock_expires_at": challenge.dispatch_lock_expires_at,
                f"{otp_field}.attempts": 0,
                f"{otp_field}.max_attempts": challenge.max_attempts,
                f"{otp_field}.verified_at": None,
                f"{otp_field}.consumed_at": None,
                f"{otp_field}.provider": challenge.provider,
                f"{otp_field}.provider_message_id": None,
                "updated_at": now,
            }
        }

        try:
            doc = await collection.find_one_and_update(
                reset_query,
                reset_update,
                return_document=ReturnDocument.AFTER,
            )
            if doc is not None:
                return EmployeeDocument.model_validate(doc)

            doc = await collection.find_one_and_update(
                retry_query,
                retry_update,
                return_document=ReturnDocument.AFTER,
            )
            return EmployeeDocument.model_validate(doc) if doc is not None else None
        except PyMongoError as exc:
            logger.warning("Failed to reserve OTP dispatch lock (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database write failed ({type(exc).__name__})."
            ) from exc

    async def _confirm_otp_dispatch(
        self,
        *,
        otp_field: Literal["email_otp", "password_reset_otp"],
        bank_id: str,
        employee_id: str,
        challenge_id: str,
        provider_message_id: str,
        confirmed_at: datetime,
    ) -> bool:
        await self.ensure_indexes()
        collection = self._get_collection()
        query = employee_bank_filter(bank_id=bank_id, employee_id=employee_id)
        query[f"{otp_field}.challenge_id"] = challenge_id
        query[f"{otp_field}.status"] = OtpChallengeStatus.DISPATCHING.value

        update_doc = {
            "$set": {
                f"{otp_field}.status": OtpChallengeStatus.ACTIVE.value,
                f"{otp_field}.dispatch_lock_expires_at": None,
                f"{otp_field}.provider_message_id": provider_message_id,
                f"{otp_field}.failed_dispatches": 0,
                f"{otp_field}.last_failed_at": None,
                "updated_at": confirmed_at,
            }
        }
        try:
            result = await collection.update_one(query, update_doc)
            return result.matched_count == 1
        except PyMongoError as exc:
            logger.warning("Failed to confirm OTP dispatch (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database write failed ({type(exc).__name__})."
            ) from exc

    async def _fail_otp_dispatch(
        self,
        *,
        otp_field: Literal["email_otp", "password_reset_otp"],
        bank_id: str,
        employee_id: str,
        challenge_id: str,
        failed_at: datetime,
    ) -> bool:
        await self.ensure_indexes()
        collection = self._get_collection()
        query = employee_bank_filter(bank_id=bank_id, employee_id=employee_id)
        query[f"{otp_field}.challenge_id"] = challenge_id
        query[f"{otp_field}.status"] = OtpChallengeStatus.DISPATCHING.value

        update_doc = {
            "$set": {
                f"{otp_field}.status": OtpChallengeStatus.FAILED.value,
                f"{otp_field}.dispatch_lock_expires_at": None,
                f"{otp_field}.expires_at": failed_at,
                f"{otp_field}.last_failed_at": failed_at,
                "updated_at": failed_at,
            },
            "$inc": {f"{otp_field}.failed_dispatches": 1},
        }
        try:
            result = await collection.update_one(query, update_doc)
            return result.matched_count == 1
        except PyMongoError as exc:
            logger.warning("Failed to release OTP dispatch lock (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database write failed ({type(exc).__name__})."
            ) from exc

    async def _reserve_otp_attempt(
        self,
        *,
        otp_field: Literal["email_otp", "password_reset_otp"],
        eligibility_filter: dict[str, object],
        bank_id: str,
        work_email: str,
        employee_id: Optional[str],
        now: datetime,
        max_attempts: int,
    ) -> Optional[EmployeeDocument]:
        await self.ensure_indexes()
        collection = self._get_collection()
        query = {
            **employee_bank_filter(
                bank_id=bank_id,
                employee_id=employee_id,
                work_email=work_email,
            ),
            **eligibility_filter,
            f"{otp_field}.status": OtpChallengeStatus.ACTIVE.value,
            f"{otp_field}.consumed_at": None,
            f"{otp_field}.expires_at": {"$gt": now},
            f"{otp_field}.attempts": {"$lt": max_attempts},
        }
        update_doc = {
            "$inc": {f"{otp_field}.attempts": 1},
            "$set": {"updated_at": now},
        }
        try:
            doc = await collection.find_one_and_update(
                query,
                update_doc,
                return_document=ReturnDocument.AFTER,
            )
            return EmployeeDocument.model_validate(doc) if doc is not None else None
        except PyMongoError as exc:
            logger.warning("Failed to reserve OTP attempt (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database write failed ({type(exc).__name__})."
            ) from exc

    async def reserve_email_otp_dispatch(
        self,
        *,
        bank_id: str,
        work_email: str,
        employee_id: Optional[str],
        challenge: EmailOtpChallenge,
        now: datetime,
        cooldown_seconds: int,
        max_failed_dispatches: int,
        failed_dispatch_cooldown_seconds: int,
    ) -> Optional[EmployeeDocument]:
        """Atomically acquire a dispatch lock and persist a pending email OTP challenge before Brevo."""
        return await self._reserve_otp_dispatch(
            otp_field="email_otp",
            eligibility_filter={
                "email_verification_status": {"$ne": VerificationCheckStatus.VERIFIED.value},
                "verification_status": {"$ne": VerificationState.REJECTED.value},
                "$or": [
                    {"account_status": AccountStatus.PENDING_EMAIL_VERIFICATION.value},
                    {"account_status": None},
                ],
            },
            bank_id=bank_id,
            work_email=work_email,
            employee_id=employee_id,
            challenge=challenge,
            now=now,
            cooldown_seconds=cooldown_seconds,
            max_failed_dispatches=max_failed_dispatches,
            failed_dispatch_cooldown_seconds=failed_dispatch_cooldown_seconds,
        )

    async def confirm_email_otp_dispatch(
        self,
        *,
        bank_id: str,
        employee_id: str,
        challenge_id: str,
        provider_message_id: str,
        confirmed_at: datetime,
    ) -> bool:
        """Promote a dispatching email OTP challenge to active once Brevo confirms acceptance."""
        return await self._confirm_otp_dispatch(
            otp_field="email_otp",
            bank_id=bank_id,
            employee_id=employee_id,
            challenge_id=challenge_id,
            provider_message_id=provider_message_id,
            confirmed_at=confirmed_at,
        )

    async def fail_email_otp_dispatch(
        self,
        *,
        bank_id: str,
        employee_id: str,
        challenge_id: str,
        failed_at: datetime,
    ) -> bool:
        """Invalidate a failed email OTP dispatch, release its lock, and increment failure count."""
        return await self._fail_otp_dispatch(
            otp_field="email_otp",
            bank_id=bank_id,
            employee_id=employee_id,
            challenge_id=challenge_id,
            failed_at=failed_at,
        )

    async def reserve_email_otp_verification_attempt(
        self,
        *,
        bank_id: str,
        work_email: str,
        employee_id: Optional[str],
        now: datetime,
        max_attempts: int,
    ) -> Optional[EmployeeDocument]:
        """Atomically reserve one email OTP verification attempt BEFORE Argon2 verification."""
        return await self._reserve_otp_attempt(
            otp_field="email_otp",
            eligibility_filter={
                "email_verification_status": {"$ne": VerificationCheckStatus.VERIFIED.value},
                "verification_status": {"$ne": VerificationState.REJECTED.value},
                "$or": [
                    {"account_status": AccountStatus.PENDING_EMAIL_VERIFICATION.value},
                    {"account_status": None},
                ],
            },
            bank_id=bank_id,
            work_email=work_email,
            employee_id=employee_id,
            now=now,
            max_attempts=max_attempts,
        )

    async def mark_email_verified_and_consume_otp(
        self,
        *,
        bank_id: str,
        employee_id: str,
        challenge_id: str,
        now: datetime,
        max_attempts: int,
    ) -> Optional[EmployeeDocument]:
        """Atomically verify email, activate account for sign-in, and consume single-use OTP.

        Never alters identity/liveness/face-match/work-ID verification checks or compliance state.
        """
        await self.ensure_indexes()
        collection = self._get_collection()
        query = employee_bank_filter(bank_id=bank_id, employee_id=employee_id)
        query["email_verification_status"] = {"$ne": VerificationCheckStatus.VERIFIED.value}
        query["verification_status"] = {"$ne": VerificationState.REJECTED.value}
        query["$or"] = [
            {"account_status": AccountStatus.PENDING_EMAIL_VERIFICATION.value},
            {"account_status": None},
        ]
        query["email_otp.challenge_id"] = challenge_id
        query["email_otp.status"] = OtpChallengeStatus.ACTIVE.value
        query["email_otp.consumed_at"] = None
        query["email_otp.expires_at"] = {"$gt": now}
        query["email_otp.attempts"] = {"$lte": max_attempts}

        update_doc = {
            "$set": {
                "email_verification_status": VerificationCheckStatus.VERIFIED.value,
                "account_status": AccountStatus.ACTIVE.value,
                "email_otp.status": OtpChallengeStatus.CONSUMED.value,
                "email_otp.consumed_at": now,
                "updated_at": now,
            }
        }
        try:
            doc = await collection.find_one_and_update(
                query,
                update_doc,
                return_document=ReturnDocument.AFTER,
            )
            return EmployeeDocument.model_validate(doc) if doc is not None else None
        except PyMongoError as exc:
            logger.warning("Failed to mark email verified (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database write failed ({type(exc).__name__})."
            ) from exc

    async def reserve_password_reset_otp_dispatch(
        self,
        *,
        bank_id: str,
        work_email: str,
        employee_id: str,
        challenge: EmailOtpChallenge,
        now: datetime,
        cooldown_seconds: int,
        max_failed_dispatches: int,
        failed_dispatch_cooldown_seconds: int,
    ) -> Optional[EmployeeDocument]:
        """Atomically acquire a dispatch lock and store a pending password reset OTP challenge."""
        return await self._reserve_otp_dispatch(
            otp_field="password_reset_otp",
            eligibility_filter={
                "verification_status": {"$ne": VerificationState.REJECTED.value}
            },
            bank_id=bank_id,
            work_email=work_email,
            employee_id=employee_id,
            challenge=challenge,
            now=now,
            cooldown_seconds=cooldown_seconds,
            max_failed_dispatches=max_failed_dispatches,
            failed_dispatch_cooldown_seconds=failed_dispatch_cooldown_seconds,
        )

    async def confirm_password_reset_otp_dispatch(
        self,
        *,
        bank_id: str,
        employee_id: str,
        challenge_id: str,
        provider_message_id: str,
        confirmed_at: datetime,
    ) -> bool:
        """Promote a dispatching password reset OTP challenge to active."""
        return await self._confirm_otp_dispatch(
            otp_field="password_reset_otp",
            bank_id=bank_id,
            employee_id=employee_id,
            challenge_id=challenge_id,
            provider_message_id=provider_message_id,
            confirmed_at=confirmed_at,
        )

    async def fail_password_reset_otp_dispatch(
        self,
        *,
        bank_id: str,
        employee_id: str,
        challenge_id: str,
        failed_at: datetime,
    ) -> bool:
        """Invalidate a failed password reset OTP dispatch and increment failure counters."""
        return await self._fail_otp_dispatch(
            otp_field="password_reset_otp",
            bank_id=bank_id,
            employee_id=employee_id,
            challenge_id=challenge_id,
            failed_at=failed_at,
        )

    async def reserve_password_reset_otp_attempt(
        self,
        *,
        bank_id: str,
        work_email: str,
        employee_id: str,
        now: datetime,
        max_attempts: int,
    ) -> Optional[EmployeeDocument]:
        """Atomically reserve one password reset OTP attempt BEFORE Argon2 verification."""
        return await self._reserve_otp_attempt(
            otp_field="password_reset_otp",
            eligibility_filter={
                "verification_status": {"$ne": VerificationState.REJECTED.value}
            },
            bank_id=bank_id,
            work_email=work_email,
            employee_id=employee_id,
            now=now,
            max_attempts=max_attempts,
        )

    async def mark_password_reset_otp_verified(
        self,
        *,
        bank_id: str,
        employee_id: str,
        challenge_id: str,
        verified_at: datetime,
        reset_expires_at: datetime,
        max_attempts: int,
    ) -> Optional[EmployeeDocument]:
        """Atomically mark a password reset OTP challenge verified once before final password change."""
        await self.ensure_indexes()
        collection = self._get_collection()
        query = employee_bank_filter(bank_id=bank_id, employee_id=employee_id)
        query["verification_status"] = {"$ne": VerificationState.REJECTED.value}
        query["password_reset_otp.challenge_id"] = challenge_id
        query["password_reset_otp.status"] = OtpChallengeStatus.ACTIVE.value
        query["password_reset_otp.consumed_at"] = None
        query["password_reset_otp.expires_at"] = {"$gt": verified_at}
        query["password_reset_otp.attempts"] = {"$lte": max_attempts}

        update_doc = {
            "$set": {
                "password_reset_otp.status": OtpChallengeStatus.VERIFIED.value,
                "password_reset_otp.verified_at": verified_at,
                "password_reset_otp.expires_at": reset_expires_at,
                "updated_at": verified_at,
            }
        }
        try:
            doc = await collection.find_one_and_update(
                query,
                update_doc,
                return_document=ReturnDocument.AFTER,
            )
            return EmployeeDocument.model_validate(doc) if doc is not None else None
        except PyMongoError as exc:
            logger.warning("Failed to mark password reset OTP verified (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database write failed ({type(exc).__name__})."
            ) from exc

    async def consume_password_reset_and_update_password(
        self,
        *,
        bank_id: str,
        employee_id: str,
        work_email: str,
        challenge_id: str,
        new_password_hash: str,
        now: datetime,
    ) -> Optional[EmployeeDocument]:
        """Atomically consume a verified reset challenge, update password hash, and revoke active sessions."""
        await self.ensure_indexes()
        collection = self._get_collection()
        existing = await self.find_by_email_for_otp(
            bank_id=bank_id,
            work_email=work_email,
            employee_id=employee_id,
        )
        if existing is None:
            return None

        query = {
            **employee_bank_filter(
                bank_id=bank_id,
                employee_id=employee_id,
                work_email=work_email,
            ),
            "verification_status": {"$ne": VerificationState.REJECTED.value},
            "password_reset_otp.challenge_id": challenge_id,
            "password_reset_otp.status": OtpChallengeStatus.VERIFIED.value,
            "password_reset_otp.consumed_at": None,
            "password_reset_otp.expires_at": {"$gt": now},
        }
        set_doc: dict[str, object] = {
            "password_hash": new_password_hash,
            "failed_login_attempts": 0,
            "login_locked_until": None,
            "password_reset_otp.status": OtpChallengeStatus.CONSUMED.value,
            "password_reset_otp.consumed_at": now,
            "updated_at": now,
        }
        for sid, record in existing.refresh_sessions.items():
            if record.revoked_at is None:
                set_doc[f"refresh_sessions.{sid}.revoked_at"] = now
                set_doc[f"refresh_sessions.{sid}.revoked_reason"] = "password_reset"

        try:
            doc = await collection.find_one_and_update(
                query,
                {"$set": set_doc},
                return_document=ReturnDocument.AFTER,
            )
            return EmployeeDocument.model_validate(doc) if doc is not None else None
        except PyMongoError as exc:
            logger.warning("Failed to complete password reset (%s).", type(exc).__name__)
            raise RepositoryUnavailableError(
                f"Database write failed ({type(exc).__name__})."
            ) from exc
