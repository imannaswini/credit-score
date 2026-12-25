# AVENOR — Phase 5.3: Fairness Investigation Report (`CODE_GENDER` & `AGE_BRACKET`)

**Runtime:** `6.89s` | **Population:** `61,503` Core V1 Validation Customers  
**Governance Note:** Neither model receives `CODE_GENDER` as an input feature. This analysis investigates empirical causes of observed disparities without introducing demographic-specific thresholds or claiming regulatory compliance.

## 1. Key Root-Cause Findings (Computed Directly From Validation Metrics & Distributions)

- **Observed `AGE_BRACKET` Selection, Recall & AUC Differences:**
  1. **True Base-Rate Gradient:** Default prevalence spans `11.71%` (`<25`), `10.53%` (`25-34`), `8.28%` (`35-44`), `7.34%` (`45-54`), and `5.38%` (`55+`). Mean predicted PDs track this empirical gradient (`11.98%` for `<25` vs `5.07%` for `55+`), causing a single cutoff (`0.0807`) to flag `54.8%` (`<25`) vs `16.2%` (`55+`).
  2. **Structural Cohort Features (`55+` Pensioners & Thin External History):** In `fairness_feature_distributions.csv`, the `55+` bracket has `APP_DAYS_EMPLOYED_ANOM` rate `71.5%` vs `0.2%` (`<25`), with `EXT_SOURCE_1` missingness `76.8%` in `55+`, reducing feature variance and ranking sharpness (`ROC-AUC 0.7411` on `55+` vs `0.7889` on `35-44`).
- **Observed `CODE_GENDER` Selection & Recall Differences (Without Using `CODE_GENDER`):**
  1. **Empirical Default Prevalence Difference:** Group `M` (`n=20,940`) has `10.17%` default prevalence vs `6.99%` for `F` (`n=40,561`), while within-group ROC-AUC remains close (`0.7775` `F` vs `0.7835` `M`).
  2. **Proxy & Financial Mix Correlates:** Subgroup SHAP (`fairness_subgroup_shap.csv`) and error profiles (`fairness_error_profiles.csv`) show differences driven by indirect correlates (`NAME_EDUCATION_TYPE`, `OWN_CAR_AGE`, `APP_EXT_SOURCE_MEAN`, `AMT_ANNUITY`, and `PREV_CREDIT_TO_APP_MEAN`).

## 2. Subgroup Metrics Summary (Threshold `0.0807` & `0.50`)

| Model | Attribute | Group | Thr | N | Prev | Pred PD | ROC-AUC | PR-AUC | Prec | Recall | F1 | FPR | FNR | Sel Rate | Brier |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `catboost_v1` | `CODE_GENDER` | `F` | `0.0807` | 40,561 | `0.0699` | `0.0726` | `0.7775` | `0.2500` | `0.1698` | `0.6671` | `0.2707` | `0.2452` | `0.3329` | `0.2747` | `0.0587` |
| `catboost_v1` | `CODE_GENDER` | `F` | `0.5000` | 40,561 | `0.0699` | `0.0726` | `0.7775` | `0.2500` | `0.5371` | `0.0434` | `0.0803` | `0.0028` | `0.9566` | `0.0056` | `0.0587` |
| `catboost_v1` | `CODE_GENDER` | `M` | `0.0807` | 20,940 | `0.1017` | `0.0919` | `0.7835` | `0.3200` | `0.2013` | `0.7421` | `0.3166` | `0.3334` | `0.2579` | `0.3749` | `0.0802` |
| `catboost_v1` | `CODE_GENDER` | `M` | `0.5000` | 20,940 | `0.1017` | `0.0919` | `0.7835` | `0.3200` | `0.6235` | `0.0498` | `0.0922` | `0.0034` | `0.9502` | `0.0081` | `0.0802` |
| `catboost_v1` | `CODE_GENDER` | `__MISSING__` | `0.0807` | 2 | `0.0000` | `0.1240` | `N/A` | `N/A` | `0.0000` | `N/A` | `N/A` | `0.5000` | `N/A` | `0.5000` | `0.0205` |
| `catboost_v1` | `CODE_GENDER` | `__MISSING__` | `0.5000` | 2 | `0.0000` | `0.1240` | `N/A` | `N/A` | `N/A` | `N/A` | `N/A` | `0.0000` | `N/A` | `0.0000` | `0.0205` |
| `ebm_v1` | `CODE_GENDER` | `F` | `0.0807` | 40,561 | `0.0699` | `0.0733` | `0.7728` | `0.2471` | `0.1646` | `0.6657` | `0.2640` | `0.2540` | `0.3343` | `0.2828` | `0.0588` |
| `ebm_v1` | `CODE_GENDER` | `F` | `0.5000` | 40,561 | `0.0699` | `0.0733` | `0.7728` | `0.2471` | `0.5291` | `0.0384` | `0.0717` | `0.0026` | `0.9616` | `0.0051` | `0.0588` |
| `ebm_v1` | `CODE_GENDER` | `M` | `0.0807` | 20,940 | `0.1017` | `0.0942` | `0.7802` | `0.3119` | `0.1979` | `0.7581` | `0.3139` | `0.3477` | `0.2419` | `0.3895` | `0.0806` |
| `ebm_v1` | `CODE_GENDER` | `M` | `0.5000` | 20,940 | `0.1017` | `0.0942` | `0.7802` | `0.3119` | `0.5732` | `0.0442` | `0.0820` | `0.0037` | `0.9558` | `0.0078` | `0.0806` |
| `ebm_v1` | `CODE_GENDER` | `__MISSING__` | `0.0807` | 2 | `0.0000` | `0.1620` | `N/A` | `N/A` | `0.0000` | `N/A` | `N/A` | `0.5000` | `N/A` | `0.5000` | `0.0382` |
| `ebm_v1` | `CODE_GENDER` | `__MISSING__` | `0.5000` | 2 | `0.0000` | `0.1620` | `N/A` | `N/A` | `N/A` | `N/A` | `N/A` | `0.0000` | `N/A` | `0.0000` | `0.0382` |
| `catboost_v1` | `AGE_BRACKET` | `25-34` | `0.0807` | 14,368 | `0.1053` | `0.1043` | `0.7800` | `0.3189` | `0.1938` | `0.7964` | `0.3118` | `0.3898` | `0.2036` | `0.4326` | `0.0828` |
| `catboost_v1` | `AGE_BRACKET` | `25-34` | `0.5000` | 14,368 | `0.1053` | `0.1043` | `0.7800` | `0.3189` | `0.5655` | `0.0628` | `0.1130` | `0.0057` | `0.9372` | `0.0117` | `0.0828` |
| `catboost_v1` | `AGE_BRACKET` | `35-44` | `0.0807` | 16,889 | `0.0828` | `0.0829` | `0.7889` | `0.2843` | `0.1814` | `0.7162` | `0.2894` | `0.2920` | `0.2838` | `0.3271` | `0.0674` |
| `catboost_v1` | `AGE_BRACKET` | `35-44` | `0.5000` | 16,889 | `0.0828` | `0.0829` | `0.7889` | `0.2843` | `0.6000` | `0.0515` | `0.0948` | `0.0031` | `0.9485` | `0.0071` | `0.0674` |
| `catboost_v1` | `AGE_BRACKET` | `45-54` | `0.0807` | 14,039 | `0.0734` | `0.0698` | `0.7883` | `0.2761` | `0.1833` | `0.6592` | `0.2869` | `0.2325` | `0.3408` | `0.2638` | `0.0604` |
| `catboost_v1` | `AGE_BRACKET` | `45-54` | `0.5000` | 14,039 | `0.0734` | `0.0698` | `0.7883` | `0.2761` | `0.5972` | `0.0418` | `0.0780` | `0.0022` | `0.9583` | `0.0051` | `0.0604` |
| `catboost_v1` | `AGE_BRACKET` | `55+` | `0.0807` | 13,815 | `0.0538` | `0.0507` | `0.7411` | `0.1867` | `0.1585` | `0.4778` | `0.2381` | `0.1441` | `0.5222` | `0.1621` | `0.0476` |
| `catboost_v1` | `AGE_BRACKET` | `55+` | `0.5000` | 13,815 | `0.0538` | `0.0507` | `0.7411` | `0.1867` | `0.5217` | `0.0162` | `0.0313` | `0.0008` | `0.9839` | `0.0017` | `0.0476` |
| `catboost_v1` | `AGE_BRACKET` | `<25` | `0.0807` | 2,392 | `0.1171` | `0.1198` | `0.7434` | `0.2850` | `0.1762` | `0.8250` | `0.2904` | `0.5114` | `0.1750` | `0.5481` | `0.0943` |
| `catboost_v1` | `AGE_BRACKET` | `<25` | `0.5000` | 2,392 | `0.1171` | `0.1198` | `0.7434` | `0.2850` | `0.4375` | `0.0250` | `0.0473` | `0.0043` | `0.9750` | `0.0067` | `0.0943` |
| `ebm_v1` | `AGE_BRACKET` | `25-34` | `0.0807` | 14,368 | `0.1053` | `0.1059` | `0.7754` | `0.3195` | `0.1889` | `0.7918` | `0.3051` | `0.4001` | `0.2082` | `0.4413` | `0.0830` |
| `ebm_v1` | `AGE_BRACKET` | `25-34` | `0.5000` | 14,368 | `0.1053` | `0.1059` | `0.7754` | `0.3195` | `0.5723` | `0.0602` | `0.1089` | `0.0053` | `0.9398` | `0.0111` | `0.0830` |
| `ebm_v1` | `AGE_BRACKET` | `35-44` | `0.0807` | 16,889 | `0.0828` | `0.0834` | `0.7865` | `0.2766` | `0.1799` | `0.7305` | `0.2887` | `0.3008` | `0.2695` | `0.3364` | `0.0677` |
| `ebm_v1` | `AGE_BRACKET` | `35-44` | `0.5000` | 16,889 | `0.0828` | `0.0834` | `0.7865` | `0.2766` | `0.5888` | `0.0450` | `0.0837` | `0.0028` | `0.9550` | `0.0063` | `0.0677` |
| `ebm_v1` | `AGE_BRACKET` | `45-54` | `0.0807` | 14,039 | `0.0734` | `0.0713` | `0.7869` | `0.2711` | `0.1809` | `0.6748` | `0.2853` | `0.2419` | `0.3252` | `0.2737` | `0.0606` |
| `ebm_v1` | `AGE_BRACKET` | `45-54` | `0.5000` | 14,039 | `0.0734` | `0.0713` | `0.7869` | `0.2711` | `0.4789` | `0.0330` | `0.0618` | `0.0028` | `0.9670` | `0.0051` | `0.0606` |
| `ebm_v1` | `AGE_BRACKET` | `55+` | `0.0807` | 13,815 | `0.0538` | `0.0521` | `0.7317` | `0.1758` | `0.1430` | `0.4711` | `0.2194` | `0.1604` | `0.5289` | `0.1771` | `0.0479` |
| `ebm_v1` | `AGE_BRACKET` | `55+` | `0.5000` | 13,815 | `0.0538` | `0.0521` | `0.7317` | `0.1758` | `0.4375` | `0.0094` | `0.0185` | `0.0007` | `0.9906` | `0.0012` | `0.0479` |
| `ebm_v1` | `AGE_BRACKET` | `<25` | `0.0807` | 2,392 | `0.1171` | `0.1226` | `0.7430` | `0.2848` | `0.1804` | `0.8464` | `0.2974` | `0.5099` | `0.1536` | `0.5493` | `0.0943` |
| `ebm_v1` | `AGE_BRACKET` | `<25` | `0.5000` | 2,392 | `0.1171` | `0.1226` | `0.7430` | `0.2848` | `0.4706` | `0.0286` | `0.0539` | `0.0043` | `0.9714` | `0.0071` | `0.0943` |

## 3. Subgroup Signed TreeSHAP Comparison (Top 6 Drivers)

| Attribute | Group | Feature | Mean Signed SHAP (log-odds) | Mean |SHAP| |
|---|---|---|---:|---:|
| `CODE_GENDER` | `F` | `APP_EXT_SOURCE_MEAN` | `-0.03387` | `0.26773` |
| `CODE_GENDER` | `F` | `APP_CREDIT_TO_ANNUITY` | `-0.00633` | `0.11940` |
| `CODE_GENDER` | `F` | `PREV_CREDIT_TO_APP_MEAN` | `+0.00284` | `0.11901` |
| `CODE_GENDER` | `F` | `POS_MONTHS_CNT` | `-0.00337` | `0.10969` |
| `CODE_GENDER` | `F` | `APP_EXT_SOURCE_MIN` | `-0.00722` | `0.10176` |
| `CODE_GENDER` | `F` | `APP_EXT_SOURCE_MAX` | `-0.00047` | `0.09821` |
| `CODE_GENDER` | `M` | `APP_EXT_SOURCE_MEAN` | `+0.02939` | `0.27223` |
| `CODE_GENDER` | `M` | `APP_CREDIT_TO_ANNUITY` | `+0.01731` | `0.13096` |
| `CODE_GENDER` | `M` | `PREV_CREDIT_TO_APP_MEAN` | `-0.00527` | `0.12198` |
| `CODE_GENDER` | `M` | `POS_MONTHS_CNT` | `+0.00793` | `0.10821` |
| `CODE_GENDER` | `M` | `APP_EXT_SOURCE_MIN` | `+0.00955` | `0.10763` |
| `CODE_GENDER` | `M` | `APP_EXT_SOURCE_MAX` | `+0.02025` | `0.09615` |
| `AGE_BRACKET` | `25-34` | `APP_EXT_SOURCE_MEAN` | `+0.10346` | `0.27052` |
| `AGE_BRACKET` | `25-34` | `APP_CREDIT_TO_ANNUITY` | `+0.04215` | `0.14090` |
| `AGE_BRACKET` | `25-34` | `PREV_CREDIT_TO_APP_MEAN` | `-0.00178` | `0.11753` |
| `AGE_BRACKET` | `25-34` | `POS_MONTHS_CNT` | `+0.01619` | `0.10944` |
| `AGE_BRACKET` | `25-34` | `APP_EXT_SOURCE_MIN` | `+0.04088` | `0.11741` |
| `AGE_BRACKET` | `25-34` | `APP_EXT_SOURCE_MAX` | `+0.03760` | `0.09400` |
| `AGE_BRACKET` | `35-44` | `APP_EXT_SOURCE_MEAN` | `-0.03284` | `0.25734` |
| `AGE_BRACKET` | `35-44` | `APP_CREDIT_TO_ANNUITY` | `+0.00900` | `0.12235` |
| `AGE_BRACKET` | `35-44` | `PREV_CREDIT_TO_APP_MEAN` | `-0.00934` | `0.12153` |
| `AGE_BRACKET` | `35-44` | `POS_MONTHS_CNT` | `+0.00046` | `0.10560` |
| `AGE_BRACKET` | `35-44` | `APP_EXT_SOURCE_MIN` | `-0.01051` | `0.09999` |
| `AGE_BRACKET` | `35-44` | `APP_EXT_SOURCE_MAX` | `+0.00317` | `0.09513` |
| `AGE_BRACKET` | `45-54` | `APP_EXT_SOURCE_MEAN` | `-0.06978` | `0.26494` |
| `AGE_BRACKET` | `45-54` | `APP_CREDIT_TO_ANNUITY` | `-0.00715` | `0.11825` |
| `AGE_BRACKET` | `45-54` | `PREV_CREDIT_TO_APP_MEAN` | `+0.00795` | `0.12605` |
| `AGE_BRACKET` | `45-54` | `POS_MONTHS_CNT` | `-0.00651` | `0.10678` |
| `AGE_BRACKET` | `45-54` | `APP_EXT_SOURCE_MIN` | `-0.02580` | `0.09436` |
| `AGE_BRACKET` | `45-54` | `APP_EXT_SOURCE_MAX` | `-0.00790` | `0.09788` |
| `AGE_BRACKET` | `55+` | `APP_EXT_SOURCE_MEAN` | `-0.09668` | `0.27419` |
| `AGE_BRACKET` | `55+` | `APP_CREDIT_TO_ANNUITY` | `-0.04894` | `0.10984` |
| `AGE_BRACKET` | `55+` | `PREV_CREDIT_TO_APP_MEAN` | `+0.00517` | `0.11550` |
| `AGE_BRACKET` | `55+` | `POS_MONTHS_CNT` | `-0.01999` | `0.11230` |
| `AGE_BRACKET` | `55+` | `APP_EXT_SOURCE_MIN` | `-0.02417` | `0.09854` |
| `AGE_BRACKET` | `55+` | `APP_EXT_SOURCE_MAX` | `-0.01923` | `0.10238` |
| `AGE_BRACKET` | `<25` | `APP_EXT_SOURCE_MEAN` | `+0.28518` | `0.34264` |
| `AGE_BRACKET` | `<25` | `APP_CREDIT_TO_ANNUITY` | `+0.06169` | `0.13668` |
| `AGE_BRACKET` | `<25` | `PREV_CREDIT_TO_APP_MEAN` | `+0.00005` | `0.11525` |
| `AGE_BRACKET` | `<25` | `POS_MONTHS_CNT` | `+0.06902` | `0.12869` |
| `AGE_BRACKET` | `<25` | `APP_EXT_SOURCE_MIN` | `+0.08861` | `0.13617` |
| `AGE_BRACKET` | `<25` | `APP_EXT_SOURCE_MAX` | `+0.08559` | `0.10408` |

## 4. Detailed Feature Distribution & Error Files

- [fairness_feature_distributions.csv](file:///D:/credit-score/ml/reports/home_credit/phase_5_3/fairness_feature_distributions.csv): Mean, median, IQR, and missing rates for `18` key predictors per subgroup.
- [fairness_error_profiles.csv](file:///D:/credit-score/ml/reports/home_credit/phase_5_3/fairness_error_profiles.csv): `TP/FP/FN/TN` predictor averages per subgroup.
- [fairness_subgroup_shap.csv](file:///D:/credit-score/ml/reports/home_credit/phase_5_3/fairness_subgroup_shap.csv): Signed & absolute TreeSHAP contributions across top `15` features per subgroup.
