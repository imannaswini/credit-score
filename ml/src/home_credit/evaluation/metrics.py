"""Leakage-free classification, calibration, and comparison metrics for Home Credit models."""

from __future__ import annotations

from typing import Any

import numpy as np
from sklearn.calibration import calibration_curve
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    log_loss,
    precision_score,
    recall_score,
    roc_auc_score,
)


def compute_threshold_metrics(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    threshold: float,
) -> dict[str, Any]:
    """Compute precision, recall, F1, predicted positive rate, and confusion matrix at a fixed threshold."""
    y_pred = (y_prob >= threshold).astype(np.int8)
    tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
    return {
        "threshold": float(threshold),
        "precision": float(precision_score(y_true, y_pred, zero_division=0)),
        "recall": float(recall_score(y_true, y_pred, zero_division=0)),
        "f1_score": float(f1_score(y_true, y_pred, zero_division=0)),
        "predicted_positive_count": int(y_pred.sum()),
        "predicted_positive_rate": float(y_pred.mean()),
        "confusion_matrix": {
            "tn": int(tn),
            "fp": int(fp),
            "fn": int(fn),
            "tp": int(tp),
        },
    }


def compute_calibration_bins(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    n_bins: int = 10,
    strategy: str = "quantile",
) -> dict[str, Any]:
    """Compute reliability/calibration curve bin arrays and bin sample counts."""
    eff_bins = min(n_bins, max(2, len(np.unique(y_prob))))
    prob_true, prob_pred = calibration_curve(
        y_true, y_prob, n_bins=eff_bins, strategy=strategy
    )
    if strategy == "quantile":
        edges = np.quantile(y_prob, np.linspace(0.0, 1.0, len(prob_pred) + 1))
        edges[0] -= 1e-12
        edges[-1] += 1e-12
    else:
        edges = np.linspace(0.0, 1.0, len(prob_pred) + 1)
        edges[0] -= 1e-12
        edges[-1] += 1e-12
    counts, _ = np.histogram(y_prob, bins=edges)
    return {
        "strategy": strategy,
        "requested_bins": int(n_bins),
        "actual_bins": int(len(prob_pred)),
        "mean_predicted_probability": [round(float(x), 6) for x in prob_pred],
        "empirical_default_rate": [round(float(x), 6) for x in prob_true],
        "bin_counts": [int(c) for c in counts[: len(prob_pred)]],
    }


def evaluate_binary_classifier(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    train_prior_threshold: float,
    default_threshold: float = 0.50,
) -> dict[str, Any]:
    """Compute full ranking, probability-calibration, and unbiased thresholded metrics."""
    y_arr = np.asarray(y_true, dtype=np.int8)
    p_arr = np.clip(np.asarray(y_prob, dtype=np.float64), 1e-15, 1.0 - 1e-15)

    return {
        "n_samples": int(len(y_arr)),
        "positive_count": int(y_arr.sum()),
        "positive_rate": float(y_arr.mean()),
        "roc_auc": float(roc_auc_score(y_arr, p_arr)),
        "pr_auc": float(average_precision_score(y_arr, p_arr)),
        "brier_score": float(brier_score_loss(y_arr, p_arr)),
        "log_loss": float(log_loss(y_arr, p_arr)),
        "mean_predicted_probability": float(p_arr.mean()),
        "threshold_default_0_50": compute_threshold_metrics(y_arr, p_arr, threshold=default_threshold),
        "threshold_train_prior": compute_threshold_metrics(
            y_arr, p_arr, threshold=train_prior_threshold
        ),
        "calibration_quantile_10bin": compute_calibration_bins(
            y_arr, p_arr, n_bins=10, strategy="quantile"
        ),
        "calibration_uniform_10bin": compute_calibration_bins(
            y_arr, p_arr, n_bins=10, strategy="uniform"
        ),
    }
