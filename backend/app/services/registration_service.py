"""Employee registration service enforcing Argon2 hashing, bank scoping, and pending defaults."""

from __future__ import annotations

import logging

from app.core.security import hash_password
from app.core.verification import AccountStatus, VerificationCheckStatus, VerificationState
from app.models.employee import EmployeeDocument, utc_now
from app.repositories.employee_repository import EmployeeRepository
from app.schemas.employee import (
    EmployeePublic,
    EmployeeRegistrationInput,
    EmployeeRegistrationResponse,
)

logger = logging.getLogger("avenor.services.registration")


class RegistrationService:
    """Coordinates employee registration without trusting client verification states."""

    def __init__(self, employee_repository: EmployeeRepository) -> None:
        self._employee_repository = employee_repository

    async def register_employee(
        self,
        payload: EmployeeRegistrationInput,
    ) -> EmployeeRegistrationResponse:
        """Hash password with Argon2, enforce PENDING verification checks, and persist employee."""
        now = utc_now()
        password_hash = hash_password(payload.password)

        employee = EmployeeDocument(
            employee_id=payload.employee_id,
            full_name=payload.full_name,
            bank_id=payload.bank_id,
            designation=payload.designation,
            department=payload.department,
            branch_code=payload.branch_code,
            work_email=payload.work_email,
            phone=payload.phone,
            password_hash=password_hash,
            account_status=AccountStatus.PENDING_EMAIL_VERIFICATION,
            verification_status=VerificationState.PENDING_REVIEW,
            email_verification_status=VerificationCheckStatus.PENDING,
            identity_verification_status=VerificationCheckStatus.PENDING,
            liveness_verification_status=VerificationCheckStatus.PENDING,
            face_match_verification_status=VerificationCheckStatus.PENDING,
            work_id_verification_status=VerificationCheckStatus.PENDING,
            liveness_metadata=payload.liveness_metadata,
            backend_liveness_attestation=None,
            created_at=now,
            updated_at=now,
        )

        stored = await self._employee_repository.create_employee(employee)
        logger.info(
            "Registered employee '%s' for bank '%s' in status '%s'.",
            stored.employee_id,
            stored.bank_id,
            stored.verification_status.value,
        )

        public_employee = EmployeePublic.model_validate(stored.model_dump())
        return EmployeeRegistrationResponse(
            message="Employee registration recorded. Verify your institutional work email via OTP to activate sign-in.",
            employee=public_employee,
        )
