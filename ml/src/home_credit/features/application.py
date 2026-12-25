"""Application-level sanitization and feature engineering (Sec 4.1)."""

from __future__ import annotations

from typing import Any

import numpy as np
import pandas as pd

from ..config import (
    APPLICATION_CATEGORICAL_COLS,
    APPLICATION_SENTINEL_DATE_COLS,
    HOUSING_DESCRIPTOR_COLS,
    ID_COL,
    SENTINEL_365243,
    TARGET_COL,
    TRAIN_SURVIVING_DOCUMENT_FLAGS,
)
from ..validation import validate_required_columns
from .common import safe_divide, sanitize_sentinel_dates

APPLICATION_REQUIRED_BASE_COLS = (
    ID_COL,
    *APPLICATION_CATEGORICAL_COLS,
    "AMT_INCOME_TOTAL",
    "AMT_CREDIT",
    "AMT_ANNUITY",
    "AMT_GOODS_PRICE",
    "REGION_POPULATION_RELATIVE",
    "REGION_RATING_CLIENT_W_CITY",
    "DAYS_BIRTH",
    "DAYS_EMPLOYED",
    "DAYS_REGISTRATION",
    "DAYS_ID_PUBLISH",
    "OWN_CAR_AGE",
    "CNT_CHILDREN",
    "CNT_FAM_MEMBERS",
    "FLAG_EMP_PHONE",
    "FLAG_WORK_PHONE",
    "FLAG_PHONE",
    "FLAG_EMAIL",
    "REG_REGION_NOT_LIVE_REGION",
    "REG_REGION_NOT_WORK_REGION",
    "LIVE_REGION_NOT_WORK_REGION",
    "REG_CITY_NOT_LIVE_CITY",
    "REG_CITY_NOT_WORK_CITY",
    "LIVE_CITY_NOT_WORK_CITY",
    "EXT_SOURCE_1",
    "EXT_SOURCE_2",
    "EXT_SOURCE_3",
    "OBS_30_CNT_SOCIAL_CIRCLE",
    "DEF_30_CNT_SOCIAL_CIRCLE",
    "OBS_60_CNT_SOCIAL_CIRCLE",
    "DEF_60_CNT_SOCIAL_CIRCLE",
    "DAYS_LAST_PHONE_CHANGE",
    "AMT_REQ_CREDIT_BUREAU_QRT",
    "AMT_REQ_CREDIT_BUREAU_MON",
    "AMT_REQ_CREDIT_BUREAU_YEAR",
    "TOTALAREA_MODE",
)


def build_application_features(
    app_df: pd.DataFrame,
    is_train: bool,
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Build sanitized customer-level application features, preserving SK_ID_CURR and optional TARGET."""
    required = list(APPLICATION_REQUIRED_BASE_COLS)
    if is_train:
        required.append(TARGET_COL)
    validate_required_columns(app_df, required, context="application")

    work = app_df.copy()

    # Deterministic indicator captured before column-scoped 365243 replacement
    days_emp_anom = (work["DAYS_EMPLOYED"] == SENTINEL_365243).astype(np.int8)
    work, sentinel_counts = sanitize_sentinel_dates(work, APPLICATION_SENTINEL_DATE_COLS)

    out = pd.DataFrame(index=work.index)
    out[ID_COL] = work[ID_COL].astype(np.int64)
    if is_train:
        out[TARGET_COL] = work[TARGET_COL].astype(np.int8)

    # Fairness audit metadata column (never placed in X unless explicitly configured)
    if "CODE_GENDER" in work.columns:
        gender = work["CODE_GENDER"].fillna("__MISSING__").astype(str)
        gender = gender.where(gender != "XNA", "__MISSING__")
        out["CODE_GENDER"] = gender

    # Raw retained categoricals and numerics (Core V1 + Extended V2)
    for col in APPLICATION_CATEGORICAL_COLS:
        out[col] = work[col].fillna("__MISSING__").astype(str)

    raw_numeric_keep = (
        "OWN_CAR_AGE",
        "AMT_INCOME_TOTAL",
        "AMT_CREDIT",
        "AMT_ANNUITY",
        "AMT_GOODS_PRICE",
        "REGION_POPULATION_RELATIVE",
        "REGION_RATING_CLIENT_W_CITY",
        "DAYS_BIRTH",
        "DAYS_EMPLOYED",
        "DAYS_REGISTRATION",
        "DAYS_ID_PUBLISH",
        "EXT_SOURCE_1",
        "EXT_SOURCE_2",
        "EXT_SOURCE_3",
        "AMT_REQ_CREDIT_BUREAU_YEAR",
        "AMT_REQ_CREDIT_BUREAU_QRT",
        "AMT_REQ_CREDIT_BUREAU_MON",
        "TOTALAREA_MODE",
        "DEF_30_CNT_SOCIAL_CIRCLE",
    )
    for col in raw_numeric_keep:
        out[col] = work[col].astype(np.float64)

    # Derived dates, tenure, and static missingness indicators
    out["APP_AGE_YEARS"] = -work["DAYS_BIRTH"].astype(np.float64) / 365.25
    out["APP_EMPLOYED_YEARS"] = -work["DAYS_EMPLOYED"].astype(np.float64) / 365.25
    out["APP_DAYS_EMPLOYED_ANOM"] = days_emp_anom
    out["APP_EMPLOYED_TO_AGE_RATIO"] = safe_divide(
        out["APP_EMPLOYED_YEARS"], out["APP_AGE_YEARS"], min_denominator=0.0
    )

    # Safe financial & household ratios
    out["APP_CREDIT_TO_INCOME"] = safe_divide(
        work["AMT_CREDIT"], work["AMT_INCOME_TOTAL"], min_denominator=0.0
    )
    # Canonical Sec 4.1 definition: AMT_ANNUITY / AMT_INCOME_TOTAL (scaling factor 1.0)
    out["APP_ANNUITY_TO_INCOME"] = safe_divide(
        work["AMT_ANNUITY"], work["AMT_INCOME_TOTAL"], min_denominator=0.0
    )
    out["APP_CREDIT_TO_ANNUITY"] = safe_divide(
        work["AMT_CREDIT"], work["AMT_ANNUITY"], min_denominator=0.0
    )
    out["APP_CREDIT_TO_GOODS"] = safe_divide(
        work["AMT_CREDIT"], work["AMT_GOODS_PRICE"], min_denominator=0.0
    )
    out["APP_DOWN_PAYMENT_IMPLIED"] = (
        work["AMT_GOODS_PRICE"].astype(np.float64) - work["AMT_CREDIT"].astype(np.float64)
    )
    out["APP_INCOME_PER_PERSON"] = safe_divide(
        work["AMT_INCOME_TOTAL"],
        work["CNT_FAM_MEMBERS"],
        min_denominator=1.0,
        inclusive_min=True,
    )
    out["APP_CHILDREN_RATIO"] = safe_divide(
        work["CNT_CHILDREN"],
        work["CNT_FAM_MEMBERS"],
        min_denominator=1.0,
        inclusive_min=True,
    )

    # External credit score aggregations (row-wise)
    ext_df = work[["EXT_SOURCE_1", "EXT_SOURCE_2", "EXT_SOURCE_3"]].astype(np.float64)
    out["APP_EXT_SOURCE_MEAN"] = ext_df.mean(axis=1)
    out["APP_EXT_SOURCE_MIN"] = ext_df.min(axis=1)
    out["APP_EXT_SOURCE_MAX"] = ext_df.max(axis=1)
    out["APP_EXT_SOURCE_STD"] = ext_df.std(axis=1, ddof=1)
    out["APP_EXT_SOURCE_COUNT"] = ext_df.notna().sum(axis=1).astype(np.int8)
    out["APP_EXT_SOURCE_2X3"] = ext_df["EXT_SOURCE_2"] * ext_df["EXT_SOURCE_3"]

    # Deterministic static missingness flags (pre-split, no dynamic add_indicator)
    out["APP_EXT_SOURCE_1_IS_MISSING"] = work["EXT_SOURCE_1"].isna().astype(np.int8)
    out["APP_OWN_CAR_AGE_IS_MISSING"] = work["OWN_CAR_AGE"].isna().astype(np.int8)
    out["APP_OCCUPATION_IS_MISSING"] = work["OCCUPATION_TYPE"].isna().astype(np.int8)

    # Contactability, geographic consistency, phone stability, social circle & inquiries
    contact_cols = ["FLAG_EMP_PHONE", "FLAG_WORK_PHONE", "FLAG_PHONE", "FLAG_EMAIL"]
    out["APP_CONTACT_FLAG_SUM"] = work[contact_cols].fillna(0).sum(axis=1).astype(np.int8)

    mismatch_cols = [
        "REG_REGION_NOT_LIVE_REGION",
        "REG_REGION_NOT_WORK_REGION",
        "LIVE_REGION_NOT_WORK_REGION",
        "REG_CITY_NOT_LIVE_CITY",
        "REG_CITY_NOT_WORK_CITY",
        "LIVE_CITY_NOT_WORK_CITY",
    ]
    out["APP_ADDR_MISMATCH_SCORE"] = work[mismatch_cols].fillna(0).sum(axis=1).astype(np.int8)
    out["APP_PHONE_CHANGE_YEARS"] = -work["DAYS_LAST_PHONE_CHANGE"].astype(np.float64) / 365.25

    out["APP_DEF_30_RATIO"] = safe_divide(
        work["DEF_30_CNT_SOCIAL_CIRCLE"],
        work["OBS_30_CNT_SOCIAL_CIRCLE"],
        min_denominator=0.0,
    )
    out["APP_DEF_60_RATIO"] = safe_divide(
        work["DEF_60_CNT_SOCIAL_CIRCLE"],
        work["OBS_60_CNT_SOCIAL_CIRCLE"],
        min_denominator=0.0,
    )
    out["APP_BUREAU_INQ_YEAR_RATIO"] = safe_divide(
        work["AMT_REQ_CREDIT_BUREAU_QRT"],
        work["AMT_REQ_CREDIT_BUREAU_YEAR"],
        min_denominator=0.0,
    )

    surviving_docs = [c for c in TRAIN_SURVIVING_DOCUMENT_FLAGS if c in work.columns]
    if surviving_docs:
        out["APP_DOC_SUBMITTED_COUNT"] = work[surviving_docs].fillna(0).sum(axis=1).astype(np.int8)
    else:
        out["APP_DOC_SUBMITTED_COUNT"] = np.int8(0)

    housing_present = [c for c in HOUSING_DESCRIPTOR_COLS if c in work.columns]
    if housing_present:
        out["APP_HOUSING_INFO_COUNT"] = work[housing_present].notna().sum(axis=1).astype(np.int8)
    else:
        out["APP_HOUSING_INFO_COUNT"] = np.int8(0)

    audit = {
        "rows": int(len(out)),
        "sentinel_365243_replaced": sentinel_counts,
        "code_gender_xna_mapped": int((app_df["CODE_GENDER"] == "XNA").sum())
        if "CODE_GENDER" in app_df.columns
        else 0,
    }
    return out, audit
