"""Group-level fairness & performance disparity metrics (sklearn + numpy; no fairlearn)."""

from __future__ import annotations

from typing import Any, Sequence

import numpy as np
import pandas as pd
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    confusion_matrix,
    precision_score,
    recall_score,
    roc_auc_score,
)


def compute_group_disparity_table(
    y_true: np.ndarray,
    y_prob: np.ndarray,
    group_values: Sequence[Any] | pd.Series,
    attribute_name: str,
    model_name: str,
    thresholds: Sequence[float],
    min_auc_samples: int = 30,
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Evaluate per-group AUC, calibration gap, and thresholded parity metrics without fitting anything."""
    y_arr = np.asarray(y_true, dtype=np.int8)
    p_arr = np.asarray(y_prob, dtype=np.float64)
    g_arr = pd.Series(group_values).fillna("__MISSING__").astype(str).to_numpy()

    unique_groups = sorted(pd.unique(g_arr).tolist())
    rows: list[dict[str, Any]] = []

    for grp in unique_groups:
        mask = g_arr == grp
        n = int(mask.sum())
        yg = y_arr[mask]
        pg = p_arr[mask]
        pos_cnt = int(yg.sum())
        neg_cnt = n - pos_cnt
        base_rate = float(yg.mean()) if n > 0 else np.nan
        mean_pred = float(pg.mean()) if n > 0 else np.nan

        can_auc = n >= min_auc_samples and pos_cnt > 0 and neg_cnt > 0
        grp_auc = float(roc_auc_score(yg, pg)) if can_auc else None
        grp_pr_auc = float(average_precision_score(yg, pg)) if can_auc else None
        grp_brier = float(brier_score_loss(yg, pg)) if n > 0 else None

        for thr in thresholds:
            y_pred = (pg >= thr).astype(np.int8)
            tn, fp, fn, tp = confusion_matrix(yg, y_pred, labels=[0, 1]).ravel()
            sel_rate = float(y_pred.mean()) if n > 0 else np.nan
            rec = float(recall_score(yg, y_pred, zero_division=0)) if pos_cnt > 0 else None
            prec = float(precision_score(yg, y_pred, zero_division=0)) if (tp + fp) > 0 else None
            spec = float(tn / (tn + fp)) if (tn + fp) > 0 else None
            fpr = float(fp / (fp + tn)) if (fp + tn) > 0 else None
            fnr = float(fn / (fn + tp)) if (fn + tp) > 0 else None

            rows.append(
                {
                    "model": model_name,
                    "attribute": attribute_name,
                    "group": grp,
                    "threshold": float(thr),
                    "n_samples": n,
                    "share_of_val": round(n / len(y_arr), 5),
                    "positive_count": pos_cnt,
                    "empirical_default_rate": round(base_rate, 5),
                    "mean_predicted_pd": round(mean_pred, 5),
                    "calibration_diff_pred_minus_obs": round(mean_pred - base_rate, 5),
                    "roc_auc": None if grp_auc is None else round(grp_auc, 5),
                    "pr_auc": None if grp_pr_auc is None else round(grp_pr_auc, 5),
                    "brier_score": None if grp_brier is None else round(grp_brier, 5),
                    "selection_rate": round(sel_rate, 5),
                    "recall_tpr": None if rec is None else round(rec, 5),
                    "precision": None if prec is None else round(prec, 5),
                    "specificity_tnr": None if spec is None else round(spec, 5),
                    "fpr": None if fpr is None else round(fpr, 5),
                    "fnr": None if fnr is None else round(fnr, 5),
                    "tn": int(tn),
                    "fp": int(fp),
                    "fn": int(fn),
                    "tp": int(tp),
                    "low_sample_warning": bool(n < min_auc_samples),
                }
            )

    table_df = pd.DataFrame(rows)

    # Disparity summaries over statistically well-powered groups (n >= min_auc_samples)
    disparity_by_thr: dict[str, Any] = {}
    eligible = table_df[table_df["n_samples"] >= min_auc_samples]
    for thr in thresholds:
        sub = eligible[eligible["threshold"] == float(thr)]
        if len(sub) < 2:
            continue
        sel = sub["selection_rate"].dropna()
        tpr = sub["recall_tpr"].dropna()
        fpr_s = sub["fpr"].dropna()
        auc_s = sub["roc_auc"].dropna()

        disparity_by_thr[str(thr)] = {
            "groups_compared": sub["group"].tolist(),
            "excluded_low_sample_groups": table_df[
                (table_df["threshold"] == float(thr)) & (table_df["n_samples"] < min_auc_samples)
            ]["group"].tolist(),
            "demographic_parity_diff": round(float(sel.max() - sel.min()), 5),
            "demographic_parity_ratio": round(float(sel.min() / sel.max()), 5)
            if sel.max() > 0
            else None,
            "equal_opportunity_tpr_diff": round(float(tpr.max() - tpr.min()), 5)
            if len(tpr) >= 2
            else None,
            "fpr_diff": round(float(fpr_s.max() - fpr_s.min()), 5) if len(fpr_s) >= 2 else None,
            "roc_auc_gap": round(float(auc_s.max() - auc_s.min()), 5) if len(auc_s) >= 2 else None,
        }

    return table_df, disparity_by_thr
