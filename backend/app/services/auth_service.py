"""Employee authentication service handling Argon2 verification, JWT issuance, rotation, and logout."""

from __future__ import annotations

from datetime import timedelta
import logging
from typing import Optional
import uuid

from app.core.config import Settings, get_settings
from app.core.security import (
    TokenError,
    assert_bank_isolation,
    create_access_token,
    create_refresh_token,
    hash_password,
    verify_password,
    verify_token,
)
from app.core.verification import AccountStatus, VerificationState
from app.models.employee import RefreshSessionRecord, ensure_utc_datetime, utc_now
from app.repositories.employee_repository import EmployeeRepository
from app.schemas.auth import (
    EmployeeLoginRequest,
    LogoutResponse,
    TokenRefreshRequest,
    TokenResponse,
)
from app.schemas.employee import EmployeePublic

logger = logging.getLogger("avenor.services.auth")

# Pre-computed once at module load for constant-work Argon2 timing parity when an account is missing.
_DUMMY_PASSWORD_HASH = hash_password("AvenorDummyParity#2026!")


class InvalidCredentialsError(Exception):
    """Raised when bank-scoped identifier or password authentication fails."""


class LoginLockoutError(RuntimeError):
    """Raised when temporary brute-force lockout is active after repeated failed sign-ins."""

    def __init__(self, retry_after_seconds: int) -> None:
        super().__init__(
            f"Too many failed sign-in attempts. Please wait {retry_after_seconds} seconds before retrying."
        )
        self.retry_after_seconds = retry_after_seconds


class EmployeeAccessDeniedError(PermissionError):
    """Raised after password verification when account access is inactive, email-unverified, or restricted."""

    def __init__(
        self,
        account_status: AccountStatus,
        message: Optional[str] = None,
        verification_status: Optional[VerificationState] = None,
    ) -> None:
        self.account_status = account_status
        self.verification_status = verification_status or (
            VerificationState.REJECTED
            if account_status == AccountStatus.REJECTED
            else VerificationState.PENDING_REVIEW
        )
        if message:
            resolved_message = message
        elif account_status == AccountStatus.PENDING_EMAIL_VERIFICATION:
            resolved_message = "Verify your institutional work email using OTP before signing in."
        elif account_status in {AccountStatus.DISABLED, AccountStatus.SUSPENDED, AccountStatus.REJECTED}:
            resolved_message = (
                f"This employee account is {account_status.value}. Contact your institutional administrator."
            )
        else:
            resolved_message = "This employee account is not active for workspace sign-in."
        super().__init__(resolved_message)


# Backwards-compatible exception alias retained for imports/tests.
EmployeeNotVerifiedError = EmployeeAccessDeniedError


class SessionAuthenticationError(Exception):
    """Raised when a refresh token or active session is invalid, expired, or revoked."""


class AuthService:
    """Coordinates employee sign-in, session issuance, refresh rotation, and server-side revocation."""

    GENERIC_CREDENTIALS_ERROR = "Invalid corporate credentials."

    def __init__(
        self,
        employee_repository: EmployeeRepository,
        settings: Optional[Settings] = None,
    ) -> None:
        self._employee_repository = employee_repository
        self._settings = settings or get_settings()

    def _issue_session_tokens(
        self,
        *,
        employee_id: str,
        bank_id: str,
        designation: str,
        session_id: str,
        refresh_jti: str,
    ) -> tuple[str, str]:
        access_token = create_access_token(
            subject=employee_id,
            bank_id=bank_id,
            extra_claims={"sid": session_id, "designation": designation},
            settings=self._settings,
        )
        refresh_token = create_refresh_token(
            subject=employee_id,
            bank_id=bank_id,
            extra_claims={"sid": session_id},
            jti=refresh_jti,
            settings=self._settings,
        )
        return access_token, refresh_token

    async def login(self, payload: EmployeeLoginRequest) -> TokenResponse:
        """Authenticate employee in bank scope, enforce verification & lockout, and issue JWT pair."""
        now = utc_now()
        employee = await self._employee_repository.find_by_identifier(
            bank_id=payload.bank_id,
            identifier=payload.identifier,
        )

        if employee is None:
            verify_password(payload.password, _DUMMY_PASSWORD_HASH)
            logger.info("Sign-in failed: employee identifier not found in bank '%s'.", payload.bank_id)
            raise InvalidCredentialsError(self.GENERIC_CREDENTIALS_ERROR)

        if employee.login_locked_until is not None:
            locked_until = ensure_utc_datetime(employee.login_locked_until)
            if locked_until > now:
                remaining = max(1, int((locked_until - now).total_seconds()))
                verify_password(payload.password, _DUMMY_PASSWORD_HASH)
                logger.info(
                    "Sign-in blocked by temporary lockout for '%s' in bank '%s' (%ss remaining).",
                    employee.employee_id,
                    employee.bank_id,
                    remaining,
                )
                raise LoginLockoutError(retry_after_seconds=remaining)

        if not verify_password(payload.password, employee.password_hash):
            updated = await self._employee_repository.record_failed_login(
                bank_id=employee.bank_id,
                employee_id=employee.employee_id,
                now=now,
                max_attempts=self._settings.login_max_failed_attempts,
                lockout_seconds=self._settings.login_lockout_seconds,
            )
            if updated is not None and updated.login_locked_until is not None:
                locked_until = ensure_utc_datetime(updated.login_locked_until)
                if locked_until > now:
                    remaining = max(1, int((locked_until - now).total_seconds()))
                    raise LoginLockoutError(retry_after_seconds=remaining)
            raise InvalidCredentialsError(self.GENERIC_CREDENTIALS_ERROR)

        # Password proven valid; enforce active email-verified account status (no compliance approval gate).
        access = employee.evaluate_access()
        if not access.eligible:
            logger.info(
                "Sign-in denied for employee in bank '%s' (account_status=%s, reason=%s).",
                employee.bank_id,
                access.account_status.value,
                access.code,
            )
            raise EmployeeAccessDeniedError(
                access.account_status,
                message=access.reason,
                verification_status=employee.verification_status,
            )

        session_id = uuid.uuid4().hex
        refresh_jti = uuid.uuid4().hex
        access_ttl_seconds = self._settings.jwt_access_token_expire_minutes * 60
        refresh_ttl_seconds = self._settings.jwt_refresh_token_expire_minutes * 60
        session_record = RefreshSessionRecord(
            session_id=session_id,
            current_jti=refresh_jti,
            issued_at=now,
            expires_at=now + timedelta(seconds=refresh_ttl_seconds),
        )

        access_token, refresh_token = self._issue_session_tokens(
            employee_id=employee.employee_id,
            bank_id=employee.bank_id,
            designation=employee.designation,
            session_id=session_id,
            refresh_jti=refresh_jti,
        )

        stored_employee = await self._employee_repository.create_login_session(
            bank_id=employee.bank_id,
            employee_id=employee.employee_id,
            session=session_record,
            now=now,
            max_sessions=self._settings.max_active_refresh_sessions,
        )
        if stored_employee is None:
            raise EmployeeAccessDeniedError(
                access.account_status,
                message=access.reason,
                verification_status=employee.verification_status,
            )

        logger.info(
            "Authenticated employee '%s' in bank '%s' (session=%s).",
            stored_employee.employee_id,
            stored_employee.bank_id,
            session_id,
        )
        return TokenResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            token_type="bearer",
            expires_in_seconds=access_ttl_seconds,
            refresh_expires_in_seconds=refresh_ttl_seconds,
            employee=EmployeePublic.model_validate(stored_employee.model_dump()),
        )

    async def refresh(self, payload: TokenRefreshRequest) -> TokenResponse:
        """Validate a refresh token, rotate its JTI atomically, and revoke on replay."""
        try:
            claims = verify_token(
                payload.refresh_token,
                expected_type="refresh",
                settings=self._settings,
            )
        except TokenError as exc:
            raise SessionAuthenticationError(str(exc)) from exc

        employee_id = str(claims["sub"]).strip()
        bank_id = str(claims["bank_id"]).strip()
        incoming_jti = str(claims.get("jti") or "").strip()
        session_id = str(claims.get("sid") or "").strip()
        if not incoming_jti or not session_id:
            raise SessionAuthenticationError("Refresh token is missing required session claims.")

        now = utc_now()
        new_jti = uuid.uuid4().hex
        refresh_ttl_seconds = self._settings.jwt_refresh_token_expire_minutes * 60
        new_expires_at = now + timedelta(seconds=refresh_ttl_seconds)

        existing = await self._employee_repository.find_by_employee_id(
            bank_id=bank_id,
            employee_id=employee_id,
        )
        if existing is None:
            raise SessionAuthenticationError("Employee session could not be verified.")

        access = existing.evaluate_access()
        if not access.eligible:
            await self._employee_repository.revoke_all_refresh_sessions(
                bank_id=bank_id,
                employee_id=employee_id,
                now=now,
                reason=f"account_{access.account_status.value}",
            )
            raise EmployeeAccessDeniedError(
                access.account_status,
                message=access.reason,
                verification_status=existing.verification_status,
            )

        access_token, refresh_token = self._issue_session_tokens(
            employee_id=existing.employee_id,
            bank_id=existing.bank_id,
            designation=existing.designation,
            session_id=session_id,
            refresh_jti=new_jti,
        )

        rotated = await self._employee_repository.rotate_refresh_session(
            bank_id=existing.bank_id,
            employee_id=existing.employee_id,
            session_id=session_id,
            expected_jti=incoming_jti,
            new_jti=new_jti,
            new_expires_at=new_expires_at,
            now=now,
        )
        if rotated is None:
            session_record = existing.refresh_sessions.get(session_id)
            if (
                session_record is not None
                and session_record.revoked_at is None
                and session_record.current_jti != incoming_jti
            ):
                # Old rotated refresh token was replayed -> revoke entire session immediately.
                await self._employee_repository.revoke_refresh_session(
                    bank_id=existing.bank_id,
                    employee_id=existing.employee_id,
                    session_id=session_id,
                    now=now,
                    reason="refresh_token_reuse_detected",
                )
                logger.warning(
                    "Detected refresh token reuse for '%s' in bank '%s' (session=%s); revoked session.",
                    existing.employee_id,
                    existing.bank_id,
                    session_id,
                )
            raise SessionAuthenticationError("Refresh session is invalid, expired, or revoked.")

        return TokenResponse(
            access_token=access_token,
            refresh_token=refresh_token,
            token_type="bearer",
            expires_in_seconds=self._settings.jwt_access_token_expire_minutes * 60,
            refresh_expires_in_seconds=refresh_ttl_seconds,
            employee=EmployeePublic.model_validate(rotated.model_dump()),
        )

    async def logout(
        self,
        *,
        access_token: Optional[str],
        refresh_token: Optional[str],
    ) -> LogoutResponse:
        """Revoke the active employee session identified by bearer access token and/or refresh token."""
        if not access_token and not refresh_token:
            raise SessionAuthenticationError(
                "Provide an Authorization bearer token or refresh_token to sign out."
            )

        access_claims: Optional[dict] = None
        refresh_claims: Optional[dict] = None

        if access_token:
            try:
                access_claims = verify_token(
                    access_token,
                    expected_type="access",
                    settings=self._settings,
                )
            except TokenError as exc:
                if not refresh_token:
                    raise SessionAuthenticationError(str(exc)) from exc

        if refresh_token:
            try:
                refresh_claims = verify_token(
                    refresh_token,
                    expected_type="refresh",
                    settings=self._settings,
                )
            except TokenError as exc:
                if access_claims is None:
                    raise SessionAuthenticationError(str(exc)) from exc

        if access_claims is not None and refresh_claims is not None:
            assert_bank_isolation(access_claims["bank_id"], refresh_claims["bank_id"])
            if str(access_claims["sub"]) != str(refresh_claims["sub"]):
                raise SessionAuthenticationError("Session tokens do not match the same employee.")

        claims = access_claims or refresh_claims
        if claims is None:
            raise SessionAuthenticationError("Invalid session credentials.")

        employee_id = str(claims["sub"]).strip()
        bank_id = str(claims["bank_id"]).strip()
        session_id = str(claims.get("sid") or "").strip()
        if not session_id:
            raise SessionAuthenticationError("Token is missing required session identifier.")

        revoked = await self._employee_repository.revoke_refresh_session(
            bank_id=bank_id,
            employee_id=employee_id,
            session_id=session_id,
            now=utc_now(),
            reason="logout",
        )
        logger.info(
            "Processed session logout for '%s' in bank '%s' (session=%s, revoked=%s).",
            employee_id,
            bank_id,
            session_id,
            revoked,
        )
        return LogoutResponse(
            message="Employee session signed out and revoked.",
            revoked=revoked,
        )
