"""Phase 5.2 Read-Only Diagnostics for Trained Core V1 CatBoost & EBM Baselines."""

from __future__ import annotations

import json
import os
import sys
import time
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
import shap
from catboost import CatBoostClassifier, Pool
from scipy.stats import spearmanr
from sklearn.metrics import (
    average_precision_score,
    balanced_accuracy_score,
    brier_score_loss,
    confusion_matrix,
    f1_score,
    log_loss,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split

ML_SRC_DIR = Path(__file__).resolve().parents[2]
if str(ML_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(ML_SRC_DIR))

from home_credit.config import (  # noqa: E402
    CORE_V1_FEATURES,
    ID_COL,
    MODELS_DIR,
    PROCESSED_DATA_DIR,
    REPORTS_DIR,
    TARGET_COL,
)
from home_credit.evaluation.metrics import compute_calibration_bins  # noqa: E402
from home_credit.explainability.diagnostics import (  # noqa: E402
    compute_catboost_shap_summary,
    extract_ebm_global_diagnostics,
)
from home_credit.fairness.disparity_audit import compute_group_disparity_table  # noqa: E402
from home_credit.features.common import safe_divide  # noqa: E402
from home_credit.features.pipeline import (  # noqa: E402
    _atomic_to_csv_gz,
    _atomic_write_json,
    prepare_catboost_inputs,
)
from home_credit.validation import FeatureValidationError  # noqa: E402

DIAGNOSTIC_THRESHOLDS: tuple[float, ...] = (
    0.05,
    0.0807,
    0.10,
    0.12,
    0.15,
    0.20,
    0.25,
    0.30,
    0.40,
    0.50,
)
SHAP_SAMPLE_SIZE = 10_000
RANDOM_SEED = 42


def _compute_threshold_grid(
    y_true: np.ndarray,
    probs: np.ndarray,
    model_name: str,
    thresholds: tuple[float, ...] = DIAGNOSTIC_THRESHOLDS,
    prior_threshold: float = 0.0807,
) -> pd.DataFrame:
    rows: list[dict[str, Any]] = []
    for thr in thresholds:
        y_pred = (probs >= thr).astype(np.int8)
        tn, fp, fn, tp = confusion_matrix(y_true, y_pred, labels=[0, 1]).ravel()
        prec = float(precision_score(y_true, y_pred, zero_division=0))
        rec = float(recall_score(y_true, y_pred, zero_division=0))
        f1 = float(f1_score(y_true, y_pred, zero_division=0))
        spec = float(tn / (tn + fp)) if (tn + fp) > 0 else 0.0
        fpr = float(fp / (fp + tn)) if (fp + tn) > 0 else 0.0
        fnr = float(fn / (fn + tp)) if (fn + tp) > 0 else 0.0
        bal_acc = float(balanced_accuracy_score(y_true, y_pred))
        sel_rate = float(y_pred.mean())
        tag = (
            "default_0.50"
            if abs(thr - 0.50) < 1e-6
            else ("train_prior" if abs(thr - prior_threshold) < 1e-6 else "operational_sweep")
        )
        rows.append(
            {
                "model": model_name,
                "threshold": float(thr),
                "threshold_role": tag,
                "selection_rate": round(sel_rate, 6),
                "precision": round(prec, 6),
                "recall_tpr": round(rec, 6),
                "f1_score": round(f1, 6),
                "specificity_tnr": round(spec, 6),
                "fpr": round(fpr, 6),
                "fnr": round(fnr, 6),
                "balanced_accuracy": round(bal_acc, 6),
                "tn": int(tn),
                "fp": int(fp),
                "fn": int(fn),
                "tp": int(tp),
            }
        )
    return pd.DataFrame(rows)


def _compute_calibration_diagnostics(
    y_true: np.ndarray,
    cb_prob: np.ndarray,
    ebm_prob: np.ndarray,
) -> tuple[dict[str, Any], pd.DataFrame]:
    """Compare empirical vs. predicted PD by quantile decile and uniform bins without refitting."""
    summary: dict[str, Any] = {}
    decile_frames: list[pd.DataFrame] = []

    for name, p in (("catboost", cb_prob), ("ebm", ebm_prob)):
        q10 = compute_calibration_bins(y_true, p, n_bins=10, strategy="quantile")
        u10 = compute_calibration_bins(y_true, p, n_bins=10, strategy="uniform")

        pred_arr = np.asarray(q10["mean_predicted_probability"], dtype=np.float64)
        obs_arr = np.asarray(q10["empirical_default_rate"], dtype=np.float64)
        cnt_arr = np.asarray(q10["bin_counts"], dtype=np.float64)
        abs_err = np.abs(pred_arr - obs_arr)
        ece_q10 = float(np.sum(abs_err * cnt_arr) / np.sum(cnt_arr))
        mce_q10 = float(np.max(abs_err))

        summary[name] = {
            "brier_score": float(brier_score_loss(y_true, p)),
            "log_loss": float(log_loss(y_true, np.clip(p, 1e-15, 1.0 - 1e-15))),
            "mean_predicted_pd": float(np.mean(p)),
            "empirical_default_rate": float(np.mean(y_true)),
            "calibration_in_the_large_diff": float(np.mean(p) - np.mean(y_true)),
            "ece_quantile_10bin": round(ece_q10, 6),
            "mce_quantile_10bin": round(mce_q10, 6),
            "quantile_10bin": q10,
            "uniform_10bin": u10,
        }

        dec_df = pd.DataFrame(
            {
                "model": name,
                "decile": np.arange(1, len(pred_arr) + 1),
                "n_samples": cnt_arr.astype(int),
                "mean_predicted_pd": pred_arr,
                "empirical_default_rate": obs_arr,
                "abs_calibration_error": np.round(abs_err, 6),
                "pred_to_obs_ratio": np.round(
                    safe_divide(pred_arr, obs_arr, min_denominator=0.0), 4
                ),
            }
        )
        decile_frames.append(dec_df)

    diff = np.abs(cb_prob - ebm_prob)
    pearson_r = float(np.corrcoef(cb_prob, ebm_prob)[0, 1])
    spearman_r = float(spearmanr(cb_prob, ebm_prob).statistic)

    # Top-decile risk agreement between CatBoost and EBM
    cb_top10 = cb_prob >= np.quantile(cb_prob, 0.90)
    eb_top10 = ebm_prob >= np.quantile(ebm_prob, 0.90)
    inter = int(np.sum(cb_top10 & eb_top10))
    union = int(np.sum(cb_top10 | eb_top10))
    summary["model_agreement"] = {
        "pearson_correlation": round(pearson_r, 6),
        "spearman_rank_correlation": round(spearman_r, 6),
        "mean_abs_pd_difference": round(float(np.mean(diff)), 6),
        "p95_abs_pd_difference": round(float(np.percentile(diff, 95)), 6),
        "max_abs_pd_difference": round(float(np.max(diff)), 6),
        "top_decile_jaccard_overlap": round(inter / union, 5) if union > 0 else None,
        "top_decile_intersection_count": inter,
    }
    return summary, pd.concat(decile_frames, ignore_index=True)


def run_core_v1_diagnostics(
    model_dir: Path | None = None,
    processed_dir: Path = PROCESSED_DATA_DIR,
    diagnostics_dir: Path | None = None,
    shap_sample_size: int = SHAP_SAMPLE_SIZE,
    write_report: bool = True,
) -> dict[str, Any]:
    """Run strictly read-only Phase 5.2 diagnostics on saved Core V1 models and validation split."""
    t0 = time.perf_counter()
    mdir = model_dir if model_dir is not None else (MODELS_DIR / "core_v1")
    ddir = diagnostics_dir if diagnostics_dir is not None else (REPORTS_DIR / "diagnostics")
    ddir.mkdir(parents=True, exist_ok=True)

    # 1. Load frozen models, preprocessor, split indices, and metadata (zero refitting/retraining)
    cb_model = CatBoostClassifier()
    cb_model.load_model(str(mdir / "catboost_core_v1.cbm"))
    ebm_model = joblib.load(mdir / "ebm_core_v1.pkl")
    ebm_prep = joblib.load(mdir / "ebm_preprocessor_core_v1.joblib")
    split_df = pd.read_csv(mdir / "split_indices.csv.gz", compression="gzip")
    persisted_metrics = json.loads(
        (mdir / "validation_metrics.json").read_text(encoding="utf-8")
    )
    train_meta = json.loads((mdir / "training_metadata.json").read_text(encoding="utf-8"))
    schema = json.loads((mdir / "config_and_schema.json").read_text(encoding="utf-8"))

    feature_cols = tuple(schema["raw_input_order"])
    if feature_cols != CORE_V1_FEATURES:
        raise FeatureValidationError("Loaded config_and_schema.json does not match CORE_V1_FEATURES.")

    val_ids_df = split_df[split_df["split"] == "val"][[ID_COL]].copy()
    val_id_set = set(val_ids_df[ID_COL].astype(np.int64))

    x_all = pd.read_csv(processed_dir / "features_train_v1.csv.gz", compression="gzip", low_memory=False)
    y_all = pd.read_csv(processed_dir / "y_train.csv.gz", compression="gzip")
    fair_all = pd.read_csv(processed_dir / "fairness_metadata_train.csv.gz", compression="gzip")

    # Preserve exact saved validation split ordering from split_indices.csv.gz
    x_val_indexed = x_all[x_all[ID_COL].isin(val_id_set)].set_index(ID_COL).loc[val_ids_df[ID_COL]]
    y_val_indexed = y_all[y_all[ID_COL].isin(val_id_set)].set_index(ID_COL).loc[val_ids_df[ID_COL]]
    fair_val_indexed = fair_all[fair_all[ID_COL].isin(val_id_set)].set_index(ID_COL).loc[val_ids_df[ID_COL]]

    del x_all, y_all, fair_all

    val_ids = x_val_indexed.index.to_numpy(dtype=np.int64)
    y_val = y_val_indexed[TARGET_COL].to_numpy(dtype=np.int8)
    x_val_raw = x_val_indexed[list(feature_cols)].reset_index(drop=True)

    # 2. Reproduce validation predictions strictly using frozen models + preprocessor
    x_val_cb, cat_cols = prepare_catboost_inputs(x_val_raw, feature_cols)
    cb_probs = cb_model.predict_proba(x_val_cb)[:, 1]

    x_val_ebm = ebm_prep.transform(x_val_raw)
    ebm_probs = ebm_model.predict_proba(x_val_ebm)[:, 1]

    repro_cb_auc = float(roc_auc_score(y_val, cb_probs))
    repro_ebm_auc = float(roc_auc_score(y_val, ebm_probs))
    persisted_cb_auc = float(persisted_metrics["catboost"]["metrics"]["roc_auc"])
    persisted_ebm_auc = float(persisted_metrics["ebm"]["metrics"]["roc_auc"])

    if abs(repro_cb_auc - persisted_cb_auc) > 1e-9 or abs(repro_ebm_auc - persisted_ebm_auc) > 1e-9:
        raise FeatureValidationError(
            f"Validation prediction reproduction mismatch: CB diff={abs(repro_cb_auc - persisted_cb_auc)}, "
            f"EBM diff={abs(repro_ebm_auc - persisted_ebm_auc)}"
        )

    pred_df = pd.DataFrame(
        {
            ID_COL: val_ids,
            TARGET_COL: y_val,
            "cb_pred_prob": np.round(cb_probs, 8),
            "ebm_pred_prob": np.round(ebm_probs, 8),
        }
    )
    _atomic_to_csv_gz(pred_df, ddir / "validation_predictions_core_v1.csv.gz")

    reproduction_check = {
        "predictions_previously_persisted": False,
        "reproduced_from_frozen_models": True,
        "val_rows": int(len(y_val)),
        "val_positive_count": int(y_val.sum()),
        "catboost_reproduced_roc_auc": repro_cb_auc,
        "catboost_persisted_roc_auc": persisted_cb_auc,
        "catboost_abs_auc_diff": abs(repro_cb_auc - persisted_cb_auc),
        "ebm_reproduced_roc_auc": repro_ebm_auc,
        "ebm_persisted_roc_auc": persisted_ebm_auc,
        "ebm_abs_auc_diff": abs(repro_ebm_auc - persisted_ebm_auc),
    }

    # 3. Threshold sweep
    prior_thr = float(train_meta["split_statistics"]["train_prior_reference_threshold"])
    thr_cb = _compute_threshold_grid(y_val, cb_probs, "catboost", prior_threshold=prior_thr)
    thr_ebm = _compute_threshold_grid(y_val, ebm_probs, "ebm", prior_threshold=prior_thr)
    thr_df = pd.concat([thr_cb, thr_ebm], ignore_index=True)
    thr_df.to_csv(ddir / "threshold_analysis.csv", index=False)
    _atomic_write_json(thr_df.to_dict(orient="records"), ddir / "threshold_analysis.json")

    # 4. Calibration & agreement diagnostics
    calib_summary, decile_df = _compute_calibration_diagnostics(y_val, cb_probs, ebm_probs)
    decile_df.to_csv(ddir / "calibration_deciles.csv", index=False)
    _atomic_write_json(calib_summary, ddir / "calibration_diagnostics.json")

    # 5. Explainability (CatBoost TreeSHAP + EBM global shape responses)
    eff_shap_n = min(shap_sample_size, len(x_val_cb))
    if eff_shap_n < len(x_val_cb):
        _, shap_idx = train_test_split(
            np.arange(len(x_val_cb)),
            test_size=eff_shap_n,
            stratify=y_val,
            random_state=RANDOM_SEED,
        )
    else:
        shap_idx = np.arange(len(x_val_cb))

    x_shap_cb = x_val_cb.iloc[shap_idx].reset_index(drop=True)
    shap_df, shap_meta = compute_catboost_shap_summary(cb_model, x_shap_cb, cat_cols, feature_cols)
    # Cross-check shap.TreeExplainer vs CatBoost native ShapValues on 100 rows
    expl_check_n = min(100, len(x_shap_cb))
    x_check = x_shap_cb.iloc[:expl_check_n]
    sv_tree_sample = np.asarray(shap.TreeExplainer(cb_model).shap_values(x_check))
    sv_cb_sample = cb_model.get_feature_importance(
        data=Pool(x_check, cat_features=cat_cols), type="ShapValues"
    )[:, :-1]
    shap_df.to_csv(ddir / "catboost_shap_global.csv", index=False)
    shap_meta["shap_version"] = shap.__version__
    shap_meta["shap_tree_explainer_verified_rows"] = int(expl_check_n)
    shap_meta["shap_tree_explainer_max_abs_diff"] = float(
        np.max(np.abs(sv_tree_sample - sv_cb_sample))
    )
    _atomic_write_json(shap_meta, ddir / "catboost_shap_metadata.json")

    ebm_imp_df, ebm_responses = extract_ebm_global_diagnostics(ebm_model, top_k_responses=20)
    ebm_imp_df.to_csv(ddir / "ebm_global_importance.csv", index=False)
    _atomic_write_json(
        {"n_terms": len(ebm_imp_df), "top_20_feature_responses": ebm_responses},
        ddir / "ebm_nonlinear_responses.json",
    )

    # 6. Fairness / group disparity audit on validation set ONLY (CODE_GENDER + age brackets)
    gender_series = fair_val_indexed["CODE_GENDER"].fillna("__MISSING__").astype(str).to_numpy()
    age_years = x_val_raw["APP_AGE_YEARS"].to_numpy(dtype=np.float64)
    age_bins = pd.cut(
        age_years,
        bins=[0.0, 25.0, 35.0, 45.0, 55.0, 120.0],
        labels=["<25", "25-34", "35-44", "45-54", "55+"],
        right=False,
    ).astype(str)

    audit_thresholds = (prior_thr, 0.50)
    fg_cb, d_g_cb = compute_group_disparity_table(
        y_val, cb_probs, gender_series, "CODE_GENDER", "catboost", audit_thresholds
    )
    fg_ebm, d_g_ebm = compute_group_disparity_table(
        y_val, ebm_probs, gender_series, "CODE_GENDER", "ebm", audit_thresholds
    )
    fa_cb, d_a_cb = compute_group_disparity_table(
        y_val, cb_probs, age_bins, "AGE_BRACKET", "catboost", audit_thresholds
    )
    fa_ebm, d_a_ebm = compute_group_disparity_table(
        y_val, ebm_probs, age_bins, "AGE_BRACKET", "ebm", audit_thresholds
    )

    fairness_df = pd.concat([fg_cb, fg_ebm, fa_cb, fa_ebm], ignore_index=True)
    fairness_df.to_csv(ddir / "fairness_group_metrics.csv", index=False)
    fairness_summary = {
        "audit_scope": "61,503 validation customers aligned strictly via split_indices.csv.gz",
        "code_gender_excluded_from_model_inputs": True,
        "regulatory_certification_claimed": False,
        "disparities": {
            "CODE_GENDER": {"catboost": d_g_cb, "ebm": d_g_ebm},
            "AGE_BRACKET": {"catboost": d_a_cb, "ebm": d_a_ebm},
        },
        "group_sample_sizes_gender": pd.Series(gender_series).value_counts().to_dict(),
        "group_sample_sizes_age": pd.Series(age_bins).value_counts().to_dict(),
    }
    _atomic_write_json(fairness_summary, ddir / "fairness_disparity_audit.json")

    elapsed = round(time.perf_counter() - t0, 2)
    summary = {
        "elapsed_seconds": elapsed,
        "reproduction_check": reproduction_check,
        "calibration_summary": {
            k: {
                m: calib_summary[k][m]
                for m in (
                    "brier_score",
                    "log_loss",
                    "mean_predicted_pd",
                    "empirical_default_rate",
                    "ece_quantile_10bin",
                    "mce_quantile_10bin",
                )
            }
            for k in ("catboost", "ebm")
        },
        "model_agreement": calib_summary["model_agreement"],
        "shap_meta": shap_meta,
        "fairness_summary": fairness_summary,
    }
    _atomic_write_json(summary, ddir / "diagnostics_summary.json")

    if write_report:
        _write_diagnostics_report(
            ddir / "HOME_CREDIT_CORE_V1_DIAGNOSTICS_REPORT.md",
            reproduction_check=reproduction_check,
            thr_df=thr_df,
            calib_summary=calib_summary,
            decile_df=decile_df,
            shap_df=shap_df,
            shap_meta=shap_meta,
            ebm_imp_df=ebm_imp_df,
            ebm_responses=ebm_responses,
            fairness_df=fairness_df,
            fairness_summary=fairness_summary,
            elapsed=elapsed,
        )

    return summary


def _write_diagnostics_report(
    report_path: Path,
    reproduction_check: dict[str, Any],
    thr_df: pd.DataFrame,
    calib_summary: dict[str, Any],
    decile_df: pd.DataFrame,
    shap_df: pd.DataFrame,
    shap_meta: dict[str, Any],
    ebm_imp_df: pd.DataFrame,
    ebm_responses: list[dict[str, Any]],
    fairness_df: pd.DataFrame,
    fairness_summary: dict[str, Any],
    elapsed: float,
) -> None:
    lines = [
        "# AVENOR — Phase 5.2: Home Credit Core V1 Diagnostics, Explainability & Fairness Audit",
        "",
        "**Mode:** Strictly Read-Only Evaluation (Zero Retraining, Zero Preprocessor Refitting, Zero Competition Test Set Used)  ",
        f"**Diagnostic Runtime:** `{elapsed}s`  ",
        f"**Validation Population:** `{reproduction_check['val_rows']:,}` customers (`{reproduction_check['val_positive_count']:,}` defaults, `8.0728%`) aligned via `split_indices.csv.gz`.",
        "",
        "---",
        "",
        "## 1. Prediction Reproduction Verification",
        "",
        f"- Persisted validation predictions were absent from Phase 5.1 artifacts and were deterministically reproduced from frozen `catboost_core_v1.cbm`, `ebm_core_v1.pkl`, and `ebm_preprocessor_core_v1.joblib`, then saved to `validation_predictions_core_v1.csv.gz`.",
        f"- **CatBoost Reproduced ROC-AUC:** `{reproduction_check['catboost_reproduced_roc_auc']:.8f}` (abs diff vs. persisted = `{reproduction_check['catboost_abs_auc_diff']:.2e}`).",
        f"- **EBM Reproduced ROC-AUC:** `{reproduction_check['ebm_reproduced_roc_auc']:.8f}` (abs diff vs. persisted = `{reproduction_check['ebm_abs_auc_diff']:.2e}`).",
        "",
        "---",
        "",
        "## 2. Threshold Sweep Trade-Offs (Unbiased Pre-Specified Cutoffs)",
        "",
        "*(No threshold is selected as final production policy here. Reported metrics demonstrate the precision/recall/workload trade-off across fixed cutoffs without fitting on `y_val`.)*",
        "",
        "| Model | Threshold | Flagged Rate | Precision | Recall (TPR) | Specificity | FPR | FNR | F1 | Balanced Acc |",
        "|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
    ]
    for r in thr_df.itertuples(index=False):
        lines.append(
            f"| `{r.model}` | `{r.threshold:.4f}` | `{r.selection_rate*100:.2f}%` | `{r.precision:.4f}` | `{r.recall_tpr:.4f}` | `{r.specificity_tnr:.4f}` | `{r.fpr:.4f}` | `{r.fnr:.4f}` | `{r.f1_score:.4f}` | `{r.balanced_accuracy:.4f}` |"
        )

    lines.extend(
        [
            "",
            "---",
            "",
            "## 3. Calibration & Model Agreement Diagnostics (Zero Post-Hoc Refitting)",
            "",
            "| Metric | CatBoost Baseline | EBM Baseline |",
            "|---|---:|---:|",
            f"| Brier Score | `{calib_summary['catboost']['brier_score']:.5f}` | `{calib_summary['ebm']['brier_score']:.5f}` |",
            f"| Log-Loss | `{calib_summary['catboost']['log_loss']:.5f}` | `{calib_summary['ebm']['log_loss']:.5f}` |",
            f"| Mean Predicted PD vs. Observed (`0.08073`) | `{calib_summary['catboost']['mean_predicted_pd']:.5f}` (`{calib_summary['catboost']['calibration_in_the_large_diff']:+.5f}`) | `{calib_summary['ebm']['mean_predicted_pd']:.5f}` (`{calib_summary['ebm']['calibration_in_the_large_diff']:+.5f}`) |",
            f"| Quantile 10-Bin ECE / MCE | `{calib_summary['catboost']['ece_quantile_10bin']:.5f}` / `{calib_summary['catboost']['mce_quantile_10bin']:.5f}` | `{calib_summary['ebm']['ece_quantile_10bin']:.5f}` / `{calib_summary['ebm']['mce_quantile_10bin']:.5f}` |",
            "",
            f"- **CatBoost vs. EBM Prediction Agreement:** Pearson `r = {calib_summary['model_agreement']['pearson_correlation']}`, Spearman `rho = {calib_summary['model_agreement']['spearman_rank_correlation']}`, Mean `|ΔPD| = {calib_summary['model_agreement']['mean_abs_pd_difference']}`, P95 `|ΔPD| = {calib_summary['model_agreement']['p95_abs_pd_difference']}`, Top-Decile Jaccard Overlap = `{calib_summary['model_agreement']['top_decile_jaccard_overlap']}`.",
            "",
            "### Predicted vs. Observed Default Rate by Decile (`6,150–6,151` rows per decile)",
            "",
            "| Decile | CB Pred PD | CB Obs Rate | CB |Err| | EBM Pred PD | EBM Obs Rate | EBM |Err| |",
            "|---:|---:|---:|---:|---:|---:|---:|",
        ]
    )
    cb_dec = decile_df[decile_df["model"] == "catboost"].set_index("decile")
    eb_dec = decile_df[decile_df["model"] == "ebm"].set_index("decile")
    for d in sorted(cb_dec.index.intersection(eb_dec.index)):
        lines.append(
            f"| {d} | `{cb_dec.loc[d,'mean_predicted_pd']:.5f}` | `{cb_dec.loc[d,'empirical_default_rate']:.5f}` | `{cb_dec.loc[d,'abs_calibration_error']:.5f}` | `{eb_dec.loc[d,'mean_predicted_pd']:.5f}` | `{eb_dec.loc[d,'empirical_default_rate']:.5f}` | `{eb_dec.loc[d,'abs_calibration_error']:.5f}` |"
        )

    lines.extend(
        [
            "",
            "---",
            "",
            "## 4. Explainability: CatBoost TreeSHAP vs. EBM Glass-Box Responses",
            "",
            f"### 4.1 CatBoost Top-15 Global TreeSHAP Drivers (`n={shap_meta['n_explained_rows']:,}` stratified validation subsample, units = log-odds)",
            "",
            "| Rank | Feature | Unit | Mean(|SHAP|) | P95(|SHAP|) | Spearman(Value, SHAP) |",
            "|---:|---|---|---:|---:|---:|",
        ]
    )
    for r in shap_df.head(15).itertuples(index=False):
        corr_str = "categorical" if r.spearman_feature_vs_shap is None else f"{r.spearman_feature_vs_shap:+.4f}"
        lines.append(
            f"| {r.rank} | `{r.feature}` | {r.unit} | `{r.mean_abs_shap:.5f}` | `{r.p95_abs_shap:.5f}` | `{corr_str}` |"
        )

    lines.extend(
        [
            "",
            "### 4.2 EBM Top-15 Global Term Importances & Nonlinear Shape Findings",
            "",
            "| Rank | Feature | Unit | Type | Mean(|Score|) | Log-Odds Swing | Monotonic `r` | Nonlinear? |",
            "|---:|---|---|---|---:|---:|---:|---|",
        ]
    )
    for item in ebm_responses[:15]:
        if item["type"] == "continuous":
            lines.append(
                f"| {item['rank']} | `{item['feature']}` | {item['unit']} | continuous | `{item['importance']:.5f}` | `{item['log_odds_swing']:.4f}` (`{item['log_odds_min_bin']}` to `{item['log_odds_max_bin']}`) | `{item['monotonic_spearman']:+.3f}` | {'Yes (' + str(item['slope_sign_reversals']) + ' turns)' if item['nonlinear_behavior_detected'] else 'Nearly Monotonic'} |"
            )
        else:
            lines.append(
                f"| {item['rank']} | `{item['feature']}` | {item['unit']} | nominal ({item['n_categories']}) | `{item['importance']:.5f}` | `{item['log_odds_swing']:.4f}` | — | Categorical |"
            )

    lines.extend(
        [
            "",
            "---",
            "",
            "## 5. Fairness Disparity Audit (Validation Metadata Only — Not Regulatory Certification)",
            "",
            f"`CODE_GENDER` was **excluded** from all `81` training inputs and aligned solely via `SK_ID_CURR` from `fairness_metadata_train.csv.gz`.",
            "",
            f"- **Validation `CODE_GENDER` counts:** `{fairness_summary['group_sample_sizes_gender']}` (note: `__MISSING__` corresponds to rare `'XNA'` rows; groups with `n < 30` carry a low-sample warning and are excluded from inter-group disparity ratios).",
            f"- **Validation `AGE_BRACKET` counts:** `{fairness_summary['group_sample_sizes_age']}`.",
            "",
            "| Model | Attribute | Group | Threshold | N | Obs Default Rate | Mean Pred PD | ROC-AUC | Sel Rate | Recall (TPR) | FPR | Precision |",
            "|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|",
        ]
    )
    for r in fairness_df[fairness_df["threshold"] == fairness_df["threshold"].min()].itertuples(index=False):
        auc_s = "N/A (<30)" if pd.isna(r.roc_auc) else f"{r.roc_auc:.4f}"
        rec_s = "N/A" if pd.isna(r.recall_tpr) else f"{r.recall_tpr:.4f}"
        fpr_s = "N/A" if pd.isna(r.fpr) else f"{r.fpr:.4f}"
        prec_s = "N/A" if pd.isna(r.precision) else f"{r.precision:.4f}"
        lines.append(
            f"| `{r.model}` | `{r.attribute}` | `{r.group}` | `{r.threshold:.4f}` | {r.n_samples:,} | `{r.empirical_default_rate:.4f}` | `{r.mean_predicted_pd:.4f}` | `{auc_s}` | `{r.selection_rate:.4f}` | `{rec_s}` | `{fpr_s}` | `{prec_s}` |"
        )

    lines.extend(
        [
            "",
            "*(Full threshold `0.50` fairness rows and computed inter-group disparity gaps are stored in `fairness_group_metrics.csv` and `fairness_disparity_audit.json`.)*",
            "",
            "---",
            "",
            "## 6. Model Comparison & Recommended Next Investigations",
            "",
            "1. **CatBoost vs. EBM Trade-Off:** CatBoost achieves slightly stronger discrimination (`ROC-AUC 0.78348` vs. `0.77960`, `PR-AUC 0.27907` vs. `0.27489`, `Brier 0.06600` vs. `0.06625`), whereas additive EBM matches closely within `-0.00388 AUC` with exact closed-form bin curves and practically zero global calibration-in-the-large drift (`-0.00033` vs. CatBoost `-0.00160`).",
            "2. **Next Experiment Candidate (Pending Approval):** Evaluate `Extended V2` (`140` features — especially recent 12M/6M windows and bureau depth) with CatBoost (`5-fold StratifiedKFold`) and test top-2 pairwise interactions (`interactions=5..10`) on EBM to close the small `0.0039` AUC gap.",
            "3. **Post-Hoc Calibration & Threshold Governance:** Before assigning bank risk bands, evaluate OOF isotonic/Platt calibration on `246,008` CV predictions and assess cost-weighted cutoffs separately from held-out validation verification.",
        ]
    )

    tmp = report_path.with_name(f"{report_path.name}.tmp")
    tmp.write_text("\n".join(lines) + "\n", encoding="utf-8")
    os.replace(tmp, report_path)


if __name__ == "__main__":
    run_core_v1_diagnostics()
