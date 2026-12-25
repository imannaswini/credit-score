"""Isolated prediction service for the US Mortgage Default pipeline (Loan_Default.csv)."""

from __future__ import annotations

from app.schemas.ml import (
    DefaultModelPrediction,
    DefaultPredictionRequest,
    DefaultPredictionResponse,
)
from app.services.ml_inference import PredictionServiceUnavailableError, score_binary_models
from app.services.ml_loader import ModelLoader
from app.services.ml_preprocessing import (
    PreprocessingConfigurationError,
    PreprocessingService,
)

DEFAULT_CLASSIFICATION_THRESHOLD = 0.5


class DefaultPredictionService:
    """Scores 28-feature US mortgage applications using CatBoost and EBM default models."""

    def __init__(
        self,
        loader: ModelLoader,
        preprocessing: PreprocessingService | None = None,
    ) -> None:
        self._loader = loader
        self._preprocessing = preprocessing or PreprocessingService(loader)

    async def predict(self, payload: DefaultPredictionRequest) -> DefaultPredictionResponse:
        """Validate/preprocess 28 features and return independent CatBoost & EBM default probabilities."""
        state = self._loader.default_pipeline
        if state.readiness_status() != "ready" or state.catboost_model is None or state.ebm_model is None:
            raise PredictionServiceUnavailableError(
                "US Mortgage Default prediction models are currently unavailable."
            )

        try:
            batch = self._preprocessing.preprocess_default_features(
                payload.model_dump(by_alias=True)
            )
            dataframe = batch.to_dataframe()
        except PreprocessingConfigurationError as exc:
            raise PredictionServiceUnavailableError(
                "US Mortgage Default preprocessing runtime is unavailable."
            ) from exc

        cb_prob, ebm_prob = await score_binary_models(
            dataframe,
            catboost_model=state.catboost_model,
            ebm_model=state.ebm_model,
            catboost_label="catboost_default",
            ebm_label="ebm_default",
        )

        cb_class = 1 if cb_prob >= DEFAULT_CLASSIFICATION_THRESHOLD else 0
        ebm_class = 1 if ebm_prob >= DEFAULT_CLASSIFICATION_THRESHOLD else 0

        return DefaultPredictionResponse(
            classification_threshold=DEFAULT_CLASSIFICATION_THRESHOLD,
            catboost=DefaultModelPrediction(
                model_name="catboost_default",
                default_probability=cb_prob,
                predicted_class=cb_class,
                predicted_label="Default" if cb_class == 1 else "Non-Default",
            ),
            ebm=DefaultModelPrediction(
                model_name="ebm_default",
                default_probability=ebm_prob,
                predicted_class=ebm_class,
                predicted_label="Default" if ebm_class == 1 else "Non-Default",
            ),
        )
