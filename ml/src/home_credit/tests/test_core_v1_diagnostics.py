"""Synthetic unit tests for Phase 5.2 Core V1 diagnostics, SHAP, EBM shapes, and fairness audits."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

ML_SRC_DIR = Path(__file__).resolve().parents[2]
if str(ML_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(ML_SRC_DIR))

from home_credit.evaluation.diagnose_core_v1 import run_core_v1_diagnostics  # noqa: E402
from home_credit.features.pipeline import build_and_save_all_feature_sets  # noqa: E402
from home_credit.tests.test_core_v1_training import _make_larger_synthetic_tables  # noqa: E402
from home_credit.training.train_core_v1 import train_core_v1_baselines  # noqa: E402


class TestCoreV1Diagnostics(unittest.TestCase):
    def test_read_only_diagnostics_reproduction_on_synthetic_models(self) -> None:
        tables = _make_larger_synthetic_tables(n_train=40, n_test=10)
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            proc_dir = tmp_path / "processed"
            model_dir = tmp_path / "models" / "core_v1"
            diag_dir = tmp_path / "reports" / "diagnostics"

            build_and_save_all_feature_sets(output_dir=proc_dir, raw_dir=None, tables=tables)
            train_core_v1_baselines(
                processed_dir=proc_dir,
                output_dir=model_dir,
                catboost_params={"iterations": 15, "early_stopping_rounds": 5, "verbose": False},
                ebm_params={"max_rounds": 15, "outer_bags": 2, "interactions": 0, "n_jobs": 1},
                write_markdown_report=False,
            )

            cb_mtime_before = (model_dir / "catboost_core_v1.cbm").stat().st_mtime_ns
            ebm_mtime_before = (model_dir / "ebm_core_v1.pkl").stat().st_mtime_ns

            summary = run_core_v1_diagnostics(
                model_dir=model_dir,
                processed_dir=proc_dir,
                diagnostics_dir=diag_dir,
                shap_sample_size=8,
                write_report=True,
            )

            # Assert frozen models were never modified/retrained
            self.assertEqual((model_dir / "catboost_core_v1.cbm").stat().st_mtime_ns, cb_mtime_before)
            self.assertEqual((model_dir / "ebm_core_v1.pkl").stat().st_mtime_ns, ebm_mtime_before)
            self.assertLessEqual(summary["reproduction_check"]["catboost_abs_auc_diff"], 1e-9)
            self.assertLessEqual(summary["reproduction_check"]["ebm_abs_auc_diff"], 1e-9)

            expected_files = (
                "validation_predictions_core_v1.csv.gz",
                "threshold_analysis.csv",
                "threshold_analysis.json",
                "calibration_deciles.csv",
                "calibration_diagnostics.json",
                "catboost_shap_global.csv",
                "catboost_shap_metadata.json",
                "ebm_global_importance.csv",
                "ebm_nonlinear_responses.json",
                "fairness_group_metrics.csv",
                "fairness_disparity_audit.json",
                "diagnostics_summary.json",
                "HOME_CREDIT_CORE_V1_DIAGNOSTICS_REPORT.md",
            )
            for fname in expected_files:
                self.assertTrue((diag_dir / fname).exists(), f"Missing diagnostic file: {fname}")

            ebm_resp = json.loads((diag_dir / "ebm_nonlinear_responses.json").read_text(encoding="utf-8"))
            self.assertGreater(len(ebm_resp["top_20_feature_responses"]), 0)
            types_seen = {item["type"] for item in ebm_resp["top_20_feature_responses"]}
            self.assertIn("continuous", types_seen)


if __name__ == "__main__":
    unittest.main()
