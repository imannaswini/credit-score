"""Phase 5.1 Core V1 Baseline Trainer: CatBoostClassifier & ExplainableBoostingClassifier."""

from __future__ import annotations

import json
import os
import platform
import sys
import time
from pathlib import Path
from typing import Any

import catboost
import interpret
import joblib
import numpy as np
import pandas as pd
import sklearn
from catboost import CatBoostClassifier, Pool
from interpret.glassbox import ExplainableBoostingClassifier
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
from home_credit.evaluation.metrics import evaluate_binary_classifier  # noqa: E402
from home_credit.features.pipeline import (  # noqa: E402
    _atomic_joblib_dump,
    _atomic_to_csv_gz,
    _atomic_write_json,
    build_ebm_preprocessor,
    get_feature_type_split,
    prepare_catboost_inputs,
)
from home_credit.validation import FeatureValidationError, validate_no_infinities  # noqa: E402

RANDOM_SEED = 42
TEST_SIZE = 0.20

CATBOOST_BASELINE_PARAMS: dict[str, Any] = {
    "iterations": 2000,
    "learning_rate": 0.05,
    "depth": 6,
    "loss_function": "Logloss",
    "eval_metric": "AUC",
    "early_stopping_rounds": 100,
    "random_seed": RANDOM_SEED,
    "thread_count": -1,
    "verbose": 200,
}

EBM_BASELINE_PARAMS: dict[str, Any] = {
    "max_bins": 256,
    "interactions": 0,
    "outer_bags": 8,
    "inner_bags": 0,
    "learning_rate": 0.01,
    "max_rounds": 2000,
    "early_stopping_rounds": 50,
    "min_samples_leaf": 20,
    "random_state": RANDOM_SEED,
    "n_jobs": -1,
}


def run_pretraining_checks(
    x_df: pd.DataFrame,
    y_df: pd.DataFrame,
    expected_features: tuple[str, ...] = CORE_V1_FEATURES,
    fairness_df: pd.DataFrame | None = None,
) -> dict[str, Any]:
    """Validate Core V1 schema, label alignment, class balance, missingness, and zero-infinity guarantees."""
    if TARGET_COL in x_df.columns:
        raise FeatureValidationError(f"Forbidden label '{TARGET_COL}' found in feature matrix.")
    if "CODE_GENDER" in x_df.columns:
        raise FeatureValidationError("Protected attribute 'CODE_GENDER' must not be in feature matrix.")

    expected_cols = [ID_COL, *expected_features]
    if list(x_df.columns) != expected_cols:
        raise FeatureValidationError(
            f"Feature matrix columns mismatch schema: got {len(x_df.columns)} cols, expected {len(expected_cols)}."
        )
    if list(y_df.columns) != [ID_COL, TARGET_COL]:
        raise FeatureValidationError(f"Label file columns must be [{ID_COL}, {TARGET_COL}].")
    if len(x_df) != len(y_df):
        raise FeatureValidationError(f"Row mismatch: X has {len(x_df)}, y has {len(y_df)}.")
    if x_df[ID_COL].isna().any() or not x_df[ID_COL].is_unique:
        raise FeatureValidationError(f"Invalid or duplicate '{ID_COL}' in feature matrix.")
    if not (x_df[ID_COL].to_numpy() == y_df[ID_COL].to_numpy()).all():
        raise FeatureValidationError("Feature and label SK_ID_CURR ordering does not align 1:1.")

    unique_targets = set(y_df[TARGET_COL].dropna().unique().tolist())
    if unique_targets != {0, 1}:
        raise FeatureValidationError(f"Unexpected TARGET values: {unique_targets}")

    if fairness_df is not None:
        if len(fairness_df) != len(x_df) or not (fairness_df[ID_COL].to_numpy() == x_df[ID_COL].to_numpy()).all():
            raise FeatureValidationError("Fairness metadata SK_ID_CURR does not align 1:1 with features.")

    validate_no_infinities(x_df, expected_features, context="pre_training_v1")

    num_cols, cat_cols = get_feature_type_split(expected_features)
    null_counts = x_df[list(expected_features)].isna().sum()
    cols_with_nulls = {c: int(v) for c, v in null_counts.items() if v > 0}
    cat_cardinalities = {c: int(x_df[c].nunique(dropna=False)) for c in cat_cols}
    y_counts = y_df[TARGET_COL].value_counts().to_dict()

    return {
        "rows": int(len(x_df)),
        "feature_count": len(expected_features),
        "numeric_feature_count": len(num_cols),
        "categorical_feature_count": len(cat_cols),
        "categorical_cardinalities": cat_cardinalities,
        "columns_with_missing_count": len(cols_with_nulls),
        "top_missing_columns": dict(
            sorted(cols_with_nulls.items(), key=lambda kv: kv[1], reverse=True)[:15]
        ),
        "class_distribution": {int(k): int(v) for k, v in y_counts.items()},
        "positive_rate": float(y_df[TARGET_COL].mean()),
    }


def train_core_v1_baselines(
    processed_dir: Path = PROCESSED_DATA_DIR,
    output_dir: Path | None = None,
    catboost_params: dict[str, Any] | None = None,
    ebm_params: dict[str, Any] | None = None,
    write_markdown_report: bool = True,
) -> dict[str, Any]:
    """Train Core V1 CatBoost and EBM baselines on an identical stratified 80/20 training/validation split."""
    target_model_dir = output_dir if output_dir is not None else (MODELS_DIR / "core_v1")
    target_model_dir.mkdir(parents=True, exist_ok=True)

    features_path = processed_dir / "features_train_v1.csv.gz"
    labels_path = processed_dir / "y_train.csv.gz"
    schema_path = processed_dir / "feature_schema_v1.json"
    fairness_path = processed_dir / "fairness_metadata_train.csv.gz"

    x_df = pd.read_csv(features_path, compression="gzip", low_memory=False)
    y_df = pd.read_csv(labels_path, compression="gzip")
    schema = json.loads(schema_path.read_text(encoding="utf-8"))
    fairness_df = (
        pd.read_csv(fairness_path, compression="gzip") if fairness_path.exists() else None
    )

    feature_cols = tuple(schema["features"])
    if feature_cols != CORE_V1_FEATURES:
        raise FeatureValidationError("feature_schema_v1.json features diverge from CORE_V1_FEATURES.")

    pre_checks = run_pretraining_checks(
        x_df, y_df, expected_features=CORE_V1_FEATURES, fairness_df=fairness_df
    )

    # Reproducible stratified 80/20 split using index positions (SK_ID_CURR preserved for traceability)
    indices = np.arange(len(x_df))
    y_all = y_df[TARGET_COL].to_numpy(dtype=np.int8)
    idx_train, idx_val = train_test_split(
        indices, test_size=TEST_SIZE, stratify=y_all, random_state=RANDOM_SEED
    )

    x_tr_raw = x_df.iloc[idx_train][list(CORE_V1_FEATURES)].reset_index(drop=True)
    x_va_raw = x_df.iloc[idx_val][list(CORE_V1_FEATURES)].reset_index(drop=True)
    y_tr = y_all[idx_train]
    y_va = y_all[idx_val]
    ids_tr = x_df.iloc[idx_train][ID_COL].to_numpy(dtype=np.int64)
    ids_val = x_df.iloc[idx_val][ID_COL].to_numpy(dtype=np.int64)

    train_prior_threshold = round(float(y_tr.mean()), 4)

    split_stats = {
        "strategy": "Stratified 80/20 Train/Validation Split",
        "random_state": RANDOM_SEED,
        "test_size": TEST_SIZE,
        "train_rows": int(len(y_tr)),
        "train_positive_count": int(y_tr.sum()),
        "train_negative_count": int((1 - y_tr).sum()),
        "train_positive_rate": float(y_tr.mean()),
        "val_rows": int(len(y_va)),
        "val_positive_count": int(y_va.sum()),
        "val_negative_count": int((1 - y_va).sum()),
        "val_positive_rate": float(y_va.mean()),
        "train_prior_reference_threshold": train_prior_threshold,
    }

    # Persist split traceability table
    split_df = pd.DataFrame(
        {
            ID_COL: np.concatenate([ids_tr, ids_val]),
            "split": (["train"] * len(ids_tr)) + (["val"] * len(ids_val)),
        }
    )
    _atomic_to_csv_gz(split_df, target_model_dir / "split_indices.csv.gz")

    # ------------------------------------------------------------------
    # 1. Train CatBoostClassifier (native categorical + native numeric NaN)
    # ------------------------------------------------------------------
    cb_cfg = {**CATBOOST_BASELINE_PARAMS, **(catboost_params or {})}
    x_tr_cb, cat_cols = prepare_catboost_inputs(x_tr_raw, CORE_V1_FEATURES)
    x_va_cb, _ = prepare_catboost_inputs(x_va_raw, CORE_V1_FEATURES)

    train_pool = Pool(x_tr_cb, label=y_tr, cat_features=cat_cols)
    val_pool = Pool(x_va_cb, label=y_va, cat_features=cat_cols)

    t0_cb = time.perf_counter()
    cb_model = CatBoostClassifier(**cb_cfg)
    cb_model.fit(train_pool, eval_set=val_pool, use_best_model=True)
    cb_duration = round(time.perf_counter() - t0_cb, 2)

    cb_probs = cb_model.predict_proba(x_va_cb)[:, 1]
    cb_metrics = evaluate_binary_classifier(
        y_va, cb_probs, train_prior_threshold=train_prior_threshold
    )
    cb_imp_vals = cb_model.get_feature_importance(train_pool, type="PredictionValuesChange")
    cb_importance = [
        {"feature": name, "importance": float(val)}
        for name, val in sorted(
            zip(CORE_V1_FEATURES, cb_imp_vals), key=lambda kv: kv[1], reverse=True
        )
    ]

    cb_model_path = target_model_dir / "catboost_core_v1.cbm"
    tmp_cb = cb_model_path.with_name(f"{cb_model_path.name}.tmp")
    cb_model.save_model(str(tmp_cb))
    os.replace(tmp_cb, cb_model_path)

    # Free CatBoost matrices before EBM training
    del x_tr_cb, x_va_cb, train_pool, val_pool

    # ------------------------------------------------------------------
    # 2. Train ExplainableBoostingClassifier (train-only ColumnTransformer)
    # ------------------------------------------------------------------
    ebm_cfg = {**EBM_BASELINE_PARAMS, **(ebm_params or {})}
    ebm_prep = build_ebm_preprocessor(CORE_V1_FEATURES)
    t0_ebm_prep = time.perf_counter()
    x_tr_ebm = ebm_prep.fit_transform(x_tr_raw)
    x_va_ebm = ebm_prep.transform(x_va_raw)
    ebm_prep_duration = round(time.perf_counter() - t0_ebm_prep, 2)

    if list(x_tr_ebm.columns) != list(x_va_ebm.columns):
        raise FeatureValidationError("EBM train/val preprocessed column names diverge.")

    num_cols, _ = get_feature_type_split(CORE_V1_FEATURES)
    ebm_feature_names = list(x_tr_ebm.columns)
    ebm_feature_types = [
        "continuous" if col in set(num_cols) else "nominal" for col in ebm_feature_names
    ]

    t0_ebm = time.perf_counter()
    ebm_model = ExplainableBoostingClassifier(
        feature_names=ebm_feature_names,
        feature_types=ebm_feature_types,
        **ebm_cfg,
    )
    ebm_model.fit(x_tr_ebm, y_tr)
    ebm_duration = round(time.perf_counter() - t0_ebm, 2)

    ebm_probs = ebm_model.predict_proba(x_va_ebm)[:, 1]
    ebm_metrics = evaluate_binary_classifier(
        y_va, ebm_probs, train_prior_threshold=train_prior_threshold
    )
    ebm_imp_vals = ebm_model.term_importances()
    ebm_importance = [
        {"term": name, "importance": float(val)}
        for name, val in sorted(
            zip(ebm_model.term_names_, ebm_imp_vals), key=lambda kv: kv[1], reverse=True
        )
    ]

    _atomic_joblib_dump(ebm_prep, target_model_dir / "ebm_preprocessor_core_v1.joblib")
    _atomic_joblib_dump(ebm_model, target_model_dir / "ebm_core_v1.pkl")

    # ------------------------------------------------------------------
    # 3. Persist metadata, metrics, and schema artifacts
    # ------------------------------------------------------------------
    training_metadata = {
        "phase": "5.1_core_v1_baselines",
        "environment": {
            "python": platform.python_version(),
            "catboost": catboost.__version__,
            "interpret": interpret.__version__,
            "scikit_learn": sklearn.__version__,
            "pandas": pd.__version__,
            "numpy": np.__version__,
            "cpu_count": os.cpu_count(),
        },
        "data_sources": {
            "features_path": str(features_path),
            "labels_path": str(labels_path),
            "fairness_metadata_preserved": fairness_df is not None,
            "fairness_metadata_path": str(fairness_path) if fairness_df is not None else None,
            "competition_test_used": False,
        },
        "pre_training_checks": pre_checks,
        "split_statistics": split_stats,
        "catboost": {
            "hyperparameters": cb_cfg,
            "best_iteration": int(cb_model.get_best_iteration()),
            "best_val_auc": float(cb_model.get_best_score()["validation"]["AUC"]),
            "training_duration_seconds": cb_duration,
            "native_categorical_features": cat_cols,
        },
        "ebm": {
            "hyperparameters": ebm_cfg,
            "preprocessor_fit_transform_seconds": ebm_prep_duration,
            "training_duration_seconds": ebm_duration,
            "n_terms": len(ebm_model.term_names_),
        },
    }

    validation_metrics = {
        "split_statistics": split_stats,
        "catboost": {
            "metrics": cb_metrics,
            "top_20_features": cb_importance[:20],
            "all_feature_importances": cb_importance,
        },
        "ebm": {
            "metrics": ebm_metrics,
            "top_20_features": ebm_importance[:20],
            "all_feature_importances": ebm_importance,
        },
    }

    config_and_schema = {
        "feature_set": "core_v1",
        "feature_count": len(CORE_V1_FEATURES),
        "raw_input_order": list(CORE_V1_FEATURES),
        "categorical_features": cat_cols,
        "numeric_features": num_cols,
        "ebm_transformed_feature_order": ebm_feature_names,
        "ebm_feature_types": ebm_feature_types,
        "protected_attributes_excluded_from_features": ["CODE_GENDER"],
        "production_ready": False,
    }

    _atomic_write_json(training_metadata, target_model_dir / "training_metadata.json")
    _atomic_write_json(validation_metrics, target_model_dir / "validation_metrics.json")
    _atomic_write_json(config_and_schema, target_model_dir / "config_and_schema.json")

    if write_markdown_report:
        _write_evaluation_report(
            report_path=REPORTS_DIR / "HOME_CREDIT_CORE_V1_BASELINE_EVALUATION.md",
            training_metadata=training_metadata,
            validation_metrics=validation_metrics,
            model_dir=target_model_dir,
        )

    return {
        "model_dir": str(target_model_dir),
        "training_metadata": training_metadata,
        "validation_metrics": validation_metrics,
    }


def _write_evaluation_report(
    report_path: Path,
    training_metadata: dict[str, Any],
    validation_metrics: dict[str, Any],
    model_dir: Path,
) -> None:
    report_path.parent.mkdir(parents=True, exist_ok=True)
    split = training_metadata["split_statistics"]
    cb = validation_metrics["catboost"]["metrics"]
    eb = validation_metrics["ebm"]["metrics"]
    cb_meta = training_metadata["catboost"]
    eb_meta = training_metadata["ebm"]

    cb_t05 = cb["threshold_default_0_50"]
    eb_t05 = eb["threshold_default_0_50"]
    cb_tpr = cb["threshold_train_prior"]
    eb_tpr = eb["threshold_train_prior"]

    lines = [
        "# AVENOR — Phase 5.1: Home Credit Core V1 Baseline Model Evaluation",
        "",
        "**Status:** Baseline Research Models (Not Production Ready; No Competition Test Set Used)  ",
        f"**Model Artifact Directory:** `{model_dir}`  ",
        f"**Split:** Stratified {int((1-split['test_size'])*100)}/{int(split['test_size']*100)} (`random_state={split['random_state']}`) — `{split['train_rows']:,}` train (`{split['train_positive_count']:,}` positives, `{split['train_positive_rate']*100:.4f}%`), `{split['val_rows']:,}` validation (`{split['val_positive_count']:,}` positives, `{split['val_positive_rate']*100:.4f}%`).",
        "",
        "---",
        "",
        f"## 1. Validation Performance Comparison (`{split['val_rows']:,}` Validation Customers)",
        "",
        "| Metric | CatBoost Baseline | EBM Baseline |",
        "|---|---:|---:|",
        f"| **ROC-AUC** | `{cb['roc_auc']:.5f}` | `{eb['roc_auc']:.5f}` |",
        f"| **PR-AUC (Average Precision)** | `{cb['pr_auc']:.5f}` | `{eb['pr_auc']:.5f}` |",
        f"| **Brier Score** | `{cb['brier_score']:.5f}` | `{eb['brier_score']:.5f}` |",
        f"| **Log-Loss** | `{cb['log_loss']:.5f}` | `{eb['log_loss']:.5f}` |",
        f"| **Mean Predicted PD** (True = `{cb['positive_rate']:.5f}`) | `{cb['mean_predicted_probability']:.5f}` | `{eb['mean_predicted_probability']:.5f}` |",
        f"| **Training Duration (s)** | `{cb_meta['training_duration_seconds']}s` (best iter `{cb_meta['best_iteration']}`) | `{eb_meta['training_duration_seconds']}s` (+ `{eb_meta['preprocessor_fit_transform_seconds']}s` prep) |",
        "",
        "### Thresholded Metrics at Documented Unbiased Thresholds",
        "",
        f"*(Neither threshold was tuned on the validation set: `0.50` is the standard probability cutoff; `{split['train_prior_reference_threshold']}` is the fixed training-set class prior.)*",
        "",
        "| Threshold | Model | Precision | Recall | F1-Score | TN | FP | FN | TP |",
        "|---|---|---:|---:|---:|---:|---:|---:|---:|",
        f"| `0.50` (Default) | CatBoost | `{cb_t05['precision']:.4f}` | `{cb_t05['recall']:.4f}` | `{cb_t05['f1_score']:.4f}` | `{cb_t05['confusion_matrix']['tn']:,}` | `{cb_t05['confusion_matrix']['fp']:,}` | `{cb_t05['confusion_matrix']['fn']:,}` | `{cb_t05['confusion_matrix']['tp']:,}` |",
        f"| `0.50` (Default) | EBM | `{eb_t05['precision']:.4f}` | `{eb_t05['recall']:.4f}` | `{eb_t05['f1_score']:.4f}` | `{eb_t05['confusion_matrix']['tn']:,}` | `{eb_t05['confusion_matrix']['fp']:,}` | `{eb_t05['confusion_matrix']['fn']:,}` | `{eb_t05['confusion_matrix']['tp']:,}` |",
        f"| `{split['train_prior_reference_threshold']}` (Train Prior) | CatBoost | `{cb_tpr['precision']:.4f}` | `{cb_tpr['recall']:.4f}` | `{cb_tpr['f1_score']:.4f}` | `{cb_tpr['confusion_matrix']['tn']:,}` | `{cb_tpr['confusion_matrix']['fp']:,}` | `{cb_tpr['confusion_matrix']['fn']:,}` | `{cb_tpr['confusion_matrix']['tp']:,}` |",
        f"| `{split['train_prior_reference_threshold']}` (Train Prior) | EBM | `{eb_tpr['precision']:.4f}` | `{eb_tpr['recall']:.4f}` | `{eb_tpr['f1_score']:.4f}` | `{eb_tpr['confusion_matrix']['tn']:,}` | `{eb_tpr['confusion_matrix']['fp']:,}` | `{eb_tpr['confusion_matrix']['fn']:,}` | `{eb_tpr['confusion_matrix']['tp']:,}` |",
        "",
        "---",
        "",
        "## 2. Top-10 Global Feature Importances (Diagnostic Only — Not Certified Explainability)",
        "",
        "| Rank | CatBoost Feature (`PredictionValuesChange`) | Importance | EBM Term (`term_importances`) | Importance |",
        "|---:|---|---:|---|---:|",
    ]

    for i in range(10):
        cf = validation_metrics["catboost"]["top_20_features"][i]
        ef = validation_metrics["ebm"]["top_20_features"][i]
        lines.append(
            f"| {i+1} | `{cf['feature']}` | `{cf['importance']:.4f}` | `{ef['term']}` | `{ef['importance']:.4f}` |"
        )

    lines.extend(
        [
            "",
            "---",
            "",
            "## 3. Warnings, Governance Notes & Isolation Confirmation",
            "",
            "- **Not Production Ready:** These are untuned Phase 5.1 baselines on Core V1 (`81` features). Neither SHAP local attributions nor demographic fairness disparity audits across `CODE_GENDER` / age brackets have been executed yet.",
            "- **Imbalanced Threshold Caution:** With an `8.0729%` default rate, a `0.50` cutoff captures only extreme high-risk defaults (`low recall`), whereas operating-point threshold calibration must occur on nested OOF / dedicated calibration splits in a later phase.",
            "- **Protected Attribute Handling:** `CODE_GENDER` was verified excluded from all `81` input features and retained strictly in `fairness_metadata_train.csv.gz`.",
            "- **Existing AVENOR Isolation:** Existing US Mortgage Default models, Indian Loan-Approval models, notebooks, backend services, frontend code, MongoDB, and virtual environments remain untouched.",
        ]
    )

    tmp_rep = report_path.with_name(f"{report_path.name}.tmp")
    tmp_rep.write_text("\n".join(lines) + "\n", encoding="utf-8")
    os.replace(tmp_rep, report_path)


if __name__ == "__main__":
    train_core_v1_baselines()
