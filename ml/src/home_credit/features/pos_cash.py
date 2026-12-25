"""Chunked POS_CASH_balance aggregation directly by SK_ID_CURR (Sec 4.5)."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from ..config import DEFAULT_CHUNK_SIZE, ID_COL
from ..validation import validate_no_future_dates, validate_required_columns
from .common import merge_chunk_stats, safe_divide

POS_USE_COLS = (
    "SK_ID_PREV",
    "SK_ID_CURR",
    "MONTHS_BALANCE",
    "CNT_INSTALMENT_FUTURE",
    "NAME_CONTRACT_STATUS",
    "SK_DPD",
    "SK_DPD_DEF",
)


def build_pos_cash_features(
    pos_source: Path | pd.DataFrame,
    chunksize: int = DEFAULT_CHUNK_SIZE,
) -> tuple[pd.DataFrame, dict[str, Any]]:
    """Stream POS_CASH_balance.csv directly by SK_ID_CURR, preserving all orphan SK_ID_PREV contracts."""
    if isinstance(pos_source, pd.DataFrame):
        chunks = [pos_source]
    else:
        chunks = pd.read_csv(pos_source, usecols=list(POS_USE_COLS), chunksize=chunksize)

    cust_sum_cols = (
        "pos_months_cnt",
        "pos_dpd_def_sum",
        "pos_dpd_def_valid_cnt",
        "pos_dpd_def_pos_cnt",
    )
    cust_max_cols = ("pos_sk_dpd_max", "pos_sk_dpd_def_max", "pos_rec12_dpd_def_max")

    cust_acc: pd.DataFrame | None = None
    contract_chunks: list[pd.DataFrame] = []
    total_rows = 0

    for chunk in chunks:
        validate_required_columns(chunk, POS_USE_COLS, context="POS_CASH_balance")
        validate_no_future_dates(
            chunk, ["MONTHS_BALANCE"], max_allowed=0.0, context="POS_CASH_balance"
        )
        total_rows += len(chunk)

        dpd_def = chunk["SK_DPD_DEF"].astype(np.float64)
        in_rec12 = chunk["MONTHS_BALANCE"] >= -12

        prepared_cust = pd.DataFrame(
            {
                ID_COL: chunk[ID_COL].to_numpy(dtype=np.int64, copy=False),
                "pos_months_cnt": np.ones(len(chunk), dtype=np.int64),
                "pos_dpd_def_sum": dpd_def.fillna(0.0).to_numpy(dtype=np.float64),
                "pos_dpd_def_valid_cnt": dpd_def.notna().to_numpy(dtype=np.int64),
                "pos_dpd_def_pos_cnt": (dpd_def > 0).to_numpy(dtype=np.int64),
                "pos_sk_dpd_max": chunk["SK_DPD"].to_numpy(dtype=np.float64),
                "pos_sk_dpd_def_max": dpd_def.to_numpy(dtype=np.float64),
                "pos_rec12_dpd_def_max": np.where(in_rec12, dpd_def.to_numpy(dtype=np.float64), np.nan),
            }
        )
        agg_spec = {c: "sum" for c in cust_sum_cols}
        agg_spec.update({c: "max" for c in cust_max_cols})
        chunk_cust = prepared_cust.groupby(ID_COL, sort=False).agg(agg_spec)
        cust_acc = merge_chunk_stats(
            cust_acc, chunk_cust, sum_cols=cust_sum_cols, max_cols=cust_max_cols
        )

        # Track per-SK_ID_PREV completion & latest snapshot state across chunks without dropping orphans
        is_completed = (chunk["NAME_CONTRACT_STATUS"] == "Completed").astype(np.int8)
        is_active = (chunk["NAME_CONTRACT_STATUS"] == "Active").astype(np.int8)

        c_prep = pd.DataFrame(
            {
                "SK_ID_PREV": chunk["SK_ID_PREV"].to_numpy(dtype=np.int64, copy=False),
                ID_COL: chunk[ID_COL].to_numpy(dtype=np.int64, copy=False),
                "MONTHS_BALANCE": chunk["MONTHS_BALANCE"].to_numpy(dtype=np.int64, copy=False),
                "is_completed": is_completed.to_numpy(dtype=np.int8),
                "is_active": is_active.to_numpy(dtype=np.int8),
                "cnt_future": chunk["CNT_INSTALMENT_FUTURE"].to_numpy(dtype=np.float64),
            }
        )
        c_completed = c_prep.groupby("SK_ID_PREV", sort=False)["is_completed"].max()
        c_latest = (
            c_prep.sort_values(["SK_ID_PREV", "MONTHS_BALANCE"], kind="mergesort")
            .drop_duplicates("SK_ID_PREV", keep="last")
            .set_index("SK_ID_PREV")
        )
        c_latest["has_completed"] = c_completed
        contract_chunks.append(
            c_latest[[ID_COL, "MONTHS_BALANCE", "has_completed", "is_active", "cnt_future"]]
        )

    if cust_acc is None:
        cols = [
            ID_COL,
            "POS_HAS_HISTORY",
            "POS_MONTHS_CNT",
            "POS_CONTRACTS_NUNIQUE",
            "POS_SK_DPD_MAX",
            "POS_SK_DPD_DEF_MAX",
            "POS_SK_DPD_DEF_MEAN",
            "POS_DPD_MONTHS_RATIO",
            "POS_RECENT_12M_DPD_DEF_MAX",
            "POS_COMPLETED_CONTRACTS_RATIO",
            "POS_REMAINING_INSTALMENTS_SUM",
        ]
        return pd.DataFrame(columns=cols), {
            "pos_cash_rows_read": 0,
            "pos_cash_unique_contracts": 0,
            "pos_cash_unique_customers": 0,
        }

    all_contracts = pd.concat(contract_chunks, axis=0)
    del contract_chunks
    overall_completed = all_contracts.groupby(level=0, sort=False)["has_completed"].max()
    latest_contracts = (
        all_contracts.assign(_sk_prev=all_contracts.index)
        .sort_values(["_sk_prev", "MONTHS_BALANCE"], kind="mergesort")
        .drop_duplicates("_sk_prev", keep="last")
        .set_index("_sk_prev")
    )
    latest_contracts["has_completed"] = overall_completed
    latest_contracts["_active_future"] = np.where(
        latest_contracts["is_active"] == 1, latest_contracts["cnt_future"], np.nan
    )
    del all_contracts

    cg = latest_contracts.groupby(ID_COL, sort=False)
    contracts_nunique = cg.size().astype(np.int64)
    completed_cnt = cg["has_completed"].sum().astype(np.int64)
    active_cnt = cg["is_active"].sum().astype(np.int64)
    rem_inst_sum = cg["_active_future"].sum(min_count=1).astype(np.float64)

    out = pd.DataFrame(index=cust_acc.index)
    out.index.name = ID_COL
    out["POS_HAS_HISTORY"] = np.int8(1)
    out["POS_MONTHS_CNT"] = cust_acc["pos_months_cnt"].astype(np.int64)
    out["POS_CONTRACTS_NUNIQUE"] = contracts_nunique.reindex(out.index).astype(np.int64)
    out["POS_SK_DPD_MAX"] = cust_acc["pos_sk_dpd_max"].astype(np.float64)
    out["POS_SK_DPD_DEF_MAX"] = cust_acc["pos_sk_dpd_def_max"].astype(np.float64)
    out["POS_SK_DPD_DEF_MEAN"] = safe_divide(
        cust_acc["pos_dpd_def_sum"], cust_acc["pos_dpd_def_valid_cnt"]
    )
    out["POS_DPD_MONTHS_RATIO"] = safe_divide(
        cust_acc["pos_dpd_def_pos_cnt"], out["POS_MONTHS_CNT"]
    )
    out["POS_RECENT_12M_DPD_DEF_MAX"] = cust_acc["pos_rec12_dpd_def_max"].astype(np.float64)
    out["POS_COMPLETED_CONTRACTS_RATIO"] = safe_divide(
        completed_cnt.reindex(out.index), out["POS_CONTRACTS_NUNIQUE"]
    )
    aligned_active_cnt = active_cnt.reindex(out.index).to_numpy()
    aligned_rem_sum = rem_inst_sum.reindex(out.index).to_numpy()
    out["POS_REMAINING_INSTALMENTS_SUM"] = np.where(
        aligned_active_cnt == 0, 0.0, aligned_rem_sum
    )

    audit = {
        "pos_cash_rows_read": int(total_rows),
        "pos_cash_unique_contracts": int(len(latest_contracts)),
        "pos_cash_unique_customers": int(len(out)),
    }
    return out.reset_index(), audit
