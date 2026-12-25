"""Chunked previous_application feature aggregation (Sec 4.4)."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from ..config import (
    DEFAULT_CHUNK_SIZE,
    ID_COL,
    PREVIOUS_APPLICATION_SENTINEL_DATE_COLS,
    SENTINEL_365243,
)
from ..validation import validate_no_future_dates, validate_required_columns
from .common import merge_chunk_stats, safe_divide, sanitize_sentinel_dates

PREV_USE_COLS = (
    "SK_ID_PREV",
    "SK_ID_CURR",
    "NAME_CONTRACT_TYPE",
    "AMT_ANNUITY",
    "AMT_APPLICATION",
    "AMT_CREDIT",
    "RATE_DOWN_PAYMENT",
    "NAME_CONTRACT_STATUS",
    "DAYS_DECISION",
    "CNT_PAYMENT",
    "NAME_YIELD_GROUP",
    "DAYS_FIRST_DRAWING",
    "DAYS_FIRST_DUE",
    "DAYS_LAST_DUE_1ST_VERSION",
    "DAYS_LAST_DUE",
    "DAYS_TERMINATION",
)


def build_previous_application_features(
    prev_source: Path | pd.DataFrame,
    chunksize: int = DEFAULT_CHUNK_SIZE,
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Stream previous_application.csv by chunks into exact SK_ID_CURR features."""
    if isinstance(prev_source, pd.DataFrame):
        chunks = [prev_source]
    else:
        chunks = pd.read_csv(prev_source, usecols=list(PREV_USE_COLS), chunksize=chunksize)

    sum_cols = (
        "prev_app_cnt",
        "prev_approved_cnt",
        "prev_refused_cnt",
        "prev_canceled_cnt",
        "prev_rec12_cnt",
        "prev_rec12_refused_cnt",
        "prev_cta_sum",
        "prev_cta_cnt",
        "prev_app_credit_sum",
        "prev_app_credit_cnt",
        "prev_app_annuity_sum",
        "prev_app_annuity_cnt",
        "prev_cnt_pay_sum",
        "prev_cnt_pay_cnt",
        "prev_down_rate_sum",
        "prev_down_rate_cnt",
        "prev_high_yield_cnt",
        "prev_unterminated_term_cnt",
        "prev_open_revolving_cnt",
        "prev_cash_loan_cnt",
    )
    max_cols = (
        "prev_approved_credit_max",
        "prev_days_decision_max",
    )
    min_cols = (
        "prev_cta_min",
        "prev_days_decision_min",
    )

    acc: pd.DataFrame | None = None
    total_rows = 0
    sentinel_totals: dict[str, int] = {c: 0 for c in PREVIOUS_APPLICATION_SENTINEL_DATE_COLS}

    for chunk in chunks:
        validate_required_columns(chunk, PREV_USE_COLS, context="previous_application")
        validate_no_future_dates(
            chunk, ["DAYS_DECISION"], max_allowed=0.0, context="previous_application"
        )
        total_rows += len(chunk)

        # Compute term vs. revolving open-contract indicators BEFORE column-scoped 365243 -> NaN
        is_approved = chunk["NAME_CONTRACT_STATUS"] == "Approved"
        is_term_type = chunk["NAME_CONTRACT_TYPE"].isin(("Cash loans", "Consumer loans"))
        is_revolving = chunk["NAME_CONTRACT_TYPE"] == "Revolving loans"
        term_sent = chunk["DAYS_TERMINATION"] == SENTINEL_365243

        unterm_term = (is_approved & is_term_type & term_sent).astype(np.int64)
        open_rev = (is_approved & is_revolving & term_sent).astype(np.int64)

        cleaned, sent_cnt = sanitize_sentinel_dates(chunk, PREVIOUS_APPLICATION_SENTINEL_DATE_COLS)
        for col, cnt in sent_cnt.items():
            sentinel_totals[col] = sentinel_totals.get(col, 0) + cnt

        cta_ratio = safe_divide(
            cleaned["AMT_CREDIT"],
            cleaned["AMT_APPLICATION"],
            min_denominator=1.0,
            inclusive_min=True,
            clip_min=0.0,
            clip_max=5.0,
        )
        down_rate = np.where(
            cleaned["RATE_DOWN_PAYMENT"].notna(),
            np.maximum(cleaned["RATE_DOWN_PAYMENT"].astype(np.float64), 0.0),
            np.nan,
        )

        is_refused = cleaned["NAME_CONTRACT_STATUS"] == "Refused"
        is_canceled = cleaned["NAME_CONTRACT_STATUS"] == "Canceled"
        in_rec12 = cleaned["DAYS_DECISION"] >= -365

        app_credit = np.where(is_approved, cleaned["AMT_CREDIT"].astype(np.float64), np.nan)
        app_annuity = np.where(is_approved, cleaned["AMT_ANNUITY"].astype(np.float64), np.nan)
        cnt_pay = cleaned["CNT_PAYMENT"].astype(np.float64)

        prepared = pd.DataFrame(
            {
                ID_COL: cleaned[ID_COL].to_numpy(dtype=np.int64, copy=False),
                "prev_app_cnt": np.ones(len(cleaned), dtype=np.int64),
                "prev_approved_cnt": is_approved.to_numpy(dtype=np.int64),
                "prev_refused_cnt": is_refused.to_numpy(dtype=np.int64),
                "prev_canceled_cnt": is_canceled.to_numpy(dtype=np.int64),
                "prev_rec12_cnt": in_rec12.to_numpy(dtype=np.int64),
                "prev_rec12_refused_cnt": (in_rec12 & is_refused).to_numpy(dtype=np.int64),
                "prev_cta_sum": np.where(np.isfinite(cta_ratio), cta_ratio, 0.0),
                "prev_cta_cnt": np.isfinite(cta_ratio).astype(np.int64),
                "prev_cta_min": cta_ratio,
                "prev_app_credit_sum": np.where(np.isfinite(app_credit), app_credit, 0.0),
                "prev_app_credit_cnt": np.isfinite(app_credit).astype(np.int64),
                "prev_approved_credit_max": app_credit,
                "prev_app_annuity_sum": np.where(np.isfinite(app_annuity), app_annuity, 0.0),
                "prev_app_annuity_cnt": np.isfinite(app_annuity).astype(np.int64),
                "prev_days_decision_max": cleaned["DAYS_DECISION"].to_numpy(dtype=np.float64),
                "prev_days_decision_min": cleaned["DAYS_DECISION"].to_numpy(dtype=np.float64),
                "prev_cnt_pay_sum": np.where(cnt_pay.notna(), cnt_pay, 0.0),
                "prev_cnt_pay_cnt": cnt_pay.notna().to_numpy(dtype=np.int64),
                "prev_down_rate_sum": np.where(np.isfinite(down_rate), down_rate, 0.0),
                "prev_down_rate_cnt": np.isfinite(down_rate).astype(np.int64),
                "prev_high_yield_cnt": (cleaned["NAME_YIELD_GROUP"] == "high").to_numpy(dtype=np.int64),
                "prev_unterminated_term_cnt": unterm_term.to_numpy(dtype=np.int64),
                "prev_open_revolving_cnt": open_rev.to_numpy(dtype=np.int64),
                "prev_cash_loan_cnt": (cleaned["NAME_CONTRACT_TYPE"] == "Cash loans").to_numpy(dtype=np.int64),
            }
        )
        agg_spec = {c: "sum" for c in sum_cols}
        agg_spec.update({c: "max" for c in max_cols})
        agg_spec.update({c: "min" for c in min_cols})
        chunk_agg = prepared.groupby(ID_COL, sort=False).agg(agg_spec)
        acc = merge_chunk_stats(acc, chunk_agg, sum_cols=sum_cols, max_cols=max_cols, min_cols=min_cols)

    if acc is None:
        empty_cols = [
            "PREV_HAS_HISTORY", "PREV_APP_CNT", "PREV_APPROVED_CNT", "PREV_REFUSED_CNT",
            "PREV_CANCELED_CNT", "PREV_APPROVAL_RATE", "PREV_REFUSAL_RATE", "PREV_RECENT_REFUSAL_RATE_12M",
            "PREV_CREDIT_TO_APP_MEAN", "PREV_CREDIT_TO_APP_MIN", "PREV_APPROVED_AMT_CREDIT_MEAN",
            "PREV_APPROVED_AMT_CREDIT_MAX", "PREV_APPROVED_ANNUITY_MEAN", "PREV_DAYS_DECISION_MAX",
            "PREV_DAYS_DECISION_MIN", "PREV_CNT_PAYMENT_MEAN", "PREV_DOWN_PAYMENT_RATE_MEAN",
            "PREV_HIGH_YIELD_SHARE", "PREV_UNTERMINATED_TERM_CNT", "PREV_OPEN_REVOLVING_CNT",
            "PREV_CASH_LOAN_SHARE",
        ]
        return pd.DataFrame(columns=[ID_COL, *empty_cols]), {
            "previous_application_rows_read": 0,
            "previous_application_unique_customers": 0,
            "sentinel_365243_replaced": sentinel_totals,
        }

    out = pd.DataFrame(index=acc.index)
    out.index.name = ID_COL
    out["PREV_HAS_HISTORY"] = np.int8(1)
    out["PREV_APP_CNT"] = acc["prev_app_cnt"].astype(np.int64)
    out["PREV_APPROVED_CNT"] = acc["prev_approved_cnt"].astype(np.int64)
    out["PREV_REFUSED_CNT"] = acc["prev_refused_cnt"].astype(np.int64)
    out["PREV_CANCELED_CNT"] = acc["prev_canceled_cnt"].astype(np.int64)
    out["PREV_APPROVAL_RATE"] = safe_divide(out["PREV_APPROVED_CNT"], out["PREV_APP_CNT"])
    out["PREV_REFUSAL_RATE"] = safe_divide(out["PREV_REFUSED_CNT"], out["PREV_APP_CNT"])
    out["PREV_RECENT_REFUSAL_RATE_12M"] = safe_divide(
        acc["prev_rec12_refused_cnt"], acc["prev_rec12_cnt"]
    )
    out["PREV_CREDIT_TO_APP_MEAN"] = safe_divide(acc["prev_cta_sum"], acc["prev_cta_cnt"])
    out["PREV_CREDIT_TO_APP_MIN"] = acc["prev_cta_min"].astype(np.float64)
    out["PREV_APPROVED_AMT_CREDIT_MEAN"] = safe_divide(
        acc["prev_app_credit_sum"], acc["prev_app_credit_cnt"]
    )
    out["PREV_APPROVED_AMT_CREDIT_MAX"] = acc["prev_approved_credit_max"].astype(np.float64)
    out["PREV_APPROVED_ANNUITY_MEAN"] = safe_divide(
        acc["prev_app_annuity_sum"], acc["prev_app_annuity_cnt"]
    )
    out["PREV_DAYS_DECISION_MAX"] = acc["prev_days_decision_max"].astype(np.float64)
    out["PREV_DAYS_DECISION_MIN"] = acc["prev_days_decision_min"].astype(np.float64)
    out["PREV_CNT_PAYMENT_MEAN"] = safe_divide(acc["prev_cnt_pay_sum"], acc["prev_cnt_pay_cnt"])
    out["PREV_DOWN_PAYMENT_RATE_MEAN"] = safe_divide(
        acc["prev_down_rate_sum"], acc["prev_down_rate_cnt"]
    )
    out["PREV_HIGH_YIELD_SHARE"] = safe_divide(acc["prev_high_yield_cnt"], out["PREV_APP_CNT"])
    out["PREV_UNTERMINATED_TERM_CNT"] = acc["prev_unterminated_term_cnt"].astype(np.int64)
    out["PREV_OPEN_REVOLVING_CNT"] = acc["prev_open_revolving_cnt"].astype(np.int64)
    out["PREV_CASH_LOAN_SHARE"] = safe_divide(acc["prev_cash_loan_cnt"], out["PREV_APP_CNT"])

    audit = {
        "previous_application_rows_read": int(total_rows),
        "previous_application_unique_customers": int(len(out)),
        "sentinel_365243_replaced": sentinel_totals,
    }
    return out.reset_index(), audit
