# AVENOR — Independent Validation Audit Report: Indian Loan Approval Pipeline (`archit_loan.csv`)

**Scope Audited:** Notebooks `08_loan_approval_eda_and_preprocessing.ipynb` through `11_loan_approval_fairness.ipynb`  
**Original Reported Test Metrics (`n = 854`):** CatBoost ROC-AUC = `0.9988` (`Accuracy = 0.9871`), EBM ROC-AUC = `0.9983` (`Accuracy = 0.9813`)  
**Audit Policy:** Read-only against existing notebooks (`01`–`11`), datasets, and saved models; original results preserved unaltered.

---

## Executive Verdict

The `0.9988` (CatBoost) and `0.9983` (EBM) ROC-AUC scores are **reproducible and free of train/test split or preprocessing leakage**, **but** they reflect **a near-deterministic synthetic rule in `archit_loan.csv`**, not complex real-world underwriting behavior:

1. **Primary Finding — Synthetic Rule Dominance:** `cibil_score >= 550` alone approves **99.48%** (`n = 2,484`) of applicants, while `cibil_score < 550` approves **10.36%** (`n = 1,785`), with secondary `loan_term <= 5` and `loan_amount` / `income_annum` interactions explaining almost all remaining variance.
2. **Ablation Proof:** Removing `cibil_score` collapses CatBoost test ROC-AUC from **`0.9988`** to **`0.5939`** (`Accuracy = 0.5585`). Removing both `cibil_score` and `loan_term` drops ROC-AUC to **`0.5340`** (near random).
3. **Pipeline Hygiene:** Zero exact row overlap (`0 / 854`) between `X_train` and `X_test`, `loan_id` dropped prior to modeling, imputers fitted strictly on `X_train`, and 5-fold CV isolated within `X_train`.

---

## 1. Deterministic Rules & Threshold Analysis

| Condition / Model | Subgroup Size / Depth | Approval Rate / Test Accuracy | Test ROC-AUC | Finding |
| :--- | :---: | :---: | :---: | :--- |
| `cibil_score >= 550` | `n = 2,484` | **99.48%** approved | — | Near-deterministic approval floor |
| `cibil_score < 550` | `n = 1,785` | **10.36%** approved | — | Exceptions concentrated at short `loan_term <= 5` |
| `DecisionTreeClassifier(max_depth=1)` | 1 split (`cibil_score`) | `Acc = 0.9672` | `0.9718` | Single threshold captures 96.7% of decisions |
| `DecisionTreeClassifier(max_depth=2)` | 2 levels | `Acc = 0.9649` | `0.9957` | `cibil_score` + `loan_term <= 5.0` |
| `DecisionTreeClassifier(max_depth=3)` | 3 levels | `Acc = 0.9719` | `0.9955` | Adds `loan_amount` interaction on short terms |

---

## 2. Direct & Indirect Target Leakage Check

- **Identifier (`loan_id`):** Dropped in Notebook `08` prior to splitting; raw Pearson correlation with `loan_approved` is `0.01769` (no ordering leakage).
- **Post-Decision Leakage:** Unlike `Loan_Default.csv` (which had post-underwriting `rate_of_interest` and `credit_type == 'EQUI'`), `archit_loan.csv` has no post-decision pricing columns. However, `cibil_score` functions as a near-deterministic synthetic rule generator.

---

## 3. Train / Test Duplicate & Overlap Check

- **Exact feature-vector overlap (`X_test` in `X_train`):** `0 / 854` (`0.00%`)
- **Within-split exact duplicates:** `0` in `X_train` (`3,415` rows), `0` in `X_test` (`854` rows).

---

## 4. Feature–Target Correlations, Mutual Information & Single-Feature AUC

| Feature | Pearson `r` | Spearman `ρ` | Mutual Info | Single-Feature ROC-AUC |
| :--- | :---: | :---: | :---: | :---: |
| **`cibil_score`** | **`+0.7662`** | **`+0.7671`** | **`0.5026`** | **`0.9706`** |
| `loan_term` | `-0.1076` | `-0.1096` | `0.0181` | `0.5802` |
| `residential_assets_value` | `-0.0078` | `-0.0106` | `0.0000` | `0.5233` |
| `commercial_assets_value` | `+0.0052` | `+0.0055` | `0.0104` | `0.5140` |
| `loan_amount` | `+0.0131` | `+0.0102` | `0.0000` | `0.5132` |
| `income_annum` | `-0.0214` | `-0.0208` | `0.0000` | `0.5056` |
| `luxury_assets_value` | `-0.0203` | `-0.0223` | `0.0043` | `0.5020` |
| `no_of_dependents` | `-0.0216` | `-0.0216` | `0.0000` | `0.5018` |
| `bank_asset_value` | `-0.0081` | `-0.0121` | `0.0168` | `0.5012` |

---

## 5. Feature Ablation Experiments (Fresh CatBoost, `depth=4, lr=0.05, seed=42`)

| Feature Subset | Test Accuracy | Test F1 | Test ROC-AUC |
| :--- | :---: | :---: | :---: |
| **All 11 features (Baseline)** | **0.9871** | **0.9897** | **0.9988** |
| Drop `income_annum` | 0.9801 | 0.9840 | 0.9984 |
| Drop `loan_amount` | 0.9707 | 0.9765 | 0.9973 |
| Drop `loan_term` | 0.9672 | 0.9731 | 0.9818 |
| **Drop `cibil_score`** | **0.5585** | **0.5985** | **0.5939** |
| **Drop `cibil_score` + `loan_term`** | **0.5468** | **0.6195** | **0.5340** |
| ONLY `cibil_score` | 0.9672 | 0.9731 | 0.9676 |
| ONLY `cibil_score` + `loan_term` | 0.9672 | 0.9734 | 0.9918 |
| ONLY `cibil_score` + `loan_term` + `loan_amount` + `income_annum` | 0.9859 | 0.9887 | 0.9952 |

---

## 6–8. Preprocessing, Cross-Validation & Reproducibility Verification

- **Preprocessing Isolation:** Verified in `08_loan_approval_eda_and_preprocessing.ipynb` that `train_test_split(..., test_size=0.20, stratify=y, random_state=42)` executes *before* `SimpleImputer.fit_transform`. Saved `numerical_imputer.pkl` `statistics_` match `X_train` medians (`np.allclose == True`). (Additionally, `archit_loan.csv` has `0` missing values, so imputation is a no-op.)
- **Cross-Validation Isolation:** Verified in `09_loan_approval_model_training.ipynb` that 5-fold `StratifiedKFold` runs strictly on `X_train, y_train` (`3,415` rows); `X_test` (`854` rows) is used only once for final evaluation.
- **Reproducibility:** Re-evaluating saved `catboost_approval_model.cbm` and retraining CatBoost from scratch with `random_seed=42` both yield exact `Accuracy = 0.987119` and `ROC-AUC = 0.998816`.

---

## Recommendations

1. **Label Clearly as Synthetic Benchmark:** Document in model cards and API metadata that `archit_loan.csv` models a synthetic approval policy dominated by `cibil_score >= 550`, and **do not** interpret `0.9988` ROC-AUC as real-world default-risk predictive accuracy.
2. **Avoid Over-Claiming Asset/Demographic Signals:** Because asset features (`residential`, `commercial`, `luxury`, `bank`) and `education`/`self_employed` contribute minimal independent signal (`single-feature AUC ~ 0.50–0.52`), do not market this model as capturing nuanced Indian collateral or socioeconomic risk until trained on real bank NPA/repayment data.
3. **Keep Strict Separation in AVENOR:** Continue keeping `Loan_Approval` (`archit_loan.csv`) isolated from `Loan_Default` (`Loan_Default.csv`) and from production credit-risk scoring.
