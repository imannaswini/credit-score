"""Shared CPU thread-pool execution and probability validation helpers for ML prediction services."""

from __future__ import annotations

import logging
import math
from typing import Any

import anyio

logger = logging.getLogger("avenor.services.ml_inference")


class PredictionServiceUnavailableError(RuntimeError):
    """Raised when required pipeline models or preprocessing artifacts are not ready."""


class PredictionInferenceError(RuntimeError):
    """Raised when model scoring fails or produces invalid probability outputs."""


def _extract_positive_probability(model: Any, dataframe: Any, model_label: str) -> float:
    """Run synchronous binary classifier predict_proba and validate positive-class probability."""
    probs = model.predict_proba(dataframe)
    row = probs[0]
    if len(row) < 2:
        raise PredictionInferenceError(f"{model_label} returned malformed probability output.")
    positive_prob = float(row[1])
    if math.isnan(positive_prob) or math.isinf(positive_prob) or not (0.0 <= positive_prob <= 1.0):
        raise PredictionInferenceError(f"{model_label} produced an out-of-bounds probability.")
    return positive_prob


async def score_binary_models(
    dataframe: Any,
    *,
    catboost_model: Any,
    ebm_model: Any,
    catboost_label: str,
    ebm_label: str,
) -> tuple[float, float]:
    """Run CatBoost and EBM predict_proba safely off the asyncio event loop."""

    def _run_sync() -> tuple[float, float]:
        cb_prob = _extract_positive_probability(catboost_model, dataframe, catboost_label)
        ebm_prob = _extract_positive_probability(ebm_model, dataframe, ebm_label)
        return cb_prob, ebm_prob

    try:
        return await anyio.to_thread.run_sync(_run_sync)
    except PredictionInferenceError:
        raise
    except Exception as exc:
        logger.warning(
            "Model inference failed during %s/%s scoring (%s).",
            catboost_label,
            ebm_label,
            type(exc).__name__,
        )
        raise PredictionInferenceError(
            "Model inference failed while scoring preprocessed features."
        ) from exc
