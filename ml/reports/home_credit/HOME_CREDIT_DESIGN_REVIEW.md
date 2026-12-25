# AVENOR — Phase 3.1: Critical Review of Home Credit Feature Engineering Design

**Project:** `D:\credit-score`  
**Reviewed Document:** [HOME_CREDIT_FEATURE_ENGINEERING_DESIGN.md](file:///D:/credit-score/ml/reports/home_credit/HOME_CREDIT_FEATURE_ENGINEERING_DESIGN.md)  
**Supporting Audits:** [HOME_CREDIT_DATASET_AUDIT.md](file:///D:/credit-score/ml/reports/home_credit/HOME_CREDIT_DATASET_AUDIT.md), [HOME_CREDIT_REFERENTIAL_INTEGRITY.md](file:///D:/credit-score/ml/reports/home_credit/HOME_CREDIT_REFERENTIAL_INTEGRITY.md)  
**Review Mode:** Strictly Read-Only (raw CSV verification + `backend\.venv` inspection only; no design docs, code, data, dependencies, or models modified).

---

## 1. Executive Verdict

The overall customer-grain architecture (`1:1` on `SK_ID_CURR`), Phase 2.1 orphan-handling rules, and isolated `home_credit/` workspace design are **strategically sound**, but the specification contains **6 concrete defects (`Must be corrected`)** and **4 ambiguities (`Needs clarification`)** that would fail execution, misrepresent data semantics, or break CV/environment compatibility in Phase 4 if implemented as written.

### Summary Scorecard

| # | Review Area | Classification | Primary Sections / Features |
|---|---|---|---|
| 1 | Excluding the 17 `bureau.csv` rows with `DAYS_CREDIT_UPDATE > 0` | **Must be corrected** | Sec 3.2 (#3), Sec 3.3 (Tier C), Sec 4.2, Sec 4.3 |
| 2 | `365243` sentinel handling across tables | **Must be corrected** (+ clarification) | Sec 3.2 (#1–#2), Sec 4.1 (`DAYS_EMPLOYED`), Sec 4.4 (`PREV_UNTERMINATED_CNT`) |
| 3 | Core V1 (79 features) definitions & CatBoost/EBM suitability | **Must be corrected** | Sec 4.1 (`APP_ANNUITY_TO_INCOME`), Sec 4.6, Sec 4.7, Sec 5.2, Sec 6.1 |
| 4 | Auxiliary-table history preservation | **Approved** (with minor note) | Sec 2, Sec 4.2–4.7 |
| 5 | Temporal leakage & target leakage prevention | **Needs clarification** (conditional on #1) | Sec 3.2 (#5), Sec 5.1, Sec 5.2 |
| 6 | Train/test parity & cross-validation design | **Must be corrected** | Sec 3.2 (#5), Sec 5.1, Sec 5.2 (`SimpleImputer(add_indicator=True)`) |
| 7 | Missing history vs. zero values vs. unavailable values | **Must be corrected** | Sec 4 (`BUREAU_*_SUM`, `BB_DPD_MAX`, `BUREAU_OVERDUE_SUM`, `INST_PAYMENT_DIFF_SUM`) |
| 8 | Compatibility with existing AVENOR ML environment | **Must be corrected** (architecture **Approved**) | Sec 7 (`ml/src/home_credit/fairness/fairlearn_audit.py`), Sec 8 (`*.parquet`) |

---

## 2. Detailed Findings by Review Area

### 2.1 Exclusion of the 17 `bureau.csv` Rows with `DAYS_CREDIT_UPDATE > 0` — **Must be corrected**

- **Design Reference:** Section 3.2 item 3, Section 3.3 (Tier C), Section 4.2, Section 4.3 (`bureau_eligible = bureau[bureau["DAYS_CREDIT_UPDATE"] <= 0]`).
- **Observed Data Semantics (Verified on `bureau.csv` + `bureau_balance.csv` + `HomeCredit_columns_description.csv`):**
  - `HomeCredit_columns_description.csv` defines `DAYS_CREDIT_UPDATE` as: *"How many days before loan application did last information about the Credit Bureau credit come"*.
  - All `17` rows with `DAYS_CREDIT_UPDATE > 0` belong strictly to `application_train.csv` (`17` train, `0` test).
  - Every single one of those `17` rows is a legitimate pre-application **`Active`** loan (`DAYS_CREDIT` between `-2,555` and `-87`, `CREDIT_DAY_OVERDUE == 0`, `DAYS_ENDDATE_FACT == NaN`, `DAYS_CREDIT_ENDDATE` `+112` to `+4,005`), carrying large outstanding balances (`AMT_CREDIT_SUM_DEBT` between `466,407.0` and `7,456,589.55`).
  - Sixteen rows have `DAYS_CREDIT_UPDATE` between `+10` and `+23` days (minor post-snapshot bureau refresh lag), and one row is `+372`.
  - Crucially, those `17` `SK_ID_BUREAU` records also link to **`102` historical monthly rows in `bureau_balance.csv`** (`MONTHS_BALANCE <= 0`).
- **Reasoning:** Dropping the entire row via `bureau[bureau["DAYS_CREDIT_UPDATE"] <= 0]` is **not justified**. It deletes valid pre-`t=0` active credit accounts (`BUREAU_LOAN_CNT`, `BUREAU_ACTIVE_CNT`, `BUREAU_DAYS_CREDIT_MIN/MAX`) solely for training customers (`0` test rows affected) and artificially disconnects `102` valid `bureau_balance.csv` rows.
- **Recommended Correction:**
  1. **Retain all 17 rows** in `bureau.csv` so `BUREAU_LOAN_CNT`, `BUREAU_ACTIVE_CNT`, `BUREAU_DAYS_CREDIT_*`, and `SK_ID_BUREAU -> bureau_balance` links remain intact.
  2. Treat `DAYS_CREDIT_UPDATE > 0` at **column level** (exclude/mask `DAYS_CREDIT_UPDATE` itself, which is already absent from Core V1 and Extended V2; optionally run a sensitivity check masking `AMT_CREDIT_SUM_DEBT` on those 17 rows vs. retaining it, noting there is no `TARGET` leakage since `CREDIT_DAY_OVERDUE == 0` and `CREDIT_ACTIVE == 'Active'` on all 17 rows).

---

### 2.2 Handling of `365243` Sentinel Values — **Must be corrected** (+ **Needs clarification**)

- **Design Reference:** Section 3.2 items 1–2, Section 4.1 (`APP_EMPLOYED_YEARS`, `APP_DAYS_EMPLOYED_ANOM`), Section 4.4 (`PREV_UNTERMINATED_CNT`).
- **Observed Data Semantics (Verified across all 7 tables):**
  - `DAYS_EMPLOYED == 365243` appears in `55,374` train rows and `9,274` test rows (and zero other positive `DAYS_EMPLOYED` values exist).
  - `previous_application.csv` has `365243` in `DAYS_FIRST_DRAWING` (`934,444`), `DAYS_FIRST_DUE` (`40,645`), `DAYS_LAST_DUE_1ST_VERSION` (`93,864`), `DAYS_LAST_DUE` (`211,221`), and `DAYS_TERMINATION` (`225,913`). All `225,913` `DAYS_TERMINATION == 365243` entries occur exclusively when `NAME_CONTRACT_STATUS == 'Approved'` (`Canceled`, `Refused`, and `Unused offer` are 100% `NaN`).
  - `bureau_balance.csv` and `credit_card_balance.csv` contain `0` occurrences of `365243`.
  - **Critical Discovery:** **`SK_ID_CURR == 365243` is a genuine customer ID**, occurring `1` time in `application_train.csv`, `8` times in `bureau.csv`, `1` time in `previous_application.csv`, `14` times in `POS_CASH_balance.csv`, and `12` times in `installments_payments.csv`!
- **Reasoning:**
  - **Must be corrected:** The design does not state that sentinel replacement must be strictly column-scoped. A naive DataFrame-wide `.replace(365243, np.nan)` in Python would silently corrupt `SK_ID_CURR == 365243`, breaking joins and triggering the primary-key null assertion!
  - **Needs clarification:** In `previous_application.csv`, `DAYS_TERMINATION == 365243` includes ongoing term loans as well as approved revolving lines (where no fixed termination exists). Clarify whether `PREV_UNTERMINATED_CNT` covers all `Approved` rows with `DAYS_TERMINATION == 365243` or restricts to non-revolving/drawn contracts.
- **Recommended Correction:** Specify an explicit allowlist of date columns eligible for `365243 -> NaN` (`DAYS_EMPLOYED`, `DAYS_FIRST_DRAWING`, `DAYS_FIRST_DUE`, `DAYS_LAST_DUE_1ST_VERSION`, `DAYS_LAST_DUE`, `DAYS_TERMINATION`) and assert `SK_ID_CURR`, `SK_ID_BUREAU`, and `SK_ID_PREV` are never modified.

---

### 2.3 Core V1 (79 Features) Definitions & CatBoost / EBM Suitability — **Must be corrected**

- **Design Reference:** Section 4.1 (`APP_ANNUITY_TO_INCOME`), Section 4.6 (`CC_UTILIZATION_*`, `CC_ATM_DRAWINGS_RATIO`), Section 4.7 (`INST_PAYMENT_RATIO_MEAN`), Section 5.2, Section 6.1.
- **Findings:**
  1. **`APP_ANNUITY_TO_INCOME` has an ambiguous formula (`Must be corrected`):** Section 4.1 specifies `"(AMT_ANNUITY * 12) / AMT_INCOME_TOTAL or AMT_ANNUITY / AMT_INCOME_TOTAL"`. An architecture specification cannot leave a 12x scaling ambiguity.
  2. **EBM categorical & missing-value pipeline crashes as written (`Must be corrected`):** Core V1 contains **9** string categorical features (`NAME_CONTRACT_TYPE`, `NAME_INCOME_TYPE`, `NAME_EDUCATION_TYPE`, `NAME_FAMILY_STATUS`, `NAME_HOUSING_TYPE`, `OCCUPATION_TYPE` [~18 levels], `ORGANIZATION_TYPE` [**58 levels**], `FLAG_OWN_CAR`, `FLAG_OWN_REALTY`). Section 5.2 prescribes `SimpleImputer(strategy="median", add_indicator=True)` for EBM without splitting numeric vs. categorical columns. Verified directly in `backend/.venv`: running `SimpleImputer(strategy="median")` on mixed DataFrames fails immediately with `ValueError: Cannot use median strategy with non-numeric data`. While `interpret 0.7.8` handles `"__MISSING__"` strings + numerical `NaN` natively, leaving `NaN` in EBM emits missing-value visualization warnings and high-cardinality `ORGANIZATION_TYPE` (58 categories) increases EBM bin/interaction memory.
  3. **Unguarded ratio spikes and negative balances (`Must be corrected`):**
     - `credit_card_balance.csv` contains negative `AMT_BALANCE` (`min -420,250.185`, overpayments) and negative drawing reversals (`AMT_DRAWINGS_ATM_CURRENT min -6,827.31`, `AMT_DRAWINGS_CURRENT min -6,211.62`). Without clamping numerators (`np.maximum(..., 0)`) before computing `CC_UTILIZATION_MEAN`, `CC_UTILIZATION_MAX`, or `CC_ATM_DRAWINGS_RATIO`, ratios can turn negative or invert sign when both numerator and denominator are negative.
     - `installments_payments.csv` has fractional `AMT_INSTALMENT` values near `0`, causing `AMT_PAYMENT / AMT_INSTALMENT` in `INST_PAYMENT_RATIO_MEAN` to blow up to `10^5+`, degrading EBM histogram binning.
  4. **12-month window off-by-one (`Needs clarification`):** `bureau_balance.MONTHS_BALANCE` spans `-96..0`, so `>= -12` spans **13** months (`-12..0`), whereas `POS_CASH_balance` and `credit_card_balance` span `-96..-1` (`>= -12` spans **12** months).
- **Recommended Corrections:**
  - Pick one canonical `APP_ANNUITY_TO_INCOME` formula (recommend `AMT_ANNUITY / AMT_INCOME_TOTAL` directly matching Home Credit's raw annual/annuity scale, or document `* 12.0` explicitly as a monthly-annuity assumption).
  - For EBM, separate numeric (`SimpleImputer(strategy="median")`) and categorical (`fill_value="__MISSING__"`) pipelines via `ColumnTransformer`, or rely on `interpret 0.7.8` native categorical handling with explicit numeric imputation (never applying median imputation to strings), and evaluate `ORGANIZATION_TYPE` grouping / `interactions=0` benchmarks.
  - Floor `AMT_DRAWINGS_*` at `0` for `CC_ATM_DRAWINGS_RATIO`; guard `INST_PAYMENT_RATIO_MEAN` against tiny denominators (e.g., require `AMT_INSTALMENT >= 1.0` or clip ratio/compute `SUM(AMT_PAYMENT) / SUM(AMT_INSTALMENT)` alongside clipped mean); optionally cap negative `CC_UTILIZATION` at `0` while keeping raw `CC_BALANCE_MEAN`.
  - Standardize `BB_DPD_RECENT_12M_*` to `MONTHS_BALANCE >= -11` (12 monthly points `-11..0`) or rename to `13M`.

---

### 2.4 Auxiliary-Table History Preservation — **Approved** (with minor note)

- **Design Reference:** Section 2, Sections 4.2–4.7.
- **Verification:** Consistent with Phase 2.1:
  - `bureau.csv` and `previous_application.csv` have `0` `SK_ID_CURR` orphans and aggregate cleanly on `SK_ID_CURR`.
  - `POS_CASH_balance.csv`, `credit_card_balance.csv`, and `installments_payments.csv` aggregate **directly on `SK_ID_CURR`**, preserving `340,561` (`3.4051%`), `1,082,816` (`28.1960%`), and `1,250,826` (`9.1936%`) rows whose `SK_ID_PREV` is absent from `previous_application.csv`.
  - `bureau_balance.csv` aggregates by `SK_ID_BUREAU` first and left-joins onto `bureau.csv`, properly excluding and logging the `43,041` unlinkable orphan `SK_ID_BUREAU` groups (`3,120,184` rows) without fabricating customer mappings.
- **Minor Note:** Applying Correction #1 (`DAYS_CREDIT_UPDATE > 0`) is required so those `102` valid `bureau_balance` rows are not accidentally dropped.

---

### 2.5 Temporal Leakage & Target Leakage Prevention — **Needs clarification** (conditional on Correction #1)

- **Design Reference:** Section 3, Section 4, Section 5.
- **Verification:**
  - All auxiliary tables (`bureau.DAYS_CREDIT <= 0`, `bureau.DAYS_ENDDATE_FACT <= 0`, `bureau_balance.MONTHS_BALANCE <= 0`, `previous_application.DAYS_DECISION <= -1`, `POS_CASH_balance.MONTHS_BALANCE <= -1`, `credit_card_balance.MONTHS_BALANCE <= -1`, `installments_payments.{DAYS_INSTALMENT, DAYS_ENTRY_PAYMENT} <= -1`) contain strictly pre-application history, except the `17` `bureau.DAYS_CREDIT_UPDATE > 0` rows addressed in Finding 2.1.
  - Scheduled future end dates (`bureau.DAYS_CREDIT_ENDDATE > 0` and `previous_application.DAYS_LAST_DUE_1ST_VERSION > 0`) are legitimately distinguished from post-outcome leakage.
  - All aggregations are strictly `groupby("SK_ID_CURR")`; no cross-customer target statistics exist.
- **Needs Clarification:** Section 3.2 item 5 cites zero variance in `application_test.csv` (`11` `FLAG_DOCUMENT_*` columns) as justification for dropping document flags. Even though unsupervised, feature eligibility criteria must be defined **solely from `application_train.csv`** (e.g., drop flags with `>= 99.5%` dominant-class frequency in `train`, which already removes all 11 flags plus 5 near-constant train flags without inspecting `test`).

---

### 2.6 Train/Test Feature Parity & Cross-Validation Design — **Must be corrected**

- **Design Reference:** Section 5.1 (`feature_schema.json`), Section 5.2 (`80/20` holdout + `5-fold StratifiedKFold`, `SimpleImputer(..., add_indicator=True)`).
- **Verified Strengths (Approved):**
  - Stratifying `246,009` development (`80%`) / `61,502` holdout (`20%`) and running `5-fold StratifiedKFold(shuffle=True, random_state=42)` on `SK_ID_CURR` is appropriate because `DAYS_*` are relative offsets without calendar timestamps.
  - Zero unseen categories exist in `application_test.csv` relative to `application_train.csv` across all 16 raw categorical columns (`CODE_GENDER == 'XNA'` occurs `4` times in train, `0` in test).
- **Defect (`Must be corrected`):**
  - Observed on `application_train.csv` vs `application_test.csv`: `AMT_GOODS_PRICE` (`278` nulls in train, `0` in test), `CNT_FAM_MEMBERS` (`2` in train, `0` in test), and `DAYS_LAST_PHONE_CHANGE` (`1` in train, `0` in test) have tiny or zero missingness in some folds!
  - Using `SimpleImputer(strategy="median", add_indicator=True)` inside each CV fold dynamically appends `missingindicator_*` columns **only for features containing `NaN` inside that specific fold's `X_tr`**. For `DAYS_LAST_PHONE_CHANGE` (`1` null total), 4 of 5 folds would omit its indicator while 1 fold adds it — breaking `feature_schema.json` column-count and column-order parity!
- **Recommended Correction:** Disable `add_indicator=True` on `SimpleImputer`. Instead, compute **static deterministic binary missingness flags** (only for sparse features like `EXT_SOURCE_1`, `OWN_CAR_AGE`, and the explicit `*_HAS_HISTORY` indicators) inside the deterministic feature builder, and fit `SimpleImputer(strategy="median")` only on the fixed numeric column list inside each training fold.

---

### 2.7 Distinction Among Missing History, Zero Values & Unavailable Values — **Must be corrected**

- **Design Reference:** Section 4 preamble and feature tables in Sections 4.2–4.7.
- **Findings:**
  1. **Pandas `.sum()` silent-zero bug (`Must be corrected`):** In `pandas`, `groupby().sum()` defaults to `min_count=0`, returning `0.0` for groups where every value is `NaN`. Yet Sections 4.3, 4.6, and 4.7 mark `BUREAU_DEBT_SUM`, `BUREAU_OVERDUE_SUM`, `BUREAU_ANNUITY_SUM` (`71.47%` null in raw `bureau.csv`), `CC_ATM_DRAWINGS_RATIO`, and `INST_PAYMENT_DIFF_SUM` as `"NaN if all null"` / `"NaN if unmatched"`. Without `min_count=1`, customers with bureau history but missing `AMT_ANNUITY` or `AMT_CREDIT_SUM_DEBT` (`15.01%` null) silently become `0.0` (indistinguishable from zero debt).
  2. **`BUREAU_OVERDUE_SUM` contradiction (`Needs clarification`):** Section 4.3 states `"NaN if unmatched (or 0 when bureau exists)"`, leaving the exact fallback ambiguous.
  3. **`BB_DPD_MAX` conflates closed/unknown-only history with no history (`Must be corrected`):** When all `bureau_balance` statuses for a customer are `'C'` or `'X'`, mapping `'C'/'X' -> NaN` turns `BB_DPD_MAX` and `BB_DPD_MEAN` into `NaN` — identical to having **no matched `bureau_balance` rows at all** (`43,041` orphan groups or bureau loans without `bb`). Adding **`BB_HAS_HISTORY`** (in Core V1!) separates "no monthly bureau history reported" from "all reported months were Closed/Unknown".
  4. **`BUREAU_ACTIVE_DEBT_TO_INCOME` & `POS_REMAINING_INSTALMENTS_SUM` (`Needs clarification`):** Clarify that when `BUREAU_HAS_HISTORY == 1` and `BUREAU_ACTIVE_CNT == 0` (all prior loans closed), active debt is `0.0` (not `NaN`), whereas `BUREAU_HAS_HISTORY == 0` stays `NaN`. Similarly, distinguish `POS_HAS_HISTORY == 1` with zero active contracts (`0` remaining installments) from `POS_HAS_HISTORY == 0` (`NaN`).
- **Recommended Corrections:** Mandate `sum(min_count=1)` across all nullable monetary sums; standardize `BUREAU_OVERDUE_SUM` to `NaN` when `BUREAU_HAS_HISTORY == 0` and `sum(min_count=1)` when `1`; add `BB_HAS_HISTORY` to Core V1.

---

### 2.8 Compatibility with Existing AVENOR ML Environment — **Must be corrected** (Architecture **Approved**)

- **Design Reference:** Section 7 (directory & module layout) and Section 8 (`*.parquet` decision).
- **Verified Environment Check (`D:\credit-score\backend\.venv`):**
  - **Installed & Compatible:** `numpy 2.5.5`, `pandas 3.1.1`, `scipy 1.18.1`, `scikit-learn 1.7.2`, `catboost 1.2.10`, `interpret 0.7.8`, `shap 0.54.1`, `joblib 1.6.0`.
  - **Missing Packages (Not Installed):** **`pyarrow` (`ModuleNotFoundError`)**, **`fastparquet` (`ModuleNotFoundError`)**, **`fairlearn` (`ModuleNotFoundError`)**.
- **Reasoning:**
  - **Architecture (`Approved`):** Keeping Home Credit under isolated `ml/{datasets/processed,src,models,reports}/home_credit/` cleanly protects AVENOR's existing US Mortgage Default pipeline (`ml/models/catboost_model.cbm`, `ebm_model.pkl`, `backend/app/services/default_prediction_service.py`) and experimental Indian Loan-Approval pipeline (`ml/models/loan_approval/`, `backend/app/services/loan_approval_service.py`).
  - **Environment Dependencies (`Must be corrected`):** Section 8 commits Phase 4 outputs to Parquet (`features_train_v1.parquet`) and Section 7 commits to `fairlearn_audit.py` using packages that do **not** exist in `backend\.venv`. Note that installing new packages into `backend\.venv` is also restricted/undesirable because `backend\requirements.txt` must stay clean and pinned.
- **Recommended Correction:** Choose one explicit, environment-verified option before Phase 4:
  - **Option A (Zero New Dependencies in `backend\.venv`):** Store processed Home Credit tables using compressed pandas CSV (`.csv.gz`) or `joblib`/`.pkl` (matching existing `ml/models/` patterns), and implement demographic parity / equalized odds / group TPR-FPR disparity checks directly in `scikit-learn` + `numpy` (matching `ml/reports/fairness/` metrics without requiring `fairlearn`).
  - **Option B (Dedicated Training Venv):** If Parquet and `fairlearn` are explicitly desired for offline model R&D, approve a separate ML training `.venv` (e.g. `ml/.venv` or `tools/`) while guaranteeing exported inference artifacts (`.cbm`, `.pkl`, `.json`) remain 100% loadable under `backend\.venv` (`catboost 1.2.10`, `interpret 0.7.8`, `scikit-learn 1.7.2`).

---

## 3. Prioritized Pre-Phase-4 Remediation Checklist

Before writing any Phase 4 Python feature-engineering code, update/resolve these 6 mandatory items:

1. **Keep the 17 `bureau.csv` rows with `DAYS_CREDIT_UPDATE > 0`**; only mask/exclude `DAYS_CREDIT_UPDATE` column-wise so active loans and 102 `bureau_balance` links are preserved.
2. **Scope `365243 -> NaN` strictly to named date columns** (never global replacement, protecting `SK_ID_CURR == 365243`).
3. **Fix `APP_ANNUITY_TO_INCOME` formula**, clamp negative credit-card drawing/balance edge cases, and guard tiny `AMT_INSTALMENT` denominators.
4. **Replace `SimpleImputer(add_indicator=True)` on mixed `X_tr`** with separated numeric (`SimpleImputer(strategy="median")` only) vs. categorical (`__MISSING__` + native EBM/CatBoost handling) transforms plus static missingness flags.
5. **Enforce `sum(min_count=1)`** on nullable monetary aggregations and add **`BB_HAS_HISTORY`** to Core V1.
6. **Resolve `pyarrow`/`fastparquet` & `fairlearn` absence** (either adopt `.csv.gz`/`.joblib` + `sklearn` fairness calculations inside `backend\.venv`, or approve an isolated ML R&D environment).

---

## 4. Non-Modification Confirmation

- No edits were made to `HOME_CREDIT_FEATURE_ENGINEERING_DESIGN.md` or any other markdown/code file except creating this review report (`D:\credit-score\ml\reports\home_credit\HOME_CREDIT_DESIGN_REVIEW.md`).
- No Python modules, notebooks, processed datasets, trained models, frontend/backend code, dependencies, or MongoDB records were created or modified.

**Stopping here as instructed. Awaiting your review and approval before revising the design or starting Phase 4 implementation.**
