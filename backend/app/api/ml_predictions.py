"""ML prediction API endpoints (US Mortgage Default vs. Indian Loan Approval)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status

from app.api.ml_health import get_ml_loader
from app.schemas.ml import (
    DefaultPredictionRequest,
    DefaultPredictionResponse,
    LoanApprovalPredictionRequest,
    LoanApprovalPredictionResponse,
)
from app.services.default_prediction_service import DefaultPredictionService
from app.services.loan_approval_service import LoanApprovalService
from app.services.ml_inference import (
    PredictionInferenceError,
    PredictionServiceUnavailableError,
)
from app.services.ml_loader import ModelLoader
from app.services.ml_preprocessing import PreprocessingValidationError

router = APIRouter(tags=["ML Predictions"])


def get_default_prediction_service(
    loader: ModelLoader = Depends(get_ml_loader),
) -> DefaultPredictionService:
    """Dependency provider for the US Mortgage Default prediction service."""
    return DefaultPredictionService(loader=loader)


def get_loan_approval_service(
    loader: ModelLoader = Depends(get_ml_loader),
) -> LoanApprovalService:
    """Dependency provider for the experimental Indian Loan Approval service."""
    return LoanApprovalService(loader=loader)


@router.post(
    "/api/ml/default/predict",
    response_model=DefaultPredictionResponse,
    status_code=status.HTTP_200_OK,
    summary="Predict US mortgage default probability using CatBoost and EBM",
)
async def predict_default_risk(
    payload: DefaultPredictionRequest,
    service: DefaultPredictionService = Depends(get_default_prediction_service),
) -> DefaultPredictionResponse:
    """Return independent uncalibrated CatBoost and EBM US mortgage default scores."""
    try:
        return await service.predict(payload)
    except PreprocessingValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc
    except PredictionServiceUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except PredictionInferenceError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(exc),
        ) from exc


@router.post(
    "/api/loan-approval/predict",
    response_model=LoanApprovalPredictionResponse,
    status_code=status.HTTP_200_OK,
    summary="Classify experimental Indian historical loan approval using CatBoost and EBM",
)
async def predict_loan_approval(
    payload: LoanApprovalPredictionRequest,
    service: LoanApprovalService = Depends(get_loan_approval_service),
) -> LoanApprovalPredictionResponse:
    """Return independent CatBoost and EBM historical approval probabilities (experimental only)."""
    try:
        return await service.predict(payload)
    except PreprocessingValidationError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=str(exc),
        ) from exc
    except PredictionServiceUnavailableError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=str(exc),
        ) from exc
    except PredictionInferenceError as exc:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(exc),
        ) from exc
