"""Phase 5.3 Step 2: Extended V2 (140 features) CatBoost Tuning & EBM Interaction Study (Dev-Only)."""

from __future__ import annotations

import gc
import json
import os
import sys
import time
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from catboost import CatBoostClassifier, Pool
from interpret.glassbox import ExplainableBoostingClassifier
from sklearn.metrics import (
    average_precision_score,
    brier_score_loss,
    log_loss,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split

ML_SRC_DIR = Path(__file__).resolve().parents[2]
if str(ML_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(ML_SRC_DIR))

from home_credit.config import (  # noqa: E402
    EXTENDED_V2_FEATURES,
    ID_COL,
    MODELS_DIR,
    PROCESSED_DATA_DIR,
    REPORTS_DIR,
    TARGET_COL,
)
from home_credit.features.pipeline import (  # noqa: E402
    _atomic_joblib_dump,
    _atomic_write_json,
    build_ebm_preprocessor,
    get_feature_type_split,
    prepare_catboost_inputs,
)

RANDOM_SEED = 42

CATBOOST_V2_SEARCH_CONFIGS: dict[str, dict[str, Any]] = {
    "cb_v2_baseline": {
        "iterations": 1800,
        "learning_rate": 0.05,
        "depth": 6,
        "l2_leaf_reg": 3.0,
        "rsm": 1.0,
        "min_data_in_leaf": 20,
        "loss_function": "Logloss",
        "eval_metric": "AUC",
        "early_stopping_rounds": 80,
        "random_seed": RANDOM_SEED,
        "thread_count": -1,
        "verbose": 300,
    },
    "cb_v2_reg": {
        "iterations": 1800,
        "learning_rate": 0.05,
        "depth": 6,
        "l2_leaf_reg": 10.0,
        "rsm": 0.8,
        "min_data_in_leaf": 50,
        "loss_function": "Logloss",
        "eval_metric": "AUC",
        "early_stopping_rounds": 80,
        "random_seed": RANDOM_SEED,
        "thread_count": -1,
        "verbose": 300,
    },
    "cb_v2_deep_reg": {
        "iterations": 1800,
        "learning_rate": 0.04,
        "depth": 7,
        "l2_leaf_reg": 15.0,
        "rsm": 0.8,
        "min_data_in_leaf": 80,
        "loss_function": "Logloss",
        "eval_metric": "AUC",
        "early_stopping_rounds": 80,
        "random_seed": RANDOM_SEED,
        "thread_count": -1,
        "verbose": 300,
    },
    "cb_v2_shallow_fast": {
        "iterations": 1800,
        "learning_rate": 0.06,
        "depth": 5,
        "l2_leaf_reg": 8.0,
        "rsm": 0.8,
        "min_data_in_leaf": 50,
        "loss_function": "Logloss",
        "eval_metric": "AUC",
        "early_stopping_rounds": 80,
        "random_seed": RANDOM_SEED,
        "thread_count": -1,
        "verbose": 300,
    },
}


def load_dev_and_holdout_v2(
    processed_dir: Path = PROCESSED_DATA_DIR,
    core_v1_model_dir: Path | None = None,
) -> tuple[pd.DataFrame, np.ndarray, np.ndarray, pd.DataFrame, np.ndarray, np.ndarray]:
    """Load Extended V2 features partitioned strictly by frozen Core V1 split_indices.csv.gz."""
    mdir = core_v1_model_dir or (MODELS_DIR / "core_v1")
    split_df = pd.read_csv(mdir / "split_indices.csv.gz", compression="gzip")
    x_df = pd.read_csv(processed_dir / "features_train_v2.csv.gz", compression="gzip", low_memory=False)
    y_df = pd.read_csv(processed_dir / "y_train.csv.gz", compression="gzip")

    assert list(x_df.columns) == [ID_COL, *EXTENDED_V2_FEATURES]
    assert (x_df[ID_COL].to_numpy() == y_df[ID_COL].to_numpy()).all()

    train_ids = split_df.loc[split_df["split"] == "train", ID_COL].to_numpy(dtype=np.int64)
    val_ids = split_df.loc[split_df["split"] == "val", ID_COL].to_numpy(dtype=np.int64)

    x_indexed = x_df.set_index(ID_COL)
    y_indexed = y_df.set_index(ID_COL)[TARGET_COL]

    x_dev = x_indexed.loc[train_ids, list(EXTENDED_V2_FEATURES)].reset_index(drop=True)
    y_dev = y_indexed.loc[train_ids].to_numpy(dtype=np.int8)
    x_hold = x_indexed.loc[val_ids, list(EXTENDED_V2_FEATURES)].reset_index(drop=True)
    y_hold = y_indexed.loc[val_ids].to_numpy(dtype=np.int8)
    return x_dev, y_dev, train_ids, x_hold, y_hold, val_ids


def run_catboost_v2_experiments(
    x_dev: pd.DataFrame,
    y_dev: np.ndarray,
    model_out_dir: Path,
    search_configs: dict[str, dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Run controlled CatBoost hyperparameter tuning purely inside the 246,008 dev set, then fit baseline + best tuned on full dev."""
    configs = search_configs or CATBOOST_V2_SEARCH_CONFIGS
    x_dev_cb, cat_cols = prepare_catboost_inputs(x_dev, EXTENDED_V2_FEATURES)

    idx_in_tr, idx_in_va = train_test_split(
        np.arange(len(x_dev_cb)), test_size=0.20, stratify=y_dev, random_state=RANDOM_SEED
    )
    in_tr_pool = Pool(x_dev_cb.iloc[idx_in_tr], label=y_dev[idx_in_tr], cat_features=cat_cols)
    in_va_pool = Pool(x_dev_cb.iloc[idx_in_va], label=y_dev[idx_in_va], cat_features=cat_cols)
    x_in_va = x_dev_cb.iloc[idx_in_va]
    y_in_va = y_dev[idx_in_va]

    trials: list[dict[str, Any]] = []
    for name, cfg in configs.items():
        t0 = time.perf_counter()
        m = CatBoostClassifier(**cfg)
        m.fit(in_tr_pool, eval_set=in_va_pool, use_best_model=True)
        dur = round(time.perf_counter() - t0, 2)
        p_va = np.clip(m.predict_proba(x_in_va)[:, 1], 1e-15, 1.0 - 1e-15)
        trials.append(
            {
                "config_name": name,
                "best_iteration": int(m.get_best_iteration()),
                "inner_val_roc_auc": float(roc_auc_score(y_in_va, p_va)),
                "inner_val_pr_auc": float(average_precision_score(y_in_va, p_va)),
                "inner_val_brier": float(brier_score_loss(y_in_va, p_va)),
                "inner_val_log_loss": float(log_loss(y_in_va, p_va)),
                "inner_fit_seconds": dur,
                "params": {k: v for k, v in cfg.items() if k not in ("verbose", "thread_count")},
            }
        )
        del m
        gc.collect()

    del in_tr_pool, in_va_pool, x_in_va
    gc.collect()

    trials_sorted = sorted(trials, key=lambda r: r["inner_val_roc_auc"], reverse=True)
    best_trial = trials_sorted[0]
    best_name = best_trial["config_name"]

    # Fit canonical baseline and winning tuned model on all 246,008 dev rows at fixed tuned iteration count
    # (Zero holdout data touched during training or iteration count choice)
    final_models_meta: dict[str, Any] = {}
    full_dev_pool = Pool(x_dev_cb, label=y_dev, cat_features=cat_cols)

    fit_targets: list[tuple[str, dict[str, Any]]] = [("cb_v2_baseline", best_trial)]
    for t in trials:
        if t["config_name"] == "cb_v2_baseline":
            base_trial = t
            break
    else:
        base_trial = best_trial

    to_train = [("cb_v2_baseline", "cb_v2_baseline", base_trial)]
    if best_name != "cb_v2_baseline":
        to_train.append(("cb_v2_tuned", best_name, best_trial))
    else:
        # Still persist cb_v2_tuned alias pointing to best runner-up or best if desired; keep distinct best_tuned
        runner_up = trials_sorted[1] if len(trials_sorted) > 1 else best_trial
        to_train.append(("cb_v2_tuned", runner_up["config_name"], runner_up))

    for alias, cfg_key, trial_info in to_train:
        cfg = {**configs[cfg_key]}
        fixed_iters = int(max(10, trial_info["best_iteration"] + 1))
        cfg["iterations"] = fixed_iters
        cfg.pop("early_stopping_rounds", None)

        t0 = time.perf_counter()
        final_m = CatBoostClassifier(**cfg)
        final_m.fit(full_dev_pool)
        dur = round(time.perf_counter() - t0, 2)

        adir = model_out_dir / alias
        adir.mkdir(parents=True, exist_ok=True)
        cb_path = adir / f"{alias}.cbm"
        tmp_cb = cb_path.with_name(f"{cb_path.name}.tmp")
        final_m.save_model(str(tmp_cb))
        os.replace(tmp_cb, cb_path)

        final_models_meta[alias] = {
            "selected_config": cfg_key,
            "inner_val_roc_auc": trial_info["inner_val_roc_auc"],
            "fixed_iterations": fixed_iters,
            "full_dev_fit_seconds": dur,
            "model_path": str(cb_path),
            "params": {k: v for k, v in cfg.items() if k not in ("verbose", "thread_count")},
        }
        del final_m
        gc.collect()

    return {
        "inner_split": {
            "inner_train_rows": int(len(idx_in_tr)),
            "inner_val_rows": int(len(idx_in_va)),
        },
        "search_trials": trials_sorted,
        "selected_best_config": best_name,
        "trained_full_dev_models": final_models_meta,
    }


def run_ebm_v2_interaction_experiments(
    x_dev: pd.DataFrame,
    y_dev: np.ndarray,
    model_out_dir: Path,
    interaction_counts: tuple[int, ...] = (0, 5, 10),
    ebm_base_params: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Train EBM V2 with 0, 5, and 10 interactions purely on dev rows with shared dev-fitted preprocessor."""
    prep = build_ebm_preprocessor(EXTENDED_V2_FEATURES)
    t0_p = time.perf_counter()
    x_dev_ebm = prep.fit_transform(x_dev)
    prep_sec = round(time.perf_counter() - t0_p, 2)

    _atomic_joblib_dump(prep, model_out_dir / "ebm_preprocessor_v2.joblib")

    num_cols, _ = get_feature_type_split(EXTENDED_V2_FEATURES)
    num_set = set(num_cols)
    ebm_names = list(x_dev_ebm.columns)
    ebm_types = ["continuous" if c in num_set else "nominal" for c in ebm_names]

    base_cfg = {
        "max_bins": 256,
        "outer_bags": 4,
        "inner_bags": 0,
        "learning_rate": 0.015,
        "max_rounds": 1500,
        "early_stopping_rounds": 40,
        "validation_size": 0.15,
        "min_samples_leaf": 20,
        "random_state": RANDOM_SEED,
        "n_jobs": -1,
        **(ebm_base_params or {}),
    }

    results: dict[str, Any] = {}
    for k_int in interaction_counts:
        alias = f"ebm_v2_int{k_int}"
        cfg = {**base_cfg, "interactions": int(k_int)}
        t0 = time.perf_counter()
        ebm = ExplainableBoostingClassifier(
            feature_names=ebm_names,
            feature_types=ebm_types,
            **cfg,
        )
        ebm.fit(x_dev_ebm, y_dev)
        dur = round(time.perf_counter() - t0, 2)

        adir = model_out_dir / alias
        adir.mkdir(parents=True, exist_ok=True)
        model_path = adir / f"{alias}.pkl"
        _atomic_joblib_dump(ebm, model_path)

        interaction_terms = [t for t in ebm.term_names_ if " & " in t]
        results[alias] = {
            "interactions_requested": int(k_int),
            "interactions_fitted": len(interaction_terms),
            "interaction_term_names": interaction_terms,
            "total_terms": len(ebm.term_names_),
            "fit_seconds": dur,
            "model_path": str(model_path),
            "params": {k: v for k, v in cfg.items() if k != "n_jobs"},
        }
        del ebm
        gc.collect()

    return {
        "preprocessor_fit_seconds": prep_sec,
        "preprocessor_path": str(model_out_dir / "ebm_preprocessor_v2.joblib"),
        "ebm_transformed_feature_order": ebm_names,
        "ebm_feature_types": ebm_types,
        "models": results,
    }


def run_phase_5_3_extended_v2(
    processed_dir: Path = PROCESSED_DATA_DIR,
    core_v1_model_dir: Path | None = None,
    phase_5_3_model_dir: Path | None = None,
    phase_5_3_report_dir: Path | None = None,
    interaction_counts: tuple[int, ...] = (0, 5, 10),
    search_configs: dict[str, dict[str, Any]] | None = None,
    ebm_base_params: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """Run all Extended V2 dev-only training experiments cleanly."""
    t0 = time.perf_counter()
    m_out = phase_5_3_model_dir or (MODELS_DIR / "phase_5_3")
    r_out = phase_5_3_report_dir or (REPORTS_DIR / "phase_5_3")
    m_out.mkdir(parents=True, exist_ok=True)
    r_out.mkdir(parents=True, exist_ok=True)

    x_dev, y_dev, _, _, _, _ = load_dev_and_holdout_v2(
        processed_dir=processed_dir, core_v1_model_dir=core_v1_model_dir
    )

    cb_res = run_catboost_v2_experiments(
        x_dev, y_dev, model_out_dir=m_out, search_configs=search_configs
    )
    ebm_res = run_ebm_v2_interaction_experiments(
        x_dev,
        y_dev,
        model_out_dir=m_out,
        interaction_counts=interaction_counts,
        ebm_base_params=ebm_base_params,
    )

    out = {
        "elapsed_seconds": round(time.perf_counter() - t0, 2),
        "dev_rows": int(len(x_dev)),
        "feature_count": len(EXTENDED_V2_FEATURES),
        "catboost_v2": cb_res,
        "ebm_v2": ebm_res,
    }
    _atomic_write_json(out, r_out / "extended_v2_experiments.json")
    return out


if __name__ == "__main__":
    run_phase_5_3_extended_v2()
