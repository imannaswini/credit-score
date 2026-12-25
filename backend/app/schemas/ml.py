"""Domain-separated ML feature specifications and health schemas for AVENOR."""

from __future__ import annotations

import math
from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

# Exact 28-feature contract from Notebook 04 (after excluding 3 post-underwriting leakage columns)
US_DEFAULT_FEATURES: tuple[str, ...] = (
    "loan_limit",
    "Gender",
    "approv_in_adv",
    "loan_type",
    "loan_purpose",
    "Credit_Worthiness",
    "open_credit",
    "business_or_commercial",
    "loan_amount",
    "term",
    "Neg_ammortization",
    "interest_only",
    "lump_sum_payment",
    "property_value",
    "construction_type",
    "occupancy_type",
    "Secured_by",
    "total_units",
    "income",
    "credit_type",
    "Credit_Score",
    "co-applicant_credit_type",
    "age",
    "submission_of_application",
    "LTV",
    "Region",
    "Security_Type",
    "dtir1",
)

US_DEFAULT_NUMERICAL_FEATURES: tuple[str, ...] = (
    "loan_amount",
    "term",
    "property_value",
    "income",
    "Credit_Score",
    "LTV",
    "dtir1",
)

US_DEFAULT_CATEGORICAL_FEATURES: tuple[str, ...] = (
    "loan_limit",
    "Gender",
    "approv_in_adv",
    "loan_type",
    "loan_purpose",
    "Credit_Worthiness",
    "open_credit",
    "business_or_commercial",
    "Neg_ammortization",
    "interest_only",
    "lump_sum_payment",
    "construction_type",
    "occupancy_type",
    "Secured_by",
    "total_units",
    "credit_type",
    "co-applicant_credit_type",
    "age",
    "submission_of_application",
    "Region",
    "Security_Type",
)

US_DEFAULT_EXCLUDED_FEATURES: tuple[str, ...] = (
    "rate_of_interest",
    "Interest_rate_spread",
    "Upfront_charges",
)

# Exact 11-feature contract from Notebook 08 (archit_loan.csv)
LOAN_APPROVAL_FEATURES: tuple[str, ...] = (
    "no_of_dependents",
    "education",
    "self_employed",
    "income_annum",
    "loan_amount",
    "loan_term",
    "cibil_score",
    "residential_assets_value",
    "commercial_assets_value",
    "luxury_assets_value",
    "bank_asset_value",
)

LOAN_APPROVAL_NUMERICAL_FEATURES: tuple[str, ...] = (
    "no_of_dependents",
    "income_annum",
    "loan_amount",
    "loan_term",
    "cibil_score",
    "residential_assets_value",
    "commercial_assets_value",
    "luxury_assets_value",
    "bank_asset_value",
)

LOAN_APPROVAL_CATEGORICAL_FEATURES: tuple[str, ...] = (
    "education",
    "self_employed",
)

DEFAULT_EXPERIMENTAL_NOTICE_DATA: dict[str, Any] = {
    "experimental_status": "experimental_synthetic_benchmark_only",
    "intended_use": (
        "Experimental historical loan-approval classification benchmark for explainability "
        "and workflow prototyping only. Not approved for autonomous or production lending decisions."
    ),
    "dominant_rule_warning": (
        "Near-deterministic CIBIL rule detected: cibil_score >= 550 has 99.48% historical "
        "approval rate vs 10.36% below 550. High ROC-AUC reflects synthetic rule recovery, "
        "not real-world credit-risk performance."
    ),
    "fairness_limitations": {
        "unavailable_protected_attributes": ["Gender", "Age"],
        "evaluated_available_attributes": [
            "education",
            "self_employed",
            "dependents_group",
        ],
        "comprehensive_demographic_fairness_claimed": False,
        "note": "Gender and Age are unavailable in archit_loan.csv; group metrics do not establish fairness.",
    },
}


class ExperimentalNotice(BaseModel):
    """Benchmark transparency notice required on Indian loan-approval endpoints."""

    model_config = ConfigDict(extra="forbid")

    experimental_status: str
    intended_use: str
    dominant_rule_warning: str
    fairness_limitations: dict[str, Any]


class DefaultMlHealthResponse(BaseModel):
    """Readiness status for the US Mortgage Default Prediction pipeline."""

    model_config = ConfigDict(extra="forbid")

    status: Literal["ready", "degraded", "unavailable"]
    pipeline: Literal["us_mortgage_default"] = "us_mortgage_default"
    task_type: Literal["mortgage_default_probability"] = "mortgage_default_probability"
    is_default_prediction: Literal[True] = True
    models_loaded: dict[str, bool]
    feature_count: int = Field(default=len(US_DEFAULT_FEATURES))
    features: list[str]
    excluded_leakage_features: list[str]
    numerical_imputer_aligned: bool
    preprocessing_notes: str
    issues: list[str] = Field(default_factory=list)


class LoanApprovalHealthResponse(BaseModel):
    """Readiness status for the experimental Indian Historical Loan Approval pipeline."""

    model_config = ConfigDict(extra="forbid")

    status: Literal["ready", "degraded", "unavailable"]
    pipeline: Literal["indian_loan_approval"] = "indian_loan_approval"
    task_type: Literal["historical_loan_approval_classification"] = (
        "historical_loan_approval_classification"
    )
    is_default_prediction: Literal[False] = False
    production_ready: Literal[False] = False
    models_loaded: dict[str, bool]
    feature_count: int = Field(default=len(LOAN_APPROVAL_FEATURES))
    features: list[str]
    experimental_notice: ExperimentalNotice
    preprocessing_notes: str
    issues: list[str] = Field(default_factory=list)


def _reject_bool_and_non_finite(value: Any) -> Any:
    """Reject boolean values and NaN/Inf before Pydantic numeric coercion."""
    if isinstance(value, bool):
        raise ValueError("Numeric feature must not be a boolean.")
    if isinstance(value, float) and (math.isnan(value) or math.isinf(value)):
        raise ValueError("Numeric feature must be finite.")
    return value


def _strip_categorical_str(value: Any) -> Any:
    """Strip surrounding whitespace from string categories without inventing defaults."""
    if isinstance(value, str):
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Categorical value cannot be blank.")
        return cleaned
    return value


class DefaultPredictionRequest(BaseModel):
    """Strict 28-feature input schema for the US Mortgage Default pipeline (Loan_Default.csv)."""

    model_config = ConfigDict(extra="forbid", populate_by_name=False)

    loan_limit: Literal["cf", "ncf", "__MISSING__"]
    Gender: Literal["Female", "Joint", "Male", "Sex Not Available"]
    approv_in_adv: Literal["nopre", "pre", "__MISSING__"]
    loan_type: Literal["type1", "type2", "type3"]
    loan_purpose: Literal["p1", "p2", "p3", "p4", "__MISSING__"]
    Credit_Worthiness: Literal["l1", "l2"]
    open_credit: Literal["nopc", "opc"]
    business_or_commercial: Literal["nob/c", "b/c"]
    loan_amount: float = Field(..., gt=0.0, allow_inf_nan=False)
    term: float = Field(..., gt=0.0, le=480.0, allow_inf_nan=False)
    Neg_ammortization: Literal["not_neg", "neg_amm", "__MISSING__"]
    interest_only: Literal["not_int", "int_only"]
    lump_sum_payment: Literal["not_lpsm", "lpsm"]
    property_value: float = Field(..., gt=0.0, allow_inf_nan=False)
    construction_type: Literal["sb", "mh"]
    occupancy_type: Literal["pr", "ir", "sr"]
    Secured_by: Literal["home", "land"]
    total_units: Literal["1U", "2U", "3U", "4U"]
    income: float = Field(..., ge=0.0, allow_inf_nan=False)
    credit_type: Literal["EXP", "CIB", "EQUI", "CRIF"]
    Credit_Score: float = Field(..., ge=300.0, le=900.0, allow_inf_nan=False)
    co_applicant_credit_type: Literal["EXP", "CIB"] = Field(
        ..., alias="co-applicant_credit_type"
    )
    age: Literal["<25", "25-34", "35-44", "45-54", "55-64", "65-74", ">74", "__MISSING__"]
    submission_of_application: Literal["to_inst", "not_inst", "__MISSING__"]
    LTV: float = Field(..., gt=0.0, allow_inf_nan=False)
    Region: Literal["south", "North", "central", "North-East"]
    Security_Type: Literal["direct", "Indriect"]
    dtir1: float = Field(..., ge=0.0, le=100.0, allow_inf_nan=False)

    @field_validator(
        "loan_amount",
        "term",
        "property_value",
        "income",
        "Credit_Score",
        "LTV",
        "dtir1",
        mode="before",
    )
    @classmethod
    def validate_numeric_values(cls, value: Any) -> Any:
        return _reject_bool_and_non_finite(value)

    @field_validator(
        "loan_limit",
        "Gender",
        "approv_in_adv",
        "loan_type",
        "loan_purpose",
        "Credit_Worthiness",
        "open_credit",
        "business_or_commercial",
        "Neg_ammortization",
        "interest_only",
        "lump_sum_payment",
        "construction_type",
        "occupancy_type",
        "Secured_by",
        "total_units",
        "credit_type",
        "co_applicant_credit_type",
        "age",
        "submission_of_application",
        "Region",
        "Security_Type",
        mode="before",
    )
    @classmethod
    def validate_categorical_strings(cls, value: Any) -> Any:
        return _strip_categorical_str(value)


class DefaultModelPrediction(BaseModel):
    """Independent US mortgage default prediction from a single model."""

    model_config = ConfigDict(extra="forbid")

    model_name: Literal["catboost_default", "ebm_default"]
    default_probability: float = Field(..., ge=0.0, le=1.0)
    predicted_class: Literal[0, 1]
    predicted_label: Literal["Non-Default", "Default"]


class DefaultPredictionResponse(BaseModel):
    """Response from POST /api/ml/default/predict with uncalibrated probability disclosure."""

    model_config = ConfigDict(extra="forbid")

    pipeline: Literal["us_mortgage_default"] = "us_mortgage_default"
    task_type: Literal["mortgage_default_probability"] = "mortgage_default_probability"
    is_default_prediction: Literal[True] = True
    target_name: Literal["Status"] = "Status"
    positive_class_meaning: str = "1 = Mortgage Default, 0 = Non-Default"
    classification_threshold: float = 0.5
    probability_semantics: str = (
        "Class-weighted predicted default probability (`predict_proba[:, 1]`), "
        "not a calibrated confidence score."
    )
    calibration_notice: str = (
        "Both models were trained with balanced class weights; raw scores are not probability-calibrated "
        "and threshold selection remains pending independent validation."
    )
    feature_count: int = len(US_DEFAULT_FEATURES)
    catboost: DefaultModelPrediction
    ebm: DefaultModelPrediction


class LoanApprovalPredictionRequest(BaseModel):
    """Strict 11-feature input schema for experimental Indian Historical Loan Approval (archit_loan.csv)."""

    model_config = ConfigDict(extra="forbid")

    no_of_dependents: int = Field(..., ge=0, le=20)
    education: Literal["Graduate", "Not Graduate"]
    self_employed: Literal["No", "Yes"]
    income_annum: float = Field(..., gt=0.0, allow_inf_nan=False)
    loan_amount: float = Field(..., gt=0.0, allow_inf_nan=False)
    loan_term: int = Field(..., ge=1, le=30)
    cibil_score: float = Field(..., ge=300.0, le=900.0, allow_inf_nan=False)
    residential_assets_value: float = Field(..., allow_inf_nan=False)
    commercial_assets_value: float = Field(..., ge=0.0, allow_inf_nan=False)
    luxury_assets_value: float = Field(..., ge=0.0, allow_inf_nan=False)
    bank_asset_value: float = Field(..., ge=0.0, allow_inf_nan=False)

    @field_validator("no_of_dependents", "loan_term", mode="before")
    @classmethod
    def validate_whole_integers(cls, value: Any) -> Any:
        checked = _reject_bool_and_non_finite(value)
        if isinstance(checked, float):
            if not checked.is_integer():
                raise ValueError("Feature must be an integer value.")
            return int(checked)
        return checked

    @field_validator(
        "income_annum",
        "loan_amount",
        "cibil_score",
        "residential_assets_value",
        "commercial_assets_value",
        "luxury_assets_value",
        "bank_asset_value",
        mode="before",
    )
    @classmethod
    def validate_numeric_values(cls, value: Any) -> Any:
        return _reject_bool_and_non_finite(value)

    @field_validator("education", "self_employed", mode="before")
    @classmethod
    def validate_categorical_strings(cls, value: Any) -> Any:
        return _strip_categorical_str(value)


class LoanApprovalModelPrediction(BaseModel):
    """Independent Indian historical approval classification from a single model."""

    model_config = ConfigDict(extra="forbid")

    model_name: Literal["catboost_approval", "ebm_approval"]
    approval_probability: float = Field(..., ge=0.0, le=1.0)
    predicted_class: Literal[0, 1]
    predicted_status: Literal["Rejected", "Approved"]


class LoanApprovalPredictionResponse(BaseModel):
    """Response from POST /api/loan-approval/predict (strictly separate from default risk)."""

    model_config = ConfigDict(extra="forbid")

    pipeline: Literal["indian_loan_approval"] = "indian_loan_approval"
    task_type: Literal["historical_loan_approval_classification"] = (
        "historical_loan_approval_classification"
    )
    is_default_prediction: Literal[False] = False
    production_ready: Literal[False] = False
    target_name: Literal["loan_approved"] = "loan_approved"
    positive_class_meaning: str = (
        "1 = Historical Approval, 0 = Historical Rejection (NOT default probability)"
    )
    classification_threshold: float = 0.5
    probability_semantics: str = (
        "Historical approval classification score (`predict_proba[:, 1]`), "
        "not default probability and not a calibrated confidence score."
    )
    residential_assets_clipped: bool
    feature_count: int = len(LOAN_APPROVAL_FEATURES)
    catboost_approval: LoanApprovalModelPrediction
    ebm_approval: LoanApprovalModelPrediction
    experimental_notice: ExperimentalNotice
