"""Deterministic math, sentinel sanitization, and missingness helpers."""

from __future__ import annotations

from typing import Sequence

import numpy as np
import pandas as pd

from ..config import SENTINEL_365243


def sanitize_sentinel_dates(
    df: pd.DataFrame,
    date_cols: Sequence[str],
    sentinel: int = SENTINEL_365243,
) -> tuple[pd.DataFrame, dict[str, int]]:
    """Replace `sentinel` (365243) with NaN strictly inside `date_cols` (never ID columns)."""
    out = df.copy()
    counts: dict[str, int] = {}
    for col in date_cols:
        if col not in out.columns:
            continue
        mask = out[col] == sentinel
        cnt = int(mask.sum())
        counts[col] = cnt
        if cnt:
            out[col] = out[col].where(~mask, np.nan)
    return out, counts


def safe_divide(
    numerator: pd.Series | np.ndarray,
    denominator: pd.Series | np.ndarray,
    min_denominator: float = 0.0,
    clip_min: float | None = None,
    clip_max: float | None = None,
    inclusive_min: bool = False,
) -> np.ndarray:
    """Compute element-wise division returning NaN wherever inputs are invalid or denominator <= min_denominator."""
    num = np.asarray(numerator, dtype=np.float64)
    den = np.asarray(denominator, dtype=np.float64)
    valid = np.isfinite(num) & np.isfinite(den)
    if inclusive_min:
        valid &= den >= min_denominator
    else:
        valid &= den > min_denominator

    out = np.full(num.shape, np.nan, dtype=np.float64)
    np.divide(num, den, out=out, where=valid)
    if clip_min is not None or clip_max is not None:
        mask = np.isfinite(out)
        low = -np.inf if clip_min is None else clip_min
        high = np.inf if clip_max is None else clip_max
        out[mask] = np.clip(out[mask], low, high)
    return out


def merge_chunk_stats(
    accumulator: pd.DataFrame | None,
    chunk_agg: pd.DataFrame,
    sum_cols: Sequence[str] = (),
    max_cols: Sequence[str] = (),
    min_cols: Sequence[str] = (),
) -> pd.DataFrame:
    """Combine chunk-level grouped sufficient statistics indexed by ID into a running total."""
    if chunk_agg.empty:
        return accumulator if accumulator is not None else chunk_agg
    if accumulator is None or accumulator.empty:
        return chunk_agg

    combined = pd.concat([accumulator, chunk_agg], axis=0)
    agg_spec: dict[str, str] = {}
    for col in sum_cols:
        agg_spec[col] = "sum"
    for col in max_cols:
        agg_spec[col] = "max"
    for col in min_cols:
        agg_spec[col] = "min"
    return combined.groupby(level=0, sort=False).agg(agg_spec)
