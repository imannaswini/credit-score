"""Reusable FastAPI authentication dependencies with verification and bank isolation guards."""

from __future__ import annotations

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.config import Settings, get_settings
from app.core.database import db_manager
from app.core.security import (
    BankIsolationError,
    SecurityConfigurationError,
    TokenError,
    assert_bank_isolation,
    verify_token,
)
from app.models.employee import EmployeeDocument, ensure_utc_datetime, utc_now
from app.repositories.employee_repository import EmployeeRepository, RepositoryUnavailableError
from app.services.email_service import BrevoEmailService, TransactionalEmailProvider

bearer_scheme = HTTPBearer(auto_error=False)
_default_employee_repository = EmployeeRepository(database_manager=db_manager)


def get_employee_repository() -> EmployeeRepository:
    """Dependency provider for the shared bank-scoped EmployeeRepository."""
    return _default_employee_repository


def get_email_provider() -> TransactionalEmailProvider:
    """Dependency provider for the configured Brevo transactional email service."""
    return BrevoEmailService(settings=get_settings())


def get_auth_settings() -> Settings:
    """Dependency provider for centralized backend Settings (overridable in tests)."""
    return get_settings()


async def get_current_active_employee(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    repository: EmployeeRepository = Depends(get_employee_repository),
    settings: Settings = Depends(get_auth_settings),
) -> EmployeeDocument:
    """Authenticate Bearer JWT access token, validate active server session, and enforce active-account access."""
    if credentials is None or credentials.scheme.lower() != "bearer" or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        claims = verify_token(
            credentials.credentials,
            expected_type="access",
            settings=settings,
        )
    except SecurityConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Authentication service configuration is incomplete.",
        ) from exc
    except TokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail=str(exc),
            headers={"WWW-Authenticate": "Bearer"},
        ) from exc

    employee_id = str(claims["sub"]).strip()
    bank_id = str(claims["bank_id"]).strip()
    session_id = str(claims.get("sid") or "").strip()
    if not session_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Access token is missing required session claim.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    try:
        employee = await repository.find_by_employee_id(bank_id=bank_id, employee_id=employee_id)
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc

    if employee is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authenticated employee account was not found.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    access = employee.evaluate_access()
    if not access.eligible:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=access.reason
            or "Active employee account with verified corporate email is required to access workspace resources.",
        )

    session = employee.refresh_sessions.get(session_id)
    now = utc_now()
    if (
        session is None
        or session.revoked_at is not None
        or ensure_utc_datetime(session.expires_at) <= now
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session has been revoked or expired. Sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return employee


# Backwards-compatible dependency alias.
get_current_verified_employee = get_current_active_employee


def enforce_employee_bank_scope(employee: EmployeeDocument, target_bank_id: str) -> None:
    """Raise HTTP 403 when an authenticated employee attempts cross-bank resource access."""
    try:
        assert_bank_isolation(employee.bank_id, target_bank_id)
    except (BankIsolationError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Cross-bank resource access is forbidden.",
        ) from exc
