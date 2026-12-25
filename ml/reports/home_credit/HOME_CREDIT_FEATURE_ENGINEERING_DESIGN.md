# AVENOR — Phase 3: Home Credit Feature Engineering Architecture Design (Revised v2)

**Project:** AVENOR Explainable Credit Intelligence (`D:\credit-score`)  
**Scope:** Phase 3.2 — Revised Architecture Design & Documentation Only  
**Inputs Referenced:**  
- [HOME_CREDIT_DATASET_AUDIT.md](file:///D:/credit-score/ml/reports/home_credit/HOME_CREDIT_DATASET_AUDIT.md)  
- [HOME_CREDIT_REFERENTIAL_INTEGRITY.md](file:///D:/credit-score/ml/reports/home_credit/HOME_CREDIT_REFERENTIAL_INTEGRITY.md)  
- [HOME_CREDIT_DESIGN_REVIEW.md](file:///D:/credit-score/ml/reports/home_credit/HOME_CREDIT_DESIGN_REVIEW.md)  
**Raw Dataset Location:** `D:\credit-score\ml\datasets\raw\home_credit\`  
**Target Environment:** `D:\credit-score\backend\.venv` (`python 3.12.10`, `numpy 2.5.5`, `pandas 3.1.1`, `scipy 1.18.1`, `scikit-learn 1.7.2`, `catboost 1.2.10`, `interpret 0.7.8`, `shap 0.54.1`, `joblib 1.6.0` — zero new packages added)  
**Status:** Design & documentation only. No processed datasets, Python code, models, notebooks, backend/frontend code, dependencies, or database records were created or modified.

---

## 0. Phase 3.2 Revision Log (Summary of Corrections Applied)

| # | Review Finding Resolved | Section(s) Updated |
|---|---|---|
| 1 | Preserved all `17` `bureau.csv` rows with `DAYS_CREDIT_UPDATE > 0` (`102` linked `bureau_balance` rows kept intact); masked/excluded only the `DAYS_CREDIT_UPDATE` column | Sec 3.2 (#3), Sec 3.3, Sec 4.2, Sec 4.3 |
| 2 | Restricted `365243 -> NaN` sentinel replacement strictly to an explicit column allowlist (protecting real customer ID `SK_ID_CURR == 365243`) | Sec 3.2 (#1–#2), Sec 4.1, Sec 4.4 |
| 3 | Resolved `APP_ANNUITY_TO_INCOME` formula ambiguity (`AMT_ANNUITY / AMT_INCOME_TOTAL`, scaling `1.0`) | Sec 4.1 |
| 4 | Defined separate numeric & categorical preprocessing for CatBoost vs. EBM (never running median imputation on strings) | Sec 5.2, Sec 6.1 |
| 5 | Added explicit denominator guards, negative reversal clamping, and extreme-ratio protections across financial ratios | Sec 4.1, Sec 4.3, Sec 4.6, Sec 4.7 |
| 6 | Fixed `BB_DPD_RECENT_12M_*` window boundary to `MONTHS_BALANCE >= -11` (exact 12-month span `-11..0`) | Sec 4.2 |
| 7 | Removed fold-dependent `SimpleImputer(..., add_indicator=True)`; introduced static deterministic missingness flags pre-split | Sec 5.1, Sec 5.2, Sec 6.1 |
| 8 | Mandated `.sum(min_count=1)` for nullable sums; fixed `BUREAU_OVERDUE_SUM` fallback rule and closed-bureau vs. missing-bureau zeros | Sec 4 preamble, Sec 4.3, Sec 4.6, Sec 4.7 |
| 9 | Added `BB_HAS_HISTORY` (Core V1 = `81` features) to distinguish no `bureau_balance` rows from `'C'`/`'X'`-only rows | Sec 4.2, Sec 6.1 |
| 10 | Split `PREV_UNTERMINATED_CNT` into term (`PREV_UNTERMINATED_TERM_CNT`) vs. revolving (`PREV_OPEN_REVOLVING_CNT`) | Sec 4.4, Sec 6.2 |
| 11 | Formalized feature variance/dominance pruning strictly on `application_train.csv` (zero `application_test` peeking) | Sec 3.2 (#5), Sec 6 preamble |
| 12 | Switched future processed outputs to `.csv.gz` / `.joblib` and fairness audits to `scikit-learn` + `numpy` (no `pyarrow`, `fastparquet`, or `fairlearn`) | Sec 7, Sec 8 |

---

## 1. Modelling Population & Data Grain

### 1.1 Population Definition
- **Labelled Training Population:** `application_train.csv` — **307,511** unique applicants (`SK_ID_CURR`), `122` raw columns, binary `TARGET` (`0` = repaid without qualifying early delinquency: **282,686** [91.9271%]; `1` = payment difficulties on early installments: **24,825** [8.0729%]; imbalance ratio **11.3872 : 1**).
- **Competition / Unlabelled Evaluation Population:** `application_test.csv` — **48,744** unique applicants (`SK_ID_CURR`), `121` raw columns (`TARGET` absent; `0` customer overlap with `application_train.csv`).
- **Primary Customer Entity Key:** `SK_ID_CURR` (strictly unique across both base tables: `0` duplicates).

### 1.2 Strict One-Row-Per-Customer Guarantee
1. `application_train.csv` and `application_test.csv` act as immutable left-hand anchor tables.
2. Every auxiliary table is collapsed independently to **exactly one row per `SK_ID_CURR`** (never joined 1-to-many onto the base table).
3. All customer-level feature blocks are joined onto `application_{train|test}` using `LEFT JOIN` on `SK_ID_CURR`.
4. Pipeline build assertions fail immediately if:
   - `len(output_df) != len(base_application_df)`
   - `output_df["SK_ID_CURR"].isna().any()` or `not output_df["SK_ID_CURR"].is_unique`
   - Identifier columns (`SK_ID_CURR`, `SK_ID_BUREAU`, `SK_ID_PREV`) contain unexpected nulls or altered values (`SK_ID_CURR == 365243` must remain intact).

---

## 2. Referential Integrity Rules (Verified in Phase 2.1)

All aggregation pipelines strictly follow the verified Phase 2.1 referential findings:

| Relationship | Phase 2.1 Verified Fact | Mandatory Pipeline Rule |
|---|---|---|
| `bureau.csv` -> `application` (`SK_ID_CURR`) | `0` `SK_ID_CURR` orphans (`305,811` matched customers; `85.8%` overall) | Retain all `1,716,428` bureau rows and aggregate directly by `SK_ID_CURR`. Create `BUREAU_HAS_HISTORY` binary indicator (`0` when unmatched). |
| `bureau_balance.csv` -> `bureau.csv` (`SK_ID_BUREAU`) | **43,041** orphan `SK_ID_BUREAU` IDs (**3,120,184 rows**, **11.4293%** of child rows); `bureau_balance` has **no `SK_ID_CURR`** | Aggregate `bureau_balance.csv` by `SK_ID_BUREAU` first, then `LEFT JOIN` onto `bureau.csv` (all `1,716,428` rows preserved) on `SK_ID_BUREAU`, then roll up to `SK_ID_CURR`. **Isolate and log the 43,041 orphan `SK_ID_BUREAU` groups separately** in build audit metrics; never fabricate customer IDs. |
| `previous_application.csv` -> `application` (`SK_ID_CURR`) | `0` `SK_ID_CURR` orphans (`338,857` matched customers; `95.1%` overall) | Aggregate directly by `SK_ID_CURR`. |
| `POS_CASH_balance.csv` -> `SK_ID_CURR` | **37,422** orphan `SK_ID_PREV` IDs (**340,561 rows**, **3.4051%**), covering `27,784` train / `5,746` test `SK_ID_CURR` | Aggregate **directly by `SK_ID_CURR`** (never inner-join through `previous_application.csv`) so zero customer rows are discarded. |
| `credit_card_balance.csv` -> `SK_ID_CURR` | **11,372** orphan `SK_ID_PREV` IDs (**1,082,816 rows**, **28.1960%**), covering `9,163` train / `2,205` test `SK_ID_CURR` | Aggregate **directly by `SK_ID_CURR`** so the `28.20%` orphan-contract card history is fully preserved. |
| `installments_payments.csv` -> `SK_ID_CURR` | **38,847** orphan `SK_ID_PREV` IDs (**1,250,826 rows**, **9.1936%**), covering `29,748` train / `5,479` test `SK_ID_CURR` | Aggregate **directly by `SK_ID_CURR`** so all `1.25M` orphan-contract installment rows remain intact. |

---

## 3. Leakage Prevention & Temporal Eligibility Policy

### 3.1 Decision-Point Definition (`t = 0`)
Every feature entering training must represent information strictly known **at or before** the current loan application decision point (`DAYS_* <= 0`, `MONTHS_BALANCE <= 0`).

### 3.2 Sentinel, Column-Scoped Sanitation & Temporal Audit Rules
1. **Column-Scoped Sentinel Replacement (`365243`) — NEVER Global:**
   - **Critical Constraint:** Verified across raw tables that **`SK_ID_CURR == 365243` is an active customer identifier** (`1` row in `application_train`, `8` in `bureau`, `1` in `previous_application`, `14` in `POS_CASH_balance`, `12` in `installments_payments`).
   - Therefore, **global `df.replace(365243, np.nan)` is strictly forbidden**. Replacement applies **only** to the explicit date-column allowlist:
     - `application`: `DAYS_EMPLOYED` (`55,374` train / `9,274` test rows; all `ORGANIZATION_TYPE == 'XNA'`, 5.40% default vs. 8.66%). Create `APP_DAYS_EMPLOYED_ANOM` prior to replacing `365243 -> NaN`.
     - `previous_application`: `DAYS_FIRST_DRAWING` (`934,444`), `DAYS_FIRST_DUE` (`40,645`), `DAYS_LAST_DUE_1ST_VERSION` (`93,864`), `DAYS_LAST_DUE` (`211,221`), and `DAYS_TERMINATION` (`225,913`, all within `'Approved'`). Compute termination indicators prior to replacing `365243 -> NaN`.
   - Assert `SK_ID_CURR`, `SK_ID_BUREAU`, and `SK_ID_PREV` remain unchanged after sentinel cleaning.
2. **Temporal Handling of `bureau.DAYS_CREDIT_UPDATE > 0` (Column Masking, NOT Row Deletion):**
   - Verified in raw data: `17` rows in `bureau.csv` have `DAYS_CREDIT_UPDATE > 0` (`+10..+23` days for 16 rows, `+372` for 1 row), all belonging to `application_train.csv` (`0` in `test`). Every one of those 17 rows is an `Active` loan (`DAYS_CREDIT` between `-2,555` and `-87`, `CREDIT_DAY_OVERDUE == 0`, `DAYS_ENDDATE_FACT == NaN`) carrying real pre-`t=0` debt (`466k–7.46M`) and linking to **`102` historical monthly rows in `bureau_balance.csv`**.
   - **Rule:** **Preserve all 17 rows** in `bureau.csv` so `BUREAU_LOAN_CNT`, `BUREAU_ACTIVE_CNT`, `BUREAU_DAYS_CREDIT_*`, and `bureau_balance` joins remain intact. Instead, **exclude `DAYS_CREDIT_UPDATE` as a feature column** (or mask `DAYS_CREDIT_UPDATE = np.where(DAYS_CREDIT_UPDATE > 0, np.nan, DAYS_CREDIT_UPDATE)` if recency metadata is ever audited) and log `bureau_positive_update_mask_cnt = 17`. *(In Phase 5 ablation, verify sensitivity of `BUREAU_DEBT_SUM` with vs. without masking `AMT_CREDIT_SUM_DEBT` on those 17 rows.)*
3. **Legitimate Forward Scheduled Dates (`> 0`) vs. Post-Outcome Leakage:**
   - `bureau.DAYS_CREDIT_ENDDATE > 0` (`max +31,199`) and `previous_application.DAYS_LAST_DUE_1ST_VERSION > 0` (`224,392` non-sentinel rows, `max +2,389`) reflect contractual scheduled maturity dates established at origination (known at `t <= 0`), **not** post-application outcomes. Both are eligible.
   - `bureau.DAYS_ENDDATE_FACT` (`<= 0` across all non-null rows) and `installments_payments.{DAYS_INSTALMENT, DAYS_ENTRY_PAYMENT}` (`<= -1`) are strictly asserted `<= 0` in preprocessing.
4. **Train-Only Variance & Dominance Pruning (Zero Test-Set Peeking):**
   - Feature pruning decisions must depend **exclusively on `application_train.csv`** (never inspect `application_test.csv` distributions to pick drops).
   - Applying `dominant_class_freq >= 0.995` in `application_train.csv` drops `16` near-constant binary flags (`FLAG_MOBIL` [99.9997%], `FLAG_CONT_MOBILE` [99.8133%], and `FLAG_DOCUMENT_{2,4,7,9,10,11,12,13,14,15,17,19,20,21}`), plus `previous_application.NFLAG_LAST_APPL_IN_DAY` (99.65%) and `bureau.CREDIT_CURRENCY` (99.92%).
   - Operational collection metadata (`WEEKDAY_APPR_PROCESS_START`, `HOUR_APPR_PROCESS_START`) is excluded from Core V1 to prevent institutional scheduling bias.
5. **External Scores (`EXT_SOURCE_1/2/3`), Building Triplets & Protected Attributes:**
   - `EXT_SOURCE_1/2/3` are included in Core V1 for the Home Credit benchmark pipeline while flagging that live Indian retail workflows will need a separate schema without Kaggle-specific opaque bureau scores.
   - Redundant building descriptor triplets (`*_AVG`, `*_MODE`, `*_MEDI`, 44 columns with ~50–70% missingness) are excluded from Core V1; only `TOTALAREA_MODE` and `APP_HOUSING_INFO_COUNT` are explored in `Extended V2`.
   - `CODE_GENDER` is held in **Fairness Audit Metadata** (with train-only `CODE_GENDER == 'XNA'` [4 rows] mapped deterministically to `"__MISSING__"`) so Phase 4/5 can benchmark full-feature vs. gender-excluded models fairly.

### 3.3 Feature Eligibility Policy Matrix

| Policy Tier | Criterion | Action |
|---|---|---|
| **Tier A — Eligible Core** | Known at `t <= 0`, predictive, consistent semantics | Include in `Core V1` & `Extended V2` |
| **Tier B — Eligible Sanitized** | Column-scoped sentinel (`365243`), `AMT_RECIVABLE` spelling quirk, negative balance/drawing reversal, extreme ratio denominator | Sanitize deterministically (explicit column allowlist + safe denominator/clamp guards) and include |
| **Tier C — Temporal Column Masking** | `bureau.DAYS_CREDIT_UPDATE > 0` (`17` train-only active loans) | **Retain loan row & `bureau_balance` join**; mask/exclude `DAYS_CREDIT_UPDATE` column |
| **Tier D — Structural Exclusion (Train-Only)** | Primary keys (`SK_ID_*`), train near-constant flags (`>=99.5%` single value in `train`), redundant `_MODE/_MEDI` housing triplets | Exclude from feature matrix `X`; preserve `SK_ID_CURR` strictly as alignment ID |
| **Tier E — Governance / Fairness Audit** | Protected attributes (`CODE_GENDER`) and operational timing artifacts (`WEEKDAY_*`, `HOUR_*`) | Retain in audit metadata; evaluate demographic parity & equalized odds via `sklearn` + `numpy` |

---

## 4. Table-by-Table Feature Aggregation Pipelines

> **Missing-History vs. Zero vs. Unavailable Semantics (Strict Pandas Rules):**
> 1. **No Customer History in Auxiliary Table (`*_HAS_HISTORY == 0`):** Count features (`*_CNT`, `*_NUNIQUE`) = `0`; presence flags = `0`; all continuous stats, means, mins, maxes, stds, sums, and ratios = **`NaN`** (never `0`).
> 2. **Customer Has History (`*_HAS_HISTORY == 1`), All Column Entries `NaN`:** All monetary sums **MUST use `.sum(min_count=1)`** so all-`NaN` groups yield **`NaN`** rather than pandas' default silent `0.0`.
> 3. **Customer Has History (`*_HAS_HISTORY == 1`), Zero Active Subset (e.g., `BUREAU_ACTIVE_CNT == 0`):** Exposure on the active subset (`BUREAU_ACTIVE_DEBT_TO_INCOME`, `POS_REMAINING_INSTALMENTS_SUM`) is semantically **`0.0`** when the base history exists (`HAS_HISTORY == 1` and active count == `0`) vs. **`NaN`** when `HAS_HISTORY == 0`.
> 4. **Safe Division Policy:** Every ratio `num / denom` requires `np.where(denom > eps, num / denom, np.nan)`.

### 4.1 Application Pipeline (`application_train.csv` / `application_test.csv`)

Base sanitation applied prior to derived features:
- Replace `DAYS_EMPLOYED == 365243` with `NaN` (column-scoped!) after computing `APP_DAYS_EMPLOYED_ANOM`.
- Fill `CODE_GENDER == 'XNA'` (`4` train rows) as `'__MISSING__'` deterministically.
- Precompute **static deterministic missingness indicators** prior to train/val/test splitting: `APP_EXT_SOURCE_1_IS_MISSING`, `APP_OWN_CAR_AGE_IS_MISSING`, `APP_OCCUPATION_IS_MISSING`.

| Feature Name | Source Table | Source Columns | Formula / Definition | Business Interpretation | Missing-Value Treatment | Leakage Risk | Train Suitable? |
|---|---|---|---|---|---|---|---|
| `APP_AGE_YEARS` | `application` | `DAYS_BIRTH` | `-DAYS_BIRTH / 365.25` | Applicant age in years; younger cohorts carry higher PD | `0` nulls in train/test | None (`t=0`) | **Yes** (`Core V1`) |
| `APP_EMPLOYED_YEARS` | `application` | `DAYS_EMPLOYED` | `-np.where(DAYS_EMPLOYED==365243, NaN, DAYS_EMPLOYED) / 365.25` | Continuous tenure at current employer (years) | `NaN` for `365243` & missing | None (`t=0`) | **Yes** (`Core V1`) |
| `APP_DAYS_EMPLOYED_ANOM` | `application` | `DAYS_EMPLOYED` | `(DAYS_EMPLOYED == 365243).astype(int8)` | Flags retiree/pensioner cohort (5.40% vs 8.66% default) | `0` if not `365243` | None (`t=0`) | **Yes** (`Core V1`) |
| `APP_EMPLOYED_TO_AGE_RATIO` | `application` | `DAYS_EMPLOYED`, `DAYS_BIRTH` | `np.where(APP_AGE_YEARS > 0, APP_EMPLOYED_YEARS / APP_AGE_YEARS, np.nan)` | Share of lifespan spent in current employment | `NaN` if employed years `NaN` | None (`t=0`) | **Yes** (`Core V1`) |
| `APP_CREDIT_TO_INCOME` | `application` | `AMT_CREDIT`, `AMT_INCOME_TOTAL` | `np.where(AMT_INCOME_TOTAL > 0, AMT_CREDIT / AMT_INCOME_TOTAL, np.nan)` | Loan principal relative to stated annual income (leverage) | `NaN` if income `<= 0` or null | None (`t=0`) | **Yes** (`Core V1`) |
| `APP_ANNUITY_TO_INCOME` | `application` | `AMT_ANNUITY`, `AMT_INCOME_TOTAL` | `np.where(AMT_INCOME_TOTAL > 0, AMT_ANNUITY / AMT_INCOME_TOTAL, np.nan)` | Canonical Home Credit ratio of periodic loan annuity (`AMT_ANNUITY`, scaling `1.0`) to stated annual income (`AMT_INCOME_TOTAL`) | `NaN` if annuity null or income `<= 0` | None (`t=0`) | **Yes** (`Core V1`) |
| `APP_CREDIT_TO_ANNUITY` | `application` | `AMT_CREDIT`, `AMT_ANNUITY` | `np.where(AMT_ANNUITY > 0, AMT_CREDIT / AMT_ANNUITY, np.nan)` | Implied contractual repayment duration (payment periods) | `NaN` if annuity null or `<= 0` | None (`t=0`) | **Yes** (`Core V1`) |
| `APP_CREDIT_TO_GOODS` | `application` | `AMT_CREDIT`, `AMT_GOODS_PRICE` | `np.where(AMT_GOODS_PRICE > 0, AMT_CREDIT / AMT_GOODS_PRICE, np.nan)` | Financed markup (`>1` signals fees/insurance/cash top-up) | `NaN` if goods price null or `<= 0` | None (`t=0`) | **Yes** (`Core V1`) |
| `APP_DOWN_PAYMENT_IMPLIED` | `application` | `AMT_GOODS_PRICE`, `AMT_CREDIT` | `AMT_GOODS_PRICE - AMT_CREDIT` | Positive = borrower down payment; negative = cash-out/fees | `NaN` if goods price null | None (`t=0`) | **Yes** (`Core V1`) |
| `APP_INCOME_PER_PERSON` | `application` | `AMT_INCOME_TOTAL`, `CNT_FAM_MEMBERS` | `np.where(CNT_FAM_MEMBERS >= 1, AMT_INCOME_TOTAL / CNT_FAM_MEMBERS, np.nan)` | Annual income per household member | `NaN` if `CNT_FAM_MEMBERS` null/`< 1` | None (`t=0`) | **Yes** (`Core V1`) |
| `APP_CHILDREN_RATIO` | `application` | `CNT_CHILDREN`, `CNT_FAM_MEMBERS` | `np.where(CNT_FAM_MEMBERS >= 1, CNT_CHILDREN / CNT_FAM_MEMBERS, np.nan)` | Child dependency share inside household | `NaN` if `CNT_FAM_MEMBERS` null/`< 1` | None (`t=0`) | **Yes** (`Extended V2`) |
| `APP_EXT_SOURCE_MEAN` | `application` | `EXT_SOURCE_1..3` | Row-wise `nanmean([EXT_SOURCE_1, 2, 3])` | Consensus score across available external credit scores | `NaN` if all 3 null | Low* | **Yes** (`Core V1`) |
| `APP_EXT_SOURCE_MIN` | `application` | `EXT_SOURCE_1..3` | Row-wise `nanmin([EXT_SOURCE_1, 2, 3])` | Worst available external risk assessment | `NaN` if all 3 null | Low* | **Yes** (`Core V1`) |
| `APP_EXT_SOURCE_MAX` | `application` | `EXT_SOURCE_1..3` | Row-wise `nanmax([EXT_SOURCE_1, 2, 3])` | Best available external risk assessment | `NaN` if all 3 null | Low* | **Yes** (`Core V1`) |
| `APP_EXT_SOURCE_STD` | `application` | `EXT_SOURCE_1..3` | Row-wise `nanstd([EXT_SOURCE_1, 2, 3])` | Dispersion across external bureau scores | `NaN` if `< 2` non-null scores | Low* | **Yes** (`Extended V2`) |
| `APP_EXT_SOURCE_COUNT` | `application` | `EXT_SOURCE_1..3` | Count of non-null `EXT_SOURCE` values (`0..3`) | External credit bureau score availability | `0` if all 3 null | None | **Yes** (`Core V1`) |
| `APP_EXT_SOURCE_2X3` | `application` | `EXT_SOURCE_2`, `EXT_SOURCE_3` | `EXT_SOURCE_2 * EXT_SOURCE_3` | Interaction of strongest two external predictors | `NaN` if either null | Low* | **Yes** (`Core V1`) |
| `APP_EXT_SOURCE_1_IS_MISSING` | `application` | `EXT_SOURCE_1` | `EXT_SOURCE_1.isna().astype(int8)` | Static missingness flag (56.4% null in train) | `0` / `1` always defined | None | **Yes** (`Core V1`) |
| `APP_OWN_CAR_AGE_IS_MISSING` | `application` | `OWN_CAR_AGE` | `OWN_CAR_AGE.isna().astype(int8)` | Static missingness flag (66.0% null; non-car owners) | `0` / `1` always defined | None | **Yes** (`Extended V2`) |
| `APP_OCCUPATION_IS_MISSING` | `application` | `OCCUPATION_TYPE` | `OCCUPATION_TYPE.isna().astype(int8)` | Static missingness flag (~31.3% null) | `0` / `1` always defined | None | **Yes** (`Extended V2`) |
| `APP_CONTACT_FLAG_SUM` | `application` | `FLAG_EMP_PHONE, WORK_PHONE, PHONE, EMAIL` | Row-wise sum (`0..4`) | Applicant contactability across channels | `0` nulls | None (`t=0`) | **Yes** (`Core V1`) |
| `APP_ADDR_MISMATCH_SCORE` | `application` | `REG_*`, `LIVE_*` (6 binary flags) | Sum of the 6 region/city mismatch flags (`0..6`) | Residential vs. employment address inconsistency | `0` nulls | None (`t=0`) | **Yes** (`Core V1`) |
| `APP_PHONE_CHANGE_YEARS` | `application` | `DAYS_LAST_PHONE_CHANGE` | `-DAYS_LAST_PHONE_CHANGE / 365.25` | Years since last phone change (contact stability) | `NaN` if null (`1` train row) | Low | **Yes** (`Core V1`) |
| `APP_DEF_30_RATIO` | `application` | `DEF_30_CNT_SOCIAL_CIRCLE`, `OBS_30_CNT_SOCIAL_CIRCLE` | `np.where(OBS_30 > 0, DEF_30 / OBS_30, np.nan)` | 30-DPD default rate in applicant's social circle | `NaN` if `OBS_30 <= 0` or null | Low | **Yes** (`Extended V2`) |
| `APP_DEF_60_RATIO` | `application` | `DEF_60_CNT_SOCIAL_CIRCLE`, `OBS_60_CNT_SOCIAL_CIRCLE` | `np.where(OBS_60 > 0, DEF_60 / OBS_60, np.nan)` | 60-DPD default rate in applicant's social circle | `NaN` if `OBS_60 <= 0` or null | Low | **Yes** (`Extended V2`) |
| `APP_BUREAU_INQ_YEAR_RATIO` | `application` | `AMT_REQ_CREDIT_BUREAU_{QRT,YEAR}` | `np.where(YEAR > 0, QRT / YEAR, np.nan)` | Recent-quarter share of annual bureau inquiries | `NaN` if `YEAR <= 0` or null | None (`t=0`) | **Yes** (`Extended V2`) |
| `APP_DOC_SUBMITTED_COUNT` | `application` | Train-surviving `FLAG_DOCUMENT_{3,5,6,8,16,18}` | Sum across non-constant document flags in `train` | Supporting document count submitted at origination | `0` if none | Low | **Yes** (`Extended V2`) |
| `APP_HOUSING_INFO_COUNT` | `application` | `44` building cols (`APARTMENTS_AVG..EMERGENCYSTATE_MODE`) | Count of non-null housing descriptors (`0..44`) | Captures whether building registry data exists | `0` if all null | None (`t=0`) | **Yes** (`Extended V2`) |

> **Core Raw Application Columns Retained Directly (28 cols):** `NAME_CONTRACT_TYPE`, `NAME_INCOME_TYPE`, `NAME_EDUCATION_TYPE`, `NAME_FAMILY_STATUS`, `NAME_HOUSING_TYPE`, `OCCUPATION_TYPE`, `ORGANIZATION_TYPE`, `FLAG_OWN_CAR`, `OWN_CAR_AGE`, `FLAG_OWN_REALTY`, `AMT_INCOME_TOTAL`, `AMT_CREDIT`, `AMT_ANNUITY`, `AMT_GOODS_PRICE`, `REGION_POPULATION_RELATIVE`, `REGION_RATING_CLIENT_W_CITY`, `DAYS_BIRTH`, sanitized `DAYS_EMPLOYED`, `DAYS_REGISTRATION`, `DAYS_ID_PUBLISH`, `EXT_SOURCE_1`, `EXT_SOURCE_2`, `EXT_SOURCE_3`, `AMT_REQ_CREDIT_BUREAU_YEAR`, and `AMT_REQ_CREDIT_BUREAU_{QRT,MON}`, `TOTALAREA_MODE`, `DEF_30_CNT_SOCIAL_CIRCLE` in `Extended V2` *(note: exact `Core V1` subsetting listed cleanly in Sec 6.1)*.

---

### 4.2 Bureau Balance Pipeline (`bureau_balance.csv` -> `bureau.csv` -> `SK_ID_CURR`)

Verified `MONTHS_BALANCE` spans **`-96` to `0`** (`0` = application month). Exact 12-month window = `MONTHS_BALANCE >= -11` (`-11..0`, 12 monthly points).  
Step 1 aggregates `bureau_balance.csv` (`27,299,925` rows) by `SK_ID_BUREAU`; Step 2 `LEFT JOIN`s onto **all `1,716,428` rows of `bureau.csv`** on `SK_ID_BUREAU` (`774,354` matched `SK_ID_BUREAU`, **`43,041` orphan `SK_ID_BUREAU` groups / `3,120,184` rows isolated & logged**); Step 3 collapses to `SK_ID_CURR`.

| Feature Name | Source Table | Source Columns | Formula / Definition | Business Interpretation | Missing-Value Treatment | Leakage Risk | Train Suitable? |
|---|---|---|---|---|---|---|---|
| `BB_HAS_HISTORY` | `bureau_balance`, `bureau` | `SK_ID_CURR`, `SK_ID_BUREAU` | `1` if customer has >=1 matched `bureau_balance` row via `bureau.SK_ID_BUREAU`, else `0` | Separates "no monthly bureau history reported" from "`'C'`/`'X'`-only rows where DPD is `NaN`" | `0` if unmatched / orphan-only | None (`<= 0`) | **Yes** (`Core V1`) |
| `BB_TOTAL_MONTHS_CNT` | `bureau_balance` | `SK_ID_BUREAU`, `MONTHS_BALANCE` | Step 1: `COUNT(MONTHS_BALANCE)` -> Step 2 (`SK_ID_CURR`): `SUM(min_count=1)` | Total matched monthly bureau records across lines | `0` if `BUREAU_HAS_HISTORY==1` & no `bb`; `NaN` if no bureau | None | **Yes** (`Extended V2`) |
| `BB_PER_LOAN_MONTHS_MEAN` | `bureau_balance` | `MONTHS_BALANCE` | Mean observed months per matched `SK_ID_BUREAU` | Average reporting history depth per external loan | `NaN` if `BB_HAS_HISTORY == 0` | None | **Yes** (`Extended V2`) |
| `BB_DPD_MAX` | `bureau_balance` | `STATUS` | `MAX(BB_DPD_LEVEL)` where `{'0':0,'1':1,'2':2,'3':3,'4':4,'5':5}`, `'C'/'X' -> NaN` | Worst external delinquency bucket ever reached (`0..5`) | `NaN` if `BB_HAS_HISTORY == 0` or only `'C'/'X'` | None | **Yes** (`Core V1`) |
| `BB_DPD_MEAN` | `bureau_balance` | `STATUS` | `MEAN(BB_DPD_LEVEL)` across numeric statuses `0..5` | Average external delinquency severity | `NaN` if `BB_HAS_HISTORY == 0` or only `'C'/'X'` | None | **Yes** (`Extended V2`) |
| `BB_DPD_ANY_RATIO` | `bureau_balance` | `STATUS` | `COUNT(STATUS in {'1'..'5'}) / COUNT(MONTHS_BALANCE)` (when `BB_HAS_HISTORY == 1`) | Share of monthly bureau history spent delinquent | `NaN` if `BB_HAS_HISTORY == 0` | None | **Yes** (`Core V1`) |
| `BB_DPD_SEVERE_CNT` | `bureau_balance` | `STATUS` | `COUNT(STATUS in {'2','3','4','5'})` (`30+ DPD`) when `BB_HAS_HISTORY == 1` | Total count of 30+ DPD bureau months | `0` if `BB_HAS_HISTORY == 1` & none; `NaN` if `0` | None | **Yes** (`Extended V2`) |
| `BB_DPD_RECENT_12M_MAX` | `bureau_balance` | `MONTHS_BALANCE`, `STATUS` | `MAX(BB_DPD_LEVEL)` filtered to **`MONTHS_BALANCE >= -11`** (`-11..0`, exact 12 months) | Worst external delinquency over the past 12 months | `NaN` if no numeric status in `-11..0` | None | **Yes** (`Core V1`) |
| `BB_DPD_RECENT_12M_RATIO` | `bureau_balance` | `MONTHS_BALANCE`, `STATUS` | Share of `'1'..'5'` filtered to **`MONTHS_BALANCE >= -11`** (`-11..0`) | Recent 12-month external delinquency frequency | `NaN` if no rows in `-11..0` | None | **Yes** (`Extended V2`) |
| `BB_STATUS_C_RATIO` | `bureau_balance` | `STATUS` | `COUNT(STATUS == 'C') / COUNT(MONTHS_BALANCE)` | Proportion of bureau months in closed standing | `NaN` if `BB_HAS_HISTORY == 0` | None | **Yes** (`Extended V2`) |
| `BB_STATUS_X_RATIO` | `bureau_balance` | `STATUS` | `COUNT(STATUS == 'X') / COUNT(MONTHS_BALANCE)` | Proportion of bureau months with unknown status | `NaN` if `BB_HAS_HISTORY == 0` | None | **Yes** (`Extended V2`) |

---

### 4.3 Bureau Pipeline (`bureau.csv` -> `SK_ID_CURR`)

All `1,716,428` rows of `bureau.csv` are retained (the `17` rows with `DAYS_CREDIT_UPDATE > 0` are **not dropped**; `DAYS_CREDIT_UPDATE` itself is excluded from features). All nullable sums enforce **`.sum(min_count=1)`**. Negative reporting adjustments (`AMT_CREDIT_SUM_DEBT < 0`) are floored at `0` inside leverage ratios (`debt_pos = np.maximum(AMT_CREDIT_SUM_DEBT, 0)`) while unclipped debt is preserved in `BUREAU_DEBT_SUM`.

| Feature Name | Source Table | Source Columns | Formula / Definition | Business Interpretation | Missing-Value Treatment | Leakage Risk | Train Suitable? |
|---|---|---|---|---|---|---|---|
| `BUREAU_HAS_HISTORY` | `bureau` | `SK_ID_CURR` | `1` if `SK_ID_CURR` present in `bureau.csv`, else `0` | Separates zero-bureau applicants from clean bureau records | `0` for unmatched applicants | None | **Yes** (`Core V1`) |
| `BUREAU_LOAN_CNT` | `bureau` | `SK_ID_BUREAU` | `COUNT(SK_ID_BUREAU)` per `SK_ID_CURR` | Total historical + active external bureau accounts | `0` if `BUREAU_HAS_HISTORY == 0` | None | **Yes** (`Core V1`) |
| `BUREAU_ACTIVE_CNT` | `bureau` | `CREDIT_ACTIVE` | `COUNT(CREDIT_ACTIVE == 'Active')` | Count of currently open external loans/cards | `0` if unmatched | None | **Yes** (`Core V1`) |
| `BUREAU_CLOSED_CNT` | `bureau` | `CREDIT_ACTIVE` | `COUNT(CREDIT_ACTIVE == 'Closed')` | Count of closed external credits | `0` if unmatched | None | **Yes** (`Extended V2`) |
| `BUREAU_ACTIVE_RATIO` | `bureau` | `CREDIT_ACTIVE` | `np.where(BUREAU_LOAN_CNT > 0, BUREAU_ACTIVE_CNT / BUREAU_LOAN_CNT, np.nan)` | Share of external facilities still active | `NaN` if `BUREAU_LOAN_CNT == 0` | None | **Yes** (`Core V1`) |
| `BUREAU_BAD_DEBT_OR_SOLD_CNT` | `bureau` | `CREDIT_ACTIVE` | `COUNT(CREDIT_ACTIVE in {'Sold', 'Bad debt'})` | Count of charged-off or sold external debts | `0` if unmatched | None | **Yes** (`Core V1`) |
| `BUREAU_CREDIT_TYPES_NUNIQUE` | `bureau` | `CREDIT_TYPE` | `NUNIQUE(CREDIT_TYPE)` | Product diversity across bureau tradelines | `0` if unmatched | None | **Yes** (`Extended V2`) |
| `BUREAU_DAYS_CREDIT_MIN` | `bureau` | `DAYS_CREDIT` | `MIN(DAYS_CREDIT)` | Age of oldest reported external credit | `NaN` if unmatched | None (`<= 0`) | **Yes** (`Core V1`) |
| `BUREAU_DAYS_CREDIT_MAX` | `bureau` | `DAYS_CREDIT` | `MAX(DAYS_CREDIT)` | Recency of newest external credit origination | `NaN` if unmatched | None (`<= 0`) | **Yes** (`Core V1`) |
| `BUREAU_DAYS_CREDIT_MEAN` | `bureau` | `DAYS_CREDIT` | `MEAN(DAYS_CREDIT)` | Average age of external credit facilities | `NaN` if unmatched | None (`<= 0`) | **Yes** (`Extended V2`) |
| `BUREAU_DAYS_ENDDATE_MAX` | `bureau` | `DAYS_CREDIT_ENDDATE` | `MAX(DAYS_CREDIT_ENDDATE)` | Furthest scheduled maturity across external credits | `NaN` if all null/unmatched | None (scheduled) | **Yes** (`Extended V2`) |
| `BUREAU_ACTIVE_ENDDATE_MEAN` | `bureau` | `CREDIT_ACTIVE`, `DAYS_CREDIT_ENDDATE` | `MEAN(DAYS_CREDIT_ENDDATE)` for `CREDIT_ACTIVE == 'Active'` | Average remaining scheduled duration of active loans | `NaN` if `BUREAU_ACTIVE_CNT == 0` or all null | None (scheduled) | **Yes** (`Extended V2`) |
| `BUREAU_DEBT_SUM` | `bureau` | `AMT_CREDIT_SUM_DEBT` | `SUM(AMT_CREDIT_SUM_DEBT, min_count=1)` | Total external debt reported (unclipped) | `NaN` if unmatched or all `AMT_CREDIT_SUM_DEBT` null | Low (17-row sensitivity audited) | **Yes** (`Core V1`) |
| `BUREAU_CREDIT_SUM_TOTAL` | `bureau` | `AMT_CREDIT_SUM` | `SUM(AMT_CREDIT_SUM, min_count=1)` | Total external sanctioned credit exposure | `NaN` if unmatched or all null | None | **Yes** (`Core V1`) |
| `BUREAU_DEBT_TO_CREDIT_RATIO` | `bureau` | `AMT_CREDIT_SUM_DEBT`, `AMT_CREDIT_SUM` | `SUM(max(DEBT,0), min_count=1) / SUM(CREDIT, min_count=1)` when `SUM(CREDIT) > 0` | Non-negative aggregate external credit utilization | `NaN` if denom `<= 0` or all null/unmatched | Low | **Yes** (`Core V1`) |
| `BUREAU_ACTIVE_DEBT_TO_INCOME` | `bureau`, `application` | `CREDIT_ACTIVE`, `AMT_CREDIT_SUM_DEBT`, `AMT_INCOME_TOTAL` | If `BUREAU_HAS_HISTORY == 1` & `BUREAU_ACTIVE_CNT == 0`: `0.0`; else if `APP_INCOME > 0`: `SUM(Active max(DEBT,0), min_count=1) / APP_INCOME`; else `NaN` | Active external debt leverage vs. income (`0.0` if all prior loans closed vs. `NaN` if no bureau or missing debt) | `NaN` if unmatched/all active debt null/income `<= 0` | Low | **Yes** (`Core V1`) |
| `BUREAU_OVERDUE_SUM` | `bureau` | `AMT_CREDIT_SUM_OVERDUE` | `SUM(AMT_CREDIT_SUM_OVERDUE, min_count=1)` | Total current external overdue balance (deterministic: no conflicting fallback) | `NaN` if `BUREAU_HAS_HISTORY == 0` or all null | None | **Yes** (`Core V1`) |
| `BUREAU_OVERDUE_MAX` | `bureau` | `AMT_CREDIT_MAX_OVERDUE` | `MAX(AMT_CREDIT_MAX_OVERDUE)` | Worst historical external monetary overdue peak | `NaN` if all null/unmatched | None | **Yes** (`Extended V2`) |
| `BUREAU_DPD_MAX` | `bureau` | `CREDIT_DAY_OVERDUE` | `MAX(CREDIT_DAY_OVERDUE)` | Worst current external days past due | `NaN` if unmatched | None | **Yes** (`Core V1`) |
| `BUREAU_PROLONG_SUM` | `bureau` | `CNT_CREDIT_PROLONG` | `SUM(CNT_CREDIT_PROLONG, min_count=1)` | Total external loan prolongations/restructurings | `NaN` if unmatched or all null | None | **Yes** (`Extended V2`) |
| `BUREAU_ANNUITY_SUM` | `bureau` | `AMT_ANNUITY` | `SUM(AMT_ANNUITY, min_count=1)` (71.5% missing raw) | Total external monthly annuity burden where reported | `NaN` if unmatched or all null | None | **Yes** (`Extended V2`) |

---

### 4.4 Previous Application Pipeline (`previous_application.csv` -> `SK_ID_CURR`)

Column-scoped sentinel rule: Compute `PREV_UNTERMINATED_TERM_CNT` and `PREV_OPEN_REVOLVING_CNT` on `DAYS_TERMINATION == 365243` **strictly before** replacing `365243 -> NaN` across the 5 named schedule columns (`DAYS_FIRST_DRAWING`, `DAYS_FIRST_DUE`, `DAYS_LAST_DUE_1ST_VERSION`, `DAYS_LAST_DUE`, `DAYS_TERMINATION`). Verify `DAYS_DECISION <= -1`.

| Feature Name | Source Table | Source Columns | Formula / Definition | Business Interpretation | Missing-Value Treatment | Leakage Risk | Train Suitable? |
|---|---|---|---|---|---|---|---|
| `PREV_HAS_HISTORY` | `previous_application` | `SK_ID_CURR` | `1` if `SK_ID_CURR` present, else `0` | Flags returning Home Credit applicant vs. new-to-bank | `0` if unmatched | None (`<= -1`) | **Yes** (`Core V1`) |
| `PREV_APP_CNT` | `previous_application` | `SK_ID_PREV` | `COUNT(SK_ID_PREV)` | Number of prior internal Home Credit applications | `0` if unmatched | None | **Yes** (`Core V1`) |
| `PREV_APPROVED_CNT` | `previous_application` | `NAME_CONTRACT_STATUS` | `COUNT(NAME_CONTRACT_STATUS == 'Approved')` | Count of approved prior internal contracts | `0` if unmatched | None | **Yes** (`Core V1`) |
| `PREV_REFUSED_CNT` | `previous_application` | `NAME_CONTRACT_STATUS` | `COUNT(NAME_CONTRACT_STATUS == 'Refused')` | Count of prior underwriting rejections | `0` if unmatched | None | **Yes** (`Core V1`) |
| `PREV_CANCELED_CNT` | `previous_application` | `NAME_CONTRACT_STATUS` | `COUNT(NAME_CONTRACT_STATUS == 'Canceled')` | Count of customer-canceled prior applications | `0` if unmatched | None | **Yes** (`Extended V2`) |
| `PREV_APPROVAL_RATE` | `previous_application` | `NAME_CONTRACT_STATUS` | `np.where(PREV_APP_CNT > 0, PREV_APPROVED_CNT / PREV_APP_CNT, np.nan)` | Historical internal approval rate | `NaN` if `PREV_APP_CNT == 0` | None | **Yes** (`Core V1`) |
| `PREV_REFUSAL_RATE` | `previous_application` | `NAME_CONTRACT_STATUS` | `np.where(PREV_APP_CNT > 0, PREV_REFUSED_CNT / PREV_APP_CNT, np.nan)` | Historical internal rejection rate | `NaN` if `PREV_APP_CNT == 0` | None | **Yes** (`Core V1`) |
| `PREV_RECENT_REFUSAL_RATE_12M` | `previous_application` | `NAME_CONTRACT_STATUS`, `DAYS_DECISION` | Refusal share where `DAYS_DECISION >= -365` (denom `> 0`) | Recent 12-month rejection velocity | `NaN` if no apps in `-365..-1` | None | **Yes** (`Extended V2`) |
| `PREV_CREDIT_TO_APP_MEAN` | `previous_application` | `AMT_CREDIT`, `AMT_APPLICATION` | Mean of `np.clip(AMT_CREDIT / AMT_APPLICATION, 0, 5.0)` where `AMT_APPLICATION >= 1.0` | Credit haircut (`<1`) vs. top-up (`>1`) ratio across prior apps | `NaN` if all denom `< 1.0` or unmatched | None | **Yes** (`Core V1`) |
| `PREV_CREDIT_TO_APP_MIN` | `previous_application` | `AMT_CREDIT`, `AMT_APPLICATION` | `MIN(np.clip(AMT_CREDIT / AMT_APPLICATION, 0, 5.0))` where `AMT_APPLICATION >= 1.0` | Worst prior credit haircut | `NaN` if unmatched | None | **Yes** (`Extended V2`) |
| `PREV_APPROVED_AMT_CREDIT_MEAN` | `previous_application` | `AMT_CREDIT`, `NAME_CONTRACT_STATUS` | `MEAN(AMT_CREDIT)` filtered to `Approved` | Typical approved historical loan size | `NaN` if `PREV_APPROVED_CNT == 0` | None | **Yes** (`Extended V2`) |
| `PREV_APPROVED_AMT_CREDIT_MAX` | `previous_application` | `AMT_CREDIT`, `NAME_CONTRACT_STATUS` | `MAX(AMT_CREDIT)` filtered to `Approved` | Peak historical approved exposure | `NaN` if `PREV_APPROVED_CNT == 0` | None | **Yes** (`Extended V2`) |
| `PREV_APPROVED_ANNUITY_MEAN` | `previous_application` | `AMT_ANNUITY`, `NAME_CONTRACT_STATUS` | `MEAN(AMT_ANNUITY)` filtered to `Approved` | Average monthly installment on approved prior loans | `NaN` if `PREV_APPROVED_CNT == 0` | None | **Yes** (`Extended V2`) |
| `PREV_DAYS_DECISION_MAX` | `previous_application` | `DAYS_DECISION` | `MAX(DAYS_DECISION)` | Recency of latest prior Home Credit decision | `NaN` if unmatched | None (`<= -1`) | **Yes** (`Core V1`) |
| `PREV_DAYS_DECISION_MIN` | `previous_application` | `DAYS_DECISION` | `MIN(DAYS_DECISION)` | First Home Credit relationship tenure | `NaN` if unmatched | None (`<= -1`) | **Yes** (`Extended V2`) |
| `PREV_CNT_PAYMENT_MEAN` | `previous_application` | `CNT_PAYMENT` | `MEAN(CNT_PAYMENT)` | Typical historical loan term (months) | `NaN` if all null | None | **Yes** (`Extended V2`) |
| `PREV_DOWN_PAYMENT_RATE_MEAN` | `previous_application` | `RATE_DOWN_PAYMENT` | `MEAN(np.maximum(RATE_DOWN_PAYMENT, 0))` | Average down-payment ratio (flooring tiny `-1.5e-5` noise) | `NaN` if all null | None | **Yes** (`Extended V2`) |
| `PREV_HIGH_YIELD_SHARE` | `previous_application` | `NAME_YIELD_GROUP` | `COUNT(NAME_YIELD_GROUP == 'high') / PREV_APP_CNT` | Share of prior loans priced in highest-risk yield group | `NaN` if `PREV_APP_CNT == 0` | None | **Yes** (`Extended V2`) |
| `PREV_UNTERMINATED_TERM_CNT` | `previous_application` | `NAME_CONTRACT_TYPE`, `NAME_CONTRACT_STATUS`, `DAYS_TERMINATION` | `COUNT(NAME_CONTRACT_TYPE in {'Cash loans','Consumer loans'} & NAME_CONTRACT_STATUS=='Approved' & DAYS_TERMINATION==365243)` (pre-NaN) | Open/unterminated historical installment term loans (`145,076` rows; excludes open-ended revolving cards) | `0` if unmatched | None | **Yes** (`Extended V2`) |
| `PREV_OPEN_REVOLVING_CNT` | `previous_application` | `NAME_CONTRACT_TYPE`, `NAME_CONTRACT_STATUS`, `DAYS_TERMINATION` | `COUNT(NAME_CONTRACT_TYPE=='Revolving loans' & NAME_CONTRACT_STATUS=='Approved' & DAYS_TERMINATION==365243)` (pre-NaN) | Open approved revolving credit lines (`80,837` rows where `DAYS_TERMINATION==365243` by contract nature) | `0` if unmatched | None | **Yes** (`Extended V2`) |
| `PREV_CASH_LOAN_SHARE` | `previous_application` | `NAME_CONTRACT_TYPE` | `COUNT(NAME_CONTRACT_TYPE == 'Cash loans') / PREV_APP_CNT` | Mix toward unsecured cash loans vs. POS goods | `NaN` if `PREV_APP_CNT == 0` | None | **Yes** (`Extended V2`) |

---

### 4.5 POS Cash Balance Pipeline (`POS_CASH_balance.csv` -> `SK_ID_CURR`)

Aggregated **directly by `SK_ID_CURR`** (preserving all **340,561** orphan-`SK_ID_PREV` rows). Verified `MONTHS_BALANCE` spans **`-96..-1`**, so `MONTHS_BALANCE >= -12` represents **exactly 12 months (`-12..-1`)**.

| Feature Name | Source Table | Source Columns | Formula / Definition | Business Interpretation | Missing-Value Treatment | Leakage Risk | Train Suitable? |
|---|---|---|---|---|---|---|---|
| `POS_HAS_HISTORY` | `POS_CASH_balance` | `SK_ID_CURR` | `1` if `SK_ID_CURR` present, else `0` | Flags prior POS/cash servicing footprint | `0` if unmatched | None (`<= -1`) | **Yes** (`Core V1`) |
| `POS_MONTHS_CNT` | `POS_CASH_balance` | `MONTHS_BALANCE` | `COUNT(MONTHS_BALANCE)` per `SK_ID_CURR` | Monthly POS/cash servicing snapshot depth | `0` if unmatched | None | **Yes** (`Core V1`) |
| `POS_CONTRACTS_NUNIQUE` | `POS_CASH_balance` | `SK_ID_PREV` | `NUNIQUE(SK_ID_PREV)` per `SK_ID_CURR` | Distinct POS/cash contracts serviced (incl. orphans) | `0` if unmatched | None | **Yes** (`Extended V2`) |
| `POS_SK_DPD_MAX` | `POS_CASH_balance` | `SK_DPD` | `MAX(SK_DPD)` | Peak days past due on internal POS/cash loans | `NaN` if unmatched | None | **Yes** (`Extended V2`) |
| `POS_SK_DPD_DEF_MAX` | `POS_CASH_balance` | `SK_DPD_DEF` | `MAX(SK_DPD_DEF)` | Peak material DPD (ignoring tolerance dust) | `NaN` if unmatched | None | **Yes** (`Core V1`) |
| `POS_SK_DPD_DEF_MEAN` | `POS_CASH_balance` | `SK_DPD_DEF` | `MEAN(SK_DPD_DEF)` | Average material DPD severity | `NaN` if unmatched | None | **Yes** (`Extended V2`) |
| `POS_DPD_MONTHS_RATIO` | `POS_CASH_balance` | `SK_DPD_DEF` | `COUNT(SK_DPD_DEF > 0) / POS_MONTHS_CNT` | Frequency of material DPD months | `NaN` if `POS_MONTHS_CNT == 0` | None | **Yes** (`Core V1`) |
| `POS_RECENT_12M_DPD_DEF_MAX` | `POS_CASH_balance` | `MONTHS_BALANCE`, `SK_DPD_DEF` | `MAX(SK_DPD_DEF)` where `MONTHS_BALANCE >= -12` (`-12..-1`) | Peak recent 12-month material POS delinquency | `NaN` if no rows in `-12..-1` | None | **Yes** (`Core V1`) |
| `POS_COMPLETED_CONTRACTS_RATIO` | `POS_CASH_balance` | `SK_ID_PREV`, `NAME_CONTRACT_STATUS` | Unique `SK_ID_PREV` ever `'Completed'` / `POS_CONTRACTS_NUNIQUE` | Share of POS contracts completed without default | `NaN` if unmatched | None | **Yes** (`Extended V2`) |
| `POS_REMAINING_INSTALMENTS_SUM` | `POS_CASH_balance` | `SK_ID_PREV`, `MONTHS_BALANCE`, `CNT_INSTALMENT_FUTURE`, `NAME_CONTRACT_STATUS` | Take latest `MONTHS_BALANCE` row per `SK_ID_PREV`; if `POS_HAS_HISTORY==1` & no `'Active'` latest rows -> `0.0`; else `SUM(CNT_INSTALMENT_FUTURE, min_count=1)` over `'Active'` | Remaining installments on currently active POS contracts (`0.0` if all closed vs. `NaN` if no POS history) | `NaN` if `POS_HAS_HISTORY == 0` | None | **Yes** (`Extended V2`) |

---

### 4.6 Credit Card Balance Pipeline (`credit_card_balance.csv` -> `SK_ID_CURR`)

Aggregated **directly by `SK_ID_CURR`** (preserving **1,082,816 rows / 28.1960%** absent from `previous_application.csv`). Verified `MONTHS_BALANCE` spans **`-96..-1`**, so `>= -12` = 12 months and `>= -6` = 6 months. Note column spelling **`AMT_RECIVABLE`**. All utilization & ATM drawing ratios sanitize negative overpayments (`AMT_BALANCE < 0`) and negative reversal adjustments (`AMT_DRAWINGS_* < 0`).

| Feature Name | Source Table | Source Columns | Formula / Definition | Business Interpretation | Missing-Value Treatment | Leakage Risk | Train Suitable? |
|---|---|---|---|---|---|---|---|
| `CC_HAS_HISTORY` | `credit_card_balance` | `SK_ID_CURR` | `1` if `SK_ID_CURR` present, else `0` (~29.1% of applicants) | Flags existing Home Credit revolving cardholder | `0` if unmatched | None (`<= -1`) | **Yes** (`Core V1`) |
| `CC_MONTHS_CNT` | `credit_card_balance` | `MONTHS_BALANCE` | `COUNT(MONTHS_BALANCE)` per `SK_ID_CURR` | Credit card statement cycle count | `0` if unmatched | None | **Yes** (`Extended V2`) |
| `CC_UTILIZATION_MEAN` | `credit_card_balance` | `AMT_BALANCE`, `AMT_CREDIT_LIMIT_ACTUAL` | Mean of `np.where(LIMIT > 0, np.clip(np.maximum(BALANCE, 0) / LIMIT, 0, 5.0), np.nan)` | Non-negative clamped revolving credit utilization (overpayments floored at `0`) | `NaN` if limit `<= 0` or unmatched | None | **Yes** (`Core V1`) |
| `CC_UTILIZATION_MAX` | `credit_card_balance` | `AMT_BALANCE`, `AMT_CREDIT_LIMIT_ACTUAL` | Max of `np.where(LIMIT > 0, np.clip(np.maximum(BALANCE, 0) / LIMIT, 0, 5.0), np.nan)` | Peak limit exhaustion / over-limit utilization (`>1.0`) | `NaN` if limit `<= 0` or unmatched | None | **Yes** (`Core V1`) |
| `CC_RECENT_6M_UTILIZATION_MEAN` | `credit_card_balance` | `MONTHS_BALANCE`, `AMT_BALANCE`, `AMT_CREDIT_LIMIT_ACTUAL` | Clamped non-negative utilization mean for `MONTHS_BALANCE >= -6` (`-6..-1`, 6 months) | Recent 6-month revolving utilization trend | `NaN` if no `-6..-1` rows or limit `<= 0` | None | **Yes** (`Extended V2`) |
| `CC_BALANCE_MEAN` | `credit_card_balance` | `AMT_BALANCE` | `MEAN(AMT_BALANCE)` (unclipped, preserves credit balances) | Average revolving balance carried | `NaN` if unmatched | None | **Yes** (`Extended V2`) |
| `CC_BALANCE_STD` | `credit_card_balance` | `AMT_BALANCE` | `STD(AMT_BALANCE)` | Balance volatility across statement cycles | `NaN` if `< 2` statements | None | **Yes** (`Extended V2`) |
| `CC_ATM_DRAWINGS_RATIO` | `credit_card_balance` | `AMT_DRAWINGS_ATM_CURRENT`, `AMT_DRAWINGS_CURRENT` | Sum `atm_pos = np.maximum(ATM, 0)` (`min_count=1`) & `tot_pos = np.maximum(TOT, 0)` (`min_count=1`); `np.where(tot_pos > 0, np.clip(atm_pos / tot_pos, 0, 1.0), np.nan)` | Non-negative cash-advance share via ATM (reversals clamped safely) | `NaN` if `tot_pos <= 0`, all null, or unmatched | None | **Yes** (`Core V1`) |
| `CC_CNT_DRAWINGS_ATM_MEAN` | `credit_card_balance` | `CNT_DRAWINGS_ATM_CURRENT` | `MEAN(CNT_DRAWINGS_ATM_CURRENT)` | Average monthly ATM cash withdrawals | `NaN` if all null/unmatched | None | **Yes** (`Extended V2`) |
| `CC_MIN_PAYMENT_COVERAGE_MEAN` | `credit_card_balance` | `AMT_PAYMENT_TOTAL_CURRENT`, `AMT_INST_MIN_REGULARITY` | Mean of `np.where(MIN_REG >= 1.0, np.clip(np.maximum(PAY_TOT, 0) / MIN_REG, 0, 20.0), np.nan)` | Payment coverage relative to minimum due (`>=1.0` guard) | `NaN` if min `< 1.0` or unmatched | None | **Yes** (`Extended V2`) |
| `CC_SK_DPD_DEF_MAX` | `credit_card_balance` | `SK_DPD_DEF` | `MAX(SK_DPD_DEF)` | Peak card material delinquency | `NaN` if unmatched | None | **Yes** (`Core V1`) |
| `CC_DPD_MONTHS_RATIO` | `credit_card_balance` | `SK_DPD_DEF` | `COUNT(SK_DPD_DEF > 0) / CC_MONTHS_CNT` | Fraction of card cycles in material DPD | `NaN` if `CC_MONTHS_CNT == 0` | None | **Yes** (`Extended V2`) |

---

### 4.7 Installment Payments Pipeline (`installments_payments.csv` -> `SK_ID_CURR`)

Aggregated **directly by `SK_ID_CURR`** (preserving **1,250,826 rows / 9.1936%** absent from `previous_application.csv`). Row-level payment timing & ratios are computed prior to `groupby("SK_ID_CURR")` with explicit denominator protection (`AMT_INSTALMENT >= 1.0`) and `min_count=1` on sums.

| Feature Name | Source Table | Source Columns | Formula / Definition | Business Interpretation | Missing-Value Treatment | Leakage Risk | Train Suitable? |
|---|---|---|---|---|---|---|---|
| `INST_HAS_HISTORY` | `installments_payments` | `SK_ID_CURR` | `1` if `SK_ID_CURR` present, else `0` | Flags presence of historical repayment ledger | `0` if unmatched | None (`<= -1`) | **Yes** (`Core V1`) |
| `INST_PAYMENT_CNT` | `installments_payments` | `NUM_INSTALMENT_NUMBER` | `COUNT(NUM_INSTALMENT_NUMBER)` per `SK_ID_CURR` | Total historical installment records | `0` if unmatched | None | **Yes** (`Extended V2`) |
| `INST_DBD_MEAN` | `installments_payments` | `DAYS_INSTALMENT`, `DAYS_ENTRY_PAYMENT` | Mean of `DAYS_INSTALMENT - DAYS_ENTRY_PAYMENT` (`>0` early, `<0` late) | Average payment earliness/lateness in days | `NaN` if unmatched or all entry dates null | None | **Yes** (`Core V1`) |
| `INST_DPD_MEAN` | `installments_payments` | `DAYS_ENTRY_PAYMENT`, `DAYS_INSTALMENT` | Mean of `np.maximum(DAYS_ENTRY_PAYMENT - DAYS_INSTALMENT, 0)` | Average days past due across installments | `NaN` if unmatched/null | None | **Yes** (`Extended V2`) |
| `INST_DPD_MAX` | `installments_payments` | `DAYS_ENTRY_PAYMENT`, `DAYS_INSTALMENT` | `MAX(np.maximum(DAYS_ENTRY_PAYMENT - DAYS_INSTALMENT, 0))` | Worst single installment delay (days late) | `NaN` if unmatched/null | None | **Yes** (`Core V1`) |
| `INST_LATE_PAYMENT_RATIO` | `installments_payments` | `DAYS_ENTRY_PAYMENT`, `DAYS_INSTALMENT` | Mean of `np.where(ENTRY.notna(), (ENTRY > INSTALMENT).astype(float), np.nan)` | Fraction of installments paid past due date | `NaN` if unmatched/null | None | **Yes** (`Core V1`) |
| `INST_SEVERE_LATE_RATIO_30D` | `installments_payments` | `DAYS_ENTRY_PAYMENT`, `DAYS_INSTALMENT` | Mean of `(ENTRY - INSTALMENT > 30)` where `ENTRY.notna()` | Share of installments paid >30 days late | `NaN` if unmatched/null | None | **Yes** (`Extended V2`) |
| `INST_RECENT_12M_LATE_RATIO` | `installments_payments` | `DAYS_INSTALMENT`, `DAYS_ENTRY_PAYMENT` | Late ratio filtered to `DAYS_INSTALMENT >= -365` | Recent 12-month repayment slippage | `NaN` if no `-365..-1` installments | None | **Yes** (`Core V1`) |
| `INST_PAYMENT_RATIO_MEAN` | `installments_payments` | `AMT_PAYMENT`, `AMT_INSTALMENT` | Mean of `np.where(AMT_INSTALMENT >= 1.0, np.clip(AMT_PAYMENT / AMT_INSTALMENT, 0.0, 10.0), np.nan)` | Average installment coverage (protected from penny `<1.0` denominators) | `NaN` if all denom `< 1.0` or unmatched | None | **Yes** (`Core V1`) |
| `INST_UNDERPAYMENT_RATIO` | `installments_payments` | `AMT_PAYMENT`, `AMT_INSTALMENT` | Mean of `np.where(AMT_PAYMENT.notna() & (AMT_INSTALMENT >= 1.0), (AMT_PAYMENT < AMT_INSTALMENT - 1e-3).astype(float), np.nan)` | Share of billed installments underpaid | `NaN` if unmatched or all `< 1.0` | None | **Yes** (`Core V1`) |
| `INST_PAYMENT_DIFF_SUM` | `installments_payments` | `AMT_INSTALMENT`, `AMT_PAYMENT` | `SUM(AMT_INSTALMENT - AMT_PAYMENT, min_count=1)` | Cumulative lifetime payment shortfall (`>0`) or overpayment (`<0`) | `NaN` if unmatched or all payment null | None | **Yes** (`Extended V2`) |
| `INST_PAYMENT_DIFF_STD` | `installments_payments` | `AMT_INSTALMENT`, `AMT_PAYMENT` | `STD(AMT_INSTALMENT - AMT_PAYMENT)` | Volatility of payment shortfalls | `NaN` if `< 2` valid rows | None | **Yes** (`Extended V2`) |
| `INST_VERSION_CHANGE_MAX` | `installments_payments` | `NUM_INSTALMENT_VERSION` | `MAX(NUM_INSTALMENT_VERSION)` | Schedule restructuring / modification frequency | `NaN` if unmatched | None | **Yes** (`Extended V2`) |

---

## 5. Train / Test Consistency & Validation Architecture

### 5.1 Deterministic Pipeline Parity
- **Shared Builder:** A single pure feature builder (`build_customer_feature_matrix(split="train" | "test")`) collapses each auxiliary table independently by `SK_ID_CURR` and merges identically onto `application_train.csv` and `application_test.csv`.
- **No Fold-Dynamic Indicator Columns:** Static missingness indicators (`APP_EXT_SOURCE_1_IS_MISSING`, `*_HAS_HISTORY`, `BB_HAS_HISTORY`, etc.) are computed deterministically *prior* to splitting. Dynamic `SimpleImputer(..., add_indicator=True)` is **prohibited** so sparse-null features (like `DAYS_LAST_PHONE_CHANGE` with `1` null in train, `0` in test) never alter column counts across folds.
- **Canonical Schema Manifest (`feature_schema_v1.json`):** Fixes ordered feature list, numeric vs. categorical column sets, and dtypes for strict train/val/test/inference alignment.

### 5.2 Model-Specific Preprocessing & Validation Strategy
1. **Customer ID & Protected Metadata Handling:** `SK_ID_CURR`, `TARGET`, and fairness audit columns (`CODE_GENDER`, `APP_AGE_YEARS`) are stored cleanly; `SK_ID_CURR` and `TARGET` are stripped before model `.fit()` / `.predict()`.
2. **Stratified Holdout & CV Split:**
   - Reserve **80% Development (`246,009` rows)** and **20% Untouched Calibration & Final Hold-Out (`61,502` rows)** via `StratifiedShuffleSplit` / `train_test_split(..., stratify=y, random_state=42)`.
   - Evaluate models and feature ablations inside the 80% Development set via **5-fold `StratifiedKFold(n_splits=5, shuffle=True, random_state=42)`**.
3. **Separate Numerical vs. Categorical Pipelines (Zero `ValueError`, Fold-Scoped Fit Only):**
   - **CatBoost Pipeline:**
     - Numerical features: **no imputation** (CatBoost uses native `NaN` routing).
     - Categorical features (`str` columns): deterministic `fillna("__MISSING__")`; passed via `cat_features` (no target statistics fitted outside CatBoost's internal ordered boosting).
   - **EBM (`ExplainableBoostingClassifier`, `interpret 0.7.8`) Pipeline:**
     - Build a `ColumnTransformer` strictly separating `num_cols` and `cat_cols` (never applying `SimpleImputer(strategy="median")` to strings):
       - `num_cols`: `SimpleImputer(strategy="median")` **fit exclusively on `X_tr_fold`**, then `.transform()`-ed onto `X_va_fold`, holdout, and `application_test`.
       - `cat_cols`: `SimpleImputer(strategy="constant", fill_value="__MISSING__")` passed to EBM's native categorical feature types (or benchmarked against frequency-grouped `ORGANIZATION_TYPE` + `OrdinalEncoder(handle_unknown="use_encoded_value", unknown_value=-1)` in Phase 5).
4. **Evaluation Suite:** Report **ROC-AUC** (primary), **PR-AUC**, **Brier Score** (calibration via OOF/holdout isotonic/Platt scaling), and **KS / Recall@FPR**.

---

## 6. Proposed Model Inputs: Core V1 (81 Features) vs. Extended V2

> **Train-Only Pruning Rationale:** All `16` near-constant application flags (`>= 99.5%` single value in `application_train.csv`) and `44` collinear building descriptors (`~50–70%` missingness) are excluded based strictly on `application_train.csv` inspection — never test-set statistics. Keeping **Core V1 at 81 features** maintains fast CPU training and bounded memory for `ExplainableBoostingClassifier` on `307,511` rows.

### 6.1 Core V1 Feature Set (**81 Features** — Shared Baseline for CatBoost & EBM)
- **Application Core, Static Missingness & Domain Ratios (30 features):**  
  `NAME_CONTRACT_TYPE`, `NAME_INCOME_TYPE`, `NAME_EDUCATION_TYPE`, `NAME_FAMILY_STATUS`, `NAME_HOUSING_TYPE`, `OCCUPATION_TYPE`, `ORGANIZATION_TYPE`, `FLAG_OWN_CAR`, `OWN_CAR_AGE`, `FLAG_OWN_REALTY`, `AMT_INCOME_TOTAL`, `AMT_CREDIT`, `AMT_ANNUITY`, `AMT_GOODS_PRICE`, `REGION_POPULATION_RELATIVE`, `REGION_RATING_CLIENT_W_CITY`, `APP_AGE_YEARS`, `APP_EMPLOYED_YEARS`, `APP_DAYS_EMPLOYED_ANOM`, `APP_EMPLOYED_TO_AGE_RATIO`, `APP_CREDIT_TO_INCOME`, `APP_ANNUITY_TO_INCOME`, `APP_CREDIT_TO_ANNUITY`, `APP_CREDIT_TO_GOODS`, `APP_DOWN_PAYMENT_IMPLIED`, `APP_INCOME_PER_PERSON`, `APP_CONTACT_FLAG_SUM`, `APP_ADDR_MISMATCH_SCORE`, `APP_PHONE_CHANGE_YEARS`, `APP_EXT_SOURCE_1_IS_MISSING`.
- **External Scores & Inquiries (9 features):**  
  `EXT_SOURCE_1`, `EXT_SOURCE_2`, `EXT_SOURCE_3`, `APP_EXT_SOURCE_MEAN`, `APP_EXT_SOURCE_MIN`, `APP_EXT_SOURCE_MAX`, `APP_EXT_SOURCE_COUNT`, `APP_EXT_SOURCE_2X3`, `AMT_REQ_CREDIT_BUREAU_YEAR`.
- **Bureau & Bureau Balance Core (17 features):**  
  `BUREAU_HAS_HISTORY`, `BB_HAS_HISTORY`, `BUREAU_LOAN_CNT`, `BUREAU_ACTIVE_CNT`, `BUREAU_ACTIVE_RATIO`, `BUREAU_BAD_DEBT_OR_SOLD_CNT`, `BUREAU_DAYS_CREDIT_MIN`, `BUREAU_DAYS_CREDIT_MAX`, `BUREAU_DEBT_SUM`, `BUREAU_CREDIT_SUM_TOTAL`, `BUREAU_DEBT_TO_CREDIT_RATIO`, `BUREAU_ACTIVE_DEBT_TO_INCOME`, `BUREAU_OVERDUE_SUM`, `BUREAU_DPD_MAX`, `BB_DPD_MAX`, `BB_DPD_ANY_RATIO`, `BB_DPD_RECENT_12M_MAX`.
- **Previous Application Core (8 features):**  
  `PREV_HAS_HISTORY`, `PREV_APP_CNT`, `PREV_APPROVED_CNT`, `PREV_REFUSED_CNT`, `PREV_APPROVAL_RATE`, `PREV_REFUSAL_RATE`, `PREV_CREDIT_TO_APP_MEAN`, `PREV_DAYS_DECISION_MAX`.
- **POS Cash Balance Core (5 features):**  
  `POS_HAS_HISTORY`, `POS_MONTHS_CNT`, `POS_SK_DPD_DEF_MAX`, `POS_DPD_MONTHS_RATIO`, `POS_RECENT_12M_DPD_DEF_MAX`.
- **Credit Card Balance Core (5 features):**  
  `CC_HAS_HISTORY`, `CC_UTILIZATION_MEAN`, `CC_UTILIZATION_MAX`, `CC_ATM_DRAWINGS_RATIO`, `CC_SK_DPD_DEF_MAX`.
- **Installments Core (7 features):**  
  `INST_HAS_HISTORY`, `INST_DBD_MEAN`, `INST_DPD_MAX`, `INST_LATE_PAYMENT_RATIO`, `INST_RECENT_12M_LATE_RATIO`, `INST_PAYMENT_RATIO_MEAN`, `INST_UNDERPAYMENT_RATIO`.

### 6.2 Extended V2 Feature Set (~140–175 Features — CatBoost Full & Pruned-EBM Candidate)
Adds every feature labeled `Extended V2` across Section 4:
- Recent vs. lifetime windows (`BB_DPD_RECENT_12M_RATIO`, `CC_RECENT_6M_UTILIZATION_MEAN`, `PREV_RECENT_REFUSAL_RATE_12M`).
- Bureau balance status mix (`BB_TOTAL_MONTHS_CNT`, `BB_PER_LOAN_MONTHS_MEAN`, `BB_DPD_MEAN`, `BB_DPD_SEVERE_CNT`, `BB_STATUS_C_RATIO`, `BB_STATUS_X_RATIO`).
- Bureau active maturities, overdue peaks, prolongations, annuities (`BUREAU_CLOSED_CNT`, `BUREAU_CREDIT_TYPES_NUNIQUE`, `BUREAU_DAYS_CREDIT_MEAN`, `BUREAU_DAYS_ENDDATE_MAX`, `BUREAU_ACTIVE_ENDDATE_MEAN`, `BUREAU_OVERDUE_MAX`, `BUREAU_PROLONG_SUM`, `BUREAU_ANNUITY_SUM`).
- Previous application splits (`PREV_CANCELED_CNT`, `PREV_CREDIT_TO_APP_MIN`, `PREV_APPROVED_AMT_CREDIT_MEAN`, `PREV_APPROVED_AMT_CREDIT_MAX`, `PREV_APPROVED_ANNUITY_MEAN`, `PREV_DAYS_DECISION_MIN`, `PREV_CNT_PAYMENT_MEAN`, `PREV_DOWN_PAYMENT_RATE_MEAN`, `PREV_HIGH_YIELD_SHARE`, `PREV_UNTERMINATED_TERM_CNT`, `PREV_OPEN_REVOLVING_CNT`, `PREV_CASH_LOAN_SHARE`).
- Application extensions (`APP_CHILDREN_RATIO`, `APP_EXT_SOURCE_STD`, `APP_OWN_CAR_AGE_IS_MISSING`, `APP_OCCUPATION_IS_MISSING`, `APP_DEF_30_RATIO`, `APP_DEF_60_RATIO`, `APP_BUREAU_INQ_YEAR_RATIO`, `APP_DOC_SUBMITTED_COUNT`, `APP_HOUSING_INFO_COUNT`, `TOTALAREA_MODE`, `DEF_30_CNT_SOCIAL_CIRCLE`).
- POS remaining installments & completion ratio (`POS_CONTRACTS_NUNIQUE`, `POS_SK_DPD_MAX`, `POS_SK_DPD_DEF_MEAN`, `POS_COMPLETED_CONTRACTS_RATIO`, `POS_REMAINING_INSTALMENTS_SUM`).
- CC cycle depth, balance std, ATM count, min-payment coverage, DPD share (`CC_MONTHS_CNT`, `CC_BALANCE_MEAN`, `CC_BALANCE_STD`, `CC_CNT_DRAWINGS_ATM_MEAN`, `CC_MIN_PAYMENT_COVERAGE_MEAN`, `CC_DPD_MONTHS_RATIO`).
- Installment payment counts, severe 30d late rate, shortfall sums/std, version changes (`INST_PAYMENT_CNT`, `INST_DPD_MEAN`, `INST_SEVERE_LATE_RATIO_30D`, `INST_PAYMENT_DIFF_SUM`, `INST_PAYMENT_DIFF_STD`, `INST_VERSION_CHANGE_MAX`).

---

## 7. Recommended Project Architecture (Zero New Dependencies & Existing Pipeline Preservation)

Existing pipelines **remain completely isolated and untouched**:
- **Existing US Mortgage Default Pipeline:** `ml/datasets/processed/{X_train,X_test,y_train,y_test}.csv`, `ml/models/{catboost_model.cbm, ebm_model.pkl, preprocessing/}`, `ml/reports/{explainability,fairness}/`, served via `backend/app/services/default_prediction_service.py`.
- **Existing Indian Historical Loan-Approval Pipeline (`experimental`):** `ml/datasets/processed/loan_approval/`, `ml/models/loan_approval/`, `ml/reports/loan_approval/`, served via `backend/app/services/loan_approval_service.py`.

All future Home Credit modules use **only packages already installed in `backend/.venv`** (`pandas`, `numpy`, `scipy`, `scikit-learn`, `catboost`, `interpret`, `shap`, `joblib`):

```text
D:\credit-score\ml\
├── datasets\
│   ├── raw\
│   │   ├── Loan_Default.csv                     # [PRESERVED]
│   │   ├── archit_loan.csv                      # [PRESERVED]
│   │   └── home_credit\                         # [ACTIVE] 10 Kaggle Home Credit CSVs
│   └── processed\
│       ├── X_train.csv, ...                     # [PRESERVED]
│       ├── loan_approval\                       # [PRESERVED]
│       └── home_credit\                         # [NEW - Future Phase 4]
│           ├── features_train_v1.csv.gz         # Pandas native gzip CSV (no pyarrow/fastparquet)
│           ├── features_test_v1.csv.gz
│           ├── feature_schema_v1.json           # Canonical column order, numeric/cat split, dtypes
│           └── build_audit_metrics.json         # 43,041 BB orphan count & 17 update mask count
├── src\
│   └── home_credit\                             # [NEW - Future Phase 4+]
│       ├── __init__.py
│       ├── config.py
│       ├── features\
│       │   ├── application.py                   # Column-scoped 365243, static missing flags, ratios
│       │   ├── bureau.py                        # All 1,716,428 rows kept + BB_HAS_HISTORY + >=-11 window
│       │   ├── previous_applications.py         # Term vs. revolving unterminated split
│       │   ├── pos_cash.py                      # Direct SK_ID_CURR aggregation
│       │   ├── credit_card.py                   # Clamped utilization & ATM drawing ratios
│       │   ├── installments.py                  # Protected AMT_INSTALMENT >= 1.0 ratios & min_count=1
│       │   └── pipeline.py                      # Deterministic builder + 1:1 grain assertions
│       ├── training\
│       │   ├── split.py                         # 80/20 holdout + 5-fold StratifiedKFold
│       │   ├── preprocess.py                    # Separate numeric/categorical ColumnTransformer
│       │   ├── train_catboost.py
│       │   └── train_ebm.py
│       ├── evaluation\
│       │   ├── metrics.py                       # ROC-AUC, PR-AUC, Brier, KS, Calibration
│       │   └── compare_models.py
│       ├── explainability\
│       │   ├── shap_catboost.py                 # TreeSHAP global & local explanations
│       │   └── ebm_terms.py                     # Exact EBM additive term extraction
│       └── fairness\
│           └── disparity_audit.py               # Group TPR/FPR/selection-rate/AUC via sklearn & numpy (no fairlearn)
├── models\
│   ├── catboost_model.cbm, ebm_model.pkl        # [PRESERVED]
│   ├── loan_approval\                           # [PRESERVED]
│   └── home_credit\                             # [NEW - Future Phase 5+]
│       ├── catboost\
│       ├── ebm\
│       ├── preprocessors\                       # Joblib-serialized fold/final ColumnTransformers
│       ├── calibrators\
│       └── model_card.md
├── notebooks\
│   ├── 01..11_*.ipynb                           # [PRESERVED]
│   └── home_credit\
└── reports\
    ├── explainability\, fairness\, loan_approval\ # [PRESERVED]
    └── home_credit\
        ├── HOME_CREDIT_DATASET_AUDIT.md
        ├── HOME_CREDIT_REFERENTIAL_INTEGRITY.md
        ├── HOME_CREDIT_DESIGN_REVIEW.md
        └── HOME_CREDIT_FEATURE_ENGINEERING_DESIGN.md
```

---

## 8. Key Decisions, Assumptions, Unresolved Questions & Risks

### Decisions & Assumptions
- **Storage Without Extra Dependencies (`.csv.gz` + `.joblib`):** Because `pyarrow` and `fastparquet` are absent from `backend/.venv`, processed feature matrices use compressed pandas CSV (`.csv.gz`) alongside `joblib`-serialized transformers and JSON schemas.
- **Fairness Auditing Without `fairlearn`:** Group disparity metrics (Demographic Parity Difference/Ratio, Equal Opportunity / Equalized Odds TPR & FPR gaps, group-wise ROC-AUC across `CODE_GENDER` and age bins) will be computed directly using `scikit-learn` (`confusion_matrix`, `roc_auc_score`) + `numpy`.
- **No Synthetic Linkage for Orphan `bureau_balance` Rows:** The `43,041` orphan `SK_ID_BUREAU` groups (`3,120,184` rows) remain isolated and quantified in `build_audit_metrics.json`.

### Unresolved Questions (Requiring Sign-Off Prior to Serving)
1. **Production Input Mapping:** Whether AVENOR backend serves Home Credit strictly as a standalone global credit-risk benchmark contract or adds an Indian-retail schema adapter without `EXT_SOURCE_*`.
2. **Protected Attribute Policy:** Benchmark `CODE_GENDER` included vs. excluded during Phase 5 modeling and select based on fairness-performance trade-off.
3. **Currency / Unit Clarity:** Ensure future UI surfaces distinguish Kaggle Home Credit historical monetary amounts from Indian INR customer profiles.

### Engineering & Modelling Risks
- **EBM High-Cardinality & Memory Overhead (`ORGANIZATION_TYPE` = 58 levels):** Even at ~81 features, 58 levels in `ORGANIZATION_TYPE` increase EBM spline/interaction size. **Mitigation:** Benchmark `interactions=0` first; evaluate grouping rare `ORGANIZATION_TYPE` categories inside training folds (`<0.5%` -> `"Other_Rare"`) if runtime/memory pressure appears.
- **17-Row `DAYS_CREDIT_UPDATE > 0` Debt Sensitivity:** Retaining those 17 train loans keeps `BUREAU_LOAN_CNT`, `BUREAU_ACTIVE_CNT`, and 102 `bureau_balance` rows intact, though `AMT_CREDIT_SUM_DEBT` may reflect a `+10..+23` day refresh. **Mitigation:** Run a Phase 5 OOF sensitivity check comparing retained vs. masked debt on those 17 rows.

---

## 9. Non-Modification Confirmation

- Only this design document (`D:\credit-score\ml\reports\home_credit\HOME_CREDIT_FEATURE_ENGINEERING_DESIGN.md`) was updated.
- No Python modules, notebooks, processed datasets, trained models, frontend/backend code, dependencies, or MongoDB records were created or modified.

**Stopping here as requested. Awaiting your approval before implementing Phase 4.**
