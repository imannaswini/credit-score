"""End-to-end deterministic Home Credit customer feature pipeline and preprocessors."""

from __future__ import annotations

import gc
import json
import os
import time
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer

from ..config import (
    APPLICATION_CATEGORICAL_COLS,
    DEFAULT_CHUNK_SIZE,
    FEATURE_SETS,
    ID_COL,
    RAW_DATA_DIR,
    TARGET_COL,
)
from .application import build_application_features
from .bureau import build_bureau_features
from .credit_card import build_credit_card_features
from .installments import build_installments_features
from .pos_cash import build_pos_cash_features
from .previous_applications import build_previous_application_features
from ..validation import (
    validate_customer_grain,
    validate_feature_output,
    validate_train_test_parity,
)

# Binary/count columns that must deterministically default to 0 when customer has no auxiliary rows
ZERO_FILL_UNMATCHED_COLS: tuple[str, ...] = (
    "BUREAU_HAS_HISTORY",
    "BB_HAS_HISTORY",
    "BUREAU_LOAN_CNT",
    "BUREAU_ACTIVE_CNT",
    "BUREAU_CLOSED_CNT",
    "BUREAU_BAD_DEBT_OR_SOLD_CNT",
    "BUREAU_CREDIT_TYPES_NUNIQUE",
    "PREV_HAS_HISTORY",
    "PREV_APP_CNT",
    "PREV_APPROVED_CNT",
    "PREV_REFUSED_CNT",
    "PREV_CANCELED_CNT",
    "PREV_UNTERMINATED_TERM_CNT",
    "PREV_OPEN_REVOLVING_CNT",
    "POS_HAS_HISTORY",
    "POS_MONTHS_CNT",
    "POS_CONTRACTS_NUNIQUE",
    "CC_HAS_HISTORY",
    "CC_MONTHS_CNT",
    "INST_HAS_HISTORY",
    "INST_PAYMENT_CNT",
)


def _apply_unmatched_zero_fills(df: pd.DataFrame) -> pd.DataFrame:
    """Fill count and history presence indicators with 0; keep rates/means/sums as NaN when unmatched."""
    for col in ZERO_FILL_UNMATCHED_COLS:
        if col in df.columns:
            dtype = np.int8 if col.endswith("_HAS_HISTORY") else np.int64
            df[col] = df[col].fillna(0).astype(dtype)
    return df


def _resolve_source(
    raw_dir: Path | None,
    filename: str,
    tables: dict[str, pd.DataFrame] | None,
    table_key: str,
) -> Path | pd.DataFrame:
    if tables is not None and table_key in tables:
        return tables[table_key]
    if raw_dir is None:
        raise ValueError(f"Missing both `tables['{table_key}']` and `raw_dir` for '{filename}'.")
    return raw_dir / filename


def build_customer_feature_matrix(
    split: str,
    feature_set: str = "core_v1",
    raw_dir: Path | None = RAW_DATA_DIR,
    tables: dict[str, pd.DataFrame] | None = None,
    chunksize: int = DEFAULT_CHUNK_SIZE,
    include_fairness_metadata: bool = True,
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Build exact 1-row-per-SK_ID_CURR matrix for `split` ('train' or 'test') cleanly in low memory."""
    if split not in ("train", "test"):
        raise ValueError(f"Unsupported split '{split}'; expected 'train' or 'test'.")
    if feature_set not in FEATURE_SETS:
        raise ValueError(
            f"Unknown feature_set '{feature_set}'; expected one of {tuple(FEATURE_SETS)}."
        )

    is_train = split == "train"
    selected_features = list(FEATURE_SETS[feature_set])

    app_filename = "application_train.csv" if is_train else "application_test.csv"
    app_key = f"application_{split}"
    app_src = _resolve_source(raw_dir, app_filename, tables, app_key)
    app_raw = app_src.copy() if isinstance(app_src, pd.DataFrame) else pd.read_csv(app_src)
    validate_customer_grain(app_raw, context=f"application_{split}_input")

    expected_ids = app_raw[ID_COL].astype(np.int64).copy()
    base_df, app_audit = build_application_features(app_raw, is_train=is_train)
    app_income_by_id = base_df.set_index(ID_COL)["AMT_INCOME_TOTAL"]
    del app_raw
    gc.collect()

    audits: dict[str, Any] = {"split": split, "feature_set": feature_set, "application": app_audit}

    # 1. Bureau + Bureau Balance (bureau_balance freed inside build_bureau_features)
    bureau_src = _resolve_source(raw_dir, "bureau.csv", tables, "bureau")
    bb_src = _resolve_source(raw_dir, "bureau_balance.csv", tables, "bureau_balance")
    bureau_feat, bureau_audit = build_bureau_features(
        bureau_src, bb_src, app_income_by_id=app_income_by_id, chunksize=chunksize
    )
    audits["bureau"] = bureau_audit
    base_df = base_df.merge(bureau_feat, on=ID_COL, how="left", sort=False)
    del bureau_feat
    gc.collect()

    # 2. Previous Applications
    prev_src = _resolve_source(raw_dir, "previous_application.csv", tables, "previous_application")
    prev_feat, prev_audit = build_previous_application_features(prev_src, chunksize=chunksize)
    audits["previous_application"] = prev_audit
    base_df = base_df.merge(prev_feat, on=ID_COL, how="left", sort=False)
    del prev_feat
    gc.collect()

    # 3. POS Cash Balance
    pos_src = _resolve_source(raw_dir, "POS_CASH_balance.csv", tables, "pos_cash")
    pos_feat, pos_audit = build_pos_cash_features(pos_src, chunksize=chunksize)
    audits["pos_cash"] = pos_audit
    base_df = base_df.merge(pos_feat, on=ID_COL, how="left", sort=False)
    del pos_feat
    gc.collect()

    # 4. Credit Card Balance
    cc_src = _resolve_source(raw_dir, "credit_card_balance.csv", tables, "credit_card")
    cc_feat, cc_audit = build_credit_card_features(cc_src, chunksize=chunksize)
    audits["credit_card"] = cc_audit
    base_df = base_df.merge(cc_feat, on=ID_COL, how="left", sort=False)
    del cc_feat
    gc.collect()

    # 5. Installment Payments
    inst_src = _resolve_source(raw_dir, "installments_payments.csv", tables, "installments")
    inst_feat, inst_audit = build_installments_features(inst_src, chunksize=chunksize)
    audits["installments"] = inst_audit
    base_df = base_df.merge(inst_feat, on=ID_COL, how="left", sort=False)
    del inst_feat
    gc.collect()

    base_df = _apply_unmatched_zero_fills(base_df)

    # Assemble canonical column order cleanly (ID, optional TARGET, optional metadata, canonical features)
    ordered_cols: list[str] = [ID_COL]
    if is_train:
        ordered_cols.append(TARGET_COL)

    allowed_extra: list[str] = []
    if include_fairness_metadata and "CODE_GENDER" in base_df.columns:
        ordered_cols.append("CODE_GENDER")
        allowed_extra.append("CODE_GENDER")

    ordered_cols.extend(selected_features)
    out_df = base_df[ordered_cols].copy()

    validate_feature_output(
        out_df,
        expected_feature_cols=selected_features,
        expect_target=is_train,
        expected_ids=expected_ids,
        allowed_extra_cols=allowed_extra,
        context=f"home_credit_{split}_{feature_set}",
    )
    return out_df, audits


def build_train_and_test_matrices(
    feature_set: str = "core_v1",
    raw_dir: Path | None = RAW_DATA_DIR,
    tables: dict[str, pd.DataFrame] | None = None,
    chunksize: int = DEFAULT_CHUNK_SIZE,
    include_fairness_metadata: bool = True,
) -> tuple[pd.DataFrame, pd.DataFrame, dict[str, Any]]:
    """Build both train and test feature matrices and assert full schema/ID parity."""
    train_df, train_audit = build_customer_feature_matrix(
        split="train",
        feature_set=feature_set,
        raw_dir=raw_dir,
        tables=tables,
        chunksize=chunksize,
        include_fairness_metadata=include_fairness_metadata,
    )
    test_df, test_audit = build_customer_feature_matrix(
        split="test",
        feature_set=feature_set,
        raw_dir=raw_dir,
        tables=tables,
        chunksize=chunksize,
        include_fairness_metadata=include_fairness_metadata,
    )
    validate_train_test_parity(train_df, test_df, FEATURE_SETS[feature_set])
    return train_df, test_df, {"train": train_audit, "test": test_audit}


def get_feature_type_split(feature_cols: list[str] | tuple[str, ...]) -> tuple[list[str], list[str]]:
    """Split canonical feature list into deterministic categorical vs. numeric column lists."""
    cat_set = set(APPLICATION_CATEGORICAL_COLS)
    cat_cols = [c for c in feature_cols if c in cat_set]
    num_cols = [c for c in feature_cols if c not in cat_set]
    return num_cols, cat_cols


def build_ebm_preprocessor(feature_cols: list[str] | tuple[str, ...]) -> ColumnTransformer:
    """Create fold-safe EBM ColumnTransformer (median on numeric only, constant fill on strings; no add_indicator)."""
    num_cols, cat_cols = get_feature_type_split(feature_cols)
    return ColumnTransformer(
        transformers=[
            (
                "num",
                SimpleImputer(strategy="median", add_indicator=False, keep_empty_features=True),
                num_cols,
            ),
            (
                "cat",
                SimpleImputer(strategy="constant", fill_value="__MISSING__"),
                cat_cols,
            ),
        ],
        remainder="drop",
        verbose_feature_names_out=False,
    ).set_output(transform="pandas")


def prepare_catboost_inputs(
    df: pd.DataFrame,
    feature_cols: list[str] | tuple[str, ...],
) -> tuple[pd.DataFrame, list[str]]:
    """Prepare X matrix for CatBoost preserving numeric NaNs natively and string missing markers."""
    num_cols, cat_cols = get_feature_type_split(feature_cols)
    x = df[list(feature_cols)].copy()
    for col in cat_cols:
        x[col] = x[col].fillna("__MISSING__").astype(str)
    for col in num_cols:
        x[col] = pd.to_numeric(x[col], errors="coerce")
    return x, cat_cols


def build_feature_schema_manifest(
    feature_set: str = "core_v1",
) -> dict[str, Any]:
    """Produce canonical schema metadata for train/test/inference consistency."""
    feature_cols = list(FEATURE_SETS[feature_set])
    num_cols, cat_cols = get_feature_type_split(feature_cols)
    return {
        "feature_set": feature_set,
        "id_col": ID_COL,
        "target_col": TARGET_COL,
        "feature_count": len(feature_cols),
        "features": feature_cols,
        "numeric_features": num_cols,
        "categorical_features": cat_cols,
    }


def _atomic_to_csv_gz(df: pd.DataFrame, target_path: Path) -> None:
    tmp_path = target_path.with_name(f"{target_path.name}.tmp")
    if tmp_path.exists():
        tmp_path.unlink()
    df.to_csv(tmp_path, index=False, compression="gzip")
    os.replace(tmp_path, target_path)


def _atomic_write_json(payload: dict[str, Any], target_path: Path) -> None:
    tmp_path = target_path.with_name(f"{target_path.name}.tmp")
    if tmp_path.exists():
        tmp_path.unlink()
    tmp_path.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    os.replace(tmp_path, target_path)


def _atomic_joblib_dump(obj: Any, target_path: Path) -> None:
    tmp_path = target_path.with_name(f"{target_path.name}.tmp")
    if tmp_path.exists():
        tmp_path.unlink()
    joblib.dump(obj, tmp_path)
    os.replace(tmp_path, target_path)


def save_processed_outputs(
    output_dir: Path,
    train_df: pd.DataFrame,
    test_df: pd.DataFrame,
    audit_metrics: dict[str, Any],
    feature_set: str = "core_v1",
) -> dict[str, Path]:
    """Atomically persist label-free X matrices (.csv.gz), separate y_train (.csv.gz), fairness metadata, schema, and preprocessor."""
    output_dir.mkdir(parents=True, exist_ok=True)
    version = "v1" if feature_set == "core_v1" else "v2"
    feature_cols = list(FEATURE_SETS[feature_set])

    x_train_df = train_df[[ID_COL, *feature_cols]].copy()
    x_test_df = test_df[[ID_COL, *feature_cols]].copy()

    train_path = output_dir / f"features_train_{version}.csv.gz"
    test_path = output_dir / f"features_test_{version}.csv.gz"
    labels_path = output_dir / "y_train.csv.gz"
    schema_path = output_dir / f"feature_schema_{version}.json"
    audit_path = output_dir / f"build_audit_metrics_{version}.json"
    ebm_prep_path = output_dir / f"ebm_preprocessor_template_{version}.joblib"

    _atomic_to_csv_gz(x_train_df, train_path)
    _atomic_to_csv_gz(x_test_df, test_path)

    labels_df = train_df[[ID_COL, TARGET_COL]].copy()
    _atomic_to_csv_gz(labels_df, labels_path)

    saved: dict[str, Path] = {
        "train_csv_gz": train_path,
        "test_csv_gz": test_path,
        "y_train_csv_gz": labels_path,
        "schema_json": schema_path,
        "audit_json": audit_path,
        "ebm_preprocessor_joblib": ebm_prep_path,
    }

    fair_cols = [c for c in (ID_COL, "CODE_GENDER", "APP_AGE_YEARS") if c in train_df.columns]
    if len(fair_cols) > 1:
        fair_train_path = output_dir / "fairness_metadata_train.csv.gz"
        fair_test_path = output_dir / "fairness_metadata_test.csv.gz"
        _atomic_to_csv_gz(train_df[fair_cols].copy(), fair_train_path)
        _atomic_to_csv_gz(test_df[[c for c in fair_cols if c in test_df.columns]].copy(), fair_test_path)
        saved["fairness_metadata_train_csv_gz"] = fair_train_path
        saved["fairness_metadata_test_csv_gz"] = fair_test_path

    schema = build_feature_schema_manifest(feature_set=feature_set)
    _atomic_write_json(schema, schema_path)
    _atomic_write_json(audit_metrics, audit_path)
    _atomic_joblib_dump(build_ebm_preprocessor(feature_cols), ebm_prep_path)

    return saved


def build_and_save_all_feature_sets(
    output_dir: Path,
    raw_dir: Path | None = RAW_DATA_DIR,
    tables: dict[str, pd.DataFrame] | None = None,
    chunksize: int = DEFAULT_CHUNK_SIZE,
) -> dict[str, Any]:
    """Build Core V1 and Extended V2 in a single streaming pass over raw auxiliary tables and save atomically."""
    t_start = time.perf_counter()

    app_train_src = _resolve_source(raw_dir, "application_train.csv", tables, "application_train")
    app_test_src = _resolve_source(raw_dir, "application_test.csv", tables, "application_test")

    app_train_raw = (
        app_train_src.copy() if isinstance(app_train_src, pd.DataFrame) else pd.read_csv(app_train_src)
    )
    app_test_raw = (
        app_test_src.copy() if isinstance(app_test_src, pd.DataFrame) else pd.read_csv(app_test_src)
    )

    validate_customer_grain(app_train_raw, context="application_train_input")
    validate_customer_grain(app_test_raw, context="application_test_input")

    train_ids = app_train_raw[ID_COL].astype(np.int64).copy()
    test_ids = app_test_raw[ID_COL].astype(np.int64).copy()

    base_train, app_train_audit = build_application_features(app_train_raw, is_train=True)
    base_test, app_test_audit = build_application_features(app_test_raw, is_train=False)
    del app_train_raw, app_test_raw
    gc.collect()

    combined_income = pd.concat(
        [
            base_train.set_index(ID_COL)["AMT_INCOME_TOTAL"],
            base_test.set_index(ID_COL)["AMT_INCOME_TOTAL"],
        ],
        axis=0,
    )

    # Single streaming pass over each auxiliary table (freed immediately after merging to train & test)
    bureau_feat, bureau_audit = build_bureau_features(
        _resolve_source(raw_dir, "bureau.csv", tables, "bureau"),
        _resolve_source(raw_dir, "bureau_balance.csv", tables, "bureau_balance"),
        app_income_by_id=combined_income,
        chunksize=chunksize,
    )
    base_train = base_train.merge(bureau_feat, on=ID_COL, how="left", sort=False)
    base_test = base_test.merge(bureau_feat, on=ID_COL, how="left", sort=False)
    del bureau_feat, combined_income
    gc.collect()

    prev_feat, prev_audit = build_previous_application_features(
        _resolve_source(raw_dir, "previous_application.csv", tables, "previous_application"),
        chunksize=chunksize,
    )
    base_train = base_train.merge(prev_feat, on=ID_COL, how="left", sort=False)
    base_test = base_test.merge(prev_feat, on=ID_COL, how="left", sort=False)
    del prev_feat
    gc.collect()

    pos_feat, pos_audit = build_pos_cash_features(
        _resolve_source(raw_dir, "POS_CASH_balance.csv", tables, "pos_cash"),
        chunksize=chunksize,
    )
    base_train = base_train.merge(pos_feat, on=ID_COL, how="left", sort=False)
    base_test = base_test.merge(pos_feat, on=ID_COL, how="left", sort=False)
    del pos_feat
    gc.collect()

    cc_feat, cc_audit = build_credit_card_features(
        _resolve_source(raw_dir, "credit_card_balance.csv", tables, "credit_card"),
        chunksize=chunksize,
    )
    base_train = base_train.merge(cc_feat, on=ID_COL, how="left", sort=False)
    base_test = base_test.merge(cc_feat, on=ID_COL, how="left", sort=False)
    del cc_feat
    gc.collect()

    inst_feat, inst_audit = build_installments_features(
        _resolve_source(raw_dir, "installments_payments.csv", tables, "installments"),
        chunksize=chunksize,
    )
    base_train = base_train.merge(inst_feat, on=ID_COL, how="left", sort=False)
    base_test = base_test.merge(inst_feat, on=ID_COL, how="left", sort=False)
    del inst_feat
    gc.collect()

    base_train = _apply_unmatched_zero_fills(base_train)
    base_test = _apply_unmatched_zero_fills(base_test)

    shared_audit = {
        "application_train": app_train_audit,
        "application_test": app_test_audit,
        "bureau": bureau_audit,
        "previous_application": prev_audit,
        "pos_cash": pos_audit,
        "credit_card": cc_audit,
        "installments": inst_audit,
    }

    outputs: dict[str, Any] = {}
    for fs_name in ("core_v1", "extended_v2"):
        cols = list(FEATURE_SETS[fs_name])
        tr_cols = [ID_COL, TARGET_COL] + (["CODE_GENDER"] if "CODE_GENDER" in base_train.columns else []) + cols
        te_cols = [ID_COL] + (["CODE_GENDER"] if "CODE_GENDER" in base_test.columns else []) + cols

        tr_slice = base_train[tr_cols].copy()
        te_slice = base_test[te_cols].copy()

        validate_feature_output(
            tr_slice,
            expected_feature_cols=cols,
            expect_target=True,
            expected_ids=train_ids,
            allowed_extra_cols=("CODE_GENDER",),
            context=f"{fs_name}_train",
        )
        validate_feature_output(
            te_slice,
            expected_feature_cols=cols,
            expect_target=False,
            expected_ids=test_ids,
            allowed_extra_cols=("CODE_GENDER",),
            context=f"{fs_name}_test",
        )
        validate_train_test_parity(tr_slice, te_slice, cols)

        paths = save_processed_outputs(
            output_dir=output_dir,
            train_df=tr_slice,
            test_df=te_slice,
            audit_metrics={**shared_audit, "feature_set": fs_name, "feature_count": len(cols)},
            feature_set=fs_name,
        )
        outputs[fs_name] = {k: str(v) for k, v in paths.items()}
        del tr_slice, te_slice
        gc.collect()

    elapsed = round(time.perf_counter() - t_start, 2)
    summary = {
        "elapsed_seconds": elapsed,
        "train_rows": int(len(base_train)),
        "test_rows": int(len(base_test)),
        "shared_audit": shared_audit,
        "outputs": outputs,
    }
    _atomic_write_json(summary, output_dir / "build_audit_metrics.json")
    return summary
