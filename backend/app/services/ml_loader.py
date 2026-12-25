"""Centralized, fault-tolerant ML model and preprocessing artifact loader for AVENOR."""

from __future__ import annotations

from dataclasses import dataclass, field
import importlib
import json
import logging
import math
from pathlib import Path
from typing import Any, Callable, Optional

from app.core.config import Settings, get_settings
from app.schemas.ml import (
    DEFAULT_EXPERIMENTAL_NOTICE_DATA,
    LOAN_APPROVAL_CATEGORICAL_FEATURES,
    LOAN_APPROVAL_NUMERICAL_FEATURES,
    US_DEFAULT_CATEGORICAL_FEATURES,
    US_DEFAULT_NUMERICAL_FEATURES,
    DefaultMlHealthResponse,
    ExperimentalNotice,
    LoanApprovalHealthResponse,
)

logger = logging.getLogger("avenor.services.ml_loader")


def _default_module_importer(module_name: str) -> Any:
    """Import an optional ML runtime dependency by module name."""
    return importlib.import_module(module_name)


def extract_us_numerical_medians(imputer: Any) -> dict[str, float]:
    """Align the 10-feature US SimpleImputer (Notebook 03) to the 7 retained features (Notebook 04).

    Notebook 03 fitted SimpleImputer(strategy="median") on 10 numeric features before Notebook 04
    dropped ['rate_of_interest', 'Interest_rate_spread', 'Upfront_charges']. Calling `.transform()`
    on 7-feature inference data would raise a ValueError; extracting statistics by feature name
    preserves exact training medians without touching saved model/imputer artifacts.
    """
    statistics = getattr(imputer, "statistics_", None)
    if statistics is None:
        raise ValueError("US numerical imputer is missing 'statistics_'.")

    stats_list = [float(value) for value in statistics]
    feature_names_in = getattr(imputer, "feature_names_in_", None)

    if feature_names_in is not None:
        names = [str(name) for name in feature_names_in]
        if len(names) != len(stats_list):
            raise ValueError("US numerical imputer feature_names_in_ length does not match statistics_.")
        name_to_median = dict(zip(names, stats_list))
        missing = [col for col in US_DEFAULT_NUMERICAL_FEATURES if col not in name_to_median]
        if missing:
            raise ValueError(f"US numerical imputer is missing expected retained features: {missing}")
        medians = {col: float(name_to_median[col]) for col in US_DEFAULT_NUMERICAL_FEATURES}
    else:
        # Never guess column offsets for an unnamed 10-feature array; only accept an exact 7-col array.
        if len(stats_list) != len(US_DEFAULT_NUMERICAL_FEATURES):
            raise ValueError(
                "US numerical imputer has mismatched feature count and no 'feature_names_in_' metadata."
            )
        medians = dict(zip(US_DEFAULT_NUMERICAL_FEATURES, stats_list))

    for col, median in medians.items():
        if math.isnan(median) or math.isinf(median):
            raise ValueError(f"US numerical imputer median for '{col}' is non-finite.")
    return medians


def validate_imputer_feature_alignment(
    imputer: Any,
    expected_features: tuple[str, ...],
    *,
    label: str,
) -> None:
    """Verify a fitted imputer matches the expected feature schema cleanly."""
    statistics = getattr(imputer, "statistics_", None)
    if statistics is None:
        raise ValueError(f"{label} is missing 'statistics_'.")
    feature_names_in = getattr(imputer, "feature_names_in_", None)
    if feature_names_in is not None:
        names = tuple(str(name) for name in feature_names_in)
        if names != expected_features:
            raise ValueError(f"{label} feature_names_in_ does not match expected feature order.")
    elif len(statistics) != len(expected_features):
        raise ValueError(f"{label} feature count does not match expected schema.")


@dataclass
class DefaultPipelineState:
    """Isolated runtime container for the US Mortgage Default pipeline."""

    catboost_model: Any = None
    ebm_model: Any = None
    numerical_imputer: Any = None
    categorical_imputer: Any = None
    us_numerical_medians: dict[str, float] = field(default_factory=dict)
    training_metadata: Optional[dict[str, Any]] = None
    preprocessing_metadata: Optional[dict[str, Any]] = None
    issues: list[str] = field(default_factory=list)
    loaded: bool = False

    def models_loaded_flags(self) -> dict[str, bool]:
        return {
            "catboost": self.catboost_model is not None,
            "ebm": self.ebm_model is not None,
            "numerical_imputer": self.numerical_imputer is not None and bool(self.us_numerical_medians),
            "categorical_imputer": self.categorical_imputer is not None,
        }

    def readiness_status(self) -> str:
        flags = self.models_loaded_flags()
        if all(flags.values()):
            return "ready"
        if flags["catboost"] or flags["ebm"]:
            return "degraded"
        return "unavailable"


@dataclass
class LoanApprovalPipelineState:
    """Isolated runtime container for the experimental Indian Loan Approval benchmark pipeline."""

    catboost_model: Any = None
    ebm_model: Any = None
    numerical_imputer: Any = None
    categorical_imputer: Any = None
    training_metadata: Optional[dict[str, Any]] = None
    preprocessing_metadata: Optional[dict[str, Any]] = None
    model_api_metadata: Optional[dict[str, Any]] = None
    issues: list[str] = field(default_factory=list)
    loaded: bool = False

    def models_loaded_flags(self) -> dict[str, bool]:
        return {
            "catboost_approval": self.catboost_model is not None,
            "ebm_approval": self.ebm_model is not None,
            "numerical_imputer": self.numerical_imputer is not None,
            "categorical_imputer": self.categorical_imputer is not None,
        }

    def readiness_status(self) -> str:
        flags = self.models_loaded_flags()
        if all(flags.values()):
            return "ready"
        if flags["catboost_approval"] or flags["ebm_approval"]:
            return "degraded"
        return "unavailable"


class ModelLoader:
    """Loads US Mortgage Default and Indian Loan Approval artifacts once during FastAPI lifespan.

    Degrades gracefully if optional ML dependencies or artifact files are unavailable, ensuring
    authentication, MongoDB, and Brevo OTP endpoints always remain operational.
    """

    def __init__(
        self,
        module_importer: Callable[[str], Any] = _default_module_importer,
    ) -> None:
        self._import_module = module_importer
        self._default_state = DefaultPipelineState()
        self._loan_approval_state = LoanApprovalPipelineState()
        self._initialized = False

    @property
    def is_initialized(self) -> bool:
        return self._initialized

    @property
    def default_pipeline(self) -> DefaultPipelineState:
        return self._default_state

    @property
    def loan_approval_pipeline(self) -> LoanApprovalPipelineState:
        return self._loan_approval_state

    def reset(self) -> None:
        """Clear loaded models and tracked errors on shutdown or reload."""
        self._default_state = DefaultPipelineState()
        self._loan_approval_state = LoanApprovalPipelineState()
        self._initialized = False

    def _try_import(self, module_name: str, issues: list[str]) -> Optional[Any]:
        try:
            return self._import_module(module_name)
        except Exception as exc:
            logger.warning(
                "Optional ML runtime dependency '%s' unavailable (%s).",
                module_name,
                type(exc).__name__,
            )
            msg = f"ML runtime dependency '{module_name}' is not installed."
            if msg not in issues:
                issues.append(msg)
            return None

    def _load_catboost(
        self,
        *,
        artifact_path: Path,
        artifact_label: str,
        catboost_mod: Optional[Any],
        issues: list[str],
    ) -> Any:
        if catboost_mod is None:
            return None
        if not artifact_path.is_file():
            issues.append(f"{artifact_label} model file is missing.")
            return None
        try:
            cls = getattr(catboost_mod, "CatBoostClassifier")
            model = cls()
            model.load_model(str(artifact_path))
            return model
        except Exception as exc:
            logger.warning("Failed to load %s (%s).", artifact_label, type(exc).__name__)
            issues.append(f"{artifact_label} failed to load.")
            return None

    def _load_joblib_artifact(
        self,
        *,
        artifact_path: Path,
        artifact_label: str,
        joblib_mod: Optional[Any],
        required_runtime_mods: tuple[tuple[str, Optional[Any]], ...],
        issues: list[str],
    ) -> Any:
        if joblib_mod is None:
            return None
        for mod_name, mod_obj in required_runtime_mods:
            if mod_obj is None:
                return None
        if not artifact_path.is_file():
            issues.append(f"{artifact_label} artifact is missing.")
            return None
        try:
            return joblib_mod.load(artifact_path)
        except Exception as exc:
            logger.warning("Failed to load %s (%s).", artifact_label, type(exc).__name__)
            issues.append(f"{artifact_label} failed to load or deserialize cleanly.")
            return None

    def _load_json_dict(self, artifact_path: Path) -> Optional[dict[str, Any]]:
        if not artifact_path.is_file():
            return None
        try:
            data = json.loads(artifact_path.read_text(encoding="utf-8"))
            return data if isinstance(data, dict) else None
        except Exception as exc:
            logger.warning("Failed to parse JSON metadata artifact (%s).", type(exc).__name__)
            return None

    def load_default_pipeline(self, models_dir: Path) -> DefaultPipelineState:
        """Load the US Mortgage Default CatBoost, EBM, and preprocessing artifacts independently."""
        state = DefaultPipelineState()
        issues = state.issues

        catboost_mod = self._try_import("catboost", issues)
        joblib_mod = self._try_import("joblib", issues)
        sklearn_mod = self._try_import("sklearn", issues)
        interpret_mod = self._try_import("interpret", issues)

        state.catboost_model = self._load_catboost(
            artifact_path=models_dir / "catboost_model.cbm",
            artifact_label="US Default CatBoost",
            catboost_mod=catboost_mod,
            issues=issues,
        )
        state.ebm_model = self._load_joblib_artifact(
            artifact_path=models_dir / "ebm_model.pkl",
            artifact_label="US Default EBM",
            joblib_mod=joblib_mod,
            required_runtime_mods=(("interpret", interpret_mod), ("sklearn", sklearn_mod)),
            issues=issues,
        )

        prep_dir = models_dir / "preprocessing"
        raw_num_imputer = self._load_joblib_artifact(
            artifact_path=prep_dir / "numerical_imputer.pkl",
            artifact_label="US Default numerical imputer",
            joblib_mod=joblib_mod,
            required_runtime_mods=(("sklearn", sklearn_mod),),
            issues=issues,
        )
        if raw_num_imputer is not None:
            try:
                state.us_numerical_medians = extract_us_numerical_medians(raw_num_imputer)
                state.numerical_imputer = raw_num_imputer
            except ValueError:
                logger.warning("US Default numerical imputer alignment failed.")
                issues.append("US Default numerical imputer failed schema alignment.")

        raw_cat_imputer = self._load_joblib_artifact(
            artifact_path=prep_dir / "categorical_imputer.pkl",
            artifact_label="US Default categorical imputer",
            joblib_mod=joblib_mod,
            required_runtime_mods=(("sklearn", sklearn_mod),),
            issues=issues,
        )
        if raw_cat_imputer is not None:
            try:
                validate_imputer_feature_alignment(
                    raw_cat_imputer,
                    US_DEFAULT_CATEGORICAL_FEATURES,
                    label="US Default categorical imputer",
                )
                state.categorical_imputer = raw_cat_imputer
            except ValueError:
                logger.warning("US Default categorical imputer alignment failed.")
                issues.append("US Default categorical imputer failed schema alignment.")

        if joblib_mod is not None:
            train_meta = self._load_joblib_artifact(
                artifact_path=models_dir / "training_metadata.pkl",
                artifact_label="US Default training metadata",
                joblib_mod=joblib_mod,
                required_runtime_mods=(),
                issues=issues,
            )
            if isinstance(train_meta, dict):
                state.training_metadata = train_meta

        state.loaded = True
        return state

    def load_loan_approval_pipeline(self, models_dir: Path) -> LoanApprovalPipelineState:
        """Load the isolated Indian Historical Loan Approval CatBoost, EBM, and imputer artifacts."""
        state = LoanApprovalPipelineState()
        issues = state.issues

        catboost_mod = self._try_import("catboost", issues)
        joblib_mod = self._try_import("joblib", issues)
        sklearn_mod = self._try_import("sklearn", issues)
        interpret_mod = self._try_import("interpret", issues)

        state.catboost_model = self._load_catboost(
            artifact_path=models_dir / "catboost_approval_model.cbm",
            artifact_label="Indian Loan Approval CatBoost",
            catboost_mod=catboost_mod,
            issues=issues,
        )
        state.ebm_model = self._load_joblib_artifact(
            artifact_path=models_dir / "ebm_approval_model.pkl",
            artifact_label="Indian Loan Approval EBM",
            joblib_mod=joblib_mod,
            required_runtime_mods=(("interpret", interpret_mod), ("sklearn", sklearn_mod)),
            issues=issues,
        )

        prep_dir = models_dir / "preprocessing"
        raw_num_imputer = self._load_joblib_artifact(
            artifact_path=prep_dir / "numerical_imputer.pkl",
            artifact_label="Indian Loan Approval numerical imputer",
            joblib_mod=joblib_mod,
            required_runtime_mods=(("sklearn", sklearn_mod),),
            issues=issues,
        )
        if raw_num_imputer is not None:
            try:
                validate_imputer_feature_alignment(
                    raw_num_imputer,
                    LOAN_APPROVAL_NUMERICAL_FEATURES,
                    label="Indian Loan Approval numerical imputer",
                )
                state.numerical_imputer = raw_num_imputer
            except ValueError:
                logger.warning("Indian Loan Approval numerical imputer alignment failed.")
                issues.append("Indian Loan Approval numerical imputer failed schema alignment.")

        raw_cat_imputer = self._load_joblib_artifact(
            artifact_path=prep_dir / "categorical_imputer.pkl",
            artifact_label="Indian Loan Approval categorical imputer",
            joblib_mod=joblib_mod,
            required_runtime_mods=(("sklearn", sklearn_mod),),
            issues=issues,
        )
        if raw_cat_imputer is not None:
            try:
                validate_imputer_feature_alignment(
                    raw_cat_imputer,
                    LOAN_APPROVAL_CATEGORICAL_FEATURES,
                    label="Indian Loan Approval categorical imputer",
                )
                state.categorical_imputer = raw_cat_imputer
            except ValueError:
                logger.warning("Indian Loan Approval categorical imputer alignment failed.")
                issues.append("Indian Loan Approval categorical imputer failed schema alignment.")

        state.model_api_metadata = self._load_json_dict(models_dir / "model_api_metadata.json")
        state.loaded = True
        return state

    def load_all(self, settings: Optional[Settings] = None) -> None:
        """Load both isolated ML pipelines without raising into FastAPI startup."""
        resolved_settings = settings or get_settings()
        try:
            self._default_state = self.load_default_pipeline(resolved_settings.ml_models_dir)
        except Exception as exc:
            logger.warning("Unexpected error loading US Default pipeline (%s).", type(exc).__name__)
            self._default_state = DefaultPipelineState(
                issues=["US Default pipeline failed initialization cleanly."],
                loaded=True,
            )

        try:
            self._loan_approval_state = self.load_loan_approval_pipeline(
                resolved_settings.ml_loan_approval_models_dir
            )
        except Exception as exc:
            logger.warning(
                "Unexpected error loading Indian Loan Approval pipeline (%s).",
                type(exc).__name__,
            )
            self._loan_approval_state = LoanApprovalPipelineState(
                issues=["Indian Loan Approval pipeline failed initialization cleanly."],
                loaded=True,
            )

        self._initialized = True
        logger.info(
            "ML initialization completed (default=%s, loan_approval=%s).",
            self._default_state.readiness_status(),
            self._loan_approval_state.readiness_status(),
        )

    def get_default_health(self) -> DefaultMlHealthResponse:
        """Return sanitized readiness telemetry for the US Mortgage Default pipeline."""
        from app.schemas.ml import US_DEFAULT_EXCLUDED_FEATURES, US_DEFAULT_FEATURES

        state = self._default_state
        flags = state.models_loaded_flags()
        return DefaultMlHealthResponse(
            status=state.readiness_status(),
            models_loaded=flags,
            feature_count=len(US_DEFAULT_FEATURES),
            features=list(US_DEFAULT_FEATURES),
            excluded_leakage_features=list(US_DEFAULT_EXCLUDED_FEATURES),
            numerical_imputer_aligned=bool(state.us_numerical_medians),
            preprocessing_notes=(
                "Aligns 10-feature training numerical_imputer.pkl medians by feature name to "
                "7 retained numerical features plus 21 categorical features (28 total)."
            ),
            issues=list(state.issues),
        )

    def get_loan_approval_health(self) -> LoanApprovalHealthResponse:
        """Return sanitized readiness and benchmark limitations for the Indian Loan Approval pipeline."""
        from app.schemas.ml import LOAN_APPROVAL_FEATURES

        state = self._loan_approval_state
        flags = state.models_loaded_flags()
        raw_meta = state.model_api_metadata or {}
        audit_summary = raw_meta.get("validation_audit_summary") or {}
        notice_payload = {
            "experimental_status": str(
                raw_meta.get("experimental_status")
                or DEFAULT_EXPERIMENTAL_NOTICE_DATA["experimental_status"]
            ),
            "intended_use": DEFAULT_EXPERIMENTAL_NOTICE_DATA["intended_use"],
            "dominant_rule_warning": str(
                audit_summary.get("dominant_rule_warning")
                or DEFAULT_EXPERIMENTAL_NOTICE_DATA["dominant_rule_warning"]
            ),
            "fairness_limitations": (
                raw_meta.get("fairness_limitations")
                if isinstance(raw_meta.get("fairness_limitations"), dict)
                else DEFAULT_EXPERIMENTAL_NOTICE_DATA["fairness_limitations"]
            ),
        }
        return LoanApprovalHealthResponse(
            status=state.readiness_status(),
            models_loaded=flags,
            feature_count=len(LOAN_APPROVAL_FEATURES),
            features=list(LOAN_APPROVAL_FEATURES),
            experimental_notice=ExperimentalNotice.model_validate(notice_payload),
            preprocessing_notes=(
                "Strips key/string whitespace, clips negative residential_assets_value to 0, "
                "and enforces exact 11-feature order (9 numerical, 2 categorical)."
            ),
            issues=list(state.issues),
        )


ml_loader = ModelLoader()
