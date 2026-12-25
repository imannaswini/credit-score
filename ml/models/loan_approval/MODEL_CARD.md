# Model Card — AVENOR Indian Loan Approval Models (`archit_loan.csv`)

## 1. Model Overview

- **Model Family:** CatBoost Classifier (`catboost_approval_model.cbm`) & Explainable Boosting Machine (`ebm_approval_model.pkl`)
- **Task Type:** **Historical Loan-Approval Classification** (`loan_approved`: `1 = Approved`, `0 = Rejected`)
- **Distinction from Default Risk:** These models estimate **historical loan approval** (`P(Approved)`) on a synthetic Indian loan dataset. They do **NOT** predict loan-default probability (`P(Default)`), creditworthiness under real bank NPA outcomes, or post-disbursement repayment risk.
- **Intended Use:** Experimental benchmarking, explainability demonstration (SHAP / EBM), and workflow prototyping within AVENOR. **Not approved for autonomous or production lending decisions.**

---

## 2. Dataset & Preprocessing Summary

- **Source Dataset:** `ml/datasets/raw/archit_loan.csv` (`4,269` records, `11` input features + `loan_id` dropped + `loan_status` target). `sbert_loan.csv` (exact duplicate) was excluded.
- **Target Distribution:** `Approved` = `2,656` (`62.22%`), `Rejected` = `1,613` (`37.78%`).
- **Split & Imputation:** Stratified 80/20 split (`3,415` train / `854` test, `random_state = 42`). Median numerical imputer and constant (`"__MISSING__"`) categorical imputer fitted strictly on `X_train`.
- **Negative Asset Treatment:** `28` records (`0.66%`) contained `residential_assets_value = -100,000` (`16` Approved, `12` Rejected). Values were clipped at `0`, changing `min` from `-100,000.0` to `0.0` with negligible mean shift (`+0.009%`).

---

## 3. Original Reported Evaluation Metrics (Unaltered)

Evaluated on the held-out test split (`n = 854`) from Notebook `09_loan_approval_model_training.ipynb`:

| Model | CV ROC-AUC (5-Fold) | Test Accuracy | Test Precision | Test Recall | Test F1 | Test ROC-AUC |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **CatBoost** (`depth=4, lr=0.05`) | `0.9976 ± 0.0014` | **0.9871** | **0.9869** | **0.9925** | **0.9897** | **0.9988** |
| **EBM** (`interactions=10`) | `0.9967 ± 0.0026` | **0.9813** | **0.9868** | **0.9831** | **0.9849** | **0.9983** |

---

## 4. Independent Validation Audit & Feature Ablation Findings

An independent audit (`ml/reports/loan_approval/INDEPENDENT_VALIDATION_AUDIT.md`) confirmed **zero train/test overlap (`0 / 854`)** and **no preprocessing or CV leakage**, but revealed that the dataset embeds a **near-deterministic CIBIL-based historical approval rule**:

- **`cibil_score >= 550` (`n = 2,484`):** `99.48%` historical approval rate.
- **`cibil_score < 550` (`n = 1,785`):** `10.36%` historical approval rate (exceptions concentrated at `loan_term <= 5`).
- A **1-split `DecisionTree(max_depth=1)`** on `cibil_score` achieves `Accuracy = 0.9672` (`ROC-AUC = 0.9718`), and `max_depth=2` reaches `ROC-AUC = 0.9957`.

### CatBoost Feature Ablation (`X_train` → `X_test`, `seed=42`)

| Feature Subset | Test Accuracy | Test F1 | Test ROC-AUC |
| :--- | :---: | :---: | :---: |
| All 11 features (Baseline) | `0.9871` | `0.9897` | `0.9988` |
| Drop `income_annum` | `0.9801` | `0.9840` | `0.9984` |
| Drop `loan_amount` | `0.9707` | `0.9765` | `0.9973` |
| Drop `loan_term` | `0.9672` | `0.9731` | `0.9818` |
| **Drop `cibil_score`** | **`0.5585`** | **`0.5985`** | **`0.5939`** |
| **Drop `cibil_score` + `loan_term`** | **`0.5468`** | **`0.6195`** | **`0.5340`** |
| Only `cibil_score` | `0.9672` | `0.9731` | `0.9676` |
| Only `cibil_score` + `loan_term` | `0.9672` | `0.9734` | `0.9918` |

### Why `0.9988` ROC-AUC Must Not Be Interpreted as Real-World Credit-Risk Performance

1. **Synthetic Policy Separability:** The near-perfect ROC-AUC measures how accurately the models recover a synthetic threshold rule (`cibil_score >= 550` + `loan_term` / `loan_amount`), **not** real-world borrower repayment or default risk.
2. **Weak Independent Signal in Other Features:** Removing `cibil_score` collapses ROC-AUC to `0.5939`, and all asset/demographic features individually exhibit near-random single-feature ROC-AUC (`0.5012`–`0.5233`).
3. **Approval ≠ Default:** Real lending decisions involve post-origination default outcomes (90+ DPD / NPA), macroeconomic cycles, and underwriting judgment absent from `archit_loan.csv`.

---

## 5. Fairness & Dataset Limitations

- **Missing Protected Attributes:** `archit_loan.csv` **does not contain `Gender` or `Age`**. Comprehensive demographic fairness **cannot be evaluated or claimed**.
- **Available Group Metrics (`Fairlearn`, CatBoost on `X_test`):**
  - `education`: Demographic Parity diff = `0.0065`, Equalized Odds diff = `0.0073`
  - `self_employed`: Demographic Parity diff = `0.0217`, Equalized Odds diff = `0.0072`
  - `dependents_group`: Demographic Parity diff = `0.0396`, Equalized Odds diff = `0.0248`
- **No Fairness Guarantee:** Low disparity on synthetic proxy attributes does not establish compliance with RBI fair-lending standards or real-world equity.
