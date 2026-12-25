"""Validation checks for schema integrity, ID uniqueness, temporal bounds, and parity."""

from __future__ import annotations

from typing import Iterable, Sequence

import numpy as np
import pandas as pd

from .config import ID_COL, TARGET_COL


class FeatureValidationError(ValueError):
    """Raised when Home Credit feature data fails structural, temporal, or parity validation."""


def validate_required_columns(df: pd.DataFrame, required_cols: Iterable[str], context: str) -> None:
    """Ensure all expected columns exist in `df`."""
    missing = [col for col in required_cols if col not in df.columns]
    if missing:
        raise FeatureValidationError(f"[{context}] Missing required columns: {missing}")


def validate_customer_grain(
    df: pd.DataFrame,
    expected_ids: pd.Series | Sequence[int] | None = None,
    context: str = "feature_matrix",
) -> None:
    """Assert exactly one unique, non-null SK_ID_CURR row per customer."""
    if ID_COL not in df.columns:
        raise FeatureValidationError(f"[{context}] Missing primary identifier '{ID_COL}'.")
    if df[ID_COL].isna().any():
        raise FeatureValidationError(f"[{context}] Found null values in '{ID_COL}'.")
    if not df[ID_COL].is_unique:
        dup_cnt = int(df[ID_COL].duplicated().sum())
        raise FeatureValidationError(f"[{context}] Duplicate '{ID_COL}' rows detected: {dup_cnt}.")

    if expected_ids is not None:
        expected_arr = pd.Index(expected_ids)
        actual_idx = pd.Index(df[ID_COL])
        if len(df) != len(expected_arr) or not actual_idx.equals(expected_arr):
            raise FeatureValidationError(
                f"[{context}] Row count or SK_ID_CURR order mismatch: "
                f"expected {len(expected_arr)}, got {len(df)}."
            )


def validate_no_future_dates(
    df: pd.DataFrame,
    cols: Sequence[str],
    max_allowed: float = 0.0,
    context: str = "temporal_check",
) -> None:
    """Assert non-null relative temporal columns do not exceed `max_allowed` (e.g. <= 0)."""
    for col in cols:
        if col not in df.columns:
            continue
        series = df[col].dropna()
        bad = series[series > max_allowed]
        if not bad.empty:
            raise FeatureValidationError(
                f"[{context}] Column '{col}' contains {len(bad)} future values > {max_allowed} "
                f"(max={bad.max()})."
            )


def validate_no_infinities(df: pd.DataFrame, cols: Sequence[str], context: str = "inf_check") -> None:
    """Ensure no +/-inf values exist in engineered numerical columns."""
    num_df = df[list(cols)].select_dtypes(include=[np.number])
    inf_cols = [c for c in num_df.columns if np.isinf(num_df[c].to_numpy(dtype=float, copy=False)).any()]
    if inf_cols:
        raise FeatureValidationError(f"[{context}] Infinite values detected in columns: {inf_cols}")


def validate_feature_output(
    df: pd.DataFrame,
    expected_feature_cols: Sequence[str],
    expect_target: bool,
    expected_ids: pd.Series | Sequence[int] | None = None,
    allowed_extra_cols: Sequence[str] = (),
    context: str = "output",
) -> None:
    """Validate final assembled customer matrix columns, order, IDs, target presence, and values."""
    validate_customer_grain(df, expected_ids=expected_ids, context=context)

    if expect_target and TARGET_COL not in df.columns:
        raise FeatureValidationError(f"[{context}] Expected '{TARGET_COL}' column in training dataset.")
    if not expect_target and TARGET_COL in df.columns:
        raise FeatureValidationError(f"[{context}] Unexpected '{TARGET_COL}' column in test dataset.")

    validate_required_columns(df, expected_feature_cols, context=context)

    expected_all = {ID_COL, *expected_feature_cols, *allowed_extra_cols}
    if expect_target:
        expected_all.add(TARGET_COL)

    unexpected = [c for c in df.columns if c not in expected_all]
    if unexpected:
        raise FeatureValidationError(f"[{context}] Unexpected columns present: {unexpected}")

    # Verify exact feature column order slice
    feature_slice = [c for c in df.columns if c in set(expected_feature_cols)]
    if feature_slice != list(expected_feature_cols):
        raise FeatureValidationError(f"[{context}] Feature column ordering deviates from canonical schema.")

    validate_no_infinities(df, expected_feature_cols, context=context)


def validate_train_test_parity(
    train_df: pd.DataFrame,
    test_df: pd.DataFrame,
    feature_cols: Sequence[str],
) -> None:
    """Ensure train and test feature matrices share identical feature names, ordering, and zero ID overlap."""
    train_features = [c for c in train_df.columns if c in set(feature_cols)]
    test_features = [c for c in test_df.columns if c in set(feature_cols)]
    if train_features != list(feature_cols) or test_features != list(feature_cols):
        raise FeatureValidationError("Train and test feature columns or order do not match canonical list.")

    if TARGET_COL not in train_df.columns or TARGET_COL in test_df.columns:
        raise FeatureValidationError("Target column parity violated between train and test outputs.")

    overlap = set(train_df[ID_COL]).intersection(set(test_df[ID_COL]))
    if overlap:
        raise FeatureValidationError(f"Train/test SK_ID_CURR overlap detected: {len(overlap)} IDs.")
