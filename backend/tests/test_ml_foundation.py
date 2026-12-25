"""Offline unit and API tests for Task 3.1: ModelLoader, PreprocessingService, and ML health checks."""

from __future__ import annotations

import json
from pathlib import Path
from types import SimpleNamespace
from typing import Any
from unittest.mock import MagicMock

from fastapi.testclient import TestClient
import pytest

from app.api.auth import get_employee_repository
from app.api.ml_health import get_ml_loader
from app.core.config import Settings
from app.core.database import DatabaseManager
import app.main as main_module
from app.main import app
from app.models.employee import EMPLOYEES_COLLECTION
from app.repositories.employee_repository import EmployeeRepository
from app.schemas.ml import (
    LOAN_APPROVAL_CATEGORICAL_FEATURES,
    LOAN_APPROVAL_FEATURES,
    LOAN_APPROVAL_NUMERICAL_FEATURES,
    US_DEFAULT_CATEGORICAL_FEATURES,
    US_DEFAULT_FEATURES,
    US_DEFAULT_NUMERICAL_FEATURES,
)
from app.services.ml_loader import ModelLoader, extract_us_numerical_medians
from app.services.ml_preprocessing import (
    PreprocessingConfigurationError,
    PreprocessingService,
    PreprocessingValidationError,
)


def _sample_us_default_record() -> dict[str, Any]:
    return {
        "loan_limit": "cf",
        "Gender": "Female",
        "approv_in_adv": "nopre",
        "loan_type": "type1",
        "loan_purpose": "p4",
        "Credit_Worthiness": "l1",
        "open_credit": "nopc",
        "business_or_commercial": "nob/c",
        "loan_amount": 325000.0,
        "term": 360.0,
        "Neg_ammortization": "not_neg",
        "interest_only": "not_int",
        "lump_sum_payment": "not_lpsm",
        "property_value": 420000.0,
        "construction_type": "sb",
        "occupancy_type": "pr",
        "Secured_by": "home",
        "total_units": "1U",
        "income": 8400.0,
        "credit_type": "EXP",
        "Credit_Score": 745.0,
        "co-applicant_credit_type": "CIB",
        "age": "35-44",
        "submission_of_application": "to_inst",
        "LTV": 77.38,
        "Region": "south",
        "Security_Type": "direct",
        "dtir1": 36.0,
    }


def _sample_loan_approval_record() -> dict[str, Any]:
    return {
        "no_of_dependents": 2,
        "education": "Graduate",
        "self_employed": "No",
        "income_annum": 6500000,
        "loan_amount": 18000000,
        "loan_term": 12,
        "cibil_score": 760,
        "residential_assets_value": 4500000,
        "commercial_assets_value": 1200000,
        "luxury_assets_value": 9500000,
        "bank_asset_value": 3100000,
    }


def _make_fake_us_10col_imputer() -> Any:
    """Mock matching real SimpleImputer fitted on 10 US columns (Notebook 03) before 3 leakage drops."""
    features_10 = [
        "loan_amount",
        "rate_of_interest",
        "Interest_rate_spread",
        "Upfront_charges",
        "term",
        "property_value",
        "income",
        "Credit_Score",
        "LTV",
        "dtir1",
    ]
    stats_10 = [296500.0, 3.99, 0.39, 2596.45, 360.0, 418000.0, 5760.0, 700.0, 75.1, 39.0]

    def fail_on_wrong_width(*args: Any, **kwargs: Any) -> None:
        raise AssertionError("SimpleImputer.transform() must not be called with mismatched 7-col input.")

    return SimpleNamespace(
        feature_names_in_=features_10,
        statistics_=stats_10,
        n_features_in_=10,
        strategy="median",
        transform=fail_on_wrong_width,
    )


def _make_fake_cat_imputer(cols: tuple[str, ...]) -> Any:
    return SimpleNamespace(
        feature_names_in_=list(cols),
        statistics_=["__MISSING__"] * len(cols),
        n_features_in_=len(cols),
        fill_value="__MISSING__",
    )


def _make_fake_la_num_imputer() -> Any:
    stats = [2.0, 5100000.0, 14500000.0, 10.0, 600.0, 5600000.0, 3700000.0, 14600000.0, 4900000.0]
    return SimpleNamespace(
        feature_names_in_=list(LOAN_APPROVAL_NUMERICAL_FEATURES),
        statistics_=stats,
        n_features_in_=len(LOAN_APPROVAL_NUMERICAL_FEATURES),
        strategy="median",
    )


def _touch_dummy_artifacts(base_dir: Path) -> tuple[Path, Path]:
    us_dir = base_dir / "models"
    us_prep = us_dir / "preprocessing"
    la_dir = us_dir / "loan_approval"
    la_prep = la_dir / "preprocessing"
    us_prep.mkdir(parents=True)
    la_prep.mkdir(parents=True)

    for rel in [
        us_dir / "catboost_model.cbm",
        us_dir / "ebm_model.pkl",
        us_dir / "training_metadata.pkl",
        us_prep / "numerical_imputer.pkl",
        us_prep / "categorical_imputer.pkl",
        la_dir / "catboost_approval_model.cbm",
        la_dir / "ebm_approval_model.pkl",
        la_prep / "numerical_imputer.pkl",
        la_prep / "categorical_imputer.pkl",
    ]:
        rel.write_bytes(b"stub-artifact")

    (la_dir / "model_api_metadata.json").write_text(
        json.dumps(
            {
                "experimental_status": "experimental_synthetic_benchmark_only",
                "validation_audit_summary": {
                    "dominant_rule_warning": "CIBIL >= 550 synthetic rule dominates approval predictions."
                },
                "fairness_limitations": {
                    "unavailable_protected_attributes": ["Gender", "Age"],
                    "comprehensive_demographic_fairness_claimed": False,
                },
            }
        ),
        encoding="utf-8",
    )
    return us_dir, la_dir


def test_model_loader_success_and_pipeline_isolation(tmp_path: Path) -> None:
    """ModelLoader loads US Default and Indian Loan Approval pipelines separately and reports readiness."""
    us_dir, la_dir = _touch_dummy_artifacts(tmp_path)

    class StubCatBoost:
        def __init__(self) -> None:
            self.loaded_from: str | None = None

        def load_model(self, path_str: str) -> None:
            self.loaded_from = path_str

    def fake_joblib_load(path_obj: Path) -> Any:
        norm = path_obj.as_posix()
        if norm.endswith("/loan_approval/preprocessing/numerical_imputer.pkl"):
            return _make_fake_la_num_imputer()
        if norm.endswith("/loan_approval/preprocessing/categorical_imputer.pkl"):
            return _make_fake_cat_imputer(LOAN_APPROVAL_CATEGORICAL_FEATURES)
        if norm.endswith("/preprocessing/numerical_imputer.pkl"):
            return _make_fake_us_10col_imputer()
        if norm.endswith("/preprocessing/categorical_imputer.pkl"):
            return _make_fake_cat_imputer(US_DEFAULT_CATEGORICAL_FEATURES)
        if norm.endswith("training_metadata.pkl"):
            return {"target": "Status"}
        if norm.endswith("ebm_model.pkl") or norm.endswith("ebm_approval_model.pkl"):
            return MagicMock(name=f"EBM({path_obj.name})")
        raise AssertionError(f"Unexpected artifact path: {norm}")

    fake_modules = {
        "catboost": SimpleNamespace(CatBoostClassifier=StubCatBoost),
        "joblib": SimpleNamespace(load=fake_joblib_load),
        "sklearn": SimpleNamespace(),
        "interpret": SimpleNamespace(),
    }

    loader = ModelLoader(module_importer=lambda name: fake_modules[name])
    settings = Settings(
        _env_file=None,
        ML_MODELS_DIR=us_dir,
        ML_LOAN_APPROVAL_MODELS_DIR=la_dir,
    )
    loader.load_all(settings=settings)

    default_health = loader.get_default_health()
    assert default_health.status == "ready"
    assert default_health.is_default_prediction is True
    assert default_health.feature_count == 28
    assert default_health.features == list(US_DEFAULT_FEATURES)
    assert default_health.numerical_imputer_aligned is True
    assert all(default_health.models_loaded.values())
    assert loader.default_pipeline.us_numerical_medians["income"] == 5760.0
    assert "rate_of_interest" not in loader.default_pipeline.us_numerical_medians

    approval_health = loader.get_loan_approval_health()
    assert approval_health.status == "ready"
    assert approval_health.is_default_prediction is False
    assert approval_health.production_ready is False
    assert approval_health.feature_count == 11
    assert approval_health.features == list(LOAN_APPROVAL_FEATURES)
    assert approval_health.experimental_notice.experimental_status == "experimental_synthetic_benchmark_only"
    assert all(approval_health.models_loaded.values())


def test_model_loader_degraded_and_missing_artifacts_hide_paths(tmp_path: Path) -> None:
    """Missing dependencies or corrupted/missing artifacts produce degraded/unavailable status with no path leaks."""
    us_dir, la_dir = _touch_dummy_artifacts(tmp_path)
    # Remove EBM artifact from US Default and corrupt CatBoost approval
    (us_dir / "ebm_model.pkl").unlink()
    (la_dir / "catboost_approval_model.cbm").write_bytes(b"corrupt")

    class PartiallyFailingCatBoost:
        def load_model(self, path_str: str) -> None:
            if "catboost_approval_model" in path_str:
                raise RuntimeError(f"Secret internal path error: {path_str}")

    def partial_joblib_load(path_obj: Path) -> Any:
        if "loan_approval" in path_obj.as_posix():
            if path_obj.name == "numerical_imputer.pkl":
                return _make_fake_la_num_imputer()
            if path_obj.name == "categorical_imputer.pkl":
                return _make_fake_cat_imputer(LOAN_APPROVAL_CATEGORICAL_FEATURES)
            return MagicMock(name="ebm_approval")
        if path_obj.name == "numerical_imputer.pkl":
            return _make_fake_us_10col_imputer()
        if path_obj.name == "categorical_imputer.pkl":
            return _make_fake_cat_imputer(US_DEFAULT_CATEGORICAL_FEATURES)
        return {}

    fake_modules = {
        "catboost": SimpleNamespace(CatBoostClassifier=PartiallyFailingCatBoost),
        "joblib": SimpleNamespace(load=partial_joblib_load),
        "sklearn": SimpleNamespace(),
        "interpret": SimpleNamespace(),
    }

    loader = ModelLoader(module_importer=lambda name: fake_modules[name])
    loader.load_all(
        settings=Settings(
            _env_file=None,
            ML_MODELS_DIR=us_dir,
            ML_LOAN_APPROVAL_MODELS_DIR=la_dir,
        )
    )

    default_health = loader.get_default_health()
    approval_health = loader.get_loan_approval_health()
    assert default_health.status == "degraded"
    assert default_health.models_loaded["catboost"] is True
    assert default_health.models_loaded["ebm"] is False
    assert approval_health.status == "degraded"
    assert approval_health.models_loaded["catboost_approval"] is False
    assert approval_health.models_loaded["ebm_approval"] is True

    # Verify zero filesystem paths or raw exception strings appear in health payloads
    serialized = default_health.model_dump_json() + approval_health.model_dump_json()
    assert str(tmp_path) not in serialized
    assert "Secret internal path error" not in serialized


def test_model_loader_missing_dependencies_returns_unavailable(tmp_path: Path) -> None:
    """Missing ML packages (like clean FastAPI .venv) degrade to 'unavailable' without raising."""
    us_dir, la_dir = _touch_dummy_artifacts(tmp_path)

    def missing_importer(name: str) -> Any:
        raise ImportError(f"No module named '{name}'")

    loader = ModelLoader(module_importer=missing_importer)
    loader.load_all(
        settings=Settings(
            _env_file=None,
            ML_MODELS_DIR=us_dir,
            ML_LOAN_APPROVAL_MODELS_DIR=la_dir,
        )
    )

    assert loader.is_initialized is True
    default_health = loader.get_default_health()
    approval_health = loader.get_loan_approval_health()
    assert default_health.status == "unavailable"
    assert approval_health.status == "unavailable"
    assert any("catboost" in msg for msg in default_health.issues)


def test_us_imputer_mismatch_handling_and_preprocessing_validation(tmp_path: Path) -> None:
    """US preprocessing aligns 10-col imputer medians to 7 features and enforces exact 28-col ordering."""
    us_10_imputer = _make_fake_us_10col_imputer()
    medians = extract_us_numerical_medians(us_10_imputer)
    assert tuple(medians.keys()) == US_DEFAULT_NUMERICAL_FEATURES
    assert medians["Credit_Score"] == 700.0
    assert "Upfront_charges" not in medians

    # Unnamed 10-feature imputer must be rejected rather than silently indexing wrong columns
    unnamed_bad_imputer = SimpleNamespace(statistics_=[1.0] * 10, n_features_in_=10)
    with pytest.raises(ValueError):
        extract_us_numerical_medians(unnamed_bad_imputer)

    loader = ModelLoader()
    loader._default_state.numerical_imputer = us_10_imputer
    loader._default_state.us_numerical_medians = medians
    loader._default_state.categorical_imputer = _make_fake_cat_imputer(US_DEFAULT_CATEGORICAL_FEATURES)
    service = PreprocessingService(loader)

    # Reverse input key order and inject missing numeric + blank categorical values
    scrambled_items = list(_sample_us_default_record().items())
    scrambled_items.reverse()
    scrambled = dict(scrambled_items)
    scrambled["income"] = None
    scrambled["loan_limit"] = "   "

    batch = service.preprocess_default_features(scrambled)
    assert batch.pipeline == "us_mortgage_default"
    assert tuple(batch.records[0].keys()) == US_DEFAULT_FEATURES
    assert batch.records[0]["income"] == 5760.0
    assert batch.records[0]["loan_limit"] == "__MISSING__"
    assert batch.audit["us_numerical_imputer_aligned"] is True

    # Missing feature rejected
    missing_rec = _sample_us_default_record()
    del missing_rec["dtir1"]
    with pytest.raises(PreprocessingValidationError):
        service.preprocess_default_features(missing_rec)

    # Leakage / extra feature rejected
    extra_rec = _sample_us_default_record()
    extra_rec["rate_of_interest"] = 3.5
    with pytest.raises(PreprocessingValidationError):
        service.preprocess_default_features(extra_rec)

    # Missing numeric value when medians are unavailable raises configuration error
    empty_service = PreprocessingService(ModelLoader())
    incomplete_rec = _sample_us_default_record()
    incomplete_rec["income"] = None
    with pytest.raises(PreprocessingConfigurationError):
        empty_service.preprocess_default_features(incomplete_rec)


def test_indian_loan_approval_preprocessing_whitespace_clipping_and_validation() -> None:
    """Indian approval preprocessing strips whitespace, clips negative residential assets to 0, and preserves order."""
    loader = ModelLoader()
    loader._loan_approval_state.numerical_imputer = _make_fake_la_num_imputer()
    loader._loan_approval_state.categorical_imputer = _make_fake_cat_imputer(
        LOAN_APPROVAL_CATEGORICAL_FEATURES
    )
    service = PreprocessingService(loader)

    # Simulate raw CSV style whitespace keys/values + -100000 residential asset value
    raw = {f" {k} ": v for k, v in reversed(list(_sample_loan_approval_record().items()))}
    raw[" education "] = "  Graduate  "
    raw[" self_employed "] = "   "
    raw[" residential_assets_value "] = -100000
    raw[" cibil_score "] = None

    batch = service.preprocess_loan_approval_features(raw)
    assert batch.pipeline == "indian_loan_approval"
    assert tuple(batch.records[0].keys()) == LOAN_APPROVAL_FEATURES
    assert batch.records[0]["education"] == "Graduate"
    assert batch.records[0]["self_employed"] == "__MISSING__"
    assert batch.records[0]["residential_assets_value"] == 0.0
    assert batch.records[0]["cibil_score"] == 600.0
    assert batch.audit["clipped_residential_assets_count"] == 1

    # Reject extra identifier or target columns
    for forbidden in ("loan_id", "loan_status"):
        bad = _sample_loan_approval_record()
        bad[forbidden] = 1
        with pytest.raises(PreprocessingValidationError):
            service.preprocess_loan_approval_features(bad)

    # Reject boolean coerced into numerical field
    bool_bad = _sample_loan_approval_record()
    bool_bad["cibil_score"] = True
    with pytest.raises(PreprocessingValidationError):
        service.preprocess_loan_approval_features(bool_bad)


def test_ml_degraded_startup_preserves_auth_and_health_endpoints(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Even when ML dependencies/artifacts fail to load, FastAPI starts and auth/health work normally."""
    fake_db = {
        EMPLOYEES_COLLECTION: MagicMock()
    }
    mock_db_manager = MagicMock(spec=DatabaseManager)
    mock_db_manager.is_initialized = True
    mock_db_manager.get_database.return_value = fake_db
    repo = EmployeeRepository(database_manager=mock_db_manager)

    degraded_loader = ModelLoader(module_importer=lambda name: (_ for _ in ()).throw(ImportError(name)))

    async def fake_connect(settings: Any = None) -> bool:
        return True

    async def fake_close() -> None:
        return None

    monkeypatch.setattr(main_module, "connect_to_mongo", fake_connect)
    monkeypatch.setattr(main_module, "close_mongo_connection", fake_close)
    monkeypatch.setattr(main_module, "ml_loader", degraded_loader)
    app.dependency_overrides[get_ml_loader] = lambda: degraded_loader
    app.dependency_overrides[get_employee_repository] = lambda: repo

    try:
        with TestClient(app) as client:
            root_resp = client.get("/")
            assert root_resp.status_code == 200
            assert client.get("/api/health").status_code == 200

            default_resp = client.get("/api/ml/default/health")
            assert default_resp.status_code == 200
            default_json = default_resp.json()
            assert default_json["status"] == "unavailable"
            assert default_json["pipeline"] == "us_mortgage_default"
            assert default_json["is_default_prediction"] is True
            assert default_json["feature_count"] == 28

            approval_resp = client.get("/api/loan-approval/health")
            assert approval_resp.status_code == 200
            approval_json = approval_resp.json()
            assert approval_json["status"] == "unavailable"
            assert approval_json["pipeline"] == "indian_loan_approval"
            assert approval_json["is_default_prediction"] is False
            assert approval_json["production_ready"] is False
            assert approval_json["feature_count"] == 11
            assert approval_json["experimental_notice"]["experimental_status"] == "experimental_synthetic_benchmark_only"

            # Verify existing auth validation route still operates normally during ML degraded mode
            bad_reg = client.post("/api/auth/register", json={"bank_id": "meridian"})
            assert bad_reg.status_code == 422
    finally:
        app.dependency_overrides.clear()
