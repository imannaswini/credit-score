"""Offline and real-artifact API tests for Task 3.3 ML prediction endpoints."""

from __future__ import annotations

import math
from typing import Any
from unittest.mock import MagicMock

from fastapi.testclient import TestClient
import pandas as pd
import pytest

from app.api.ml_health import get_ml_loader
import app.main as main_module
from app.main import app
from app.schemas.ml import (
    LOAN_APPROVAL_CATEGORICAL_FEATURES,
    US_DEFAULT_CATEGORICAL_FEATURES,
    US_DEFAULT_EXCLUDED_FEATURES,
)
from app.services.ml_loader import ModelLoader


def _sample_us_default_payload() -> dict[str, Any]:
    row = (
        pd.read_csv("D:/credit-score/ml/datasets/processed/X_test.csv")
        .drop(columns=list(US_DEFAULT_EXCLUDED_FEATURES))
        .iloc[0]
        .to_dict()
    )
    for col in US_DEFAULT_CATEGORICAL_FEATURES:
        row[col] = str(row[col])
    return row


def _sample_loan_approval_payload() -> dict[str, Any]:
    row = pd.read_csv("D:/credit-score/ml/datasets/processed/loan_approval/X_test.csv").iloc[0].to_dict()
    row["no_of_dependents"] = int(row["no_of_dependents"])
    row["loan_term"] = int(row["loan_term"])
    for col in LOAN_APPROVAL_CATEGORICAL_FEATURES:
        row[col] = str(row[col])
    return row


def _patch_mongo_offline(monkeypatch: pytest.MonkeyPatch) -> None:
    async def fake_connect(settings: Any = None) -> bool:
        return True

    async def fake_close() -> None:
        return None

    monkeypatch.setattr(main_module, "connect_to_mongo", fake_connect)
    monkeypatch.setattr(main_module, "close_mongo_connection", fake_close)


def test_valid_default_and_loan_approval_predictions_and_order_invariance(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Both pipelines predict independently on real artifacts and preserve identical outputs regardless of JSON key order."""
    _patch_mongo_offline(monkeypatch)
    us_payload = _sample_us_default_payload()
    la_payload = _sample_loan_approval_payload()

    with TestClient(app) as client:
        # Verify US Mortgage Default prediction
        default_resp = client.post("/api/ml/default/predict", json=us_payload)
        assert default_resp.status_code == 200
        d_json = default_resp.json()
        assert d_json["pipeline"] == "us_mortgage_default"
        assert d_json["is_default_prediction"] is True
        assert d_json["feature_count"] == 28
        assert "confidence" not in d_json["probability_semantics"].lower() or "not a calibrated confidence score" in d_json["probability_semantics"].lower()
        assert "not probability-calibrated" in d_json["calibration_notice"].lower()

        cb_prob = d_json["catboost"]["default_probability"]
        ebm_prob = d_json["ebm"]["default_probability"]
        assert math.isfinite(cb_prob) and 0.0 <= cb_prob <= 1.0
        assert math.isfinite(ebm_prob) and 0.0 <= ebm_prob <= 1.0
        assert d_json["catboost"]["predicted_label"] in {"Default", "Non-Default"}
        assert d_json["ebm"]["predicted_label"] in {"Default", "Non-Default"}
        assert "approval_probability" not in d_json["catboost"]

        # Reversed JSON key order must produce exact identical probabilities
        reversed_us = dict(reversed(list(us_payload.items())))
        reversed_default_resp = client.post("/api/ml/default/predict", json=reversed_us)
        assert reversed_default_resp.status_code == 200
        assert reversed_default_resp.json()["catboost"]["default_probability"] == cb_prob
        assert reversed_default_resp.json()["ebm"]["default_probability"] == ebm_prob

        # Verify Indian Historical Loan Approval prediction
        la_resp = client.post("/api/loan-approval/predict", json=la_payload)
        assert la_resp.status_code == 200
        a_json = la_resp.json()
        assert a_json["pipeline"] == "indian_loan_approval"
        assert a_json["is_default_prediction"] is False
        assert a_json["production_ready"] is False
        assert a_json["feature_count"] == 11
        assert a_json["experimental_notice"]["experimental_status"] == "experimental_synthetic_benchmark_only"

        la_cb_prob = a_json["catboost_approval"]["approval_probability"]
        la_ebm_prob = a_json["ebm_approval"]["approval_probability"]
        assert math.isfinite(la_cb_prob) and 0.0 <= la_cb_prob <= 1.0
        assert math.isfinite(la_ebm_prob) and 0.0 <= la_ebm_prob <= 1.0
        assert a_json["catboost_approval"]["predicted_status"] in {"Approved", "Rejected"}
        assert "default_probability" not in a_json["catboost_approval"]

        # Reversed JSON key order for Loan Approval matches identically
        reversed_la = dict(reversed(list(la_payload.items())))
        reversed_la_resp = client.post("/api/loan-approval/predict", json=reversed_la)
        assert reversed_la_resp.status_code == 200
        assert reversed_la_resp.json()["catboost_approval"]["approval_probability"] == la_cb_prob
        assert reversed_la_resp.json()["ebm_approval"]["approval_probability"] == la_ebm_prob


def test_loan_approval_negative_residential_assets_clipping_and_whitespace(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Negative residential_assets_value is clipped to 0 matching Notebook 08, and categorical whitespace trims."""
    _patch_mongo_offline(monkeypatch)
    zero_payload = _sample_loan_approval_payload()
    zero_payload["residential_assets_value"] = 0

    neg_payload = dict(zero_payload)
    neg_payload["residential_assets_value"] = -100000
    neg_payload["education"] = f"  {neg_payload['education']}  "
    neg_payload["self_employed"] = f" {neg_payload['self_employed']} "

    with TestClient(app) as client:
        zero_resp = client.post("/api/loan-approval/predict", json=zero_payload)
        neg_resp = client.post("/api/loan-approval/predict", json=neg_payload)

        assert zero_resp.status_code == 200
        assert neg_resp.status_code == 200
        assert zero_resp.json()["residential_assets_clipped"] is False
        assert neg_resp.json()["residential_assets_clipped"] is True
        assert (
            neg_resp.json()["catboost_approval"]["approval_probability"]
            == zero_resp.json()["catboost_approval"]["approval_probability"]
        )
        assert (
            neg_resp.json()["ebm_approval"]["approval_probability"]
            == zero_resp.json()["ebm_approval"]["approval_probability"]
        )


def test_missing_extra_and_invalid_features_rejected_for_both_pipelines(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Missing features, leaked/extra columns, bad types/booleans, and invalid ranges return HTTP 422."""
    _patch_mongo_offline(monkeypatch)
    us_base = _sample_us_default_payload()
    la_base = _sample_loan_approval_payload()

    with TestClient(app) as client:
        # US Default: missing feature
        us_missing = dict(us_base)
        del us_missing["dtir1"]
        assert client.post("/api/ml/default/predict", json=us_missing).status_code == 422

        # US Default: extra leakage feature
        us_extra = dict(us_base)
        us_extra["rate_of_interest"] = 3.75
        assert client.post("/api/ml/default/predict", json=us_extra).status_code == 422

        # US Default: wrong hyphenless alias key must be rejected
        us_bad_alias = dict(us_base)
        us_bad_alias["co_applicant_credit_type"] = us_bad_alias.pop("co-applicant_credit_type")
        assert client.post("/api/ml/default/predict", json=us_bad_alias).status_code == 422

        # US Default: boolean coerced as numeric & invalid category rejected
        us_bool = dict(us_base)
        us_bool["loan_amount"] = True
        assert client.post("/api/ml/default/predict", json=us_bool).status_code == 422

        us_bad_cat = dict(us_base)
        us_bad_cat["credit_type"] = "INVALID_BUREAU"
        assert client.post("/api/ml/default/predict", json=us_bad_cat).status_code == 422

        # Indian Approval: missing & extra features
        la_missing = dict(la_base)
        del la_missing["cibil_score"]
        assert client.post("/api/loan-approval/predict", json=la_missing).status_code == 422

        la_extra = dict(la_base)
        la_extra["loan_id"] = 42
        assert client.post("/api/loan-approval/predict", json=la_extra).status_code == 422

        # Indian Approval: out-of-range CIBIL, fractional dependents, boolean, invalid education
        la_bad_cibil = dict(la_base)
        la_bad_cibil["cibil_score"] = 950
        assert client.post("/api/loan-approval/predict", json=la_bad_cibil).status_code == 422

        la_frac_dep = dict(la_base)
        la_frac_dep["no_of_dependents"] = 2.5
        assert client.post("/api/loan-approval/predict", json=la_frac_dep).status_code == 422

        la_bool = dict(la_base)
        la_bool["loan_amount"] = True
        assert client.post("/api/loan-approval/predict", json=la_bool).status_code == 422

        la_bad_cat = dict(la_base)
        la_bad_cat["education"] = "Doctorate"
        assert client.post("/api/loan-approval/predict", json=la_bad_cat).status_code == 422


def test_prediction_handles_unavailable_models_and_invalid_probabilities(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Unavailable models return HTTP 503; out-of-bounds or failing inference returns sanitized HTTP 500."""
    _patch_mongo_offline(monkeypatch)
    us_payload = _sample_us_default_payload()
    la_payload = _sample_loan_approval_payload()

    unavailable_loader = ModelLoader(
        module_importer=lambda name: (_ for _ in ()).throw(ImportError(name))
    )
    app.dependency_overrides[get_ml_loader] = lambda: unavailable_loader
    try:
        with TestClient(app) as client:
            assert client.post("/api/ml/default/predict", json=us_payload).status_code == 503
            assert client.post("/api/loan-approval/predict", json=la_payload).status_code == 503
            # Existing health routes continue working cleanly
            assert client.get("/api/ml/default/health").json()["status"] == "unavailable"
            assert client.get("/api/loan-approval/health").json()["status"] == "unavailable"
    finally:
        app.dependency_overrides.clear()

    # Simulate valid readiness but corrupted out-of-bounds model probability (1.25) -> HTTP 500
    bad_loader = ModelLoader()
    bad_cb = MagicMock()
    bad_cb.predict_proba.return_value = [[-0.25, 1.25]]
    good_ebm = MagicMock()
    good_ebm.predict_proba.return_value = [[0.4, 0.6]]

    bad_loader._loan_approval_state.catboost_model = bad_cb
    bad_loader._loan_approval_state.ebm_model = good_ebm
    bad_loader._loan_approval_state.numerical_imputer = MagicMock(
        feature_names_in_=[
            "no_of_dependents",
            "income_annum",
            "loan_amount",
            "loan_term",
            "cibil_score",
            "residential_assets_value",
            "commercial_assets_value",
            "luxury_assets_value",
            "bank_asset_value",
        ],
        statistics_=[2.0, 5000000.0, 10000000.0, 10.0, 600.0, 1000000.0, 1000000.0, 1000000.0, 1000000.0],
    )
    bad_loader._loan_approval_state.categorical_imputer = MagicMock(
        feature_names_in_=["education", "self_employed"],
        statistics_=["__MISSING__", "__MISSING__"],
        fill_value="__MISSING__",
    )

    app.dependency_overrides[get_ml_loader] = lambda: bad_loader
    try:
        with TestClient(app) as client:
            err_resp = client.post("/api/loan-approval/predict", json=la_payload)
            assert err_resp.status_code == 500
            assert "out-of-bounds" in err_resp.json()["detail"]
    finally:
        app.dependency_overrides.clear()
