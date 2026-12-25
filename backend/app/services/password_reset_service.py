"""Password recovery and reset service reusing Brevo OTP locking, verification, and Argon2 hashing."""

from __future__ import annotations

from datetime import timedelta
import logging
from typing import Optional
import uuid

from app.core.config import Settings, get_settings
from app.core.security import (
    TokenError,
    assert_bank_isolation,
    create_password_reset_token,
    generate_secure_otp,
    hash_otp,
    hash_password,
    verify_otp,
    verify_token,
)
from app.core.verification import VerificationState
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
from app.schemas.auth import (
    PasswordResetConfirmRequest,
    PasswordResetConfirmResponse,
    PasswordResetRequest,
    PasswordResetVerifyOtpRequest,
    PasswordResetVerifyOtpResponse,
)
from app.schemas.otp import OtpSendResponse
from app.services.email_service import (
    EmailDeliveryError,
    TransactionalEmailProvider,
)
from app.services.otp_service import (
    _DUMMY_OTP_HASH,
    OtpAttemptLimitError,
    OtpCooldownError,
    OtpVerificationError,
)

logger = logging.getLogger("avenor.services.password_reset")


class PasswordResetService:
    """Coordinates anti-enumeration Brevo OTP recovery and atomic Argon2 password resets."""

    GENERIC_RESET_REQUEST_MESSAGE = (
        "If a matching institutional employee account exists, a password recovery code has been dispatched."
    )
    GENERIC_RESET_ERROR = "Invalid or expired password recovery credentials."

    def __init__(
        self,
        employee_repository: EmployeeRepository,
        email_provider: TransactionalEmailProvider,
        settings: Optional[Settings] = None,
    ) -> None:
        self._employee_repository = employee_repository
        self._email_provider = email_provider
        self._settings = settings or get_settings()

    def _generic_send_response(self) -> OtpSendResponse:
        return OtpSendResponse(
            message=self.GENERIC_RESET_REQUEST_MESSAGE,
            expires_in_seconds=self._settings.otp_expire_minutes * 60,
            cooldown_seconds=self._settings.otp_resend_cooldown_seconds,
            provider=getattr(self._email_provider, "provider_name", "brevo"),
        )

    async def _send_recovery_email(
        self,
        *,
        recipient_email: str,
        recipient_name: str,
        otp_code: str,
        expires_minutes: int,
    ):
        sender = getattr(self._email_provider, "send_password_reset_otp_email", None)
        if callable(sender):
            return await sender(
                recipient_email=recipient_email,
                recipient_name=recipient_name,
                otp_code=otp_code,
                expires_minutes=expires_minutes,
            )
        return await self._email_provider.send_otp_email(
            recipient_email=recipient_email,
            recipient_name=recipient_name,
            otp_code=otp_code,
            expires_minutes=expires_minutes,
        )

    async def request_reset_otp(self, payload: PasswordResetRequest) -> OtpSendResponse:
        """Reserve atomic dispatch lock and deliver password-reset OTP without account enumeration."""
        self._email_provider.ensure_configured()

        now = utc_now()
        raw_otp = generate_secure_otp(length=self._settings.otp_length)
        otp_hash = hash_otp(raw_otp)
        challenge_id = uuid.uuid4().hex
        expires_at = now + timedelta(seconds=self._settings.otp_expire_minutes * 60)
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
            verified_at=None,
            consumed_at=None,
            provider=getattr(self._email_provider, "provider_name", "brevo"),
            provider_message_id=None,
        )

        reserved = await self._employee_repository.reserve_password_reset_otp_dispatch(
            bank_id=payload.bank_id,
            work_email=payload.work_email,
            employee_id=payload.employee_id,
            challenge=pending_challenge,
            now=now,
            cooldown_seconds=self._settings.otp_resend_cooldown_seconds,
            max_failed_dispatches=self._settings.otp_max_failed_dispatches,
            failed_dispatch_cooldown_seconds=self._settings.otp_failed_dispatch_cooldown_seconds,
        )

        if reserved is None:
            existing = await self._employee_repository.find_by_email_for_otp(
                bank_id=payload.bank_id,
                work_email=payload.work_email,
                employee_id=payload.employee_id,
            )
            if existing is None or existing.verification_status == VerificationState.REJECTED:
                logger.info(
                    "Password reset lookup missed for bank '%s' (no eligible matching employee); OTP dispatch not reserved.",
                    payload.bank_id,
                )
                return self._generic_send_response()

            challenge = existing.password_reset_otp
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
                    "Password reset lookup matched for bank '%s'; OTP dispatch not reserved (status=%s, retry_after=%ss).",
                    payload.bank_id,
                    challenge.status.value,
                    remaining,
                )
                raise OtpCooldownError(retry_after_seconds=remaining)

            logger.info(
                "Password reset lookup matched for bank '%s'; OTP dispatch not reserved.",
                payload.bank_id,
            )
            return self._generic_send_response()

        logger.info(
            "Password reset lookup matched for bank '%s'; OTP dispatch reserved.",
            reserved.bank_id,
        )

        try:
            delivery = await self._send_recovery_email(
                recipient_email=reserved.work_email,
                recipient_name=reserved.full_name,
                otp_code=raw_otp,
                expires_minutes=self._settings.otp_expire_minutes,
            )
        except EmailDeliveryError as exc:
            try:
                await self._employee_repository.fail_password_reset_otp_dispatch(
                    bank_id=reserved.bank_id,
                    employee_id=reserved.employee_id,
                    challenge_id=challenge_id,
                    failed_at=utc_now(),
                )
            except RepositoryUnavailableError:
                logger.warning(
                    "Password reset OTP dispatch lock release failed for bank '%s'.",
                    reserved.bank_id,
                )
            logger.warning(
                "Password reset Brevo delivery failed for bank '%s' (%s); returning generic response.",
                reserved.bank_id,
                type(exc).__name__,
            )
            return self._generic_send_response()

        confirmed = await self._employee_repository.confirm_password_reset_otp_dispatch(
            bank_id=reserved.bank_id,
            employee_id=reserved.employee_id,
            challenge_id=challenge_id,
            provider_message_id=delivery.message_id,
            confirmed_at=utc_now(),
        )
        if not confirmed:
            raise RepositoryUnavailableError("Password reset OTP confirmation failed.")

        logger.info(
            "Password reset Brevo delivery succeeded for bank '%s'.",
            reserved.bank_id,
        )
        return self._generic_send_response()

    async def verify_reset_otp(
        self,
        payload: PasswordResetVerifyOtpRequest,
    ) -> PasswordResetVerifyOtpResponse:
        """Validate password-reset OTP atomically and issue a short-lived reset authorization JWT."""
        now = utc_now()
        max_attempts = self._settings.otp_max_attempts

        reserved = await self._employee_repository.reserve_password_reset_otp_attempt(
            bank_id=payload.bank_id,
            work_email=payload.work_email,
            employee_id=payload.employee_id,
            now=now,
            max_attempts=max_attempts,
        )

        if reserved is None or reserved.password_reset_otp is None:
            existing = await self._employee_repository.find_by_email_for_otp(
                bank_id=payload.bank_id,
                work_email=payload.work_email,
                employee_id=payload.employee_id,
            )
            if (
                existing is not None
                and existing.verification_status != VerificationState.REJECTED
                and existing.password_reset_otp is not None
                and existing.password_reset_otp.status == OtpChallengeStatus.ACTIVE
                and existing.password_reset_otp.consumed_at is None
                and ensure_utc_datetime(existing.password_reset_otp.expires_at) > now
                and existing.password_reset_otp.attempts >= existing.password_reset_otp.max_attempts
            ):
                logger.info(
                    "Password reset OTP verification blocked for bank '%s' (attempt %s of %s; limit reached).",
                    payload.bank_id,
                    existing.password_reset_otp.attempts,
                    existing.password_reset_otp.max_attempts,
                )
                raise OtpAttemptLimitError(
                    "Maximum password recovery OTP attempts exceeded. Request a new code."
                )

            if existing is None or existing.verification_status == VerificationState.REJECTED:
                logger.info(
                    "Password reset OTP verification failed for bank '%s' (missing or ineligible account).",
                    payload.bank_id,
                )
            elif existing.password_reset_otp is None:
                logger.info(
                    "Password reset OTP verification failed for bank '%s' (missing challenge).",
                    payload.bank_id,
                )
            elif ensure_utc_datetime(existing.password_reset_otp.expires_at) <= now:
                logger.info(
                    "Password reset OTP verification failed for bank '%s' (expired challenge; attempt %s of %s).",
                    payload.bank_id,
                    existing.password_reset_otp.attempts,
                    existing.password_reset_otp.max_attempts,
                )
            else:
                logger.info(
                    "Password reset OTP verification failed for bank '%s' (inactive or consumed challenge; status=%s, attempt %s of %s).",
                    payload.bank_id,
                    existing.password_reset_otp.status.value,
                    existing.password_reset_otp.attempts,
                    existing.password_reset_otp.max_attempts,
                )

            verify_otp(payload.otp_code, _DUMMY_OTP_HASH)
            raise OtpVerificationError(self.GENERIC_RESET_ERROR)

        challenge = reserved.password_reset_otp
        if not verify_otp(payload.otp_code, challenge.otp_hash):
            logger.info(
                "Password reset OTP mismatch for bank '%s' (attempt %s of %s).",
                reserved.bank_id,
                challenge.attempts,
                challenge.max_attempts,
            )
            if challenge.attempts >= challenge.max_attempts:
                raise OtpAttemptLimitError(
                    "Maximum password recovery OTP attempts exceeded. Request a new code."
                )
            raise OtpVerificationError(self.GENERIC_RESET_ERROR)

        reset_ttl = timedelta(minutes=self._settings.password_reset_token_expire_minutes)
        verified_emp = await self._employee_repository.mark_password_reset_otp_verified(
            bank_id=reserved.bank_id,
            employee_id=reserved.employee_id,
            challenge_id=challenge.challenge_id,
            verified_at=now,
            reset_expires_at=now + reset_ttl,
            max_attempts=challenge.max_attempts,
        )
        if verified_emp is None:
            logger.info(
                "Password reset OTP verification failed for bank '%s' (challenge expired or superseded; attempt %s of %s).",
                reserved.bank_id,
                challenge.attempts,
                challenge.max_attempts,
            )
            raise OtpVerificationError(self.GENERIC_RESET_ERROR)

        logger.info(
            "Password reset OTP verified for bank '%s' (attempt %s of %s).",
            reserved.bank_id,
            challenge.attempts,
            challenge.max_attempts,
        )

        reset_token = create_password_reset_token(
            subject=verified_emp.employee_id,
            bank_id=verified_emp.bank_id,
            challenge_id=challenge.challenge_id,
            expires_delta=reset_ttl,
            settings=self._settings,
        )
        return PasswordResetVerifyOtpResponse(
            message="Recovery OTP verified. You may now set a new institutional password.",
            reset_token=reset_token,
            expires_in_seconds=int(reset_ttl.total_seconds()),
        )

    async def confirm_password_reset(
        self,
        payload: PasswordResetConfirmRequest,
    ) -> PasswordResetConfirmResponse:
        """Verify reset authorization token, consume verified challenge, update password hash, and revoke sessions."""
        try:
            claims = verify_token(
                payload.reset_token,
                expected_type="password_reset",
                settings=self._settings,
            )
        except TokenError as exc:
            raise OtpVerificationError(self.GENERIC_RESET_ERROR) from exc

        try:
            assert_bank_isolation(claims["bank_id"], payload.bank_id)
        except PermissionError as exc:
            raise OtpVerificationError(self.GENERIC_RESET_ERROR) from exc

        challenge_id = str(claims.get("cid") or "").strip()
        if str(claims["sub"]).strip() != payload.employee_id or not challenge_id:
            raise OtpVerificationError(self.GENERIC_RESET_ERROR)

        new_hash = hash_password(payload.new_password)
        updated = await self._employee_repository.consume_password_reset_and_update_password(
            bank_id=payload.bank_id,
            employee_id=payload.employee_id,
            work_email=payload.work_email,
            challenge_id=challenge_id,
            new_password_hash=new_hash,
            now=utc_now(),
        )
        if updated is None:
            raise OtpVerificationError(self.GENERIC_RESET_ERROR)

        logger.info(
            "Completed password reset and revoked active sessions in bank '%s'.",
            updated.bank_id,
        )
        return PasswordResetConfirmResponse(
            message="Institutional password updated successfully. All prior sessions have been signed out."
        )
