"""Authenticated bank-scoped dashboard API."""

from fastapi import APIRouter, Depends, HTTPException

from app.api.assessments import get_assessment_repository
from app.api.customers import get_customer_repository
from app.api.dependencies import get_current_active_employee
from app.models.employee import EmployeeDocument
from app.repositories.assessment_repository import AssessmentRepository
from app.repositories.customer_repository import CustomerRepository
from app.repositories.employee_repository import RepositoryUnavailableError
from app.schemas.dashboard import DashboardSummary
from app.services.dashboard_service import DashboardService

router = APIRouter(prefix="/api/dashboard", tags=["Dashboard"])


@router.get("/summary", response_model=DashboardSummary)
async def get_dashboard_summary(
    employee: EmployeeDocument = Depends(get_current_active_employee),
    customers: CustomerRepository = Depends(get_customer_repository),
    assessments: AssessmentRepository = Depends(get_assessment_repository),
) -> DashboardSummary:
    try:
        return await DashboardService(customers, assessments).summary(employee)
    except RepositoryUnavailableError as exc:
        raise HTTPException(status_code=503, detail="Database service is currently unavailable.") from exc
