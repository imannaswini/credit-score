"""Domain-separated ML preprocessing pipelines for US Mortgage Default and Indian Loan Approval."""

from __future__ import annotations

from dataclasses import dataclass, field
import importlib
import math
from typing import Any, Literal, Mapping, Optional, Sequence

from app.schemas.ml import (
    LOAN_APPROVAL_CATEGORICAL_FEATURES,
    LOAN_APPROVAL_FEATURES,
    LOAN_APPROVAL_NUMERICAL_FEATURES,
    US_DEFAULT_CATEGORICAL_FEATURES,
    US_DEFAULT_FEATURES,
    US_DEFAULT_NUMERICAL_FEATURES,
)
from app.services.ml_loader import (
    DefaultPipelineState,
    LoanApprovalPipelineState,
    ModelLoader,
    extract_us_numerical_medians,
    validate_imputer_feature_alignment,
)


class PreprocessingValidationError(ValueError):
    """Raised when input payload features are missing, extraneous, invalid, or malformed."""


class PreprocessingConfigurationError(RuntimeError):
    """Raised when required preprocessing artifacts or runtime dependencies are unavailable."""


@dataclass(frozen=True)
class PreprocessedBatch:
    """Ordered, type-normalized batch ready for downstream CatBoost or EBM scoring."""

    pipeline: Literal["us_mortgage_default", "indian_loan_approval"]
    feature_names: tuple[str, ...]
    records: list[dict[str, Any]]
    audit: dict[str, Any] = field(default_factory=dict)

    def to_dataframe(self) -> Any:
        """Materialize a pandas.DataFrame preserving exact feature column order and dtypes."""
        try:
            pd = importlib.import_module("pandas")
        except Exception as exc:
            raise PreprocessingConfigurationError(
                "pandas runtime dependency is not installed for DataFrame materialization."
            ) from exc

        df = pd.DataFrame(self.records, columns=list(self.feature_names))
        return df


def _is_missing_value(value: Any) -> bool:
    if value is None:
        return True
    if isinstance(value, float) and math.isnan(value):
        return True
    if isinstance(value, str) and value.strip().lower() in {"", "nan", "none", "null"}:
        return True
    return False


def _coerce_finite_float(field_name: str, value: Any) -> float:
    if isinstance(value, bool):
        raise PreprocessingValidationError(f"Feature '{field_name}' must be numeric, not boolean.")
    if isinstance(value, (int, float)):
        num = float(value)
    elif isinstance(value, str):
        stripped = value.strip()
        try:
            num = float(stripped)
        except ValueError as exc:
            raise PreprocessingValidationError(
                f"Feature '{field_name}' must be a valid finite number."
            ) from exc
    else:
        raise PreprocessingValidationError(f"Feature '{field_name}' must be numeric.")

    if math.isnan(num) or math.isinf(num):
        raise PreprocessingValidationError(f"Feature '{field_name}' must be a finite number.")
    return num


def _normalize_categorical_value(field_name: str, value: Any, fill_value: str) -> str:
    if _is_missing_value(value):
        return fill_value
    if isinstance(value, (dict, list, tuple, set)):
        raise PreprocessingValidationError(
            f"Categorical feature '{field_name}' must be a scalar value."
        )
    cleaned = str(value).strip()
    return cleaned if cleaned else fill_value


def _validate_exact_feature_keys(
    record: Mapping[str, Any],
    expected_features: tuple[str, ...],
) -> None:
    expected_set = set(expected_features)
    actual_set = set(record.keys())
    missing = [col for col in expected_features if col not in actual_set]
    extra = sorted(col for col in actual_set if col not in expected_set)
    if missing or extra:
        parts: list[str] = []
        if missing:
            parts.append(f"missing required features: {missing}")
        if extra:
            parts.append(f"unexpected features: {extra}")
        raise PreprocessingValidationError("Feature validation failed (" + "; ".join(parts) + ").")


def _normalize_batch_input(
    payload: Mapping[str, Any] | Sequence[Mapping[str, Any]],
) -> list[Mapping[str, Any]]:
    if isinstance(payload, Mapping):
        return [payload]
    if isinstance(payload, Sequence) and not isinstance(payload, (str, bytes)):
        if not payload:
            raise PreprocessingValidationError("At least one input record is required.")
        for idx, item in enumerate(payload):
            if not isinstance(item, Mapping):
                raise PreprocessingValidationError(f"Record at index {idx} must be a mapping.")
        return list(payload)
    raise PreprocessingValidationError("Input payload must be a feature mapping or sequence of mappings.")


class PreprocessingService:
    """Executes strict, isolated preprocessing for US Mortgage Default and Indian Loan Approval."""

    def __init__(self, loader: ModelLoader) -> None:
        self._loader = loader

    def _resolve_us_medians(self, state: DefaultPipelineState) -> dict[str, float]:
        if state.us_numerical_medians:
            return state.us_numerical_medians
        if state.numerical_imputer is not None:
            return extract_us_numerical_medians(state.numerical_imputer)
        return {}

    def _resolve_categorical_fill_value(
        self,
        imputer: Any,
        expected_categorical: tuple[str, ...],
        label: str,
    ) -> str:
        if imputer is None:
            return "__MISSING__"
        validate_imputer_feature_alignment(imputer, expected_categorical, label=label)
        fill = getattr(imputer, "fill_value", "__MISSING__")
        return str(fill) if fill is not None else "__MISSING__"

    def preprocess_default_features(
        self,
        payload: Mapping[str, Any] | Sequence[Mapping[str, Any]],
    ) -> PreprocessedBatch:
        """Validate, impute, and order exact 28 US mortgage default features."""
        raw_records = _normalize_batch_input(payload)
        state = self._loader.default_pipeline
        medians = self._resolve_us_medians(state)
        cat_fill = self._resolve_categorical_fill_value(
            state.categorical_imputer,
            US_DEFAULT_CATEGORICAL_FEATURES,
            "US Default categorical imputer",
        )

        num_set = set(US_DEFAULT_NUMERICAL_FEATURES)
        imputed_fields: list[str] = []
        processed_records: list[dict[str, Any]] = []

        for raw in raw_records:
            _validate_exact_feature_keys(raw, US_DEFAULT_FEATURES)
            ordered: dict[str, Any] = {}
            for col in US_DEFAULT_FEATURES:
                raw_val = raw[col]
                if col in num_set:
                    if _is_missing_value(raw_val):
                        if col not in medians:
                            raise PreprocessingConfigurationError(
                                f"Missing numerical value for '{col}' and aligned US median imputer is unavailable."
                            )
                        ordered[col] = float(medians[col])
                        if col not in imputed_fields:
                            imputed_fields.append(col)
                    else:
                        ordered[col] = _coerce_finite_float(col, raw_val)
                else:
                    norm_cat = _normalize_categorical_value(col, raw_val, fill_value=cat_fill)
                    if _is_missing_value(raw_val) and col not in imputed_fields:
                        imputed_fields.append(col)
                    ordered[col] = norm_cat
            processed_records.append(ordered)

        return PreprocessedBatch(
            pipeline="us_mortgage_default",
            feature_names=US_DEFAULT_FEATURES,
            records=processed_records,
            audit={
                "us_numerical_imputer_aligned": bool(medians),
                "us_numerical_imputer_mode": (
                    "7_retained_extracted_from_fitted_imputer" if medians else "none"
                ),
                "imputed_fields": imputed_fields,
            },
        )

    def _resolve_loan_approval_medians(self, state: LoanApprovalPipelineState) -> dict[str, float]:
        if state.numerical_imputer is None:
            return {}
        validate_imputer_feature_alignment(
            state.numerical_imputer,
            LOAN_APPROVAL_NUMERICAL_FEATURES,
            label="Indian Loan Approval numerical imputer",
        )
        stats = getattr(state.numerical_imputer, "statistics_", None)
        if stats is None:
            raise PreprocessingConfigurationError(
                "Indian Loan Approval numerical imputer is missing 'statistics_'."
            )
        return {
            col: float(val)
            for col, val in zip(LOAN_APPROVAL_NUMERICAL_FEATURES, stats)
        }

    def preprocess_loan_approval_features(
        self,
        payload: Mapping[str, Any] | Sequence[Mapping[str, Any]],
    ) -> PreprocessedBatch:
        """Validate, clean whitespace, clip negative residential assets to 0, impute, and order 11 features."""
        raw_records = _normalize_batch_input(payload)
        state = self._loader.loan_approval_pipeline
        medians = self._resolve_loan_approval_medians(state)
        cat_fill = self._resolve_categorical_fill_value(
            state.categorical_imputer,
            LOAN_APPROVAL_CATEGORICAL_FEATURES,
            "Indian Loan Approval categorical imputer",
        )

        num_set = set(LOAN_APPROVAL_NUMERICAL_FEATURES)
        imputed_fields: list[str] = []
        clipped_residential_count = 0
        processed_records: list[dict[str, Any]] = []

        for raw in raw_records:
            stripped_record: dict[str, Any] = {}
            for raw_key, raw_val in raw.items():
                clean_key = str(raw_key).strip()
                if clean_key in stripped_record:
                    raise PreprocessingValidationError(
                        f"Duplicate feature key '{clean_key}' after whitespace normalization."
                    )
                stripped_record[clean_key] = raw_val.strip() if isinstance(raw_val, str) else raw_val

            _validate_exact_feature_keys(stripped_record, LOAN_APPROVAL_FEATURES)
            ordered: dict[str, Any] = {}
            for col in LOAN_APPROVAL_FEATURES:
                raw_val = stripped_record[col]
                if col in num_set:
                    if _is_missing_value(raw_val):
                        if col not in medians:
                            raise PreprocessingConfigurationError(
                                f"Missing numerical value for '{col}' and Indian Loan Approval numerical imputer is unavailable."
                            )
                        numeric_val = float(medians[col])
                        if col not in imputed_fields:
                            imputed_fields.append(col)
                    else:
                        numeric_val = _coerce_finite_float(col, raw_val)

                    # Match Notebook 08 treatment: clip negative residential_assets_value (e.g. -100000) to 0.
                    if col == "residential_assets_value" and numeric_val < 0.0:
                        numeric_val = 0.0
                        clipped_residential_count += 1

                    ordered[col] = numeric_val
                else:
                    norm_cat = _normalize_categorical_value(col, raw_val, fill_value=cat_fill)
                    if _is_missing_value(raw_val) and col not in imputed_fields:
                        imputed_fields.append(col)
                    ordered[col] = norm_cat

            processed_records.append(ordered)

        return PreprocessedBatch(
            pipeline="indian_loan_approval",
            feature_names=LOAN_APPROVAL_FEATURES,
            records=processed_records,
            audit={
                "clipped_residential_assets_count": clipped_residential_count,
                "imputed_fields": imputed_fields,
                "whitespace_normalized": True,
            },
        )
