"""Chunked credit_card_balance aggregation directly by SK_ID_CURR (Sec 4.6)."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from ..config import DEFAULT_CHUNK_SIZE, ID_COL
from ..validation import validate_no_future_dates, validate_required_columns
from .common import merge_chunk_stats, safe_divide

CC_USE_COLS = (
    "SK_ID_CURR",
    "MONTHS_BALANCE",
    "AMT_BALANCE",
    "AMT_CREDIT_LIMIT_ACTUAL",
    "AMT_DRAWINGS_ATM_CURRENT",
    "AMT_DRAWINGS_CURRENT",
    "AMT_INST_MIN_REGULARITY",
    "AMT_PAYMENT_TOTAL_CURRENT",
    "CNT_DRAWINGS_ATM_CURRENT",
    "SK_DPD_DEF",
)


def build_credit_card_features(
    cc_source: Path | pd.DataFrame,
    chunksize: int = DEFAULT_CHUNK_SIZE,
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Stream credit_card_balance.csv directly by SK_ID_CURR with negative reversal/overpayment guards."""
    if isinstance(cc_source, pd.DataFrame):
        chunks = [cc_source]
    else:
        chunks = pd.read_csv(cc_source, usecols=list(CC_USE_COLS), chunksize=chunksize)

    sum_cols = (
        "cc_months_cnt",
        "cc_util_sum",
        "cc_util_cnt",
        "cc_rec6_util_sum",
        "cc_rec6_util_cnt",
        "cc_bal_sum",
        "cc_bal_sq_sum",
        "cc_bal_cnt",
        "cc_atm_pos_sum",
        "cc_atm_pos_cnt",
        "cc_tot_pos_sum",
        "cc_tot_pos_cnt",
        "cc_cnt_atm_sum",
        "cc_cnt_atm_cnt",
        "cc_min_cov_sum",
        "cc_min_cov_cnt",
        "cc_dpd_def_pos_cnt",
    )
    max_cols = ("cc_util_max", "cc_sk_dpd_def_max")

    acc: pd.DataFrame | None = None
    total_rows = 0

    for chunk in chunks:
        validate_required_columns(chunk, CC_USE_COLS, context="credit_card_balance")
        validate_no_future_dates(
            chunk, ["MONTHS_BALANCE"], max_allowed=0.0, context="credit_card_balance"
        )
        total_rows += len(chunk)

        bal_raw = chunk["AMT_BALANCE"].to_numpy(dtype=np.float64)
        bal_nonneg = np.where(np.isfinite(bal_raw), np.maximum(bal_raw, 0.0), np.nan)
        util = safe_divide(
            bal_nonneg,
            chunk["AMT_CREDIT_LIMIT_ACTUAL"],
            min_denominator=0.0,
            clip_min=0.0,
            clip_max=5.0,
        )
        in_rec6 = chunk["MONTHS_BALANCE"].to_numpy() >= -6
        rec6_util = np.where(in_rec6, util, np.nan)

        atm_raw = chunk["AMT_DRAWINGS_ATM_CURRENT"].to_numpy(dtype=np.float64)
        tot_raw = chunk["AMT_DRAWINGS_CURRENT"].to_numpy(dtype=np.float64)
        atm_valid = np.isfinite(atm_raw)
        tot_valid = np.isfinite(tot_raw)
        atm_nonneg = np.where(atm_valid, np.maximum(atm_raw, 0.0), 0.0)
        tot_nonneg = np.where(tot_valid, np.maximum(tot_raw, 0.0), 0.0)

        cnt_atm = chunk["CNT_DRAWINGS_ATM_CURRENT"].to_numpy(dtype=np.float64)
        pay_tot = chunk["AMT_PAYMENT_TOTAL_CURRENT"].to_numpy(dtype=np.float64)
        pay_nonneg = np.where(np.isfinite(pay_tot), np.maximum(pay_tot, 0.0), np.nan)
        min_cov = safe_divide(
            pay_nonneg,
            chunk["AMT_INST_MIN_REGULARITY"],
            min_denominator=1.0,
            inclusive_min=True,
            clip_min=0.0,
            clip_max=20.0,
        )

        bal_valid = np.isfinite(bal_raw)
        bal_clean = np.where(bal_valid, bal_raw, 0.0)

        prepared = pd.DataFrame(
            {
                ID_COL: chunk[ID_COL].to_numpy(dtype=np.int64, copy=False),
                "cc_months_cnt": np.ones(len(chunk), dtype=np.int64),
                "cc_util_sum": np.where(np.isfinite(util), util, 0.0),
                "cc_util_cnt": np.isfinite(util).astype(np.int64),
                "cc_util_max": util,
                "cc_rec6_util_sum": np.where(np.isfinite(rec6_util), rec6_util, 0.0),
                "cc_rec6_util_cnt": np.isfinite(rec6_util).astype(np.int64),
                "cc_bal_sum": bal_clean,
                "cc_bal_sq_sum": bal_clean * bal_clean,
                "cc_bal_cnt": bal_valid.astype(np.int64),
                "cc_atm_pos_sum": atm_nonneg,
                "cc_atm_pos_cnt": atm_valid.astype(np.int64),
                "cc_tot_pos_sum": tot_nonneg,
                "cc_tot_pos_cnt": tot_valid.astype(np.int64),
                "cc_cnt_atm_sum": np.where(np.isfinite(cnt_atm), cnt_atm, 0.0),
                "cc_cnt_atm_cnt": np.isfinite(cnt_atm).astype(np.int64),
                "cc_min_cov_sum": np.where(np.isfinite(min_cov), min_cov, 0.0),
                "cc_min_cov_cnt": np.isfinite(min_cov).astype(np.int64),
                "cc_sk_dpd_def_max": chunk["SK_DPD_DEF"].to_numpy(dtype=np.float64),
                "cc_dpd_def_pos_cnt": (chunk["SK_DPD_DEF"] > 0).to_numpy(dtype=np.int64),
            }
        )
        agg_spec = {c: "sum" for c in sum_cols}
        agg_spec.update({c: "max" for c in max_cols})
        chunk_agg = prepared.groupby(ID_COL, sort=False).agg(agg_spec)
        acc = merge_chunk_stats(acc, chunk_agg, sum_cols=sum_cols, max_cols=max_cols)

    if acc is None:
        cols = [
            ID_COL,
            "CC_HAS_HISTORY",
            "CC_MONTHS_CNT",
            "CC_UTILIZATION_MEAN",
            "CC_UTILIZATION_MAX",
            "CC_RECENT_6M_UTILIZATION_MEAN",
            "CC_BALANCE_MEAN",
            "CC_BALANCE_STD",
            "CC_ATM_DRAWINGS_RATIO",
            "CC_CNT_DRAWINGS_ATM_MEAN",
            "CC_MIN_PAYMENT_COVERAGE_MEAN",
            "CC_SK_DPD_DEF_MAX",
            "CC_DPD_MONTHS_RATIO",
        ]
        return pd.DataFrame(columns=cols), {"credit_card_rows_read": 0, "credit_card_unique_customers": 0}

    out = pd.DataFrame(index=acc.index)
    out.index.name = ID_COL
    out["CC_HAS_HISTORY"] = np.int8(1)
    out["CC_MONTHS_CNT"] = acc["cc_months_cnt"].astype(np.int64)
    out["CC_UTILIZATION_MEAN"] = safe_divide(acc["cc_util_sum"], acc["cc_util_cnt"])
    out["CC_UTILIZATION_MAX"] = acc["cc_util_max"].astype(np.float64)
    out["CC_RECENT_6M_UTILIZATION_MEAN"] = safe_divide(
        acc["cc_rec6_util_sum"], acc["cc_rec6_util_cnt"]
    )
    out["CC_BALANCE_MEAN"] = safe_divide(acc["cc_bal_sum"], acc["cc_bal_cnt"])

    # Exact ddof=1 sample standard deviation from chunked sufficient stats
    bal_n = acc["cc_bal_cnt"].to_numpy(dtype=np.float64)
    bal_s = acc["cc_bal_sum"].to_numpy(dtype=np.float64)
    bal_s2 = acc["cc_bal_sq_sum"].to_numpy(dtype=np.float64)
    var = np.full(len(acc), np.nan, dtype=np.float64)
    valid_std = bal_n >= 2.0
    var[valid_std] = np.maximum(
        (bal_s2[valid_std] - (bal_s[valid_std] ** 2) / bal_n[valid_std]) / (bal_n[valid_std] - 1.0),
        0.0,
    )
    out["CC_BALANCE_STD"] = np.sqrt(var)

    # min_count=1 enforcement across chunks: NaN if all ATM or all TOTAL entries were NaN
    atm_sum = np.where(acc["cc_atm_pos_cnt"] > 0, acc["cc_atm_pos_sum"], np.nan)
    tot_sum = np.where(acc["cc_tot_pos_cnt"] > 0, acc["cc_tot_pos_sum"], np.nan)
    out["CC_ATM_DRAWINGS_RATIO"] = safe_divide(
        atm_sum, tot_sum, min_denominator=0.0, clip_min=0.0, clip_max=1.0
    )

    out["CC_CNT_DRAWINGS_ATM_MEAN"] = safe_divide(acc["cc_cnt_atm_sum"], acc["cc_cnt_atm_cnt"])
    out["CC_MIN_PAYMENT_COVERAGE_MEAN"] = safe_divide(
        acc["cc_min_cov_sum"], acc["cc_min_cov_cnt"]
    )
    out["CC_SK_DPD_DEF_MAX"] = acc["cc_sk_dpd_def_max"].astype(np.float64)
    out["CC_DPD_MONTHS_RATIO"] = safe_divide(acc["cc_dpd_def_pos_cnt"], out["CC_MONTHS_CNT"])

    audit = {
        "credit_card_rows_read": int(total_rows),
        "credit_card_unique_customers": int(len(out)),
    }
    return out.reset_index(), audit
