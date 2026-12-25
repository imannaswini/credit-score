# AVENOR — Home Credit Default Risk Dataset Audit Report

**Scope:** Phase 2 Read-Only Dataset Profiling & Relational Analysis  
**Dataset Location:** `D:\credit-score\ml\datasets\raw\home_credit\`  
**Generated On:** 2026-12-14  
**Status:** Read-only analysis complete. No datasets, models, code, notebooks, packages, or MongoDB records were modified.

---

## 1. Dataset Overview

The raw dataset consists of 10 CSV files totaling **2,684,261,617 bytes (2.500 GiB)** and ~**59.79 million rows** across 8 relational tables, 1 column dictionary, and 1 competition submission template:

| File | Rows | Cols | Size (MiB) | Role |
| :--- | ---: | ---: | ---: | :--- |
| `application_train.csv` | 307,511 | 122 | 158.44 | Primary labelled training table (`TARGET` present) |
| `application_test.csv` | 48,744 | 121 | 25.34 | Unlabelled test set (`TARGET` absent) |
| `bureau.csv` | 1,716,428 | 17 | 162.14 | Prior credits reported to Credit Bureau |
| `bureau_balance.csv` | 27,299,925 | 3 | 358.19 | Monthly status histories of Credit Bureau loans |
| `previous_application.csv` | 1,670,214 | 37 | 386.21 | Historical Home Credit loan applications |
| `POS_CASH_balance.csv` | 10,001,358 | 8 | 374.51 | Monthly balance snapshots of previous POS/cash loans |
| `credit_card_balance.csv` | 3,840,312 | 23 | 404.91 | Monthly balance/drawings snapshots of previous credit cards |
| `installments_payments.csv` | 13,605,401 | 8 | 689.62 | Individual scheduled & actual installment payments |
| `HomeCredit_columns_description.csv` | 219 | 5 | 0.04 | Feature dictionary (`latin-1` encoded, 86 `Special` notes) |
| `sample_submission.csv` | 48,744 | 2 | 0.51 | Competition submission template (`TARGET = 0.5` placeholder) |

---

## 2. Target Analysis (`application_train.csv`)

- **Target Column:** `TARGET` (binary `int64`, 0 missing values).
- **Class Meaning (per `HomeCredit_columns_description.csv`):**
  - `TARGET = 0`: Loan repaid without qualifying early-payment difficulties (**282,686 rows**, **91.9271%**).
  - `TARGET = 1`: Client with payment difficulties (more than X days past due on at least one of the first Y installments of the loan) (**24,825 rows**, **8.0729%**).
- **Imbalance Ratio:** **11.3872 : 1** (`0 : 1`).
- **Recommended Evaluation Metrics for Imbalanced Classification:**
  1. **Primary Ranking Metric:** **ROC-AUC** (standard Home Credit benchmark metric; threshold-independent).
  2. **Imbalance-Sensitive Ranking Metric:** **PR-AUC / Average Precision** (more informative than accuracy for the 8.07% positive default class).
  3. **Probability Calibration:** **Brier Score** and reliability/calibration curves (essential because class weights distort raw predicted probabilities).
  4. **Thresholded Operating Metrics:** **Recall, Precision, F1-Score, Expected Cost / KS-Statistic** at tuned operating cutoffs rather than naive `0.5` accuracy.

---

## 3. Per-Table Data Quality Findings

### 3.1 `application_train.csv` & `application_test.csv`
- **Row/Column Counts & Dtypes:**
  - `application_train.csv`: `307,511 × 122` (`65 float64`, `41 int64`, `16 str`), `0` duplicate rows, `307,511` unique `SK_ID_CURR`.
  - `application_test.csv`: `48,744 × 121` (`65 float64`, `40 int64`, `16 str`), `0` duplicate rows, `48,744` unique `SK_ID_CURR`.
  - **Train/Test ID Overlap:** `0`. `application_test` `SK_ID_CURR` matches `sample_submission.csv` 1:1.
- **Missing Values:**
  - `67 / 122` columns in `train` and `64 / 121` columns in `test` contain missing values.
  - `41` columns in `train` (`29` in `test`) exceed **50% missing**, led by property/building normalized metrics (`COMMONAREA_*` 69.87%, `NONLIVINGAPARTMENTS_*` 69.43%, `FONDKAPREMONT_MODE` 68.39%, `LIVINGAPARTMENTS_*` 68.35%, `FLOORSMIN_*` 67.85%, `YEARS_BUILD_*` 66.50%), `OWN_CAR_AGE` (65.99%), and `EXT_SOURCE_1` (56.38% in train).
- **Constant & Near-Constant Columns (>=99.5% single value):**
  - `train` has `16` near-constant binary flags: `FLAG_MOBIL` (99.9997%), `FLAG_CONT_MOBILE` (99.8133%), and `FLAG_DOCUMENT_{2,4,7,9,10,11,12,13,14,15,17,19,20,21}`.
  - `test` has `18` constant/near-constant flags, including **11 strictly constant (100% single-value) columns**: `FLAG_DOCUMENT_{2,10,12,13,14,15,16,17,19,20,21}`.
- **Suspicious / Anomalous Values Verified:**
  - `DAYS_EMPLOYED == 365243` (positive sentinel representing ~1,000 years): **55,374 rows (18.01%)** in `train` and **9,274 rows (19.03%)** in `test`. Every single occurrence aligns with `ORGANIZATION_TYPE == 'XNA'` (`55,374` train / `9,274` test) and exhibits a markedly lower default rate (`5.40%` vs `8.66%` for employed applicants — likely retirees/pensioners). No other positive `DAYS_EMPLOYED` values exist (`0`).
  - `CODE_GENDER == 'XNA'`: `4` rows in `train`, `0` in `test`.
  - `AMT_INCOME_TOTAL`: range `25,650.0` to `117,000,000.0` in `train` (extreme income outlier vs test max `4,410,000.0`).
  - `OWN_CAR_AGE`: max `91.0` years (`train`) / `74.0` (`test`).
  - `OBS_30_CNT_SOCIAL_CIRCLE`: max `348.0` (`train`) / `354.0` (`test`).
  - `DAYS_BIRTH`: `-25,229` to `-7,489` (~20.5 to 69.1 years old) in `train`; `-25,195` to `-7,338` in `test`.

### 3.2 `bureau.csv` (`1,716,428 × 17`)
- **Dtypes:** `6 int64` (`SK_ID_CURR`, `SK_ID_BUREAU`, `DAYS_CREDIT`, `CREDIT_DAY_OVERDUE`, `CNT_CREDIT_PROLONG`, `DAYS_CREDIT_UPDATE`), `9 float64`, `2 str` (`CREDIT_ACTIVE`, `CREDIT_CURRENCY`).
- **Duplicate rows:** `0`. Unique keys: `305,811` `SK_ID_CURR`, `1,716,428` `SK_ID_BUREAU` (`SK_ID_BUREAU` is unique PK).
- **Missing Values:** `AMT_ANNUITY` (71.47%), `AMT_CREDIT_MAX_OVERDUE` (65.51%), `DAYS_ENDDATE_FACT` (36.92%), `AMT_CREDIT_SUM_LIMIT` (34.48%), `AMT_CREDIT_SUM_DEBT` (15.01%), `DAYS_CREDIT_ENDDATE` (6.15%), `AMT_CREDIT_SUM` (13 rows, ~0.00%).
- **Near-Constant:** `CREDIT_CURRENCY` (4 unique values, **99.918%** dominant currency).
- **Suspicious / Anomalous Values:**
  - `DAYS_CREDIT_UPDATE` max **`+372.0`** (positive update day relative to application date — requires temporal audit).
  - `DAYS_CREDIT_ENDDATE` spans **`-42,060.0` to `+31,199.0`** (~±115 years relative to application).
  - `DAYS_ENDDATE_FACT` min **`-42,023.0`**.
  - Negative debt/limit amounts: `AMT_CREDIT_SUM_DEBT` min **`-4,705,600.32`**, `AMT_CREDIT_SUM_LIMIT` min **`-586,406.115`**.
  - Extreme monetary values: `AMT_CREDIT_SUM` max `585,000,000.0`, `AMT_CREDIT_MAX_OVERDUE` max `115,987,185.0`, `AMT_ANNUITY` max `118,453,423.5`.

### 3.3 `bureau_balance.csv` (`27,299,925 × 3`)
- **Columns & Dtypes:** `SK_ID_BUREAU` (`int64`), `MONTHS_BALANCE` (`int64`, range `-96` to `0`), `STATUS` (`str`).
- **Missing Values / Duplicates:** `0` missing values, `0` duplicate rows (`approx_dup_rows = 0` via 64-bit row hash).
- **Keys:** `817,395` unique `SK_ID_BUREAU` values (no `SK_ID_CURR` column).

### 3.4 `previous_application.csv` (`1,670,214 × 37`)
- **Dtypes:** `1,670,214` unique `SK_ID_PREV` (PK), `338,857` unique `SK_ID_CURR`, `0` duplicate rows.
- **Missing Values:** `RATE_INTEREST_PRIMARY` and `RATE_INTEREST_PRIVILEGED` are **99.64% missing** (`1,664,263` rows); `AMT_DOWN_PAYMENT` / `RATE_DOWN_PAYMENT` (53.64%); `NAME_TYPE_SUITE` (49.12%); `DAYS_FIRST_DRAWING`, `DAYS_FIRST_DUE`, `DAYS_LAST_DUE_1ST_VERSION`, `DAYS_LAST_DUE`, `DAYS_TERMINATION`, `NFLAG_INSURED_ON_APPROVAL` (all 40.30% missing); `AMT_GOODS_PRICE` (23.08%); `AMT_ANNUITY` / `CNT_PAYMENT` (22.29%).
- **Near-Constant:** `NFLAG_LAST_APPL_IN_DAY` (99.6468% `1`).
- **Suspicious / Anomalous Values:**
  - `365243` sentinel appears heavily in all 5 relative date columns: `DAYS_FIRST_DRAWING` (`934,444`), `DAYS_LAST_DUE` (`211,221`), `DAYS_TERMINATION` (`225,913`), `DAYS_LAST_DUE_1ST_VERSION` (`93,864`), `DAYS_FIRST_DUE` (`40,645`).
  - Minor negative values: `AMT_DOWN_PAYMENT` (`-0.9`), `RATE_DOWN_PAYMENT` (`-1.5e-5`), `SELLERPLACE_AREA` (`-1.0` placeholder vs max `4,000,000.0`).

### 3.5 `POS_CASH_balance.csv` (`10,001,358 × 8`)
- **Keys & Quality:** `337,252` unique `SK_ID_CURR`, `936,325` unique `SK_ID_PREV`, `0` duplicate rows.
- **Missing Values:** `CNT_INSTALMENT` (`26,071`, 0.26%), `CNT_INSTALMENT_FUTURE` (`26,087`, 0.26%).
- **Ranges:** `MONTHS_BALANCE` (`-96` to `-1`), `SK_DPD` (`0` to `4,231`), `SK_DPD_DEF` (`0` to `3,595`).

### 3.6 `credit_card_balance.csv` (`3,840,312 × 23`)
- **Keys & Quality:** `103,558` unique `SK_ID_CURR`, `104,307` unique `SK_ID_PREV`, `0` duplicate rows.
- **Missing Values:** `AMT_PAYMENT_CURRENT` (20.0%), drawing amounts/counts (`ATM`, `OTHER`, `POS` each 19.52%), `AMT_INST_MIN_REGULARITY` and `CNT_INSTALMENT_MATURE_CUM` (7.95%).
- **Schema / Anomaly Notes:**
  - Column spelling quirk: **`AMT_RECIVABLE`** (missing `'E'`, distinct from `AMT_RECEIVABLE_PRINCIPAL` and `AMT_TOTAL_RECEIVABLE`).
  - Negative balances (`AMT_BALANCE` min `-420,250.185`, credit overpayments) and negative drawing adjustments (`AMT_DRAWINGS_ATM_CURRENT` min `-6,827.31`, `AMT_DRAWINGS_CURRENT` min `-6,211.62`). Max `SK_DPD` `3,260`.

### 3.7 `installments_payments.csv` (`13,605,401 × 8`)
- **Keys & Quality:** `339,587` unique `SK_ID_CURR`, `997,752` unique `SK_ID_PREV`, `0` duplicate rows.
- **Missing Values:** `DAYS_ENTRY_PAYMENT` and `AMT_PAYMENT` each missing in `2,905` rows (0.02%).
- **Ranges:** `DAYS_INSTALMENT` (`-2,922` to `-1`), `DAYS_ENTRY_PAYMENT` (`-4,921` to `-1`), `AMT_INSTALMENT` / `AMT_PAYMENT` (`0.0` to `3,771,487.845`), `NUM_INSTALMENT_VERSION` (`0.0` to `178.0`).

---

## 4. Relational Structure & Key Integrity Audit

All 6 auxiliary tables were cross-checked against all `356,255` unique customer IDs (`307,511` train + `48,744` test):

| Relationship | Cardinality | Matched Keys | Orphans Found | Critical Engineering Finding |
| :--- | :---: | :---: | :---: | :--- |
| `bureau` → `application_{train\|test}` (`SK_ID_CURR`) | **Many-to-One** | `263,491` train (`85.7%`) + `42,320` test (`86.8%`) | **0** `SK_ID_CURR` orphans | Clean coverage (`85.8%` overall). |
| `bureau_balance` → `bureau` (`SK_ID_BUREAU`) | **Many-to-One** | `774,354` `SK_ID_BUREAU` matched | **43,041** `SK_ID_BUREAU` orphans (`5.27%`) | `bureau_balance` lacks `SK_ID_CURR`; 43,041 orphan bureau records cannot map to customers via `bureau.csv`. |
| `previous_application` → `application_{train\|test}` (`SK_ID_CURR`) | **Many-to-One** | `291,057` train (`94.6%`) + `47,800` test (`98.1%`) | **0** `SK_ID_CURR` orphans | Very high coverage across train and test. |
| `POS_CASH_balance` → `previous_application` (`SK_ID_PREV`) & `application` (`SK_ID_CURR`) | **Many-to-One** | `289,444` train + `47,808` test (`SK_ID_CURR`); `898,903` `SK_ID_PREV` | `0` `SK_ID_CURR` orphans; **37,422** `SK_ID_PREV` orphans (`4.00%`) | Aggregate **directly by `SK_ID_CURR`** (never inner-join through `previous_application`). |
| `credit_card_balance` → `previous_application` & `application` | **Many-to-One** | `86,905` train + `16,653` test (`SK_ID_CURR`); `92,935` `SK_ID_PREV` | `0` `SK_ID_CURR` orphans; **11,372** `SK_ID_PREV` orphans (`10.90%`) | ~29.1% of applicants hold credit cards; aggregate **directly by `SK_ID_CURR`**. |
| `installments_payments` → `previous_application` & `application` | **Many-to-One** | `291,643` train + `47,944` test (`SK_ID_CURR`); `958,905` `SK_ID_PREV` | `0` `SK_ID_CURR` orphans; **38,847** `SK_ID_PREV` orphans (`3.89%`) | Aggregate **directly by `SK_ID_CURR`** (and compute installment ratios per row before grouping). |

**Recommended Customer-Level Aggregation Plan (Future Phase):**
1. Aggregate `bureau_balance.csv` by `SK_ID_BUREAU` (status counts, worst delinquency, recent 12m/24m DPD, active duration) → left-join onto `bureau.csv` on `SK_ID_BUREAU` → aggregate `bureau.csv` by `SK_ID_CURR` (active vs closed credits, total debt/credit ratios, overdue sums, credit duration).
2. Aggregate `previous_application.csv` directly by `SK_ID_CURR` (approved/refused/canceled counts & ratios, `AMT_CREDIT / AMT_APPLICATION`, days since last decision).
3. Aggregate `POS_CASH_balance.csv`, `credit_card_balance.csv`, and `installments_payments.csv` **directly by `SK_ID_CURR`** (plus per-`SK_ID_PREV` summary stats collapsed to `SK_ID_CURR` where helpful) so the `87,641` orphan `SK_ID_PREV` histories are never lost.
4. Left-join all customer-level summary blocks onto `application_{train|test}` on `SK_ID_CURR`, creating explicit count/presence flags for missing auxiliary history.

---

## 5. Feature Suitability Classification (`122` Application Columns + Auxiliary Blocks)

- **Identifiers & Non-Predictive Metadata (Exclude from Features):** `SK_ID_CURR` (also verify `WEEKDAY_APPR_PROCESS_START`, `HOUR_APPR_PROCESS_START` operational timing effects).
- **Target:** `TARGET`.
- **Demographic & Household Information:** `CODE_GENDER`, `CNT_CHILDREN`, `CNT_FAM_MEMBERS`, `NAME_FAMILY_STATUS`, `NAME_EDUCATION_TYPE`, `NAME_HOUSING_TYPE`, `NAME_TYPE_SUITE`, `DAYS_BIRTH`, `FLAG_OWN_CAR`, `OWN_CAR_AGE`, `FLAG_OWN_REALTY`, `REGION_POPULATION_RELATIVE`, `REGION_RATING_CLIENT`, `REGION_RATING_CLIENT_W_CITY`, geographic mismatch flags (`REG_*`, `LIVE_*`), and 44 normalized building/property quality descriptors (`APARTMENTS_*` through `EMERGENCYSTATE_MODE`).
- **Employment Information:** `NAME_INCOME_TYPE`, `DAYS_EMPLOYED` (replace `365243` anomaly with `NaN` + explicit binary indicator), `OCCUPATION_TYPE`, `ORGANIZATION_TYPE`.
- **Income & Loan/Financial Request Information:** `NAME_CONTRACT_TYPE`, `AMT_INCOME_TOTAL`, `AMT_CREDIT`, `AMT_ANNUITY`, `AMT_GOODS_PRICE` (enables derived domain ratios: `AMT_CREDIT / AMT_INCOME_TOTAL`, `AMT_ANNUITY / AMT_INCOME_TOTAL`, `AMT_CREDIT / AMT_GOODS_PRICE`).
- **Contact / Application Verification Flags:** `FLAG_MOBIL`, `FLAG_EMP_PHONE`, `FLAG_WORK_PHONE`, `FLAG_CONT_MOBILE`, `FLAG_PHONE`, `FLAG_EMAIL`, `DAYS_REGISTRATION`, `DAYS_ID_PUBLISH`, `DAYS_LAST_PHONE_CHANGE`, `FLAG_DOCUMENT_2..21` (`11` document flags are 100% constant in test and offer zero test discrimination).
- **External Credit Scores & Inquiries:** `EXT_SOURCE_1` (56.4% missing, `r = -0.1553`), `EXT_SOURCE_2` (`r = -0.1605`), `EXT_SOURCE_3` (`r = -0.1789`), plus `AMT_REQ_CREDIT_BUREAU_{HOUR,DAY,WEEK,MON,QRT,YEAR}`, and social-circle defaults `OBS_30_*`, `DEF_30_*`, `OBS_60_*`, `DEF_60_*`.
- **Existing Credit Bureau History:** `bureau.csv` + `bureau_balance.csv` (external active debt, credit utilization, overdue balances, bureau delinquency sequences).
- **Previous Home Credit Behaviour & Repayment:** `previous_application.csv`, `POS_CASH_balance.csv`, `credit_card_balance.csv`, `installments_payments.csv` (approval vs refusal history, payment timing `DAYS_ENTRY_PAYMENT - DAYS_INSTALMENT`, underpayment `AMT_PAYMENT / AMT_INSTALMENT`, DPD history, card utilization).

---

## 6. Leakage Risks & Production-Exclusion Considerations

1. **Temporal / Future-Date Audit (`DAYS_CREDIT_UPDATE > 0` in `bureau.csv`):** Some bureau update timestamps exceed `0` (up to `+372` days relative to the application). Because positive `DAYS_*` means *after* the current application snapshot, future bureau updates/closed outcomes (`DAYS_ENDDATE_FACT`, `DAYS_CREDIT_UPDATE > 0`) must be inspected and filtered (`<= 0`) if building strictly point-in-time underwriting features.
2. **Pre-Application Timing Signals vs. Internal Leakage (`application_{train|test}`):** `DAYS_LAST_PHONE_CHANGE`, `FLAG_DOCUMENT_*` (`11` zero-variance flags in `test`), `WEEKDAY_APPR_PROCESS_START`, and `HOUR_APPR_PROCESS_START` can capture institution/channel collection artifacts rather than borrower creditworthiness. Verify stability across `train` vs `test` before production deployment.
3. **Dataset-Specific Opaque Features Not Available for Real Borrowers (`EXT_SOURCE_1/2/3` & Housing Averages):** Normalized external scores `EXT_SOURCE_1/2/3` are the strongest univariate predictors, and the 44 housing metrics have ~50–70% missingness. Neither `EXT_SOURCE_1/2/3` nor 44 anonymized Czech/European building metrics map directly to real-time Indian retail borrowers without dedicated imputation or separate input schemas.
4. **Protected Attributes & Fairness Governance:** `CODE_GENDER` and age (`DAYS_BIRTH`) exist in `application_{train|test}`; under fair-lending policies, assess whether protected attributes should be excluded from model inputs while retained for out-of-sample fairness auditing.
5. **Cross-Table Aggregations Without Target Leakage:** Never compute target-encoded statistics (`TARGET` means) across full `application_train` before CV splitting; any target encoding must occur strictly inside each training fold.

---

## 7. Modelling Recommendations (Evidence vs. Recommendations)

- **Baseline Strategy (Recommended):** Start with a clean **application-only baseline** (`application_train.csv` sanitized + domain ratios like credit-to-income, annuity-to-income, credit-to-goods, employed-to-birth ratio, `DAYS_EMPLOYED == 365243` NaN fix) evaluated via stratified CV, then add relational customer-level aggregations table by table and verify genuine out-of-fold ROC-AUC & PR-AUC lift.
- **CatBoost Strategy (Recommended):**
  - Native categorical support on `str` columns (fill `NaN` with `"__MISSING__"`), native `NaN` handling for continuous columns (crucial given >50% missingness on 41 cols + non-cardholder nulls).
  - Use `eval_metric="AUC"`, `loss_function="Logloss"`, early stopping on validation folds, and test `scale_pos_weight` / `auto_class_weights="Balanced"` vs un-weighted + post-hoc calibration (Platt/isotonic on validation fold).
- **EBM (`ExplainableBoostingClassifier`) Strategy (Recommended):**
  - EBM requires bounded/compact feature sets for fast CPU inference (`interactions=0` or `interactions=10` on top 30–60 curated/aggregated features after median/missing imputation) — feeding 500+ raw aggregated columns into EBM significantly increases memory and bag training time.
  - Because EBM expects imputed numerical inputs cleanly, maintain explicit `SimpleImputer` + missingness indicator flags for high-missing features (`EXT_SOURCE_1`, bureau/card aggregates).
- **Validation Strategy (Recommended):**
  - Use **5-fold `StratifiedKFold(shuffle=True, random_state=42)`** on `SK_ID_CURR` (1 row per customer, zero customer overlap across folds).
  - Reserve an untouchable **stratified hold-out split** (e.g., 80% dev CV / 20% final hold-out) for final probability calibration, threshold selection, and fairness evaluation (`CODE_GENDER`, age brackets).
- **Imbalance & Calibration (Recommended):** Report uncalibrated ranking (`ROC-AUC`, `PR-AUC`) alongside **calibrated probability metrics (`Brier Score`, reliability curves)** if predicted PDs are shown in underwriting workflows.
- **Explainability & Fairness (Recommended):** Use **TreeSHAP** for CatBoost, **exact additive term contributions** for EBM, and **Fairlearn** group disparity metrics across `CODE_GENDER` and derived age cohorts (noting dataset currency/geography differs from Indian bank portfolios).

---

## 8. Limitations & Unresolved Questions

1. **Test Set Ground Truth Unavailable:** `application_test.csv` (`48,744` rows) has no `TARGET` column (`sample_submission.csv` has dummy `0.5`), so all local supervised evaluation relies on stratified splits of `application_train.csv`.
2. **Orphan `SK_ID_BUREAU` Records:** `43,041` bureau IDs in `bureau_balance.csv` lack parents in `bureau.csv` and lack `SK_ID_CURR`, so they cannot be linked to applicants.
3. **Anonymous Units & Time Horizon:** `DAYS_*` features are relative integers without calendar dates, precluding out-of-time validation splits; monetary amounts (`AMT_*`) reflect historical Home Credit dataset units rather than Indian INR.
4. **Positive `DAYS_CREDIT_UPDATE` Values:** Presence of `DAYS_CREDIT_UPDATE` up to `+372` requires investigation in Phase 3 to verify whether clamping or filtering (`<= 0`) changes model behavior.
5. **Production Schema Alignment:** Future AVENOR integration will require deciding whether the backend serves a full Home Credit contract (standalone risk benchmark) or a curated Indian-compatible subset, completely isolated from `archit_loan` and `Loan_Default`.

---

## 9. Confirmation of Read-Only Safety

- **Modified existing files:** None (only this report [HOME_CREDIT_DATASET_AUDIT.md](file:///d:/credit-score/ml/reports/home_credit/HOME_CREDIT_DATASET_AUDIT.md) was created).
- **Trained models / processed datasets / notebook changes / backend or frontend edits / package installs / MongoDB changes:** None.

**Stopping here as instructed. Awaiting your approval before proceeding to preprocessing or any code/model work.**
