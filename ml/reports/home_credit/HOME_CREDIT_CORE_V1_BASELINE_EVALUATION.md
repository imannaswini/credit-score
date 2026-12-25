# AVENOR — Phase 5.1: Home Credit Core V1 Baseline Model Evaluation

**Status:** Baseline Research Models (Not Production Ready; No Competition Test Set Used)  
**Model Artifact Directory:** `D:\credit-score\ml\models\home_credit\core_v1`  
**Split:** Stratified 80/20 (`random_state=42`) — `246,008` train (`19,860` positives, `8.0729%`), `61,503` validation (`4,965` positives, `8.0728%`).

---

## 1. Validation Performance Comparison (`61,503` Validation Customers)

| Metric | CatBoost Baseline | EBM Baseline |
|---|---:|---:|
| **ROC-AUC** | `0.78348` | `0.77960` |
| **PR-AUC (Average Precision)** | `0.27907` | `0.27489` |
| **Brier Score** | `0.06600` | `0.06625` |
| **Log-Loss** | `0.23795` | `0.23921` |
| **Mean Predicted PD** (True = `0.08073`) | `0.07913` | `0.08040` |
| **Training Duration (s)** | `358.12s` (best iter `1582`) | `474.92s` (+ `3.25s` prep) |

### Thresholded Metrics at Documented Unbiased Thresholds

*(Neither threshold was tuned on the validation set: `0.50` is the standard probability cutoff; `0.0807` is the fixed training-set class prior.)*

| Threshold | Model | Precision | Recall | F1-Score | TN | FP | FN | TP |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| `0.50` (Default) | CatBoost | `0.5739` | `0.0461` | `0.0854` | `56,368` | `170` | `4,736` | `229` |
| `0.50` (Default) | EBM | `0.5486` | `0.0409` | `0.0761` | `56,371` | `167` | `4,762` | `203` |
| `0.0807` (Train Prior) | CatBoost | `0.1828` | `0.6993` | `0.2898` | `41,015` | `15,523` | `1,493` | `3,472` |
| `0.0807` (Train Prior) | EBM | `0.1784` | `0.7053` | `0.2848` | `40,415` | `16,123` | `1,463` | `3,502` |

---

## 2. Top-10 Global Feature Importances (Diagnostic Only — Not Certified Explainability)

| Rank | CatBoost Feature (`PredictionValuesChange`) | Importance | EBM Term (`term_importances`) | Importance |
|---:|---|---:|---|---:|
| 1 | `APP_EXT_SOURCE_MEAN` | `10.4679` | `APP_CREDIT_TO_ANNUITY` | `0.1626` |
| 2 | `APP_CREDIT_TO_ANNUITY` | `5.2088` | `POS_MONTHS_CNT` | `0.1607` |
| 3 | `APP_EXT_SOURCE_MAX` | `4.9430` | `APP_EXT_SOURCE_MEAN` | `0.1497` |
| 4 | `APP_EXT_SOURCE_MIN` | `4.0205` | `AMT_GOODS_PRICE` | `0.1354` |
| 5 | `APP_AGE_YEARS` | `3.9246` | `AMT_ANNUITY` | `0.1344` |
| 6 | `PREV_CREDIT_TO_APP_MEAN` | `2.7665` | `EXT_SOURCE_3` | `0.1249` |
| 7 | `APP_EXT_SOURCE_2X3` | `2.7428` | `EXT_SOURCE_2` | `0.1146` |
| 8 | `EXT_SOURCE_3` | `2.5862` | `PREV_CREDIT_TO_APP_MEAN` | `0.1109` |
| 9 | `POS_MONTHS_CNT` | `2.3100` | `BUREAU_ACTIVE_DEBT_TO_INCOME` | `0.1002` |
| 10 | `INST_RECENT_12M_LATE_RATIO` | `2.1029` | `NAME_EDUCATION_TYPE` | `0.0955` |

---

## 3. Warnings, Governance Notes & Isolation Confirmation

- **Not Production Ready:** These are untuned Phase 5.1 baselines on Core V1 (`81` features). Neither SHAP local attributions nor demographic fairness disparity audits across `CODE_GENDER` / age brackets have been executed yet.
- **Imbalanced Threshold Caution:** With an `8.0729%` default rate, a `0.50` cutoff captures only extreme high-risk defaults (`low recall`), whereas operating-point threshold calibration must occur on nested OOF / dedicated calibration splits in a later phase.
- **Protected Attribute Handling:** `CODE_GENDER` was verified excluded from all `81` input features and retained strictly in `fairness_metadata_train.csv.gz`.
- **Existing AVENOR Isolation:** Existing US Mortgage Default models, Indian Loan-Approval models, notebooks, backend services, frontend code, MongoDB, and virtual environments remain untouched.
