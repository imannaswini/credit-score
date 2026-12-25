# AVENOR — Home Credit Referential Integrity Report (Phase 2.1)

**Dataset Directory:** `D:\credit-score\ml\datasets\raw\home_credit\`  
**Mode:** Strictly Read-Only Verification  
**Scope:** Independent verification of the four orphan key relationships reported in `D:\credit-score\ml\reports\home_credit\HOME_CREDIT_DATASET_AUDIT.md`.

---

## 1. Executive Summary

All four orphan-ID findings from Phase 2 are **confirmed as genuine source-dataset characteristics**, not CSV parsing defects, data-type mismatches, leading/trailing whitespace artifacts, malformed identifiers, or key-domain errors.

Specifically:
- **Zero parsing or formatting defects:** Across both parent tables (`bureau.csv`, `previous_application.csv`) and all four child tables (`bureau_balance.csv`, `POS_CASH_balance.csv`, `credit_card_balance.csv`, `installments_payments.csv`), there are `0` null identifiers, `0` whitespace differences (`ws_diff=0`), `0` non-digit/malformed identifiers (`malformed=0`), and `0` duplicate parent keys (`dup_keys=0`).
- **Exact raw-string vs. integer parity:** Raw string matching (`dtype={col: str}`) and trimmed `int64` matching produced identical unique key counts (`unique_raw == unique_int`) and identical unmatched row counts (`unmatched_raw_rows == unmatched_int_rows`) for every relationship.
- **Compatible numeric ID domains:** Every unmatched child identifier falls strictly inside its parent table's numeric min/max ID range.
- **Critical modeling & feature-engineering implication:**
  - `POS_CASH_balance.csv`, `credit_card_balance.csv`, and `installments_payments.csv` carry an `SK_ID_CURR` column directly on each row, and their orphan `SK_ID_PREV` rows belong to valid customers in `application_train.csv` and `application_test.csv`. In particular, **28.1960% of `credit_card_balance.csv` rows (1,082,816 rows)** lack a matching `previous_application.SK_ID_PREV`; joining strictly through `previous_application.csv` would silently discard over a quarter of credit-card history. These three tables should be aggregated directly by `SK_ID_CURR` (while retaining `previous_application`-linked aggregates separately if needed).
  - Conversely, `bureau_balance.csv` has **no `SK_ID_CURR` column**, so its **43,041 orphan `SK_ID_BUREAU` IDs (3,120,184 rows / 11.4293% of rows)** cannot be linked to any `SK_ID_CURR` customer record without inventing parent bureau rows and remain structurally unlinkable at the customer level.

---

## 2. Verification Methodology

1. **Streaming CSV Inspection:** Read key columns from all parent and child CSVs in `1,000,000`-row chunks (`pd.read_csv(..., dtype={col: str}, chunksize=1000000, keep_default_na=True)`) without modifying raw files.
2. **Dual-Representation Matching:** Validated both **raw string identity** and **trimmed `int64` numeric identity** to rule out float-casting precision issues, string vs. int mismatches, or padding/whitespace corruption.
3. **Identifier Integrity Checks:** Counted null keys, whitespace discrepancies (`raw != raw.strip()`), non-digit/malformed strings, and duplicate primary keys in `bureau.csv` (`SK_ID_BUREAU`) and `previous_application.csv` (`SK_ID_PREV`).
4. **Domain & Coverage Checks:** Compared numeric min/max ID ranges for parent keys, child keys, and unmatched keys, sampled representative unmatched IDs, and verified `SK_ID_CURR` membership against `application_train.csv` and `application_test.csv` for the three `SK_ID_PREV` child tables.

---

## 3. Summary Comparison Table

| Child Table -> Key | Parent Table | Parent Rows | Child Rows | Parent Unique IDs | Child Unique IDs | Matched Unique IDs | Unmatched Unique IDs | Unmatched Child Rows | Orphan % (Unique IDs) | Orphan % (Child Rows) |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `bureau_balance.csv` -> `SK_ID_BUREAU` | `bureau.csv` | 1,716,428 | 27,299,925 | 1,716,428 | 817,395 | 774,354 | 43,041 | 3,120,184 | 5.2656% | 11.4293% |
| `POS_CASH_balance.csv` -> `SK_ID_PREV` | `previous_application.csv` | 1,670,214 | 10,001,358 | 1,670,214 | 936,325 | 898,903 | 37,422 | 340,561 | 3.9967% | 3.4051% |
| `credit_card_balance.csv` -> `SK_ID_PREV` | `previous_application.csv` | 1,670,214 | 3,840,312 | 1,670,214 | 104,307 | 92,935 | 11,372 | 1,082,816 | 10.9024% | 28.1960% |
| `installments_payments.csv` -> `SK_ID_PREV` | `previous_application.csv` | 1,670,214 | 13,605,401 | 1,670,214 | 997,752 | 958,905 | 38,847 | 1,250,826 | 3.8935% | 9.1936% |

---

## 4. Parent Key Integrity Results

| Parent Table | Key Column | Total Rows | Nulls | Whitespace Diffs | Malformed | Unique Raw Keys | Unique Int64 Keys | Duplicate Keys | Numeric Range |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| `bureau.csv` | `SK_ID_BUREAU` | 1,716,428 | 0 | 0 | 0 | 1,716,428 | 1,716,428 | 0 | 5,000,000 .. 6,843,457 |
| `previous_application.csv` | `SK_ID_PREV` | 1,670,214 | 0 | 0 | 0 | 1,670,214 | 1,670,214 | 0 | 1,000,001 .. 2,845,382 |

Both parent key columns are strictly unique, clean integer identifiers with zero nulls or formatting anomalies.

---

## 5. Detailed Relationship Findings

### 5.1 `bureau_balance.SK_ID_BUREAU` vs `bureau.SK_ID_BUREAU`
- **Status Classification:** **Verified genuine source-dataset referential omission (structurally unlinkable to `SK_ID_CURR`; NOT a parsing/join bug).**
- **Parsing & Formatting Checks:** `nulls=0`, `ws_diff=0`, `malformed=0`.
- **Key Counts:**
  - Parent (`bureau.csv`): `1,716,428` rows, `1,716,428` unique IDs (`unique_raw == unique_int == 1,716,428`).
  - Child (`bureau_balance.csv`): `27,299,925` rows, `817,395` unique IDs (`unique_raw == unique_int == 817,395`).
  - Matched: `774,354` unique IDs (`24,179,741` child rows).
  - Unmatched: `43,041` unique IDs (**5.2656%** of child unique IDs); `3,120,184` child rows (**11.4293%** of child rows; identical under raw string and int64 matching).
- **Range & Sample Unmatched IDs:**
  - Parent range: `5,000,000 .. 6,843,457`
  - Child range: `5,001,709 .. 6,842,888`
  - Unmatched range: `5,001,709 .. 6,842,857` (strictly within parent key domain)
  - Sample unmatched IDs: `[5717409, 5718727, 5718895, 5719020, 5719021]`
- **Assessment:** Because `bureau_balance.csv` contains only `SK_ID_BUREAU`, `MONTHS_BALANCE`, and `STATUS` (and no `SK_ID_CURR`), these `43,041` orphan bureau IDs (`3,120,184` monthly rows) cannot be mapped to any applicant in `application_train.csv` or `application_test.csv` and should be left unmatched/excluded during `bureau -> SK_ID_CURR` aggregation.

### 5.2 `POS_CASH_balance.SK_ID_PREV` vs `previous_application.SK_ID_PREV`
- **Status Classification:** **Verified genuine source-dataset referential omission (recoverable via `SK_ID_CURR`; NOT a parsing/join bug).**
- **Parsing & Formatting Checks:** `nulls=0`, `ws_diff=0`, `malformed=0`.
- **Key Counts:**
  - Parent (`previous_application.csv`): `1,670,214` rows, `1,670,214` unique IDs (`unique_raw == unique_int == 1,670,214`).
  - Child (`POS_CASH_balance.csv`): `10,001,358` rows, `936,325` unique IDs (`unique_raw == unique_int == 936,325`).
  - Matched: `898,903` unique IDs (`9,660,797` child rows).
  - Unmatched: `37,422` unique IDs (**3.9967%** of child unique IDs); `340,561` child rows (**3.4051%** of child rows; identical under raw string and int64 matching).
- **Range & Sample Unmatched IDs:**
  - Parent range: `1,000,001 .. 2,845,382`
  - Child range: `1,000,001 .. 2,843,499`
  - Unmatched range: `1,000,021 .. 2,843,449`
  - Sample unmatched IDs: `[1083242, 1121217, 1797213, 2189143, 2671049]`
- **Customer (`SK_ID_CURR`) Coverage of Orphan Rows:**
  - Distinct unmatched `SK_ID_CURR` in `application_train.csv`: `27,784`
  - Distinct unmatched `SK_ID_CURR` in `application_test.csv`: `5,746`
- **Assessment:** Orphan `SK_ID_PREV` contracts in `POS_CASH_balance.csv` belong directly to active applicants across train and test. Aggregating `POS_CASH_balance.csv` directly by `SK_ID_CURR` preserves all `10,001,358` behavioral records without loss.

### 5.3 `credit_card_balance.SK_ID_PREV` vs `previous_application.SK_ID_PREV`
- **Status Classification:** **Verified genuine source-dataset referential omission (recoverable via `SK_ID_CURR`; NOT a parsing/join bug).**
- **Parsing & Formatting Checks:** `nulls=0`, `ws_diff=0`, `malformed=0`.
- **Key Counts:**
  - Parent (`previous_application.csv`): `1,670,214` rows, `1,670,214` unique IDs (`unique_raw == unique_int == 1,670,214`).
  - Child (`credit_card_balance.csv`): `3,840,312` rows, `104,307` unique IDs (`unique_raw == unique_int == 104,307`).
  - Matched: `92,935` unique IDs (`2,757,496` child rows).
  - Unmatched: `11,372` unique IDs (**10.9024%** of child unique IDs); `1,082,816` child rows (**28.1960%** of child rows; identical under raw string and int64 matching).
- **Range & Sample Unmatched IDs:**
  - Parent range: `1,000,001 .. 2,845,382`
  - Child range: `1,000,018 .. 2,843,496`
  - Unmatched range: `1,000,096 .. 2,843,476`
  - Sample unmatched IDs: `[1039039, 1891521, 2095912, 2332261, 2582071]`
- **Customer (`SK_ID_CURR`) Coverage of Orphan Rows:**
  - Distinct unmatched `SK_ID_CURR` in `application_train.csv`: `9,163`
  - Distinct unmatched `SK_ID_CURR` in `application_test.csv`: `2,205`
- **Assessment:** This relationship shows the largest row-level impact (**28.1960%** of rows lack a row in `previous_application.csv`). Direct `SK_ID_CURR` aggregation is essential here so more than 1.08M credit card monthly balance rows are retained accurately.

### 5.4 `installments_payments.SK_ID_PREV` vs `previous_application.SK_ID_PREV`
- **Status Classification:** **Verified genuine source-dataset referential omission (recoverable via `SK_ID_CURR`; NOT a parsing/join bug).**
- **Parsing & Formatting Checks:** `nulls=0`, `ws_diff=0`, `malformed=0`.
- **Key Counts:**
  - Parent (`previous_application.csv`): `1,670,214` rows, `1,670,214` unique IDs (`unique_raw == unique_int == 1,670,214`).
  - Child (`installments_payments.csv`): `13,605,401` rows, `997,752` unique IDs (`unique_raw == unique_int == 997,752`).
  - Matched: `958,905` unique IDs (`12,354,575` child rows).
  - Unmatched: `38,847` unique IDs (**3.8935%** of child unique IDs); `1,250,826` child rows (**9.1936%** of child rows; identical under raw string and int64 matching).
- **Range & Sample Unmatched IDs:**
  - Parent range: `1,000,001 .. 2,845,382`
  - Child range: `1,000,001 .. 2,843,499`
  - Unmatched range: `1,000,021 .. 2,843,476`
  - Sample unmatched IDs: `[1184783, 1330831, 1618622, 1991673, 2631836]`
- **Customer (`SK_ID_CURR`) Coverage of Orphan Rows:**
  - Distinct unmatched `SK_ID_CURR` in `application_train.csv`: `29,748`
  - Distinct unmatched `SK_ID_CURR` in `application_test.csv`: `5,479`
- **Assessment:** Aggregating `installments_payments.csv` directly on `SK_ID_CURR` preserves all `1,250,826` orphan-contract payment rows across `29,748` train and `5,479` test customers.

---

## 6. Conclusions & Recommended Pipeline Handling

1. **No Raw Data Repair Needed / Do Not Delete Orphans:** None of the four relationships exhibit CSV parsing, float-rounding, whitespace, or key-domain errors. They reflect genuine historical omissions in the raw Kaggle dataset release (e.g., active/prior accounts in behavioral tables whose originating `bureau` or `previous_application` header row is absent).
2. **Bureau Pipeline (`bureau.csv` + `bureau_balance.csv`):** Left-join `bureau_balance` aggregations onto `bureau` by `SK_ID_BUREAU`, then aggregate onto `application_{train,test}` by `SK_ID_CURR`. The `43,041` orphan `SK_ID_BUREAU` groups in `bureau_balance.csv` have no `SK_ID_CURR` key and remain structurally unlinkable; track their exclusion explicitly as a known dataset boundary.
3. **Previous-Contract Pipelines (`POS_CASH_balance.csv`, `credit_card_balance.csv`, `installments_payments.csv`):** Aggregate each table **directly by `SK_ID_CURR`** (in addition to any optional `SK_ID_PREV` joins) so none of the `340,561` POS-cash rows, `1,082,816` credit-card rows (`28.1960%`), or `1,250,826` installment rows are dropped.

---

## 7. Non-Modification Confirmation

- No raw CSV datasets were modified or deleted.
- No processed datasets, aggregate tables, models, notebooks, Python application files, frontend files, backend files, or MongoDB records were created or modified.
- Only this report (`D:\credit-score\ml\reports\home_credit\HOME_CREDIT_REFERENTIAL_INTEGRITY.md`) was written.
