"""Phase 5.3 Step 3: Leak-Free 5-Fold StratifiedKFold CV on the 246,008 Development Dataset."""

from __future__ import annotations

import gc
import json
import sys
import time
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from catboost import CatBoostClassifier, Pool
from interpret.glassbox import ExplainableBoostingClassifier
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    f1_score,
    log_loss,
    precision_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import StratifiedKFold

ML_SRC_DIR = Path(__file__).resolve().parents[2]
if str(ML_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(ML_SRC_DIR))

from home_credit.config import (  # noqa: E402
    EXTENDED_V2_FEATURES,
    ID_COL,
    MODELS_DIR,
    PROCESSED_DATA_DIR,
    REPORTS_DIR,
)
from home_credit.features.pipeline import (  # noqa: E402
    _atomic_to_csv_gz,
    _atomic_write_json,
    build_ebm_preprocessor,
    get_feature_type_split,
    prepare_catboost_inputs,
)
from home_credit.phase_5_3.extended_v2_experiments import (  # noqa: E402
    CATBOOST_V2_SEARCH_CONFIGS,
    load_dev_and_holdout_v2,
)

RANDOM_SEED = 42
PRIOR_THRESHOLD = 0.0807


def _fold_metric_record(
    fold: int,
    model_name: str,
    y_true: np.ndarray,
    probs: np.ndarray,
    fit_seconds: float,
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    p = np.clip(probs, 1e-15, 1.0 - 1e-15)
    yp_prior = (p >= PRIOR_THRESHOLD).astype(np.int8)
    yp_050 = (p >= 0.50).astype(np.int8)
    rec: dict[str, Any] = {
        "fold": int(fold),
        "model": model_name,
        "val_rows": int(len(y_true)),
        "val_positives": int(y_true.sum()),
        "roc_auc": float(roc_auc_score(y_true, p)),
        "pr_auc": float(average_precision_score(y_true, p)),
        "brier_score": float(brier_score_loss(y_true, p)),
        "log_loss": float(log_loss(y_true, p)),
        "precision_at_0_0807": float(precision_score(y_true, yp_prior, zero_division=0)),
        "recall_at_0_0807": float(recall_score(y_true, yp_prior, zero_division=0)),
        "f1_at_0_0807": float(f1_score(y_true, yp_prior, zero_division=0)),
        "precision_at_0_50": float(precision_score(y_true, yp_050, zero_division=0)),
        "recall_at_0_50": float(recall_score(y_true, yp_050, zero_division=0)),
        "f1_at_0_50": float(f1_score(y_true, yp_050, zero_division=0)),
        "fit_seconds": round(fit_seconds, 2),
    }
    if extra:
        rec.update(extra)
    return rec


def _summarize_cv_folds(fold_df: pd.DataFrame) -> pd.DataFrame:
    metric_cols = [
        "roc_auc",
        "pr_auc",
        "brier_score",
        "log_loss",
        "precision_at_0_0807",
        "recall_at_0_0807",
        "f1_at_0_0807",
        "precision_at_0_50",
        "recall_at_0_50",
        "f1_at_0_50",
        "fit_seconds",
    ]
    rows: list[dict[str, Any]] = []
    for model_name, sub in fold_df.groupby("model", sort=False):
        entry: dict[str, Any] = {"model": model_name, "n_folds": int(len(sub))}
        for mc in metric_cols:
            entry[f"{mc}_mean"] = round(float(sub[mc].mean()), 6)
            entry[f"{mc}_std"] = round(float(sub[mc].std(ddof=1)), 6)
        rows.append(entry)
    return pd.DataFrame(rows)


def run_dev_5fold_cv(
    processed_dir: Path = PROCESSED_DATA_DIR,
    core_v1_model_dir: Path | None = None,
    phase_5_3_model_dir: Path | None = None,
    phase_5_3_report_dir: Path | None = None,
    n_splits: int = 5,
    cb_params_override: dict[str, Any] | None = None,
    ebm_interactions: int = 5,
    ebm_params_override: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Run leak-free StratifiedKFold CV strictly on the 246,008 development set and save OOF predictions."""
    t0 = time.perf_counter()
    m_out = phase_5_3_model_dir or (MODELS_DIR / "phase_5_3")
    r_out = phase_5_3_report_dir or (REPORTS_DIR / "phase_5_3")
    m_out.mkdir(parents=True, exist_ok=True)
    r_out.mkdir(parents=True, exist_ok=True)

    x_dev, y_dev, dev_ids, _, _, _ = load_dev_and_holdout_v2(
        processed_dir=processed_dir, core_v1_model_dir=core_v1_model_dir
    )

    # Read tuned CatBoost config from Stage 2 if available
    exp_path = r_out / "extended_v2_experiments.json"
    selected_cb_cfg_name = "cb_v2_reg"
    if exp_path.exists():
        exp_json = json.loads(exp_path.read_text(encoding="utf-8"))
        selected_cb_cfg_name = exp_json["catboost_v2"]["selected_best_config"]

    cb_cfg = {
        **CATBOOST_V2_SEARCH_CONFIGS.get(selected_cb_cfg_name, CATBOOST_V2_SEARCH_CONFIGS["cb_v2_reg"]),
        **(cb_params_override or {}),
    }
    ebm_cfg = {
        "max_bins": 256,
        "interactions": int(ebm_interactions),
        "outer_bags": 4,
        "inner_bags": 0,
        "learning_rate": 0.015,
        "max_rounds": 1500,
        "early_stopping_rounds": 40,
        "validation_size": 0.15,
        "min_samples_leaf": 20,
        "random_state": RANDOM_SEED,
        "n_jobs": -1,
        **(ebm_params_override or {}),
    }

    x_dev_cb, cat_cols = prepare_catboost_inputs(x_dev, EXTENDED_V2_FEATURES)
    num_cols, _ = get_feature_type_split(EXTENDED_V2_FEATURES)
    num_set = set(num_cols)

    skf = StratifiedKFold(n_splits=n_splits, shuffle=True, random_state=RANDOM_SEED)

    oof_cb = np.zeros(len(y_dev), dtype=np.float64)
    oof_ebm = np.zeros(len(y_dev), dtype=np.float64)
    fold_records: list[dict[str, Any]] = []

    for fold_idx, (tr_idx, va_idx) in enumerate(skf.split(x_dev, y_dev), start=1):
        y_tr_f, y_va_f = y_dev[tr_idx], y_dev[va_idx]

        # 1. CatBoost V2 Fold
        tr_pool = Pool(x_dev_cb.iloc[tr_idx], label=y_tr_f, cat_features=cat_cols)
        va_pool = Pool(x_dev_cb.iloc[va_idx], label=y_va_f, cat_features=cat_cols)
        t_cb = time.perf_counter()
        cb_m = CatBoostClassifier(**cb_cfg)
        cb_m.fit(tr_pool, eval_set=va_pool, use_best_model=True)
        cb_sec = time.perf_counter() - t_cb
        p_cb = cb_m.predict_proba(x_dev_cb.iloc[va_idx])[:, 1]
        oof_cb[va_idx] = p_cb
        fold_records.append(
            _fold_metric_record(
                fold_idx,
                f"catboost_v2 ({selected_cb_cfg_name})",
                y_va_f,
                p_cb,
                cb_sec,
                {"best_iteration": int(cb_m.get_best_iteration())},
            )
        )
        del tr_pool, va_pool, cb_m
        gc.collect()

        # 2. EBM V2 Fold (preprocessor fit strictly on fold training indices!)
        prep_f = build_ebm_preprocessor(EXTENDED_V2_FEATURES)
        x_tr_ebm = prep_f.fit_transform(x_dev.iloc[tr_idx])
        x_va_ebm = prep_f.transform(x_dev.iloc[va_idx])
        ebm_names = list(x_tr_ebm.columns)
        ebm_types = ["continuous" if c in num_set else "nominal" for c in ebm_names]

        t_eb = time.perf_counter()
        ebm_m = ExplainableBoostingClassifier(
            feature_names=ebm_names,
            feature_types=ebm_types,
            **ebm_cfg,
        )
        ebm_m.fit(x_tr_ebm, y_tr_f)
        ebm_sec = time.perf_counter() - t_eb
        p_eb = ebm_m.predict_proba(x_va_ebm)[:, 1]
        oof_ebm[va_idx] = p_eb
        fold_records.append(
            _fold_metric_record(
                fold_idx,
                f"ebm_v2_int{ebm_interactions}",
                y_va_f,
                p_eb,
                ebm_sec,
                {"n_terms": len(ebm_m.term_names_)},
            )
        )
        del x_tr_ebm, x_va_ebm, ebm_m, prep_f
        gc.collect()

    fold_df = pd.DataFrame(fold_records)
    summary_df = _summarize_cv_folds(fold_df)

    fold_df.to_csv(r_out / "cv_fold_results.csv", index=False)
    summary_df.to_csv(r_out / "cv_summary.csv", index=False)

    oof_df = pd.DataFrame(
        {
            ID_COL: dev_ids,
            "TARGET": y_dev,
            "cb_v2_oof_prob": np.round(oof_cb, 8),
            "ebm_v2_oof_prob": np.round(oof_ebm, 8),
        }
    )
    _atomic_to_csv_gz(oof_df, m_out / "cv_oof_predictions.csv.gz")

    meta = {
        "elapsed_seconds": round(time.perf_counter() - t0, 2),
        "dev_rows": int(len(y_dev)),
        "holdout_untouched": True,
        "n_splits": int(n_splits),
        "selected_catboost_config": selected_cb_cfg_name,
        "ebm_interactions": int(ebm_interactions),
        "summary": summary_df.to_dict(orient="records"),
        "folds": fold_records,
    }
    _atomic_write_json(meta, r_out / "cv_results.json")
    return meta


if __name__ == "__main__":
    run_dev_5fold_cv()
