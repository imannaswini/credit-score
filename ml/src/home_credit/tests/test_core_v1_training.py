"""Synthetic unit tests verifying Phase 5.1 Core V1 training, evaluation, and isolation rules."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
import pandas as pd

ML_SRC_DIR = Path(__file__).resolve().parents[2]
if str(ML_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(ML_SRC_DIR))

from home_credit.config import CORE_V1_FEATURES, ID_COL, TARGET_COL  # noqa: E402
from home_credit.features.pipeline import build_and_save_all_feature_sets  # noqa: E402
from home_credit.tests.test_feature_engineering import _make_synthetic_application  # noqa: E402
from home_credit.training.train_core_v1 import (  # noqa: E402
    run_pretraining_checks,
    train_core_v1_baselines,
)
from home_credit.validation import FeatureValidationError  # noqa: E402


def _make_larger_synthetic_tables(n_train: int = 40, n_test: int = 10) -> dict[str, pd.DataFrame]:
    train_ids = list(range(1000, 1000 + n_train))
    test_ids = list(range(5000, 5000 + n_test))
    app_train = _make_synthetic_application(train_ids, include_target=True)
    app_test = _make_synthetic_application(test_ids, include_target=False)
    # Give informative variation for binary target
    rng = np.random.default_rng(42)
    app_train["EXT_SOURCE_2"] = np.where(app_train[TARGET_COL] == 1, 0.25, 0.75) + rng.normal(
        0, 0.05, size=n_train
    )

    bureau = pd.DataFrame(
        {
            ID_COL: [train_ids[0], train_ids[1], test_ids[0]],
            "SK_ID_BUREAU": [1, 2, 3],
            "CREDIT_ACTIVE": ["Active", "Closed", "Active"],
            "DAYS_CREDIT": [-200, -500, -100],
            "CREDIT_DAY_OVERDUE": [0, 0, 0],
            "DAYS_CREDIT_ENDDATE": [300.0, -50.0, 200.0],
            "DAYS_ENDDATE_FACT": [np.nan, -50.0, np.nan],
            "AMT_CREDIT_MAX_OVERDUE": [0.0, 100.0, 0.0],
            "CNT_CREDIT_PROLONG": [0, 0, 0],
            "AMT_CREDIT_SUM": [50_000.0, 30_000.0, 40_000.0],
            "AMT_CREDIT_SUM_DEBT": [20_000.0, 0.0, 10_000.0],
            "AMT_CREDIT_SUM_OVERDUE": [0.0, 0.0, 0.0],
            "CREDIT_TYPE": ["Consumer credit", "Credit card", "Consumer credit"],
            "DAYS_CREDIT_UPDATE": [-10, -60, -5],
            "AMT_ANNUITY": [1000.0, np.nan, 500.0],
        }
    )
    bb = pd.DataFrame({"SK_ID_BUREAU": [1, 1], "MONTHS_BALANCE": [-1, 0], "STATUS": ["0", "0"]})
    prev = pd.DataFrame(
        {
            "SK_ID_PREV": [10, 11],
            ID_COL: [train_ids[0], test_ids[0]],
            "NAME_CONTRACT_TYPE": ["Cash loans", "Consumer loans"],
            "AMT_ANNUITY": [2000.0, 1500.0],
            "AMT_APPLICATION": [20_000.0, 15_000.0],
            "AMT_CREDIT": [20_000.0, 15_000.0],
            "RATE_DOWN_PAYMENT": [0.0, 0.1],
            "NAME_CONTRACT_STATUS": ["Approved", "Refused"],
            "DAYS_DECISION": [-150, -80],
            "CNT_PAYMENT": [12.0, 10.0],
            "NAME_YIELD_GROUP": ["middle", "high"],
            "DAYS_FIRST_DRAWING": [365243.0, np.nan],
            "DAYS_FIRST_DUE": [-120.0, np.nan],
            "DAYS_LAST_DUE_1ST_VERSION": [200.0, np.nan],
            "DAYS_LAST_DUE": [365243.0, np.nan],
            "DAYS_TERMINATION": [365243.0, np.nan],
        }
    )
    pos = pd.DataFrame(
        {
            "SK_ID_PREV": [10],
            ID_COL: [train_ids[0]],
            "MONTHS_BALANCE": [-1],
            "CNT_INSTALMENT_FUTURE": [6.0],
            "NAME_CONTRACT_STATUS": ["Active"],
            "SK_DPD": [0],
            "SK_DPD_DEF": [0],
        }
    )
    cc = pd.DataFrame(
        {
            "SK_ID_PREV": [12],
            ID_COL: [train_ids[2]],
            "MONTHS_BALANCE": [-1],
            "AMT_BALANCE": [1000.0],
            "AMT_CREDIT_LIMIT_ACTUAL": [10_000.0],
            "AMT_DRAWINGS_ATM_CURRENT": [100.0],
            "AMT_DRAWINGS_CURRENT": [500.0],
            "AMT_INST_MIN_REGULARITY": [200.0],
            "AMT_PAYMENT_TOTAL_CURRENT": [300.0],
            "CNT_DRAWINGS_ATM_CURRENT": [1.0],
            "SK_DPD_DEF": [0],
        }
    )
    inst = pd.DataFrame(
        {
            "SK_ID_PREV": [10],
            ID_COL: [train_ids[0]],
            "NUM_INSTALMENT_VERSION": [1.0],
            "NUM_INSTALMENT_NUMBER": [1],
            "DAYS_INSTALMENT": [-90.0],
            "DAYS_ENTRY_PAYMENT": [-92.0],
            "AMT_INSTALMENT": [1000.0],
            "AMT_PAYMENT": [1000.0],
        }
    )
    return {
        "application_train": app_train,
        "application_test": app_test,
        "bureau": bureau,
        "bureau_balance": bb,
        "previous_application": prev,
        "pos_cash": pos,
        "credit_card": cc,
        "installments": inst,
    }


class TestCoreV1Training(unittest.TestCase):
    def test_pretraining_blocks_target_or_gender_leakage(self) -> None:
        tables = _make_larger_synthetic_tables(n_train=10, n_test=4)
        with tempfile.TemporaryDirectory() as tmp:
            proc_dir = Path(tmp) / "processed"
            build_and_save_all_feature_sets(output_dir=proc_dir, raw_dir=None, tables=tables)
            x_df = pd.read_csv(proc_dir / "features_train_v1.csv.gz", compression="gzip")
            y_df = pd.read_csv(proc_dir / "y_train.csv.gz", compression="gzip")

            # Valid baseline passes
            stats = run_pretraining_checks(x_df, y_df)
            self.assertEqual(stats["feature_count"], 81)

            # TARGET inside features fails
            x_bad = x_df.copy()
            x_bad[TARGET_COL] = y_df[TARGET_COL]
            with self.assertRaises(FeatureValidationError):
                run_pretraining_checks(x_bad, y_df)

            # CODE_GENDER inside features fails
            x_bad2 = x_df.copy()
            x_bad2["CODE_GENDER"] = "F"
            with self.assertRaises(FeatureValidationError):
                run_pretraining_checks(x_bad2, y_df)

    def test_synthetic_end_to_end_training_and_artifacts(self) -> None:
        tables = _make_larger_synthetic_tables(n_train=40, n_test=10)
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            proc_dir = tmp_path / "processed"
            model_dir = tmp_path / "models" / "core_v1"
            build_and_save_all_feature_sets(output_dir=proc_dir, raw_dir=None, tables=tables)

            res = train_core_v1_baselines(
                processed_dir=proc_dir,
                output_dir=model_dir,
                catboost_params={"iterations": 20, "early_stopping_rounds": 5, "verbose": False},
                ebm_params={"max_rounds": 20, "outer_bags": 2, "interactions": 0, "n_jobs": 1},
                write_markdown_report=False,
            )

            expected_files = (
                "catboost_core_v1.cbm",
                "ebm_core_v1.pkl",
                "ebm_preprocessor_core_v1.joblib",
                "training_metadata.json",
                "validation_metrics.json",
                "config_and_schema.json",
                "split_indices.csv.gz",
            )
            for fname in expected_files:
                self.assertTrue((model_dir / fname).exists(), f"Missing {fname}")

            metrics = json.loads((model_dir / "validation_metrics.json").read_text(encoding="utf-8"))
            self.assertEqual(metrics["split_statistics"]["train_rows"], 32)
            self.assertEqual(metrics["split_statistics"]["val_rows"], 8)
            for mname in ("catboost", "ebm"):
                m = metrics[mname]["metrics"]
                self.assertIn("roc_auc", m)
                self.assertIn("pr_auc", m)
                self.assertIn("brier_score", m)
                self.assertIn("calibration_quantile_10bin", m)
                self.assertEqual(len(res["validation_metrics"][mname]["all_feature_importances"]), 81)


if __name__ == "__main__":
    unittest.main()
