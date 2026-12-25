"""Lightweight synthetic-data tests verifying Phase 4.1 Home Credit feature engineering."""

from __future__ import annotations

import json
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
import pandas as pd
from pandas.testing import assert_frame_equal

# Ensure D:\credit-score\ml\src is importable regardless of working directory
ML_SRC_DIR = Path(__file__).resolve().parents[2]
if str(ML_SRC_DIR) not in sys.path:
    sys.path.insert(0, str(ML_SRC_DIR))

from home_credit.config import (  # noqa: E402
    CORE_V1_FEATURES,
    EXTENDED_V2_FEATURES,
    ID_COL,
    TARGET_COL,
)
from home_credit.features.bureau import build_bureau_features  # noqa: E402
from home_credit.features.credit_card import build_credit_card_features  # noqa: E402
from home_credit.features.installments import build_installments_features  # noqa: E402
from home_credit.features.pipeline import (  # noqa: E402
    build_and_save_all_feature_sets,
    build_ebm_preprocessor,
    build_train_and_test_matrices,
    prepare_catboost_inputs,
    save_processed_outputs,
)
from home_credit.features.pos_cash import build_pos_cash_features  # noqa: E402
from home_credit.features.previous_applications import (  # noqa: E402
    build_previous_application_features,
)
from home_credit.validation import FeatureValidationError  # noqa: E402


def _make_synthetic_application(ids: list[int], include_target: bool) -> pd.DataFrame:
    n = len(ids)
    data = {
        ID_COL: ids,
        "NAME_CONTRACT_TYPE": ["Cash loans"] * n,
        "CODE_GENDER": ["F" if i % 2 == 0 else "M" for i in range(n)],
        "FLAG_OWN_CAR": ["Y" if i % 2 == 0 else "N" for i in range(n)],
        "FLAG_OWN_REALTY": ["Y"] * n,
        "CNT_CHILDREN": [i % 2 for i in range(n)],
        "AMT_INCOME_TOTAL": [120_000.0 + 10_000.0 * i for i in range(n)],
        "AMT_CREDIT": [360_000.0 + 10_000.0 * i for i in range(n)],
        "AMT_ANNUITY": [24_000.0] * n,
        "AMT_GOODS_PRICE": [300_000.0] * n,
        "NAME_INCOME_TYPE": ["Working"] * n,
        "NAME_EDUCATION_TYPE": ["Higher education"] * n,
        "NAME_FAMILY_STATUS": ["Married"] * n,
        "NAME_HOUSING_TYPE": ["House / apartment"] * n,
        "REGION_POPULATION_RELATIVE": [0.02] * n,
        "DAYS_BIRTH": [-12000 - 100 * i for i in range(n)],
        "DAYS_EMPLOYED": [365243 if i == 0 else -1000 - 50 * i for i in range(n)],
        "DAYS_REGISTRATION": [-2000] * n,
        "DAYS_ID_PUBLISH": [-500] * n,
        "OWN_CAR_AGE": [5.0 if i % 2 == 0 else np.nan for i in range(n)],
        "FLAG_EMP_PHONE": [1] * n,
        "FLAG_WORK_PHONE": [0] * n,
        "FLAG_PHONE": [1] * n,
        "FLAG_EMAIL": [0] * n,
        "OCCUPATION_TYPE": ["Core staff" if i % 2 == 0 else None for i in range(n)],
        "CNT_FAM_MEMBERS": [2.0] * n,
        "REGION_RATING_CLIENT_W_CITY": [2] * n,
        "REG_REGION_NOT_LIVE_REGION": [0] * n,
        "REG_REGION_NOT_WORK_REGION": [0] * n,
        "LIVE_REGION_NOT_WORK_REGION": [0] * n,
        "REG_CITY_NOT_LIVE_CITY": [1] * n,
        "REG_CITY_NOT_WORK_CITY": [0] * n,
        "LIVE_CITY_NOT_WORK_CITY": [0] * n,
        "ORGANIZATION_TYPE": ["XNA" if i == 0 else "Business Entity Type 3" for i in range(n)],
        "EXT_SOURCE_1": [np.nan if i == 0 else 0.5 for i in range(n)],
        "EXT_SOURCE_2": [0.6] * n,
        "EXT_SOURCE_3": [0.4 if i != 2 else np.nan for i in range(n)],
        "TOTALAREA_MODE": [0.08] * n,
        "OBS_30_CNT_SOCIAL_CIRCLE": [2.0] * n,
        "DEF_30_CNT_SOCIAL_CIRCLE": [1.0] * n,
        "OBS_60_CNT_SOCIAL_CIRCLE": [2.0] * n,
        "DEF_60_CNT_SOCIAL_CIRCLE": [0.0] * n,
        "DAYS_LAST_PHONE_CHANGE": [-365.25] * n,
        "FLAG_DOCUMENT_3": [1] * n,
        "FLAG_DOCUMENT_5": [0] * n,
        "AMT_REQ_CREDIT_BUREAU_QRT": [1.0] * n,
        "AMT_REQ_CREDIT_BUREAU_MON": [0.0] * n,
        "AMT_REQ_CREDIT_BUREAU_YEAR": [2.0] * n,
    }
    if include_target:
        data[TARGET_COL] = [i % 2 for i in range(n)]
        data["CODE_GENDER"][0] = "XNA"
    return pd.DataFrame(data)


def _make_synthetic_tables() -> dict[str, pd.DataFrame]:
    # Include real ID 365243 in train to verify column-scoped sentinel sanitation
    train_ids = [365243, 100001, 100002, 100003]
    test_ids = [200001, 200002]

    app_train = _make_synthetic_application(train_ids, include_target=True)
    app_test = _make_synthetic_application(test_ids, include_target=False)

    # Bureau:
    # - 365243 has 1 Active loan with DAYS_CREDIT_UPDATE = +20 (must NOT be dropped!)
    # - 100001 has 1 Closed loan (active debt leverage must be 0.0, not NaN)
    # - 100002 has 1 Active loan with NaN debt & NaN overdue (must stay NaN via min_count=1)
    # - 100003 has NO bureau history (all bureau metrics NaN, counts 0)
    # - 200001 (test) has 1 Closed loan with 'C'/'X'-only bureau_balance
    bureau = pd.DataFrame(
        {
            ID_COL: [365243, 100001, 100002, 200001],
            "SK_ID_BUREAU": [5001, 5002, 5003, 5004],
            "CREDIT_ACTIVE": ["Active", "Closed", "Active", "Closed"],
            "DAYS_CREDIT": [-300, -900, -150, -500],
            "CREDIT_DAY_OVERDUE": [0, 0, 0, 0],
            "DAYS_CREDIT_ENDDATE": [600.0, -100.0, 200.0, -50.0],
            "DAYS_ENDDATE_FACT": [np.nan, -100.0, np.nan, -50.0],
            "AMT_CREDIT_MAX_OVERDUE": [0.0, 100.0, np.nan, np.nan],
            "CNT_CREDIT_PROLONG": [0, 0, 0, 0],
            "AMT_CREDIT_SUM": [100_000.0, 50_000.0, 80_000.0, 40_000.0],
            "AMT_CREDIT_SUM_DEBT": [50_000.0, 0.0, np.nan, 0.0],
            "AMT_CREDIT_SUM_OVERDUE": [0.0, 0.0, np.nan, 0.0],
            "CREDIT_TYPE": ["Consumer credit", "Credit card", "Consumer credit", "Car loan"],
            "DAYS_CREDIT_UPDATE": [20, -105, -20, -60],
            "AMT_ANNUITY": [np.nan, 2000.0, np.nan, np.nan],
        }
    )

    # Bureau balance:
    # - 5001 (linked to positive-update train loan): '5' at -12 (outside 12m [-11..0]) and '1' at -5
    # - 5004 (linked to test 200001): ONLY 'C' and 'X' -> BB_HAS_HISTORY=1, BB_DPD_MAX=NaN
    # - 9999: orphan SK_ID_BUREAU absent from bureau.csv (2 rows)
    bureau_balance = pd.DataFrame(
        {
            "SK_ID_BUREAU": [5001, 5001, 5004, 5004, 9999, 9999],
            "MONTHS_BALANCE": [-12, -5, -1, 0, -2, -1],
            "STATUS": ["5", "1", "C", "X", "2", "0"],
        }
    )

    # Previous application:
    # - 365243 has 1 Approved Cash loan (DAYS_TERMINATION=365243) + 1 Approved Revolving (365243)
    # - 100001 has 1 Refused loan
    previous_application = pd.DataFrame(
        {
            "SK_ID_PREV": [7001, 7002, 7003],
            ID_COL: [365243, 365243, 100001],
            "NAME_CONTRACT_TYPE": ["Cash loans", "Revolving loans", "Consumer loans"],
            "AMT_ANNUITY": [5000.0, 2000.0, 3000.0],
            "AMT_APPLICATION": [50_000.0, 20_000.0, 30_000.0],
            "AMT_CREDIT": [50_000.0, 20_000.0, 27_000.0],
            "RATE_DOWN_PAYMENT": [0.0, -1e-5, 0.1],
            "NAME_CONTRACT_STATUS": ["Approved", "Approved", "Refused"],
            "DAYS_DECISION": [-400, -100, -200],
            "CNT_PAYMENT": [12.0, 0.0, 10.0],
            "NAME_YIELD_GROUP": ["high", "middle", "low_normal"],
            "DAYS_FIRST_DRAWING": [365243.0, -95.0, np.nan],
            "DAYS_FIRST_DUE": [-370.0, -70.0, np.nan],
            "DAYS_LAST_DUE_1ST_VERSION": [365243.0, 365243.0, np.nan],
            "DAYS_LAST_DUE": [365243.0, 365243.0, np.nan],
            "DAYS_TERMINATION": [365243.0, 365243.0, np.nan],
        }
    )

    # POS Cash:
    # - Includes orphan SK_ID_PREV=8888 (not in previous_application) for 100002 (2 chunks when chunksize=1)
    pos_cash = pd.DataFrame(
        {
            "SK_ID_PREV": [7001, 7001, 8888, 8888],
            ID_COL: [365243, 365243, 100002, 100002],
            "MONTHS_BALANCE": [-15, -3, -2, -1],
            "CNT_INSTALMENT_FUTURE": [4.0, 2.0, 3.0, 0.0],
            "NAME_CONTRACT_STATUS": ["Active", "Active", "Active", "Completed"],
            "SK_DPD": [0, 5, 0, 0],
            "SK_DPD_DEF": [0, 2, 0, 0],
        }
    )

    # Credit card:
    # - Includes orphan SK_ID_PREV=9001 for 365243 with negative balance (-500) & negative ATM reversal (-200)
    # - Includes 100001 with 2 months balances (1000, 3000) to verify chunked std(ddof=1)
    credit_card = pd.DataFrame(
        {
            "SK_ID_PREV": [9001, 9001, 9002, 9002],
            ID_COL: [365243, 365243, 100001, 100001],
            "MONTHS_BALANCE": [-2, -1, -4, -1],
            "AMT_BALANCE": [-500.0, 1000.0, 1000.0, 3000.0],
            "AMT_CREDIT_LIMIT_ACTUAL": [10_000.0, 10_000.0, 10_000.0, 10_000.0],
            "AMT_DRAWINGS_ATM_CURRENT": [-200.0, 400.0, 0.0, 500.0],
            "AMT_DRAWINGS_CURRENT": [-100.0, 800.0, 1000.0, 1000.0],
            "AMT_INST_MIN_REGULARITY": [500.0, 500.0, 500.0, 500.0],
            "AMT_PAYMENT_TOTAL_CURRENT": [500.0, 1000.0, 500.0, 500.0],
            "CNT_DRAWINGS_ATM_CURRENT": [0.0, 1.0, 0.0, 1.0],
            "SK_DPD_DEF": [0, 0, 0, 3],
        }
    )

    # Installments:
    # - Includes orphan SK_ID_PREV=8888 for 100002 & penny AMT_INSTALMENT=0.05 guard check for 365243
    installments = pd.DataFrame(
        {
            "SK_ID_PREV": [7001, 7001, 8888, 8888],
            ID_COL: [365243, 365243, 100002, 100002],
            "NUM_INSTALMENT_VERSION": [1.0, 2.0, 1.0, 1.0],
            "NUM_INSTALMENT_NUMBER": [1, 2, 1, 2],
            "DAYS_INSTALMENT": [-100.0, -50.0, -400.0, -20.0],
            "DAYS_ENTRY_PAYMENT": [-90.0, -55.0, -395.0, -20.0],
            "AMT_INSTALMENT": [1000.0, 0.05, 500.0, 500.0],
            "AMT_PAYMENT": [800.0, 50.0, 500.0, 450.0],
        }
    )

    return {
        "application_train": app_train,
        "application_test": app_test,
        "bureau": bureau,
        "bureau_balance": bureau_balance,
        "previous_application": previous_application,
        "pos_cash": pos_cash,
        "credit_card": credit_card,
        "installments": installments,
    }


class TestHomeCreditFeatureEngineering(unittest.TestCase):
    def test_feature_manifest_counts(self) -> None:
        self.assertEqual(len(CORE_V1_FEATURES), 81)
        self.assertEqual(len(set(CORE_V1_FEATURES)), 81)
        self.assertEqual(len(EXTENDED_V2_FEATURES), len(set(EXTENDED_V2_FEATURES)))

    def test_end_to_end_core_and_extended_rules(self) -> None:
        tables = _make_synthetic_tables()
        train_df, test_df, audits = build_train_and_test_matrices(
            feature_set="extended_v2",
            raw_dir=None,
            tables=tables,
            chunksize=2,
        )

        # 1:1 customer grain & SK_ID_CURR == 365243 preserved
        self.assertEqual(list(train_df[ID_COL]), [365243, 100001, 100002, 100003])
        self.assertEqual(list(test_df[ID_COL]), [200001, 200002])
        self.assertIn(TARGET_COL, train_df.columns)
        self.assertNotIn(TARGET_COL, test_df.columns)

        r0 = train_df.set_index(ID_COL).loc[365243]
        r1 = train_df.set_index(ID_COL).loc[100001]
        r2 = train_df.set_index(ID_COL).loc[100002]
        r3 = train_df.set_index(ID_COL).loc[100003]
        rt0 = test_df.set_index(ID_COL).loc[200001]

        # Sentinel 365243 on DAYS_EMPLOYED only + canonical APP_ANNUITY_TO_INCOME scaling 1.0
        self.assertEqual(r0["APP_DAYS_EMPLOYED_ANOM"], 1)
        self.assertTrue(pd.isna(r0["APP_EMPLOYED_YEARS"]))
        self.assertTrue(pd.isna(r0["APP_EMPLOYED_TO_AGE_RATIO"]))
        self.assertEqual(r0["CODE_GENDER"], "__MISSING__")
        self.assertAlmostEqual(r0["APP_ANNUITY_TO_INCOME"], 24_000.0 / 120_000.0)

        # 17-row positive DAYS_CREDIT_UPDATE retained + linked bureau_balance + >= -11 window check
        self.assertEqual(audits["train"]["bureau"]["bureau_positive_credit_update_rows_preserved"], 1)
        self.assertEqual(r0["BUREAU_HAS_HISTORY"], 1)
        self.assertEqual(r0["BUREAU_LOAN_CNT"], 1)
        self.assertEqual(r0["BUREAU_ACTIVE_CNT"], 1)
        self.assertEqual(r0["BB_HAS_HISTORY"], 1)
        self.assertEqual(r0["BB_DPD_MAX"], 5.0)
        # -12 has STATUS='5', -5 has STATUS='1': exact 12m window >= -11 yields 1.0 (not 5.0)
        self.assertEqual(r0["BB_DPD_RECENT_12M_MAX"], 1.0)

        # Orphan bureau_balance count logged
        self.assertEqual(
            audits["train"]["bureau"]["bureau_balance_orphan_unique_sk_id_bureau_excluded"], 1
        )
        self.assertEqual(audits["train"]["bureau"]["bureau_balance_orphan_rows_excluded"], 2)

        # 'C'/'X'-only bureau_balance distinguishes BB_HAS_HISTORY=1 with BB_DPD_MAX=NaN
        self.assertEqual(rt0["BB_HAS_HISTORY"], 1)
        self.assertTrue(pd.isna(rt0["BB_DPD_MAX"]))

        # Active debt leverage: 0.0 when closed-only bureau (100001), NaN when all active debt null (100002), NaN when no bureau (100003)
        self.assertEqual(r1["BUREAU_ACTIVE_DEBT_TO_INCOME"], 0.0)
        self.assertTrue(pd.isna(r2["BUREAU_DEBT_SUM"]))
        self.assertTrue(pd.isna(r2["BUREAU_OVERDUE_SUM"]))
        self.assertTrue(pd.isna(r2["BUREAU_ACTIVE_DEBT_TO_INCOME"]))
        self.assertEqual(r3["BUREAU_HAS_HISTORY"], 0)
        self.assertEqual(r3["BUREAU_LOAN_CNT"], 0)
        self.assertTrue(pd.isna(r3["BUREAU_DEBT_SUM"]))

        # Previous application: term vs. revolving open termination counts
        self.assertEqual(r0["PREV_UNTERMINATED_TERM_CNT"], 1)
        self.assertEqual(r0["PREV_OPEN_REVOLVING_CNT"], 1)

        # Behavioral orphans preserved: 100002 has orphan POS (8888) and Installments (8888)
        self.assertEqual(r2["POS_HAS_HISTORY"], 1)
        self.assertEqual(r2["POS_CONTRACTS_NUNIQUE"], 1)
        self.assertEqual(r2["POS_REMAINING_INSTALMENTS_SUM"], 0.0)  # latest is Completed, so 0 active remaining
        self.assertEqual(r2["INST_HAS_HISTORY"], 1)

        # Negative credit card balance (-500 -> 0 util) & penny installment guard (0.05 skipped in ratio mean)
        self.assertAlmostEqual(r0["CC_UTILIZATION_MEAN"], (0.0 + 0.1) / 2.0)
        self.assertAlmostEqual(r0["CC_ATM_DRAWINGS_RATIO"], 400.0 / 800.0)
        self.assertAlmostEqual(r0["INST_PAYMENT_RATIO_MEAN"], 0.8)  # 50/0.05 skipped!

    def test_chunk_invariance_with_disk_csv(self) -> None:
        tables = _make_synthetic_tables()
        with tempfile.TemporaryDirectory() as tmp:
            tdir = Path(tmp)
            bb_p = tdir / "bb.csv"
            b_p = tdir / "b.csv"
            pa_p = tdir / "pa.csv"
            pos_p = tdir / "pos.csv"
            cc_p = tdir / "cc.csv"
            inst_p = tdir / "inst.csv"

            tables["bureau_balance"].to_csv(bb_p, index=False)
            tables["bureau"].to_csv(b_p, index=False)
            tables["previous_application"].to_csv(pa_p, index=False)
            tables["pos_cash"].to_csv(pos_p, index=False)
            tables["credit_card"].to_csv(cc_p, index=False)
            tables["installments"].to_csv(inst_p, index=False)

            inc = tables["application_train"].set_index(ID_COL)["AMT_INCOME_TOTAL"]

            b1, _ = build_bureau_features(b_p, bb_p, inc, chunksize=1)
            b2, _ = build_bureau_features(b_p, bb_p, inc, chunksize=100)
            assert_frame_equal(b1.sort_values(ID_COL).reset_index(drop=True), b2.sort_values(ID_COL).reset_index(drop=True))

            pa1, _ = build_previous_application_features(pa_p, chunksize=1)
            pa2, _ = build_previous_application_features(pa_p, chunksize=100)
            assert_frame_equal(pa1.sort_values(ID_COL).reset_index(drop=True), pa2.sort_values(ID_COL).reset_index(drop=True))

            p1, _ = build_pos_cash_features(pos_p, chunksize=1)
            p2, _ = build_pos_cash_features(pos_p, chunksize=100)
            assert_frame_equal(p1.sort_values(ID_COL).reset_index(drop=True), p2.sort_values(ID_COL).reset_index(drop=True))

            c1, _ = build_credit_card_features(cc_p, chunksize=1)
            c2, _ = build_credit_card_features(cc_p, chunksize=100)
            assert_frame_equal(c1.sort_values(ID_COL).reset_index(drop=True), c2.sort_values(ID_COL).reset_index(drop=True))

            i1, _ = build_installments_features(inst_p, chunksize=1)
            i2, _ = build_installments_features(inst_p, chunksize=100)
            assert_frame_equal(i1.sort_values(ID_COL).reset_index(drop=True), i2.sort_values(ID_COL).reset_index(drop=True))

    def test_preprocessors_and_storage_in_tempdir(self) -> None:
        tables = _make_synthetic_tables()
        train_df, test_df, audits = build_train_and_test_matrices(
            feature_set="core_v1", raw_dir=None, tables=tables
        )
        # EBM ColumnTransformer handles mixed numeric + string categoricals without ValueError or column drift
        ebm_prep = build_ebm_preprocessor(CORE_V1_FEATURES)
        x_tr_ebm = ebm_prep.fit_transform(train_df[list(CORE_V1_FEATURES)])
        x_te_ebm = ebm_prep.transform(test_df[list(CORE_V1_FEATURES)])
        self.assertEqual(list(x_tr_ebm.columns), list(x_te_ebm.columns))
        self.assertEqual(x_tr_ebm.shape[1], 81)
        self.assertFalse(x_tr_ebm.isna().any().any())

        # CatBoost input prep preserves categorical strings & numeric NaNs
        x_tr_cb, cat_cols = prepare_catboost_inputs(train_df, CORE_V1_FEATURES)
        self.assertEqual(len(cat_cols), 9)
        self.assertTrue(x_tr_cb["EXT_SOURCE_1"].isna().any())

        # Serialization uses csv.gz + json + joblib cleanly with separated labels
        with tempfile.TemporaryDirectory() as tmp:
            paths = save_processed_outputs(
                Path(tmp), train_df, test_df, audits, feature_set="core_v1"
            )
            for p in paths.values():
                self.assertTrue(p.exists())
            saved_x_tr = pd.read_csv(paths["train_csv_gz"], compression="gzip")
            saved_y_tr = pd.read_csv(paths["y_train_csv_gz"], compression="gzip")
            self.assertNotIn(TARGET_COL, saved_x_tr.columns)
            self.assertEqual(list(saved_y_tr.columns), [ID_COL, TARGET_COL])
            self.assertEqual(list(saved_x_tr[ID_COL]), list(saved_y_tr[ID_COL]))
            schema = json.loads(paths["schema_json"].read_text(encoding="utf-8"))
            self.assertEqual(schema["feature_count"], 81)

        with tempfile.TemporaryDirectory() as tmp2:
            summary = build_and_save_all_feature_sets(
                output_dir=Path(tmp2), raw_dir=None, tables=tables, chunksize=2
            )
            self.assertEqual(summary["train_rows"], 4)
            self.assertEqual(summary["test_rows"], 2)
            self.assertTrue((Path(tmp2) / "features_train_v2.csv.gz").exists())
            self.assertTrue((Path(tmp2) / "features_test_v2.csv.gz").exists())
            self.assertTrue((Path(tmp2) / "build_audit_metrics.json").exists())

    def test_validation_guards(self) -> None:
        tables = _make_synthetic_tables()
        # Duplicate ID check
        bad_tables = {k: v.copy() for k, v in tables.items()}
        bad_tables["application_train"] = pd.concat(
            [bad_tables["application_train"], bad_tables["application_train"].iloc[[0]]],
            ignore_index=True,
        )
        with self.assertRaises(FeatureValidationError):
            build_train_and_test_matrices(feature_set="core_v1", raw_dir=None, tables=bad_tables)

        # Future DAYS_CREDIT > 0 check
        bad_future = {k: v.copy() for k, v in tables.items()}
        bad_future["bureau"].loc[0, "DAYS_CREDIT"] = 5
        with self.assertRaises(FeatureValidationError):
            build_train_and_test_matrices(feature_set="core_v1", raw_dir=None, tables=bad_future)


if __name__ == "__main__":
    unittest.main()
