"""Synthetic end-to-end tests verifying Phase 5.3 fairness, tuning, 5-fold CV, calibration, and preservation rules."""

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
from home_credit.phase_5_3.cross_validation import run_dev_5fold_cv  # noqa: E402
from home_credit.phase_5_3.extended_v2_experiments import (  # noqa: E402
    CATBOOST_V2_SEARCH_CONFIGS,
    run_phase_5_3_extended_v2,
)
from home_credit.phase_5_3.fairness_investigation import run_fairness_investigation  # noqa: E402
from home_credit.phase_5_3.final_evaluation import run_final_phase_5_3_evaluation  # noqa: E402
from home_credit.tests.test_core_v1_training import _make_larger_synthetic_tables  # noqa: E402
from home_credit.training.train_core_v1 import train_core_v1_baselines  # noqa: E402


class TestPhase53Pipeline(unittest.TestCase):
    def test_synthetic_end_to_end_phase_5_3_isolated(self) -> None:
        tables = _make_larger_synthetic_tables(n_train=60, n_test=10)
        with tempfile.TemporaryDirectory() as tmp:
            troot = Path(tmp)
            proc_dir = troot / "processed"
            core_dir = troot / "models" / "core_v1"
            diag_dir = troot / "reports" / "diagnostics"
            p53_models = troot / "models" / "phase_5_3"
            p53_reports = troot / "reports" / "phase_5_3"

            build_and_save_all_feature_sets(output_dir=proc_dir, raw_dir=None, tables=tables)
            train_core_v1_baselines(
                processed_dir=proc_dir,
                output_dir=core_dir,
                catboost_params={"iterations": 15, "early_stopping_rounds": 5, "verbose": False},
                ebm_params={"max_rounds": 15, "outer_bags": 2, "interactions": 0, "n_jobs": 1},
                write_markdown_report=False,
            )
            run_core_v1_diagnostics(
                model_dir=core_dir,
                processed_dir=proc_dir,
                diagnostics_dir=diag_dir,
                shap_sample_size=8,
                write_report=False,
            )

            cb_v1_mtime = (core_dir / "catboost_core_v1.cbm").stat().st_mtime_ns

            # Step 1: Fairness investigation
            fair_sum = run_fairness_investigation(
                core_v1_model_dir=core_dir,
                diag_dir=diag_dir,
                processed_dir=proc_dir,
                output_dir=p53_reports,
                shap_sample_n=8,
            )
            self.assertTrue((p53_reports / "FAIRNESS_INVESTIGATION_REPORT.md").exists())
            self.assertEqual(fair_sum["val_rows"], 12)

            # Step 2: Extended V2 CatBoost tuning + EBM (0, 2 interactions on small data)
            tiny_cb = {
                k: {**v, "iterations": 15, "early_stopping_rounds": 5, "verbose": False}
                for k, v in list(CATBOOST_V2_SEARCH_CONFIGS.items())[:2]
            }
            exp_sum = run_phase_5_3_extended_v2(
                processed_dir=proc_dir,
                core_v1_model_dir=core_dir,
                phase_5_3_model_dir=p53_models,
                phase_5_3_report_dir=p53_reports,
                interaction_counts=(0, 2),
                search_configs=tiny_cb,
                ebm_base_params={"max_rounds": 15, "outer_bags": 2, "n_jobs": 1},
            )
            self.assertEqual(exp_sum["feature_count"], 140)
            self.assertTrue((p53_models / "cb_v2_tuned" / "cb_v2_tuned.cbm").exists())

            # Step 3: 3-fold CV on dev set (n=48)
            cv_sum = run_dev_5fold_cv(
                processed_dir=proc_dir,
                core_v1_model_dir=core_dir,
                phase_5_3_model_dir=p53_models,
                phase_5_3_report_dir=p53_reports,
                n_splits=3,
                cb_params_override={"iterations": 15, "early_stopping_rounds": 5, "verbose": False},
                ebm_interactions=2,
                ebm_params_override={"max_rounds": 15, "outer_bags": 2, "n_jobs": 1},
            )
            self.assertEqual(len(cv_sum["summary"]), 2)
            self.assertTrue((p53_models / "cv_oof_predictions.csv.gz").exists())

            # Step 4: Final untouched holdout evaluation + OOF calibration + SHAP + report
            fin = run_final_phase_5_3_evaluation(
                processed_dir=proc_dir,
                core_v1_model_dir=core_dir,
                diag_dir=diag_dir,
                phase_5_3_model_dir=p53_models,
                phase_5_3_report_dir=p53_reports,
                shap_sample_n=8,
            )
            self.assertTrue((p53_reports / "HOME_CREDIT_PHASE_5_3_FINAL_REPORT.md").exists())
            self.assertTrue((p53_models / "experiment_registry.json").exists())
            # Core V1 baseline untouched
            self.assertEqual((core_dir / "catboost_core_v1.cbm").stat().st_mtime_ns, cb_v1_mtime)
            reg = json.loads((p53_models / "experiment_registry.json").read_text(encoding="utf-8"))
            self.assertGreaterEqual(len(reg["holdout_benchmarks"]), 6)
            self.assertEqual(fin["registry"]["holdout_rows"], 12)


if __name__ == "__main__":
    unittest.main()
