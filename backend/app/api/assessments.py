"""Bank-scoped Credit Assessment persistence and decision API endpoints."""

from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status

from app.api.customers import get_customer_repository
from app.api.dependencies import get_current_active_employee
from app.api.ml_predictions import get_loan_approval_service
from app.core.database import db_manager
from app.models.assessment import AssessmentDecisionStatus
from app.models.employee import EmployeeDocument
from app.repositories.assessment_repository import AssessmentRepository
from app.repositories.customer_repository import CustomerRepository
from app.repositories.employee_repository import RepositoryUnavailableError
from app.schemas.assessment import (
    AssessmentCreateRequest,
    AssessmentCreateResponse,
    AssessmentDecisionUpdateRequest,
    AssessmentListResponse,
    AssessmentPublic,
)
from app.services.assessment_service import (
    AssessmentCustomerNotFoundError,
    AssessmentNotFoundError,
    AssessmentService,
)
from app.services.loan_approval_service import LoanApprovalService
from app.services.ml_inference import (
    PredictionInferenceError,
    PredictionServiceUnavailableError,
)
from app.services.ml_preprocessing import PreprocessingValidationError

router = APIRouter(prefix="/api/assessments", tags=["Assessments"])

_default_assessment_repository = AssessmentRepository(database_manager=db_manager)


def get_assessment_repository() -> AssessmentRepository:
    """Dependency provider for the shared AssessmentRepository."""
    return _default_assessment_repository


def get_assessment_service(
    assessment_repository: AssessmentRepository = Depends(get_assessment_repository),
    customer_repository: CustomerRepository = Depends(get_customer_repository),
    loan_approval_service: LoanApprovalService = Depends(get_loan_approval_service),
) -> AssessmentService:
    """Dependency provider for AssessmentService."""
    return AssessmentService(
        assessment_repository=assessment_repository,
        customer_repository=customer_repository,
        loan_approval_service=loan_approval_service,
    )


@router.post(
    "",
    response_model=AssessmentCreateResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Compute server-side experimental ML predictions and persist bank-scoped assessment",
)
async def create_bank_assessment(
    payload: AssessmentCreateRequest,
    current_employee: EmployeeDocument = Depends(get_current_active_employee),
    service: AssessmentService = Depends(get_assessment_service),
) -> AssessmentCreateResponse:
    """Run real Indian loan-approval models server-side and save assessment scoped to employee bank."""
    try:
        return await service.create_assessment(current_employee, payload)
    except AssessmentCustomerNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except PreprocessingValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)
        ) from exc
    except PredictionServiceUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)
        ) from exc
    except PredictionInferenceError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc)
        ) from exc
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc


@router.get(
    "",
    response_model=AssessmentListResponse,
    status_code=status.HTTP_200_OK,
    summary="List paginated credit assessments belonging to the authenticated employee's bank",
)
async def list_bank_assessments(
    customer_id: Optional[str] = Query(default=None, min_length=3, max_length=64),
    decision_status: Optional[AssessmentDecisionStatus] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=50, ge=1, le=200),
    current_employee: EmployeeDocument = Depends(get_current_active_employee),
    service: AssessmentService = Depends(get_assessment_service),
) -> AssessmentListResponse:
    """List bank-scoped persisted assessments sorted newest-first."""
    try:
        return await service.list_assessments(
            current_employee,
            customer_id=customer_id,
            decision_status=decision_status,
            page=page,
            page_size=page_size,
        )
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc


@router.get(
    "/{case_id}",
    response_model=AssessmentPublic,
    status_code=status.HTTP_200_OK,
    summary="Fetch a specific persisted assessment within the authenticated employee's bank",
)
async def get_bank_assessment(
    case_id: str,
    current_employee: EmployeeDocument = Depends(get_current_active_employee),
    service: AssessmentService = Depends(get_assessment_service),
) -> AssessmentPublic:
    """Retrieve one persisted assessment strictly isolated by authenticated bank_id."""
    try:
        return await service.get_assessment(current_employee, case_id)
    except AssessmentNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc


@router.patch(
    "/{case_id}/decision",
    response_model=AssessmentCreateResponse,
    status_code=status.HTTP_200_OK,
    summary="Update final underwriting decision on a persisted assessment",
)
async def update_bank_assessment_decision(
    case_id: str,
    payload: AssessmentDecisionUpdateRequest,
    current_employee: EmployeeDocument = Depends(get_current_active_employee),
    service: AssessmentService = Depends(get_assessment_service),
) -> AssessmentCreateResponse:
    """Persist officer final decision and remarks within authenticated bank_id."""
    try:
        return await service.update_decision(current_employee, case_id, payload)
    except AssessmentNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except RepositoryUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database service is currently unavailable.",
        ) from exc
