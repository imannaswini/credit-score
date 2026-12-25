"""Isolated prediction service for the experimental Indian Historical Loan Approval benchmark."""

from __future__ import annotations

from app.schemas.ml import (
    LoanApprovalModelPrediction,
    LoanApprovalPredictionRequest,
    LoanApprovalPredictionResponse,
)
from app.services.ml_inference import PredictionServiceUnavailableError, score_binary_models
from app.services.ml_loader import ModelLoader
from app.services.ml_preprocessing import (
    PreprocessingConfigurationError,
    PreprocessingService,
)

APPROVAL_CLASSIFICATION_THRESHOLD = 0.5


class LoanApprovalService:
    """Scores 11-feature Indian historical loan approval applications (experimental only)."""

    def __init__(
        self,
        loader: ModelLoader,
        preprocessing: PreprocessingService | None = None,
    ) -> None:
        self._loader = loader
        self._preprocessing = preprocessing or PreprocessingService(loader)

    async def predict(
        self, payload: LoanApprovalPredictionRequest
    ) -> LoanApprovalPredictionResponse:
        """Preprocess 11 features and return independent CatBoost & EBM approval probabilities."""
        state = self._loader.loan_approval_pipeline
        if state.readiness_status() != "ready" or state.catboost_model is None or state.ebm_model is None:
            raise PredictionServiceUnavailableError(
                "Indian Loan Approval benchmark models are currently unavailable."
            )

        try:
            batch = self._preprocessing.preprocess_loan_approval_features(payload.model_dump())
            dataframe = batch.to_dataframe()
        except PreprocessingConfigurationError as exc:
            raise PredictionServiceUnavailableError(
                "Indian Loan Approval preprocessing runtime is unavailable."
            ) from exc

        cb_prob, ebm_prob = await score_binary_models(
            dataframe,
            catboost_model=state.catboost_model,
            ebm_model=state.ebm_model,
            catboost_label="catboost_approval",
            ebm_label="ebm_approval",
        )

        cb_class = 1 if cb_prob >= APPROVAL_CLASSIFICATION_THRESHOLD else 0
        ebm_class = 1 if ebm_prob >= APPROVAL_CLASSIFICATION_THRESHOLD else 0
        notice = self._loader.get_loan_approval_health().experimental_notice

        return LoanApprovalPredictionResponse(
            classification_threshold=APPROVAL_CLASSIFICATION_THRESHOLD,
            residential_assets_clipped=bool(
                batch.audit.get("clipped_residential_assets_count", 0) > 0
            ),
            catboost_approval=LoanApprovalModelPrediction(
                model_name="catboost_approval",
                approval_probability=cb_prob,
                predicted_class=cb_class,
                predicted_status="Approved" if cb_class == 1 else "Rejected",
            ),
            ebm_approval=LoanApprovalModelPrediction(
                model_name="ebm_approval",
                approval_probability=ebm_prob,
                predicted_class=ebm_class,
                predicted_status="Approved" if ebm_class == 1 else "Rejected",
            ),
            experimental_notice=notice,
        )
