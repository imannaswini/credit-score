"""Phase 4.2 full Home Credit dataset processor and post-write validator."""

from __future__ import annotations

import argparse
import ctypes
import ctypes.wintypes
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd

ML_SRC_DIR = Path(__file__).resolve().parents[1]
if str(ML_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(ML_SRC_DIR))

from home_credit.config import (  # noqa: E402
    CORE_V1_FEATURES,
    EXTENDED_V2_FEATURES,
    ID_COL,
    PROCESSED_DATA_DIR,
    RAW_DATA_DIR,
    TARGET_COL,
)
from home_credit.features.pipeline import (  # noqa: E402
    _atomic_write_json,
    build_and_save_all_feature_sets,
)
from home_credit.validation import validate_no_infinities  # noqa: E402


class _PROCESS_MEMORY_COUNTERS(ctypes.Structure):
    _fields_ = [
        ("cb", ctypes.c_ulong),
        ("PageFaultCount", ctypes.c_ulong),
        ("PeakWorkingSetSize", ctypes.c_size_t),
        ("WorkingSetSize", ctypes.c_size_t),
        ("QuotaPeakPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPagedPoolUsage", ctypes.c_size_t),
        ("QuotaPeakNonPagedPoolUsage", ctypes.c_size_t),
        ("QuotaNonPagedPoolUsage", ctypes.c_size_t),
        ("PagefileUsage", ctypes.c_size_t),
        ("PeakPagefileUsage", ctypes.c_size_t),
    ]


def get_peak_ram_mib() -> float:
    """Read PeakWorkingSetSize for current Windows process via psapi.dll."""
    counters = _PROCESS_MEMORY_COUNTERS(cb=ctypes.sizeof(_PROCESS_MEMORY_COUNTERS))
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    psapi = ctypes.WinDLL("psapi", use_last_error=True)
    kernel32.GetCurrentProcess.restype = ctypes.wintypes.HANDLE
    psapi.GetProcessMemoryInfo.argtypes = [
        ctypes.wintypes.HANDLE,
        ctypes.POINTER(_PROCESS_MEMORY_COUNTERS),
        ctypes.wintypes.DWORD,
    ]
    psapi.GetProcessMemoryInfo.restype = ctypes.wintypes.BOOL
    proc = kernel32.GetCurrentProcess()
    ok = psapi.GetProcessMemoryInfo(proc, ctypes.byref(counters), counters.cb)
    if not ok:
        raise ctypes.WinError(ctypes.get_last_error())
    return round(counters.PeakWorkingSetSize / (1024**2), 2)


def validate_saved_outputs(summary: dict | None = None) -> dict:
    """Validate all saved processed datasets against the 12 Phase 4.2 mandatory requirements."""
    if summary is None:
        summary = json.loads((PROCESSED_DATA_DIR / "build_audit_metrics.json").read_text(encoding="utf-8"))

    # Post-write disk verification across all 12 mandatory checks
    y_train = pd.read_csv(PROCESSED_DATA_DIR / "y_train.csv.gz", compression="gzip")
    assert len(y_train) == 307_511, f"Expected 307511 y_train rows, got {len(y_train)}"
    assert list(y_train.columns) == [ID_COL, TARGET_COL]
    target_counts = y_train[TARGET_COL].value_counts().to_dict()

    verification: dict = {
        "train_rows": int(len(y_train)),
        "target_counts": {int(k): int(v) for k, v in target_counts.items()},
        "versions": {},
    }

    for version, expected_features in (
        ("v1", list(CORE_V1_FEATURES)),
        ("v2", list(EXTENDED_V2_FEATURES)),
    ):
        tr_path = PROCESSED_DATA_DIR / f"features_train_{version}.csv.gz"
        te_path = PROCESSED_DATA_DIR / f"features_test_{version}.csv.gz"
        schema_path = PROCESSED_DATA_DIR / f"feature_schema_{version}.json"

        x_tr = pd.read_csv(tr_path, compression="gzip", low_memory=False)
        x_te = pd.read_csv(te_path, compression="gzip", low_memory=False)
        schema = json.loads(schema_path.read_text(encoding="utf-8"))

        assert len(x_tr) == 307_511
        assert len(x_te) == 48_744
        assert x_tr[ID_COL].is_unique and not x_tr[ID_COL].isna().any()
        assert x_te[ID_COL].is_unique and not x_te[ID_COL].isna().any()
        assert len(set(x_tr[ID_COL]).intersection(set(x_te[ID_COL]))) == 0
        assert 365243 in set(x_tr[ID_COL])
        assert TARGET_COL not in x_tr.columns and TARGET_COL not in x_te.columns
        assert list(x_tr[ID_COL]) == list(y_train[ID_COL])
        assert list(x_tr.columns) == [ID_COL, *expected_features]
        assert list(x_te.columns) == [ID_COL, *expected_features]
        assert schema["features"] == expected_features
        assert len(expected_features) == (81 if version == "v1" else 140)

        validate_no_infinities(x_tr, expected_features, context=f"disk_{version}_train")
        validate_no_infinities(x_te, expected_features, context=f"disk_{version}_test")

        # Verify missing-vs-zero semantics on unmatched bureau customer rows
        no_bureau = x_tr[x_tr["BUREAU_HAS_HISTORY"] == 0]
        assert (no_bureau["BUREAU_LOAN_CNT"] == 0).all()
        assert no_bureau["BUREAU_DEBT_SUM"].isna().all()

        # Verify closed-only bureau customer active debt is 0.0 (not NaN) when income > 0
        closed_only = x_tr[(x_tr["BUREAU_HAS_HISTORY"] == 1) & (x_tr["BUREAU_ACTIVE_CNT"] == 0)]
        assert len(closed_only) > 0
        assert np.isclose(closed_only["BUREAU_ACTIVE_DEBT_TO_INCOME"].dropna(), 0.0).all()

        # Verify BB_HAS_HISTORY=1 allows BB_DPD_MAX to be NaN when only C/X statuses exist
        bb_cx_only = x_tr[(x_tr["BB_HAS_HISTORY"] == 1) & (x_tr["BB_DPD_MAX"].isna())]
        assert len(bb_cx_only) > 0

        verification["versions"][version] = {
            "feature_count": len(expected_features),
            "train_shape": list(x_tr.shape),
            "test_shape": list(x_te.shape),
            "unmatched_bureau_train_rows": int(len(no_bureau)),
            "closed_only_bureau_train_rows": int(len(closed_only)),
            "bb_cx_only_train_rows": int(len(bb_cx_only)),
            "train_id_365243_present": True,
        }

    file_sizes = {
        p.name: {
            "bytes": p.stat().st_size,
            "mib": round(p.stat().st_size / (1024**2), 3),
        }
        for p in sorted(PROCESSED_DATA_DIR.iterdir())
        if p.is_file()
    }

    report = {
        "elapsed_seconds": summary["elapsed_seconds"],
        "peak_process_ram_mib": get_peak_ram_mib(),
        "shared_audit": summary["shared_audit"],
        "verification": verification,
        "output_files": file_sizes,
    }
    _atomic_write_json(report, PROCESSED_DATA_DIR / "validation_report.json")
    print(json.dumps(report, indent=2))
    return report


def run_and_validate(validate_only: bool = False) -> dict:
    """Build Core V1 + Extended V2 from raw CSVs (unless validate_only) and validate all disk artifacts."""
    summary = (
        None
        if validate_only
        else build_and_save_all_feature_sets(
            output_dir=PROCESSED_DATA_DIR,
            raw_dir=RAW_DATA_DIR,
            chunksize=2_000_000,
        )
    )
    return validate_saved_outputs(summary=summary)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Run or validate Home Credit Phase 4.2 outputs.")
    parser.add_argument("--validate-only", action="store_true", help="Validate already-written processed files.")
    args = parser.parse_args()
    run_and_validate(validate_only=args.validate_only)
