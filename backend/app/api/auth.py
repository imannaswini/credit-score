"""Authentication API endpoints (Registration, Brevo Email OTP, Login, JWT Sessions, Password Reset)."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Body, Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials

from app.api.dependencies import (
    bearer_scheme,
    get_auth_settings,
    get_current_active_employee,
    get_email_provider,
    get_employee_repository,
)
from app.core.config import Settings
from app.core.security import BankIsolationError, SecurityConfigurationError
from app.models.employee import EmployeeDocument
from app.repositories.employee_repository import (
    DuplicateEmployeeError,
    EmployeeRepository,
    RepositoryUnavailableError,
)
from app.schemas.auth import (
    EmployeeLoginRequest,
    LogoutRequest,
    LogoutResponse,
    PasswordResetConfirmRequest,
    PasswordResetConfirmResponse,
    PasswordResetRequest,
    PasswordResetVerifyOtpRequest,
    PasswordResetVerifyOtpResponse,
    TokenRefreshRequest,
    TokenResponse,
)
from app.schemas.employee import (
    EmployeePublic,
    EmployeeRegistrationInput,
    EmployeeRegistrationResponse,
)
from app.schemas.otp import (
    OtpSendRequest,
    OtpSendResponse,
    OtpVerifyRequest,
    OtpVerifyResponse,
)
from app.services.auth_service import (
    AuthService,
    EmployeeAccessDeniedError,
    InvalidCredentialsError,
    LoginLockoutError,
    SessionAuthenticationError,
)
from app.services.email_service import (
    EmailConfigurationError,
    TransactionalEmailProvider,
)
from app.services.otp_service import (
    EmailOtpService,
    OtpAttemptLimitError,
    OtpCooldownError,
    OtpVerificationError,
)
from app.services.password_reset_service import PasswordResetService
from app.services.registration_service import RegistrationService

router = APIRouter(prefix="/api/auth", tags=["Authentication"])


def get_registration_service(
    repository: EmployeeRepository = Depends(get_employee_repository),
) -> RegistrationService:
    """Dependency provider for RegistrationService."""
    return RegistrationService(employee_repository=repository)


def get_otp_service(
    repository: EmployeeRepository = Depends(get_employee_repository),
    email_provider: TransactionalEmailProvider = Depends(get_email_provider),
    settings: Settings = Depends(get_auth_settings),
) -> EmailOtpService:
    """Dependency provider for EmailOtpService."""
    return EmailOtpService(
        employee_repository=repository,
        email_provider=email_provider,
        settings=settings,
    )


def get_auth_service(
    repository: EmployeeRepository = Depends(get_employee_repository),
    settings: Settings = Depends(get_auth_settings),
) -> AuthService:
    """Dependency provider for AuthService."""
    return AuthService(employee_repository=repository, settings=settings)


def get_password_reset_service(
    repository: EmployeeRepository = Depends(get_employee_repository),
    email_provider: TransactionalEmailProvider = Depends(get_email_provider),
    settings: Settings = Depends(get_auth_settings),
) -> PasswordResetService:
    """Dependency provider for PasswordResetService."""
    return PasswordResetService(
        employee_repository=repository,
        email_provider=email_provider,
        settings=settings,
    )


@router.post(
    "/register",
    response_model=EmployeeRegistrationResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new bank employee account",
)
async def register_employee(
    payload: EmployeeRegistrationInput,
    service: RegistrationService = Depends(get_registration_service),
) -> EmployeeRegistrationResponse:
    """Register an employee within a bank namespace with all verification checks PENDING."""
    try:
        return await service.register_employee(payload)
    except DuplicateEmployeeError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc


@router.post(
    "/otp/send",
    response_model=OtpSendResponse,
    status_code=status.HTTP_200_OK,
    summary="Dispatch a single-use corporate email verification OTP via Brevo",
)
async def send_email_otp(
    payload: OtpSendRequest,
    service: EmailOtpService = Depends(get_otp_service),
) -> OtpSendResponse:
    """Generate and deliver a hashed corporate email OTP using Brevo."""
    try:
        return await service.send_otp(payload)
    except OtpCooldownError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(exc),
            headers={"Retry-After": str(exc.retry_after_seconds)},
        ) from exc
    except EmailConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc


@router.post(
    "/otp/verify",
    response_model=OtpVerifyResponse,
    status_code=status.HTTP_200_OK,
    summary="Verify a corporate email OTP code",
)
async def verify_email_otp(
    payload: OtpVerifyRequest,
    service: EmailOtpService = Depends(get_otp_service),
) -> OtpVerifyResponse:
    """Verify single-use corporate email OTP, update email_verification_status, and activate sign-in."""
    try:
        return await service.verify_otp(payload)
    except OtpAttemptLimitError as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc)) from exc
    except OtpVerificationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc


@router.post(
    "/login",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Authenticate active bank employee and issue JWT session tokens",
)
async def login_employee(
    payload: EmployeeLoginRequest,
    service: AuthService = Depends(get_auth_service),
) -> TokenResponse:
    """Authenticate by bank_id + email/employee_id + password and return access/refresh JWTs."""
    try:
        return await service.login(payload)
    except InvalidCredentialsError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except LoginLockoutError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(exc),
            headers={"Retry-After": str(exc.retry_after_seconds)},
        ) from exc
    except EmployeeAccessDeniedError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
            headers={
                "X-Account-Status": exc.account_status.value,
                "X-Verification-Status": exc.verification_status.value,
            },
        ) from exc
    except SecurityConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service configuration is incomplete.",
        ) from exc
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc


@router.post(
    "/refresh",
    response_model=TokenResponse,
    status_code=status.HTTP_200_OK,
    summary="Rotate refresh JWT and issue fresh access/refresh tokens",
)
async def refresh_session(
    payload: TokenRefreshRequest,
    service: AuthService = Depends(get_auth_service),
) -> TokenResponse:
    """Validate an active refresh token, rotate its JTI atomically, and revoke on replay."""
    try:
        return await service.refresh(payload)
    except EmployeeAccessDeniedError as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=str(exc),
        ) from exc
    except SessionAuthenticationError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except SecurityConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service configuration is incomplete.",
        ) from exc
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc


@router.post(
    "/logout",
    response_model=LogoutResponse,
    status_code=status.HTTP_200_OK,
    summary="Revoke active employee session",
)
async def logout_employee(
    payload: Optional[LogoutRequest] = Body(default=None),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    service: AuthService = Depends(get_auth_service),
) -> LogoutResponse:
    """Revoke the active employee session server-side."""
    access_token = (
        credentials.credentials
        if credentials is not None and credentials.scheme.lower() == "bearer"
        else None
    )
    refresh_token = payload.refresh_token if payload is not None else None
    try:
        return await service.logout(access_token=access_token, refresh_token=refresh_token)
    except (SessionAuthenticationError, BankIsolationError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc
    except SecurityConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service configuration is incomplete.",
        ) from exc
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc


@router.get(
    "/me",
    response_model=EmployeePublic,
    status_code=status.HTTP_200_OK,
    summary="Get authenticated active employee profile",
)
async def get_authenticated_employee_profile(
    current_employee: EmployeeDocument = Depends(get_current_active_employee),
) -> EmployeePublic:
    """Return non-sensitive authenticated employee profile (never hashes or session metadata)."""
    return EmployeePublic.model_validate(current_employee.model_dump())


@router.post(
    "/forgot-password",
    response_model=OtpSendResponse,
    status_code=status.HTTP_200_OK,
    summary="Request password recovery OTP via Brevo",
)
async def request_password_reset(
    payload: PasswordResetRequest,
    service: PasswordResetService = Depends(get_password_reset_service),
) -> OtpSendResponse:
    """Dispatch single-use password recovery OTP via Brevo with anti-enumeration semantics."""
    try:
        return await service.request_reset_otp(payload)
    except OtpCooldownError as exc:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=str(exc),
            headers={"Retry-After": str(exc.retry_after_seconds)},
        ) from exc
    except EmailConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc


@router.post(
    "/forgot-password/verify-otp",
    response_model=PasswordResetVerifyOtpResponse,
    status_code=status.HTTP_200_OK,
    summary="Verify password recovery OTP before password change",
)
async def verify_password_reset_otp(
    payload: PasswordResetVerifyOtpRequest,
    service: PasswordResetService = Depends(get_password_reset_service),
) -> PasswordResetVerifyOtpResponse:
    """Validate password recovery OTP and return short-lived reset authorization token."""
    try:
        return await service.verify_reset_otp(payload)
    except OtpAttemptLimitError as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc)) from exc
    except OtpVerificationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except SecurityConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service configuration is incomplete.",
        ) from exc
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc


@router.post(
    "/reset-password",
    response_model=PasswordResetConfirmResponse,
    status_code=status.HTTP_200_OK,
    summary="Reset password with verified recovery token and revoke active sessions",
)
async def reset_employee_password(
    payload: PasswordResetConfirmRequest,
    service: PasswordResetService = Depends(get_password_reset_service),
) -> PasswordResetConfirmResponse:
    """Update Argon2 password hash after OTP verification and invalidate existing sessions."""
    try:
        return await service.confirm_password_reset(payload)
    except OtpVerificationError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except SecurityConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service configuration is incomplete.",
        ) from exc
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc
