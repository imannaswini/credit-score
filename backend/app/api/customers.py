"""Bank-scoped Customer Management API endpoints."""

from __future__ import annotations

from typing import Literal, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.dependencies import get_auth_settings, get_current_active_employee
from app.core.config import Settings
from app.core.database import db_manager
from app.models.customer import CustomerSegment, CustomerSourceType
from app.models.employee import EmployeeDocument
from app.repositories.customer_repository import (
    CustomerRepository,
    DuplicateCustomerError,
)
from app.repositories.employee_repository import RepositoryUnavailableError
from app.schemas.customer import (
    CustomerCreateRequest,
    CustomerCreateResponse,
    CustomerListResponse,
    CustomerPublic,
)
from app.services.customer_service import CustomerNotFoundError, CustomerService

router = APIRouter(prefix="/api/customers", tags=["Customers"])

_default_customer_repository = CustomerRepository(database_manager=db_manager)


def get_customer_repository() -> CustomerRepository:
    """Dependency provider for the shared CustomerRepository."""
    return _default_customer_repository


def get_customer_service(
    repository: CustomerRepository = Depends(get_customer_repository),
    settings: Settings = Depends(get_auth_settings),
) -> CustomerService:
    """Dependency provider for CustomerService."""
    return CustomerService(repository=repository, settings=settings)


SyntheticRiskSegment = Literal["Low Risk", "Moderate Risk", "Elevated Risk", "High Risk"]


@router.get(
    "",
    response_model=CustomerListResponse,
    status_code=status.HTTP_200_OK,
    summary="List paginated and filtered customers belonging to the authenticated employee's bank",
)
async def list_bank_customers(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    search: Optional[str] = Query(default=None, max_length=120),
    risk_segment: Optional[SyntheticRiskSegment] = Query(default=None),
    segment: Optional[CustomerSegment] = Query(default=None),
    source_type: Optional[CustomerSourceType] = Query(default=None),
    current_employee: EmployeeDocument = Depends(get_current_active_employee),
    service: CustomerService = Depends(get_customer_service),
) -> CustomerListResponse:
    """Fetch paginated, filtered, bank-scoped customer records without legacy auto-seeding."""
    try:
        return await service.list_customers(
            current_employee,
            page=page,
            page_size=page_size,
            search=search,
            risk_segment=risk_segment,
            segment=segment,
            source_type=source_type,
        )
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc


@router.post(
    "",
    response_model=CustomerCreateResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Register a new customer record within the authenticated employee's bank",
)
async def create_bank_customer(
    payload: CustomerCreateRequest,
    current_employee: EmployeeDocument = Depends(get_current_active_employee),
    service: CustomerService = Depends(get_customer_service),
) -> CustomerCreateResponse:
    """Validate and persist a new customer record scoped to the authenticated employee's bank."""
    try:
        return await service.create_customer(current_employee, payload)
    except DuplicateCustomerError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=str(exc),
        ) from exc
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc


@router.get(
    "/{customer_id}",
    response_model=CustomerPublic,
    status_code=status.HTTP_200_OK,
    summary="Fetch a specific customer within the authenticated employee's bank",
)
async def get_bank_customer(
    customer_id: str,
    current_employee: EmployeeDocument = Depends(get_current_active_employee),
    service: CustomerService = Depends(get_customer_service),
) -> CustomerPublic:
    """Retrieve a single customer profile strictly isolated by authenticated bank_id."""
    try:
        return await service.get_customer(current_employee, customer_id)
    except CustomerNotFoundError as exc:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(exc),
        ) from exc
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc
