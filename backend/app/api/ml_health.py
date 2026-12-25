"""Read-only ML pipeline readiness endpoints (US Default vs. Indian Loan Approval)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, status

from app.schemas.ml import DefaultMlHealthResponse, LoanApprovalHealthResponse
from app.services.ml_loader import ModelLoader, ml_loader

router = APIRouter(tags=["ML Readiness"])


def get_ml_loader() -> ModelLoader:
    """Dependency provider returning the shared FastAPI lifespan ModelLoader."""
    return ml_loader


@router.get(
    "/api/ml/default/health",
    response_model=DefaultMlHealthResponse,
    status_code=status.HTTP_200_OK,
    summary="Readiness check for US Mortgage Default prediction pipeline",
)
async def get_default_ml_health(
    loader: ModelLoader = Depends(get_ml_loader),
) -> DefaultMlHealthResponse:
    """Report isolated readiness and schema metadata for the US Mortgage Default pipeline."""
    return loader.get_default_health()


@router.get(
    "/api/loan-approval/health",
    response_model=LoanApprovalHealthResponse,
    status_code=status.HTTP_200_OK,
    summary="Readiness check for experimental Indian Loan Approval benchmark pipeline",
)
async def get_loan_approval_health(
    loader: ModelLoader = Depends(get_ml_loader),
) -> LoanApprovalHealthResponse:
    """Report isolated readiness and experimental benchmark notices for Indian Loan Approval."""
    return loader.get_loan_approval_health()
