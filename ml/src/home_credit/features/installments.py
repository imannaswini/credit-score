"""Chunked installments_payments aggregation directly by SK_ID_CURR (Sec 4.7)."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from ..config import DEFAULT_CHUNK_SIZE, ID_COL
from ..validation import validate_no_future_dates, validate_required_columns
from .common import merge_chunk_stats, safe_divide

INST_USE_COLS = (
    "SK_ID_CURR",
    "NUM_INSTALMENT_VERSION",
    "NUM_INSTALMENT_NUMBER",
    "DAYS_INSTALMENT",
    "DAYS_ENTRY_PAYMENT",
    "AMT_INSTALMENT",
    "AMT_PAYMENT",
)


def build_installments_features(
    inst_source: Path | pd.DataFrame,
    chunksize: int = DEFAULT_CHUNK_SIZE,
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Stream installments_payments.csv directly by SK_ID_CURR with penny-denominator & min_count=1 guards."""
    if isinstance(inst_source, pd.DataFrame):
        chunks = [inst_source]
    else:
        chunks = pd.read_csv(inst_source, usecols=list(INST_USE_COLS), chunksize=chunksize)

    sum_cols = (
        "inst_payment_cnt",
        "inst_dbd_sum",
        "inst_dbd_cnt",
        "inst_dpd_sum",
        "inst_late_cnt",
        "inst_sev30_cnt",
        "inst_rec12_late_cnt",
        "inst_rec12_valid_cnt",
        "inst_pay_ratio_sum",
        "inst_pay_ratio_cnt",
        "inst_underpay_cnt",
        "inst_underpay_valid_cnt",
        "inst_pay_diff_sum",
        "inst_pay_diff_sq_sum",
        "inst_pay_diff_cnt",
    )
    max_cols = ("inst_dpd_max", "inst_version_max")

    acc: pd.DataFrame | None = None
    total_rows = 0

    for chunk in chunks:
        validate_required_columns(chunk, INST_USE_COLS, context="installments_payments")
        validate_no_future_dates(
            chunk, ["DAYS_INSTALMENT", "DAYS_ENTRY_PAYMENT"], max_allowed=0.0, context="installments_payments"
        )
        total_rows += len(chunk)

        days_inst = chunk["DAYS_INSTALMENT"].to_numpy(dtype=np.float64)
        days_entry = chunk["DAYS_ENTRY_PAYMENT"].to_numpy(dtype=np.float64)
        entry_valid = np.isfinite(days_entry) & np.isfinite(days_inst)

        dbd = np.where(entry_valid, days_inst - days_entry, np.nan)
        dpd = np.where(entry_valid, np.maximum(days_entry - days_inst, 0.0), np.nan)
        is_late = entry_valid & (days_entry > days_inst)
        is_sev30 = entry_valid & ((days_entry - days_inst) > 30.0)
        in_rec12 = entry_valid & (days_inst >= -365.0)

        amt_inst = chunk["AMT_INSTALMENT"].to_numpy(dtype=np.float64)
        amt_pay = chunk["AMT_PAYMENT"].to_numpy(dtype=np.float64)

        # Protect AMT_PAYMENT / AMT_INSTALMENT from <1.0 penny denominator spikes
        pay_ratio = safe_divide(
            amt_pay,
            amt_inst,
            min_denominator=1.0,
            inclusive_min=True,
            clip_min=0.0,
            clip_max=10.0,
        )
        underpay_valid = np.isfinite(amt_pay) & np.isfinite(amt_inst) & (amt_inst >= 1.0)
        is_underpay = underpay_valid & (amt_pay < (amt_inst - 1e-3))

        diff_valid = np.isfinite(amt_inst) & np.isfinite(amt_pay)
        pay_diff = np.where(diff_valid, amt_inst - amt_pay, 0.0)

        prepared = pd.DataFrame(
            {
                ID_COL: chunk[ID_COL].to_numpy(dtype=np.int64, copy=False),
                "inst_payment_cnt": chunk["NUM_INSTALMENT_NUMBER"].notna().to_numpy(dtype=np.int64),
                "inst_dbd_sum": np.where(entry_valid, dbd, 0.0),
                "inst_dbd_cnt": entry_valid.astype(np.int64),
                "inst_dpd_sum": np.where(entry_valid, dpd, 0.0),
                "inst_dpd_max": dpd,
                "inst_late_cnt": is_late.astype(np.int64),
                "inst_sev30_cnt": is_sev30.astype(np.int64),
                "inst_rec12_late_cnt": (in_rec12 & (days_entry > days_inst)).astype(np.int64),
                "inst_rec12_valid_cnt": in_rec12.astype(np.int64),
                "inst_pay_ratio_sum": np.where(np.isfinite(pay_ratio), pay_ratio, 0.0),
                "inst_pay_ratio_cnt": np.isfinite(pay_ratio).astype(np.int64),
                "inst_underpay_cnt": is_underpay.astype(np.int64),
                "inst_underpay_valid_cnt": underpay_valid.astype(np.int64),
                "inst_pay_diff_sum": pay_diff,
                "inst_pay_diff_sq_sum": pay_diff * pay_diff,
                "inst_pay_diff_cnt": diff_valid.astype(np.int64),
                "inst_version_max": chunk["NUM_INSTALMENT_VERSION"].to_numpy(dtype=np.float64),
            }
        )
        agg_spec = {c: "sum" for c in sum_cols}
        agg_spec.update({c: "max" for c in max_cols})
        chunk_agg = prepared.groupby(ID_COL, sort=False).agg(agg_spec)
        acc = merge_chunk_stats(acc, chunk_agg, sum_cols=sum_cols, max_cols=max_cols)

    if acc is None:
        cols = [
            ID_COL,
            "INST_HAS_HISTORY",
            "INST_PAYMENT_CNT",
            "INST_DBD_MEAN",
            "INST_DPD_MEAN",
            "INST_DPD_MAX",
            "INST_LATE_PAYMENT_RATIO",
            "INST_SEVERE_LATE_RATIO_30D",
            "INST_RECENT_12M_LATE_RATIO",
            "INST_PAYMENT_RATIO_MEAN",
            "INST_UNDERPAYMENT_RATIO",
            "INST_PAYMENT_DIFF_SUM",
            "INST_PAYMENT_DIFF_STD",
            "INST_VERSION_CHANGE_MAX",
        ]
        return pd.DataFrame(columns=cols), {
            "installments_rows_read": 0,
            "installments_unique_customers": 0,
        }

    out = pd.DataFrame(index=acc.index)
    out.index.name = ID_COL
    out["INST_HAS_HISTORY"] = np.int8(1)
    out["INST_PAYMENT_CNT"] = acc["inst_payment_cnt"].astype(np.int64)
    out["INST_DBD_MEAN"] = safe_divide(acc["inst_dbd_sum"], acc["inst_dbd_cnt"])
    out["INST_DPD_MEAN"] = safe_divide(acc["inst_dpd_sum"], acc["inst_dbd_cnt"])
    out["INST_DPD_MAX"] = acc["inst_dpd_max"].astype(np.float64)
    out["INST_LATE_PAYMENT_RATIO"] = safe_divide(acc["inst_late_cnt"], acc["inst_dbd_cnt"])
    out["INST_SEVERE_LATE_RATIO_30D"] = safe_divide(acc["inst_sev30_cnt"], acc["inst_dbd_cnt"])
    out["INST_RECENT_12M_LATE_RATIO"] = safe_divide(
        acc["inst_rec12_late_cnt"], acc["inst_rec12_valid_cnt"]
    )
    out["INST_PAYMENT_RATIO_MEAN"] = safe_divide(
        acc["inst_pay_ratio_sum"], acc["inst_pay_ratio_cnt"]
    )
    out["INST_UNDERPAYMENT_RATIO"] = safe_divide(
        acc["inst_underpay_cnt"], acc["inst_underpay_valid_cnt"]
    )
    # min_count=1: NaN when all AMT_PAYMENT / AMT_INSTALMENT pairs are missing
    out["INST_PAYMENT_DIFF_SUM"] = np.where(
        acc["inst_pay_diff_cnt"] > 0, acc["inst_pay_diff_sum"], np.nan
    )

    diff_n = acc["inst_pay_diff_cnt"].to_numpy(dtype=np.float64)
    diff_s = acc["inst_pay_diff_sum"].to_numpy(dtype=np.float64)
    diff_s2 = acc["inst_pay_diff_sq_sum"].to_numpy(dtype=np.float64)
    var = np.full(len(acc), np.nan, dtype=np.float64)
    valid_std = diff_n >= 2.0
    var[valid_std] = np.maximum(
        (diff_s2[valid_std] - (diff_s[valid_std] ** 2) / diff_n[valid_std])
        / (diff_n[valid_std] - 1.0),
        0.0,
    )
    out["INST_PAYMENT_DIFF_STD"] = np.sqrt(var)
    out["INST_VERSION_CHANGE_MAX"] = acc["inst_version_max"].astype(np.float64)

    audit = {
        "installments_rows_read": int(total_rows),
        "installments_unique_customers": int(len(out)),
    }
    return out.reset_index(), audit
