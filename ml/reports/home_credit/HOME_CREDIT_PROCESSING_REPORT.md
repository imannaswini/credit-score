# AVENOR — Phase 4.2: Home Credit Dataset Processing & Validation Report

**Project:** `D:\credit-score`  
**Raw Input:** `D:\credit-score\ml\datasets\raw\home_credit\`  
**Processed Output Directory:** `D:\credit-score\ml\datasets\processed\home_credit\`  
**Build Runtime:** `282.53 seconds` (~4m 43s) single streaming pass across all 7 raw CSV tables (`59.79M` rows)  
**Environment Memory Observation:** `16.08 GiB` RAM available pre-run (`31.76 GiB` total); post-build disk validation process peak working set `1,413.86 MiB` (streaming chunk size `2,000,000` rows; full-build peak not captured directly in the first run due to `ctypes` handle issue fixed prior to `--validate-only`)  
**Status:** All 12 mandatory checks **PASSED**. No models trained, no raw files altered, and no existing US Mortgage or Indian Loan-Approval pipelines modified.

---

## 1. Output Inventory & File Sizes

| File (`ml\datasets\processed\home_credit\`) | Rows × Cols / Role | Size (MiB) | Size (Bytes) |
|---|---|---:|---:|
| `features_train_v1.csv.gz` | Core V1 Training Matrix (`307,511 × 82`: `SK_ID_CURR` + `81` features, no `TARGET`) | 57.106 | 59,880,370 |
| `features_test_v1.csv.gz` | Core V1 Testing Matrix (`48,744 × 82`: `SK_ID_CURR` + `81` features) | 9.450 | 9,909,235 |
| `features_train_v2.csv.gz` | Extended V2 Training Matrix (`307,511 × 141`: `SK_ID_CURR` + `140` features, no `TARGET`) | 87.387 | 91,631,623 |
| `features_test_v2.csv.gz` | Extended V2 Testing Matrix (`48,744 × 141`: `SK_ID_CURR` + `140` features) | 15.104 | 15,837,200 |
| `y_train.csv.gz` | Training Labels (`307,511 × 2`: `SK_ID_CURR`, `TARGET`) | 0.701 | 734,748 |
| `fairness_metadata_train.csv.gz` | Protected Attribute Holdout (`307,511 × 2`: `SK_ID_CURR`, `CODE_GENDER`) | 2.102 | 2,203,927 |
| `fairness_metadata_test.csv.gz` | Protected Attribute Holdout (`48,744 × 2`: `SK_ID_CURR`, `CODE_GENDER`) | 0.346 | 362,521 |
| `feature_schema_v1.json` | Core V1 canonical feature ordering & numeric/categorical split | 0.004 | 4,652 |
| `feature_schema_v2.json` | Extended V2 canonical feature ordering & numeric/categorical split | 0.008 | 8,235 |
| `ebm_preprocessor_template_v1.joblib` | Fold-safe Core V1 EBM `ColumnTransformer` template | 0.002 | 2,343 |
| `ebm_preprocessor_template_v2.joblib` | Fold-safe Extended V2 EBM `ColumnTransformer` template | 0.004 | 3,778 |
| `build_audit_metrics.json` | Shared streaming & sanitation audit telemetry | 0.003 | 3,562 |
| `build_audit_metrics_v1.json` / `v2.json` | Version-specific build audit snapshots | 0.001 each | 1,516 / 1,521 |
| `validation_report.json` | Full post-write verification results | < 0.01 | — |

---

## 2. Streaming Audit & Exclusions

- **`application_train.csv`:** `307,511` rows (`TARGET = 0`: `282,686`, `TARGET = 1`: `24,825`); `DAYS_EMPLOYED == 365243` replaced column-wise (`55,374` rows); `CODE_GENDER == 'XNA'` mapped cleanly (`4` rows); real customer ID `SK_ID_CURR == 365243` preserved (`train_id_365243_present = true`).
- **`application_test.csv`:** `48,744` rows; `DAYS_EMPLOYED == 365243` replaced column-wise (`9,274` rows); `CODE_GENDER == 'XNA'`: `0`.
- **`bureau.csv` & `bureau_balance.csv`:** Read `1,716,428` bureau rows (`305,811` unique customers) and `27,299,925` bureau-balance rows (`817,395` unique `SK_ID_BUREAU`). All **`17` active loans with `DAYS_CREDIT_UPDATE > 0` were preserved** (only `DAYS_CREDIT_UPDATE` column excluded). **`43,041` orphan `SK_ID_BUREAU` groups (`3,120,184` rows)** lacking a parent in `bureau.csv` and lacking `SK_ID_CURR` were excluded without fabricating customer associations (`774,354` `SK_ID_BUREAU` matched).
- **`previous_application.csv`:** Read `1,670,214` rows (`338,857` unique customers); column-scoped `365243 -> NaN` applied across `DAYS_FIRST_DRAWING` (`934,444`), `DAYS_FIRST_DUE` (`40,645`), `DAYS_LAST_DUE_1ST_VERSION` (`93,864`), `DAYS_LAST_DUE` (`211,221`), and `DAYS_TERMINATION` (`225,913`).
- **Behavioral Orphan Preservation:** Aggregated directly on `SK_ID_CURR` across `POS_CASH_balance.csv` (`10,001,358` rows / `936,325` contracts / `337,252` customers), `credit_card_balance.csv` (`3,840,312` rows / `103,558` customers), and `installments_payments.csv` (`13,605,401` rows / `339,587` customers).

---

## 3. Mandatory Validation Checklist (All 12 Verified on Disk Outputs)

1. Training rows = `307,511` — **PASS**
2. Testing rows = `48,744` — **PASS**
3. Exactly one unique non-null row per `SK_ID_CURR` — **PASS** (`SK_ID_CURR == 365243` verified intact)
4. Zero train/test `SK_ID_CURR` overlap — **PASS**
5. Core V1 = `81` features (`82` cols with `SK_ID_CURR`) — **PASS**
6. Extended V2 = `140` features (`141` cols with `SK_ID_CURR`) — **PASS**
7. `TARGET` excluded from feature matrices & stored in `y_train.csv.gz` — **PASS**
8. Zero `+/-inf` values in all `train` and `test` matrices — **PASS**
9. Temporal bounds enforced (`<= 0`) with zero unintended leakage — **PASS**
10. Exact train/test feature names and column ordering match `feature_schema_v1.json` / `v2.json` — **PASS**
11. Missing-vs-zero semantics preserved — **PASS** (`44,020` unmatched bureau train rows hold `BUREAU_LOAN_CNT == 0` & `BUREAU_DEBT_SUM == NaN`; `46,341` closed-only bureau train rows hold `BUREAU_ACTIVE_DEBT_TO_INCOME == 0.0`; `2,375` `'C'/'X'`-only `bureau_balance` train rows hold `BB_HAS_HISTORY == 1` & `BB_DPD_MAX == NaN`)
12. All Phase 2.1/3.2 aggregation and orphan-isolation rules enforced — **PASS**

Stopping here before model training (Phase 5).
