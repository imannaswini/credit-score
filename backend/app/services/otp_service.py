"""Hardened email OTP service with dispatch retry limits, timing parity, and enumeration defense."""

from __future__ import annotations

from datetime import timedelta
import logging
import uuid

from app.core.config import Settings, get_settings
from app.core.security import generate_secure_otp, hash_otp, verify_otp
from app.core.verification import VerificationCheckStatus
from app.models.employee import (
    EmailOtpChallenge,
    OtpChallengeStatus,
    ensure_utc_datetime,
    utc_now,
)
from app.repositories.employee_repository import (
    EmployeeRepository,
    RepositoryUnavailableError,
)
from app.schemas.employee import EmployeePublic
from app.schemas.otp import (
    OtpSendRequest,
    OtpSendResponse,
    OtpVerifyRequest,
    OtpVerifyResponse,
)
from app.services.email_service import (
    EmailDeliveryError,
    TransactionalEmailProvider,
)

logger = logging.getLogger("avenor.services.otp")

# Pre-computed once at module load for constant-work dummy Argon2 verification on non-active paths.
_DUMMY_OTP_HASH = hash_otp("000000")


class OtpCooldownError(RuntimeError):
    """Raised when an OTP resend is requested during a dispatch lock, cooldown, or retry limit."""

    def __init__(self, retry_after_seconds: int) -> None:
        super().__init__(f"Please wait {retry_after_seconds} seconds before requesting another OTP.")
        self.retry_after_seconds = retry_after_seconds


class OtpAttemptLimitError(RuntimeError):
    """Raised when maximum failed verification attempts have been reached."""


class OtpVerificationError(ValueError):
    """Raised with a uniform message when an OTP cannot be verified."""


class EmailOtpService:
    """Coordinates atomic OTP locking, Brevo delivery, and enumeration-safe verification."""

    GENERIC_SEND_MESSAGE = (
        "If a matching unverified corporate employee account exists, a verification OTP has been dispatched."
    )
    GENERIC_VERIFY_ERROR = "Invalid or expired verification code."

    def __init__(
        self,
        employee_repository: EmployeeRepository,
        email_provider: TransactionalEmailProvider,
        settings: Settings | None = None,
    ) -> None:
        self._employee_repository = employee_repository
        self._email_provider = email_provider
        self._settings = settings or get_settings()

    def _generic_send_response(self) -> OtpSendResponse:
        return OtpSendResponse(
            message=self.GENERIC_SEND_MESSAGE,
            expires_in_seconds=self._settings.otp_expire_minutes * 60,
            cooldown_seconds=self._settings.otp_resend_cooldown_seconds,
            provider=getattr(self._email_provider, "provider_name", "brevo"),
        )

    async def send_otp(self, payload: OtpSendRequest) -> OtpSendResponse:
        """Reserve an atomic DB dispatch lock before Brevo delivery and suppress delivery-failure leaks."""
        self._email_provider.ensure_configured()

        now = utc_now()
        raw_otp = generate_secure_otp(length=self._settings.otp_length)
        otp_hash = hash_otp(raw_otp)
        challenge_id = uuid.uuid4().hex
        expires_in_seconds = self._settings.otp_expire_minutes * 60
        expires_at = now + timedelta(seconds=expires_in_seconds)
        lease_expires_at = now + timedelta(seconds=self._settings.otp_dispatch_lease_seconds)

        pending_challenge = EmailOtpChallenge(
            challenge_id=challenge_id,
            status=OtpChallengeStatus.DISPATCHING,
            otp_hash=otp_hash,
            sent_to_email=payload.work_email,
            sent_at=now,
            expires_at=expires_at,
            dispatch_lock_expires_at=lease_expires_at,
            attempts=0,
            max_attempts=self._settings.otp_max_attempts,
            failed_dispatches=0,
            last_failed_at=None,
            consumed_at=None,
            provider=getattr(self._email_provider, "provider_name", "brevo"),
            provider_message_id=None,
        )

        # Step 1: Atomic DB lock + cooldown + failed-dispatch retry limit check BEFORE calling Brevo.
        reserved_employee = await self._employee_repository.reserve_email_otp_dispatch(
            bank_id=payload.bank_id,
            work_email=payload.work_email,
            employee_id=payload.employee_id,
            challenge=pending_challenge,
            now=now,
            cooldown_seconds=self._settings.otp_resend_cooldown_seconds,
            max_failed_dispatches=self._settings.otp_max_failed_dispatches,
            failed_dispatch_cooldown_seconds=self._settings.otp_failed_dispatch_cooldown_seconds,
        )

        if reserved_employee is None:
            existing = await self._employee_repository.find_by_email_for_otp(
                bank_id=payload.bank_id,
                work_email=payload.work_email,
                employee_id=payload.employee_id,
            )
            if existing is None:
                logger.info("OTP send skipped: no matching employee in bank '%s'.", payload.bank_id)
                return self._generic_send_response()

            if existing.email_verification_status == VerificationCheckStatus.VERIFIED:
                logger.info(
                    "OTP send skipped: corporate email already verified for '%s' in bank '%s'.",
                    existing.employee_id,
                    existing.bank_id,
                )
                return self._generic_send_response()

            challenge = existing.email_otp
            if challenge is not None:
                if challenge.status == OtpChallengeStatus.FAILED:
                    anchor = (
                        ensure_utc_datetime(challenge.last_failed_at)
                        if challenge.last_failed_at is not None
                        else ensure_utc_datetime(challenge.sent_at)
                    )
                    retry_until = anchor + timedelta(
                        seconds=self._settings.otp_failed_dispatch_cooldown_seconds
                    )
                else:
                    cooldown_end = ensure_utc_datetime(challenge.sent_at) + timedelta(
                        seconds=self._settings.otp_resend_cooldown_seconds
                    )
                    lock_end = (
                        ensure_utc_datetime(challenge.dispatch_lock_expires_at)
                        if challenge.dispatch_lock_expires_at is not None
                        else cooldown_end
                    )
                    retry_until = (
                        max(cooldown_end, lock_end)
                        if challenge.status == OtpChallengeStatus.DISPATCHING
                        else cooldown_end
                    )

                remaining = max(1, int((retry_until - now).total_seconds()))
                logger.info(
                    "OTP send throttled for '%s' in bank '%s' (status=%s, failed_dispatches=%s, retry_after=%ss).",
                    existing.employee_id,
                    existing.bank_id,
                    challenge.status.value,
                    challenge.failed_dispatches,
                    remaining,
                )
                raise OtpCooldownError(retry_after_seconds=remaining)

            return self._generic_send_response()

        # Step 2: Deliver via Brevo while dispatch lock is held.
        try:
            delivery = await self._email_provider.send_otp_email(
                recipient_email=reserved_employee.work_email,
                recipient_name=reserved_employee.full_name,
                otp_code=raw_otp,
                expires_minutes=self._settings.otp_expire_minutes,
            )
        except EmailDeliveryError as exc:
            # Release lock, invalidate challenge, increment failed_dispatches, and return generic 200
            # so Brevo delivery failures never reveal account existence to unauthenticated callers.
            try:
                await self._employee_repository.fail_email_otp_dispatch(
                    bank_id=reserved_employee.bank_id,
                    employee_id=reserved_employee.employee_id,
                    challenge_id=challenge_id,
                    failed_at=utc_now(),
                )
            except RepositoryUnavailableError:
                logger.warning(
                    "Could not record OTP delivery failure lock release for '%s' in bank '%s'; lease TTL will expire.",
                    reserved_employee.employee_id,
                    reserved_employee.bank_id,
                )
            logger.warning(
                "Suppressed public delivery failure (%s) for employee '%s' in bank '%s' to prevent account enumeration.",
                type(exc).__name__,
                reserved_employee.employee_id,
                reserved_employee.bank_id,
            )
            return self._generic_send_response()

        # Step 3: Promote pending challenge to ACTIVE only after Brevo confirms delivery.
        confirmed = await self._employee_repository.confirm_email_otp_dispatch(
            bank_id=reserved_employee.bank_id,
            employee_id=reserved_employee.employee_id,
            challenge_id=challenge_id,
            provider_message_id=delivery.message_id,
            confirmed_at=utc_now(),
        )
        if not confirmed:
            logger.warning(
                "OTP challenge confirmation failed after Brevo acceptance for '%s' in bank '%s'.",
                reserved_employee.employee_id,
                reserved_employee.bank_id,
            )
            raise RepositoryUnavailableError("OTP challenge confirmation could not be persisted.")

        logger.info(
            "Activated hashed email OTP challenge for employee '%s' in bank '%s'.",
            reserved_employee.employee_id,
            reserved_employee.bank_id,
        )
        return self._generic_send_response()

    async def verify_otp(self, payload: OtpVerifyRequest) -> OtpVerifyResponse:
        """Reserve an attempt atomically before Argon2 check and equalize non-active verification timing."""
        now = utc_now()
        max_attempts = self._settings.otp_max_attempts

        # Step 1: Atomically reserve attempt slot BEFORE running Argon2 verification.
        reserved = await self._employee_repository.reserve_email_otp_verification_attempt(
            bank_id=payload.bank_id,
            work_email=payload.work_email,
            employee_id=payload.employee_id,
            now=now,
            max_attempts=max_attempts,
        )

        if reserved is None or reserved.email_otp is None:
            existing = await self._employee_repository.find_by_email_for_otp(
                bank_id=payload.bank_id,
                work_email=payload.work_email,
                employee_id=payload.employee_id,
            )
            if (
                existing is not None
                and existing.email_verification_status != VerificationCheckStatus.VERIFIED
                and existing.email_otp is not None
                and existing.email_otp.status == OtpChallengeStatus.ACTIVE
                and existing.email_otp.consumed_at is None
                and ensure_utc_datetime(existing.email_otp.expires_at) > now
                and existing.email_otp.attempts >= existing.email_otp.max_attempts
            ):
                logger.info(
                    "OTP verify locked out for '%s' in bank '%s' (attempts=%s/%s).",
                    existing.employee_id,
                    existing.bank_id,
                    existing.email_otp.attempts,
                    existing.email_otp.max_attempts,
                )
                raise OtpAttemptLimitError(
                    "Maximum OTP verification attempts exceeded. Request a new code."
                )

            # Equalize response timing across unknown, already-verified, missing, expired,
            # and consumed OTPs without introducing artificial sleeps or DoS amplification.
            verify_otp(payload.otp_code, _DUMMY_OTP_HASH)

            if existing is None:
                logger.info("OTP verify rejected: employee not found in bank '%s'.", payload.bank_id)
            elif existing.email_verification_status == VerificationCheckStatus.VERIFIED:
                logger.info(
                    "OTP verify rejected: email already verified for '%s' in bank '%s'.",
                    existing.employee_id,
                    existing.bank_id,
                )
            else:
                logger.info(
                    "OTP verify rejected for '%s' in bank '%s' (reason=inactive_expired_or_consumed).",
                    existing.employee_id,
                    existing.bank_id,
                )
            raise OtpVerificationError(self.GENERIC_VERIFY_ERROR)

        challenge = reserved.email_otp
        if not verify_otp(payload.otp_code, challenge.otp_hash):
            logger.info(
                "OTP verify failed Argon2 check for '%s' in bank '%s' (attempt=%s/%s).",
                reserved.employee_id,
                reserved.bank_id,
                challenge.attempts,
                challenge.max_attempts,
            )
            if challenge.attempts >= challenge.max_attempts:
                raise OtpAttemptLimitError(
                    "Maximum OTP verification attempts exceeded. Request a new code."
                )
            raise OtpVerificationError(self.GENERIC_VERIFY_ERROR)

        verified_employee = await self._employee_repository.mark_email_verified_and_consume_otp(
            bank_id=reserved.bank_id,
            employee_id=reserved.employee_id,
            challenge_id=challenge.challenge_id,
            now=now,
            max_attempts=challenge.max_attempts,
        )
        if verified_employee is None:
            logger.info(
                "OTP verify lost single-use consumption race for '%s' in bank '%s'.",
                reserved.employee_id,
                reserved.bank_id,
            )
            raise OtpVerificationError(self.GENERIC_VERIFY_ERROR)

        logger.info(
            "Verified corporate email and activated sign-in access for employee in bank '%s' (kyc_status='%s').",
            verified_employee.bank_id,
            verified_employee.verification_status.value,
        )

        public_employee = EmployeePublic.model_validate(verified_employee.model_dump())
        return OtpVerifyResponse(
            message="Corporate email verified. Your employee account is now active for sign-in.",
            employee=public_employee,
        )
