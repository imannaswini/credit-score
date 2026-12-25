"""Chunked bureau_balance and bureau feature aggregation (Secs 4.2 & 4.3)."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from ..config import DEFAULT_CHUNK_SIZE, ID_COL
from ..validation import validate_no_future_dates, validate_required_columns
from .common import merge_chunk_stats, safe_divide

BUREAU_BALANCE_COLS = ("SK_ID_BUREAU", "MONTHS_BALANCE", "STATUS")
BUREAU_USE_COLS = (
    "SK_ID_CURR",
    "SK_ID_BUREAU",
    "CREDIT_ACTIVE",
    "DAYS_CREDIT",
    "CREDIT_DAY_OVERDUE",
    "DAYS_CREDIT_ENDDATE",
    "DAYS_ENDDATE_FACT",
    "AMT_CREDIT_MAX_OVERDUE",
    "CNT_CREDIT_PROLONG",
    "AMT_CREDIT_SUM",
    "AMT_CREDIT_SUM_DEBT",
    "AMT_CREDIT_SUM_OVERDUE",
    "CREDIT_TYPE",
    "DAYS_CREDIT_UPDATE",
    "AMT_ANNUITY",
)

STATUS_SEVERITY_MAP = {"0": 0.0, "1": 1.0, "2": 2.0, "3": 3.0, "4": 4.0, "5": 5.0}


def aggregate_bureau_balance_by_bureau(
    bureau_balance_path: Path | pd.DataFrame,
    chunksize: int = DEFAULT_CHUNK_SIZE,
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Stream bureau_balance.csv in chunks into exact SK_ID_BUREAU sufficient statistics."""
    if isinstance(bureau_balance_path, pd.DataFrame):
        chunks = [bureau_balance_path]
    else:
        chunks = pd.read_csv(
            bureau_balance_path,
            usecols=list(BUREAU_BALANCE_COLS),
            chunksize=chunksize,
        )

    sum_cols = (
        "bb_months_cnt",
        "bb_dpd_sum",
        "bb_dpd_valid_cnt",
        "bb_dpd_any_cnt",
        "bb_dpd_severe_cnt",
        "bb_rec12_cnt",
        "bb_rec12_dpd_any_cnt",
        "bb_status_c_cnt",
        "bb_status_x_cnt",
    )
    max_cols = ("bb_dpd_max", "bb_rec12_dpd_max")

    acc: pd.DataFrame | None = None
    total_rows = 0

    for chunk in chunks:
        validate_required_columns(chunk, BUREAU_BALANCE_COLS, context="bureau_balance")
        validate_no_future_dates(chunk, ["MONTHS_BALANCE"], max_allowed=0.0, context="bureau_balance")
        total_rows += len(chunk)

        status_str = chunk["STATUS"].astype(str)
        dpd_level = status_str.map(STATUS_SEVERITY_MAP)
        # Bureau_balance MONTHS_BALANCE spans -96..0; exact 12-month span is >= -11 (-11..0)
        in_rec12 = chunk["MONTHS_BALANCE"] >= -11
        is_any_dpd = status_str.isin(("1", "2", "3", "4", "5"))
        is_sev_dpd = status_str.isin(("2", "3", "4", "5"))

        prepared = pd.DataFrame(
            {
                "SK_ID_BUREAU": chunk["SK_ID_BUREAU"].to_numpy(dtype=np.int64, copy=False),
                "bb_months_cnt": np.ones(len(chunk), dtype=np.int64),
                "bb_dpd_sum": dpd_level.fillna(0.0).to_numpy(dtype=np.float64),
                "bb_dpd_valid_cnt": dpd_level.notna().to_numpy(dtype=np.int64),
                "bb_dpd_max": dpd_level.to_numpy(dtype=np.float64),
                "bb_dpd_any_cnt": is_any_dpd.to_numpy(dtype=np.int64),
                "bb_dpd_severe_cnt": is_sev_dpd.to_numpy(dtype=np.int64),
                "bb_rec12_cnt": in_rec12.to_numpy(dtype=np.int64),
                "bb_rec12_dpd_max": np.where(in_rec12, dpd_level.to_numpy(dtype=np.float64), np.nan),
                "bb_rec12_dpd_any_cnt": (in_rec12 & is_any_dpd).to_numpy(dtype=np.int64),
                "bb_status_c_cnt": (status_str == "C").to_numpy(dtype=np.int64),
                "bb_status_x_cnt": (status_str == "X").to_numpy(dtype=np.int64),
            }
        )
        agg_spec = {c: "sum" for c in sum_cols}
        agg_spec.update({c: "max" for c in max_cols})
        chunk_agg = prepared.groupby("SK_ID_BUREAU", sort=False).agg(agg_spec)
        acc = merge_chunk_stats(acc, chunk_agg, sum_cols=sum_cols, max_cols=max_cols)

    if acc is None:
        empty_cols = [*sum_cols, *max_cols]
        acc = pd.DataFrame(columns=empty_cols, index=pd.Index([], dtype=np.int64, name="SK_ID_BUREAU"))

    audit = {
        "bureau_balance_rows_read": int(total_rows),
        "bureau_balance_unique_sk_id_bureau": int(len(acc)),
    }
    return acc, audit


def build_bureau_features(
    bureau_source: Path | pd.DataFrame,
    bureau_balance_source: Path | pd.DataFrame,
    app_income_by_id: pd.Series,
    chunksize: int = DEFAULT_CHUNK_SIZE,
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Aggregate bureau.csv + matched bureau_balance.csv strictly to SK_ID_CURR without dropping >0 updates."""
    bb_by_bureau, bb_audit = aggregate_bureau_balance_by_bureau(
        bureau_balance_source, chunksize=chunksize
    )

    if isinstance(bureau_source, pd.DataFrame):
        bureau_df = bureau_source[list(BUREAU_USE_COLS)].copy()
    else:
        bureau_df = pd.read_csv(bureau_source, usecols=list(BUREAU_USE_COLS))

    validate_required_columns(bureau_df, BUREAU_USE_COLS, context="bureau")
    validate_no_future_dates(
        bureau_df, ["DAYS_CREDIT", "DAYS_ENDDATE_FACT"], max_allowed=0.0, context="bureau"
    )

    # Preserve all bureau rows (including DAYS_CREDIT_UPDATE > 0); mask/exclude DAYS_CREDIT_UPDATE col only
    positive_update_cnt = int((bureau_df["DAYS_CREDIT_UPDATE"] > 0).sum())

    # Left-join bureau_balance sufficient stats onto all bureau loans; track unmatched orphans cleanly
    merged = bureau_df.merge(bb_by_bureau, left_on="SK_ID_BUREAU", right_index=True, how="left")
    matched_bureau_ids = set(bb_by_bureau.index).intersection(set(bureau_df["SK_ID_BUREAU"]))
    orphan_bureau_ids = set(bb_by_bureau.index) - matched_bureau_ids
    orphan_bb_rows = (
        int(bb_by_bureau.loc[list(orphan_bureau_ids), "bb_months_cnt"].sum())
        if orphan_bureau_ids
        else 0
    )

    # Free bb_by_bureau immediately after merge statistics are captured
    del bb_by_bureau

    debt_raw = merged["AMT_CREDIT_SUM_DEBT"].astype(np.float64)
    debt_pos = np.where(debt_raw.notna(), np.maximum(debt_raw, 0.0), np.nan)
    is_active = merged["CREDIT_ACTIVE"] == "Active"
    is_closed = merged["CREDIT_ACTIVE"] == "Closed"
    is_bad = merged["CREDIT_ACTIVE"].isin(("Sold", "Bad debt"))

    merged["_is_active"] = is_active.astype(np.int64)
    merged["_is_closed"] = is_closed.astype(np.int64)
    merged["_is_bad"] = is_bad.astype(np.int64)
    merged["_debt_pos"] = debt_pos
    merged["_active_debt_pos"] = np.where(is_active, debt_pos, np.nan)
    merged["_active_enddate"] = np.where(is_active, merged["DAYS_CREDIT_ENDDATE"], np.nan)
    merged["_has_bb"] = merged["bb_months_cnt"].notna().astype(np.int64)

    g = merged.groupby(ID_COL, sort=False)

    out = pd.DataFrame(index=g.size().index)
    out.index.name = ID_COL
    out["BUREAU_HAS_HISTORY"] = np.int8(1)
    out["BUREAU_LOAN_CNT"] = g["SK_ID_BUREAU"].count().astype(np.int64)
    out["BUREAU_ACTIVE_CNT"] = g["_is_active"].sum().astype(np.int64)
    out["BUREAU_CLOSED_CNT"] = g["_is_closed"].sum().astype(np.int64)
    out["BUREAU_ACTIVE_RATIO"] = safe_divide(
        out["BUREAU_ACTIVE_CNT"], out["BUREAU_LOAN_CNT"], min_denominator=0.0
    )
    out["BUREAU_BAD_DEBT_OR_SOLD_CNT"] = g["_is_bad"].sum().astype(np.int64)
    out["BUREAU_CREDIT_TYPES_NUNIQUE"] = g["CREDIT_TYPE"].nunique(dropna=True).astype(np.int64)

    out["BUREAU_DAYS_CREDIT_MIN"] = g["DAYS_CREDIT"].min().astype(np.float64)
    out["BUREAU_DAYS_CREDIT_MAX"] = g["DAYS_CREDIT"].max().astype(np.float64)
    out["BUREAU_DAYS_CREDIT_MEAN"] = g["DAYS_CREDIT"].mean().astype(np.float64)
    out["BUREAU_DAYS_ENDDATE_MAX"] = g["DAYS_CREDIT_ENDDATE"].max().astype(np.float64)
    out["BUREAU_ACTIVE_ENDDATE_MEAN"] = g["_active_enddate"].mean().astype(np.float64)

    # Strict min_count=1 on all nullable monetary sums
    out["BUREAU_DEBT_SUM"] = g["AMT_CREDIT_SUM_DEBT"].sum(min_count=1).astype(np.float64)
    debt_pos_sum = g["_debt_pos"].sum(min_count=1).astype(np.float64)
    out["BUREAU_CREDIT_SUM_TOTAL"] = g["AMT_CREDIT_SUM"].sum(min_count=1).astype(np.float64)
    out["BUREAU_DEBT_TO_CREDIT_RATIO"] = safe_divide(
        debt_pos_sum, out["BUREAU_CREDIT_SUM_TOTAL"], min_denominator=0.0
    )

    # Active debt leverage: 0.0 when BUREAU_HAS_HISTORY==1 and BUREAU_ACTIVE_CNT==0; NaN if all active debt null
    active_debt_pos_sum = g["_active_debt_pos"].sum(min_count=1).astype(np.float64)
    aligned_income = out.index.to_series().map(app_income_by_id).astype(np.float64).to_numpy()
    raw_active_dti = safe_divide(active_debt_pos_sum, aligned_income, min_denominator=0.0)
    out["BUREAU_ACTIVE_DEBT_TO_INCOME"] = np.where(
        (out["BUREAU_ACTIVE_CNT"] == 0) & (aligned_income > 0.0),
        0.0,
        raw_active_dti,
    )

    out["BUREAU_OVERDUE_SUM"] = g["AMT_CREDIT_SUM_OVERDUE"].sum(min_count=1).astype(np.float64)
    out["BUREAU_OVERDUE_MAX"] = g["AMT_CREDIT_MAX_OVERDUE"].max().astype(np.float64)
    out["BUREAU_DPD_MAX"] = g["CREDIT_DAY_OVERDUE"].max().astype(np.float64)
    out["BUREAU_PROLONG_SUM"] = g["CNT_CREDIT_PROLONG"].sum(min_count=1).astype(np.float64)
    out["BUREAU_ANNUITY_SUM"] = g["AMT_ANNUITY"].sum(min_count=1).astype(np.float64)

    # Customer-level bureau_balance metrics
    bb_matched_loans = g["_has_bb"].sum().astype(np.int64)
    out["BB_HAS_HISTORY"] = (bb_matched_loans > 0).astype(np.int8)

    bb_total_months = g["bb_months_cnt"].sum(min_count=1).astype(np.float64)
    # 0 if customer has bureau history without matched bb, else exact matched month count
    out["BB_TOTAL_MONTHS_CNT"] = np.where(bb_matched_loans > 0, bb_total_months, 0.0)
    out["BB_PER_LOAN_MONTHS_MEAN"] = g["bb_months_cnt"].mean().astype(np.float64)
    out["BB_DPD_MAX"] = g["bb_dpd_max"].max().astype(np.float64)

    bb_dpd_sum = g["bb_dpd_sum"].sum(min_count=1).astype(np.float64)
    bb_dpd_valid = g["bb_dpd_valid_cnt"].sum(min_count=1).astype(np.float64)
    out["BB_DPD_MEAN"] = safe_divide(bb_dpd_sum, bb_dpd_valid, min_denominator=0.0)

    bb_any_cnt = g["bb_dpd_any_cnt"].sum(min_count=1).astype(np.float64)
    out["BB_DPD_ANY_RATIO"] = safe_divide(bb_any_cnt, bb_total_months, min_denominator=0.0)
    out["BB_DPD_SEVERE_CNT"] = g["bb_dpd_severe_cnt"].sum(min_count=1).astype(np.float64)
    out["BB_DPD_RECENT_12M_MAX"] = g["bb_rec12_dpd_max"].max().astype(np.float64)

    bb_rec12_any = g["bb_rec12_dpd_any_cnt"].sum(min_count=1).astype(np.float64)
    bb_rec12_cnt = g["bb_rec12_cnt"].sum(min_count=1).astype(np.float64)
    out["BB_DPD_RECENT_12M_RATIO"] = safe_divide(bb_rec12_any, bb_rec12_cnt, min_denominator=0.0)

    bb_c_cnt = g["bb_status_c_cnt"].sum(min_count=1).astype(np.float64)
    bb_x_cnt = g["bb_status_x_cnt"].sum(min_count=1).astype(np.float64)
    out["BB_STATUS_C_RATIO"] = safe_divide(bb_c_cnt, bb_total_months, min_denominator=0.0)
    out["BB_STATUS_X_RATIO"] = safe_divide(bb_x_cnt, bb_total_months, min_denominator=0.0)

    audit = {
        **bb_audit,
        "bureau_rows_read": int(len(bureau_df)),
        "bureau_positive_credit_update_rows_preserved": positive_update_cnt,
        "bureau_balance_matched_unique_sk_id_bureau": int(len(matched_bureau_ids)),
        "bureau_balance_orphan_unique_sk_id_bureau_excluded": int(len(orphan_bureau_ids)),
        "bureau_balance_orphan_rows_excluded": orphan_bb_rows,
        "bureau_unique_customers": int(len(out)),
    }
    return out.reset_index(), audit
