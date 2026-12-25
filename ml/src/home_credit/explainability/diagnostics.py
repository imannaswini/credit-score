"""SHAP global summaries for CatBoost and additive shape-function diagnostics for EBM."""

from __future__ import annotations

from typing import Any, Sequence

import numpy as np
import pandas as pd
from catboost import CatBoostClassifier, Pool
from interpret.glassbox import ExplainableBoostingClassifier
from scipy.stats import spearmanr

FEATURE_UNITS: dict[str, str] = {
    "NAME_CONTRACT_TYPE": "category",
    "NAME_INCOME_TYPE": "category",
    "NAME_EDUCATION_TYPE": "category",
    "NAME_FAMILY_STATUS": "category",
    "NAME_HOUSING_TYPE": "category",
    "OCCUPATION_TYPE": "category",
    "ORGANIZATION_TYPE": "category",
    "FLAG_OWN_CAR": "binary category (Y/N)",
    "OWN_CAR_AGE": "years",
    "FLAG_OWN_REALTY": "binary category (Y/N)",
    "AMT_INCOME_TOTAL": "currency units/year",
    "AMT_CREDIT": "currency units",
    "AMT_ANNUITY": "currency units/period",
    "AMT_GOODS_PRICE": "currency units",
    "REGION_POPULATION_RELATIVE": "normalized population ratio",
    "REGION_RATING_CLIENT_W_CITY": "ordinal rating (1..3)",
    "APP_AGE_YEARS": "years",
    "APP_EMPLOYED_YEARS": "years",
    "APP_DAYS_EMPLOYED_ANOM": "binary flag (0/1)",
    "APP_EMPLOYED_TO_AGE_RATIO": "ratio",
    "APP_CREDIT_TO_INCOME": "ratio",
    "APP_ANNUITY_TO_INCOME": "ratio (scaling 1.0)",
    "APP_CREDIT_TO_ANNUITY": "payment periods (ratio)",
    "APP_CREDIT_TO_GOODS": "ratio",
    "APP_DOWN_PAYMENT_IMPLIED": "currency units",
    "APP_INCOME_PER_PERSON": "currency units/person",
    "APP_CONTACT_FLAG_SUM": "count (0..4)",
    "APP_ADDR_MISMATCH_SCORE": "count (0..6)",
    "APP_PHONE_CHANGE_YEARS": "years",
    "APP_EXT_SOURCE_1_IS_MISSING": "binary flag (0/1)",
    "EXT_SOURCE_1": "normalized score (0..1)",
    "EXT_SOURCE_2": "normalized score (0..1)",
    "EXT_SOURCE_3": "normalized score (0..1)",
    "APP_EXT_SOURCE_MEAN": "normalized score (0..1)",
    "APP_EXT_SOURCE_MIN": "normalized score (0..1)",
    "APP_EXT_SOURCE_MAX": "normalized score (0..1)",
    "APP_EXT_SOURCE_COUNT": "count (0..3)",
    "APP_EXT_SOURCE_2X3": "score product",
    "AMT_REQ_CREDIT_BUREAU_YEAR": "inquiry count",
    "BUREAU_HAS_HISTORY": "binary flag (0/1)",
    "BB_HAS_HISTORY": "binary flag (0/1)",
    "BUREAU_LOAN_CNT": "count",
    "BUREAU_ACTIVE_CNT": "count",
    "BUREAU_ACTIVE_RATIO": "ratio (0..1)",
    "BUREAU_BAD_DEBT_OR_SOLD_CNT": "count",
    "BUREAU_DAYS_CREDIT_MIN": "relative days (<=0)",
    "BUREAU_DAYS_CREDIT_MAX": "relative days (<=0)",
    "BUREAU_DEBT_SUM": "currency units",
    "BUREAU_CREDIT_SUM_TOTAL": "currency units",
    "BUREAU_DEBT_TO_CREDIT_RATIO": "ratio",
    "BUREAU_ACTIVE_DEBT_TO_INCOME": "ratio",
    "BUREAU_OVERDUE_SUM": "currency units",
    "BUREAU_DPD_MAX": "days past due",
    "BB_DPD_MAX": "severity bucket (0..5)",
    "BB_DPD_ANY_RATIO": "ratio (0..1)",
    "BB_DPD_RECENT_12M_MAX": "severity bucket (0..5)",
    "PREV_HAS_HISTORY": "binary flag (0/1)",
    "PREV_APP_CNT": "count",
    "PREV_APPROVED_CNT": "count",
    "PREV_REFUSED_CNT": "count",
    "PREV_APPROVAL_RATE": "ratio (0..1)",
    "PREV_REFUSAL_RATE": "ratio (0..1)",
    "PREV_CREDIT_TO_APP_MEAN": "ratio",
    "PREV_DAYS_DECISION_MAX": "relative days (<=-1)",
    "POS_HAS_HISTORY": "binary flag (0/1)",
    "POS_MONTHS_CNT": "months count",
    "POS_SK_DPD_DEF_MAX": "days past due",
    "POS_DPD_MONTHS_RATIO": "ratio (0..1)",
    "POS_RECENT_12M_DPD_DEF_MAX": "days past due",
    "CC_HAS_HISTORY": "binary flag (0/1)",
    "CC_UTILIZATION_MEAN": "ratio",
    "CC_UTILIZATION_MAX": "ratio",
    "CC_ATM_DRAWINGS_RATIO": "ratio (0..1)",
    "CC_SK_DPD_DEF_MAX": "days past due",
    "INST_HAS_HISTORY": "binary flag (0/1)",
    "INST_DBD_MEAN": "days",
    "INST_DPD_MAX": "days past due",
    "INST_LATE_PAYMENT_RATIO": "ratio (0..1)",
    "INST_RECENT_12M_LATE_RATIO": "ratio (0..1)",
    "INST_PAYMENT_RATIO_MEAN": "ratio",
    "INST_UNDERPAYMENT_RATIO": "ratio (0..1)",
}


def compute_catboost_shap_summary(
    cb_model: CatBoostClassifier,
    x_cb: pd.DataFrame,
    cat_cols: Sequence[str],
    feature_cols: Sequence[str],
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Compute exact TreeSHAP global statistics using CatBoost's native C++ ShapValues."""
    pool = Pool(x_cb[list(feature_cols)], cat_features=list(cat_cols))
    raw_shap = cb_model.get_feature_importance(data=pool, type="ShapValues")
    shap_vals = raw_shap[:, :-1]  # last column is expected value (base log-odds)
    expected_value = float(raw_shap[0, -1])

    cat_set = set(cat_cols)
    rows: list[dict[str, Any]] = []
    for idx, fname in enumerate(feature_cols):
        sv = shap_vals[:, idx]
        abs_sv = np.abs(sv)
        corr = np.nan
        if fname not in cat_set:
            vals = pd.to_numeric(x_cb[fname], errors="coerce").to_numpy(dtype=np.float64)
            mask = np.isfinite(vals)
            if mask.sum() >= 30 and np.nanstd(vals[mask]) > 0 and np.std(sv[mask]) > 0:
                corr = float(spearmanr(vals[mask], sv[mask]).statistic)

        rows.append(
            {
                "feature": fname,
                "unit": FEATURE_UNITS.get(fname, "unknown"),
                "is_categorical": fname in cat_set,
                "mean_abs_shap": float(np.mean(abs_sv)),
                "std_shap": float(np.std(sv)),
                "median_abs_shap": float(np.median(abs_sv)),
                "p95_abs_shap": float(np.percentile(abs_sv, 95)),
                "min_shap": float(np.min(sv)),
                "max_shap": float(np.max(sv)),
                "spearman_feature_vs_shap": None if np.isnan(corr) else round(corr, 4),
            }
        )

    df = pd.DataFrame(rows).sort_values("mean_abs_shap", ascending=False).reset_index(drop=True)
    df.insert(0, "rank", np.arange(1, len(df) + 1))

    meta = {
        "n_explained_rows": int(len(x_cb)),
        "expected_base_log_odds": expected_value,
        "shap_unit": "log-odds contribution to P(TARGET=1)",
        "total_mean_abs_shap": float(df["mean_abs_shap"].sum()),
    }
    return df, meta


def extract_ebm_global_diagnostics(
    ebm_model: ExplainableBoostingClassifier,
    top_k_responses: int = 20,
) -> tuple[pd.DataFrame, list[dict[str, Any]]]:
    """Extract all EBM additive term importances and interpretable non-linear / categorical responses."""
    imp_vals = ebm_model.term_importances()
    term_rows: list[dict[str, Any]] = []
    for idx, (tname, imp) in enumerate(zip(ebm_model.term_names_, imp_vals)):
        term_rows.append(
            {
                "term_index": int(idx),
                "feature": tname,
                "unit": FEATURE_UNITS.get(tname, "interaction" if " & " in tname else "unknown"),
                "ebm_type": (
                    "interaction"
                    if " & " in tname
                    else (
                        ebm_model.feature_types_in_[idx]
                        if hasattr(ebm_model, "feature_types_in_")
                        and idx < len(ebm_model.feature_types_in_)
                        else "unknown"
                    )
                ),
                "mean_abs_score_importance": float(imp),
            }
        )

    imp_df = (
        pd.DataFrame(term_rows)
        .sort_values("mean_abs_score_importance", ascending=False)
        .reset_index(drop=True)
    )
    imp_df.insert(0, "rank", np.arange(1, len(imp_df) + 1))

    global_exp = ebm_model.explain_global()
    top_responses: list[dict[str, Any]] = []

    for row in imp_df.head(top_k_responses).itertuples(index=False):
        t_idx = int(row.term_index)
        d = global_exp.data(t_idx)
        scores = np.asarray(d["scores"], dtype=np.float64)
        ebm_type = str(row.ebm_type if row.ebm_type != "unknown" else d.get("type", "unknown"))
        names = list(d.get("names", []))

        if ebm_type == "continuous":
            # `names` holds bin edges (len = len(scores) + 1); midpoints summarize shape
            edges = np.asarray(names, dtype=np.float64)
            mids = (
                0.5 * (edges[:-1] + edges[1:])
                if len(edges) == len(scores) + 1
                else np.arange(len(scores), dtype=np.float64)
            )
            spearman_r = (
                float(spearmanr(mids, scores).statistic)
                if len(scores) >= 3 and np.std(scores) > 0
                else 0.0
            )
            diffs = np.diff(scores)
            sign_changes = int(np.sum((diffs[:-1] * diffs[1:]) < 0)) if len(diffs) >= 2 else 0
            is_non_monotonic = abs(spearman_r) < 0.85 or sign_changes >= 2

            min_i = int(np.argmin(scores))
            max_i = int(np.argmax(scores))

            def _bin_label(i: int) -> str:
                if len(edges) == len(scores) + 1:
                    return f"[{edges[i]:.4g}, {edges[i+1]:.4g}]"
                return str(names[i]) if i < len(names) else str(i)

            # Condensed 8-quantile bin profile for readable documentation
            sample_idx = np.unique(np.linspace(0, len(scores) - 1, min(8, len(scores)), dtype=int))
            profile = [
                {"bin_range": _bin_label(int(j)), "log_odds": round(float(scores[j]), 5)}
                for j in sample_idx
            ]
            top_responses.append(
                {
                    "rank": int(row.rank),
                    "feature": row.feature,
                    "unit": row.unit,
                    "type": "continuous",
                    "importance": round(float(row.mean_abs_score_importance), 5),
                    "log_odds_min": round(float(scores[min_i]), 5),
                    "log_odds_min_bin": _bin_label(min_i),
                    "log_odds_max": round(float(scores[max_i]), 5),
                    "log_odds_max_bin": _bin_label(max_i),
                    "log_odds_swing": round(float(scores[max_i] - scores[min_i]), 5),
                    "monotonic_spearman": round(spearman_r, 4),
                    "slope_sign_reversals": sign_changes,
                    "nonlinear_behavior_detected": bool(is_non_monotonic),
                    "sampled_shape_profile": profile,
                }
            )
        elif ebm_type == "interaction" or scores.ndim >= 2:
            top_responses.append(
                {
                    "rank": int(row.rank),
                    "feature": row.feature,
                    "unit": row.unit,
                    "type": "interaction",
                    "grid_shape": [int(x) for x in scores.shape],
                    "importance": round(float(row.mean_abs_score_importance), 5),
                    "log_odds_min": round(float(np.min(scores)), 5) if scores.size else 0.0,
                    "log_odds_max": round(float(np.max(scores)), 5) if scores.size else 0.0,
                    "log_odds_swing": round(float(np.max(scores) - np.min(scores)), 5)
                    if scores.size
                    else 0.0,
                }
            )
        else:
            counts = np.asarray(d.get("density", {}).get("scores", [0] * len(scores)))
            order = np.argsort(scores)
            low_cats = [
                {
                    "category": str(names[i]),
                    "log_odds": round(float(scores[i]), 5),
                    "count": int(counts[i]) if i < len(counts) else None,
                }
                for i in order[:3]
            ]
            high_cats = [
                {
                    "category": str(names[i]),
                    "log_odds": round(float(scores[i]), 5),
                    "count": int(counts[i]) if i < len(counts) else None,
                }
                for i in order[-3:][::-1]
            ]
            top_responses.append(
                {
                    "rank": int(row.rank),
                    "feature": row.feature,
                    "unit": row.unit,
                    "type": ebm_type,
                    "n_categories": len(names),
                    "importance": round(float(row.mean_abs_score_importance), 5),
                    "log_odds_swing": round(float(np.max(scores) - np.min(scores)), 5),
                    "lowest_risk_categories": low_cats,
                    "highest_risk_categories": high_cats,
                }
            )

    return imp_df, top_responses
