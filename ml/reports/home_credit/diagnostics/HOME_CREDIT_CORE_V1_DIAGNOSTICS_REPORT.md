# AVENOR — Phase 5.2: Home Credit Core V1 Diagnostics, Explainability & Fairness Audit

**Mode:** Strictly Read-Only Evaluation (Zero Retraining, Zero Preprocessor Refitting, Zero Competition Test Set Used)  
**Diagnostic Runtime:** `11.79s`  
**Validation Population:** `61,503` customers (`4,965` defaults, `8.0728%`) aligned via `split_indices.csv.gz`.

---

## 1. Prediction Reproduction Verification

- Persisted validation predictions were absent from Phase 5.1 artifacts and were deterministically reproduced from frozen `catboost_core_v1.cbm`, `ebm_core_v1.pkl`, and `ebm_preprocessor_core_v1.joblib`, then saved to `validation_predictions_core_v1.csv.gz`.
- **CatBoost Reproduced ROC-AUC:** `0.78348127` (abs diff vs. persisted = `0.00e+00`).
- **EBM Reproduced ROC-AUC:** `0.77960354` (abs diff vs. persisted = `0.00e+00`).

---

## 2. Threshold Sweep Trade-Offs (Unbiased Pre-Specified Cutoffs)

*(No threshold is selected as final production policy here. Reported metrics demonstrate the precision/recall/workload trade-off across fixed cutoffs without fitting on `y_val`.)*

| Model | Threshold | Flagged Rate | Precision | Recall (TPR) | Specificity | FPR | FNR | F1 | Balanced Acc |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `catboost` | `0.0500` | `48.40%` | `0.1399` | `0.8387` | `0.5471` | `0.4529` | `0.1613` | `0.2398` | `0.6929` |
| `catboost` | `0.0807` | `30.88%` | `0.1828` | `0.6993` | `0.7254` | `0.2746` | `0.3007` | `0.2898` | `0.7124` |
| `catboost` | `0.1000` | `24.33%` | `0.2083` | `0.6278` | `0.7905` | `0.2095` | `0.3722` | `0.3128` | `0.7091` |
| `catboost` | `0.1200` | `19.17%` | `0.2327` | `0.5525` | `0.8400` | `0.1600` | `0.4475` | `0.3274` | `0.6962` |
| `catboost` | `0.1500` | `13.88%` | `0.2644` | `0.4546` | `0.8889` | `0.1111` | `0.5454` | `0.3343` | `0.6718` |
| `catboost` | `0.2000` | `8.46%` | `0.3206` | `0.3360` | `0.9375` | `0.0625` | `0.6640` | `0.3281` | `0.6367` |
| `catboost` | `0.2500` | `5.29%` | `0.3722` | `0.2437` | `0.9639` | `0.0361` | `0.7563` | `0.2945` | `0.6038` |
| `catboost` | `0.3000` | `3.44%` | `0.4258` | `0.1815` | `0.9785` | `0.0215` | `0.8185` | `0.2545` | `0.5800` |
| `catboost` | `0.4000` | `1.49%` | `0.4831` | `0.0894` | `0.9916` | `0.0084` | `0.9106` | `0.1509` | `0.5405` |
| `catboost` | `0.5000` | `0.65%` | `0.5739` | `0.0461` | `0.9970` | `0.0030` | `0.9539` | `0.0854` | `0.5216` |
| `ebm` | `0.0500` | `49.94%` | `0.1369` | `0.8465` | `0.5311` | `0.4689` | `0.1535` | `0.2356` | `0.6888` |
| `ebm` | `0.0807` | `31.91%` | `0.1784` | `0.7053` | `0.7148` | `0.2852` | `0.2947` | `0.2848` | `0.7101` |
| `ebm` | `0.1000` | `24.96%` | `0.2042` | `0.6312` | `0.7840` | `0.2160` | `0.3688` | `0.3086` | `0.7076` |
| `ebm` | `0.1200` | `19.57%` | `0.2270` | `0.5503` | `0.8354` | `0.1646` | `0.4497` | `0.3214` | `0.6928` |
| `ebm` | `0.1500` | `14.11%` | `0.2604` | `0.4550` | `0.8865` | `0.1135` | `0.5450` | `0.3312` | `0.6708` |
| `ebm` | `0.2000` | `8.54%` | `0.3178` | `0.3362` | `0.9366` | `0.0634` | `0.6638` | `0.3267` | `0.6364` |
| `ebm` | `0.2500` | `5.40%` | `0.3615` | `0.2419` | `0.9625` | `0.0375` | `0.7581` | `0.2899` | `0.6022` |
| `ebm` | `0.3000` | `3.47%` | `0.4071` | `0.1748` | `0.9776` | `0.0224` | `0.8252` | `0.2446` | `0.5762` |
| `ebm` | `0.4000` | `1.48%` | `0.4907` | `0.0900` | `0.9918` | `0.0082` | `0.9100` | `0.1521` | `0.5409` |
| `ebm` | `0.5000` | `0.60%` | `0.5486` | `0.0409` | `0.9970` | `0.0030` | `0.9591` | `0.0761` | `0.5190` |

---

## 3. Calibration & Model Agreement Diagnostics (Zero Post-Hoc Refitting)

| Metric | CatBoost Baseline | EBM Baseline |
|---|---:|---:|
| Brier Score | `0.06600` | `0.06625` |
| Log-Loss | `0.23795` | `0.23921` |
| Mean Predicted PD vs. Observed (`0.08073`) | `0.07913` (`-0.00160`) | `0.08040` (`-0.00033`) |
| Quantile 10-Bin ECE / MCE | `0.00314` / `0.00932` | `0.00307` / `0.00813` |

- **CatBoost vs. EBM Prediction Agreement:** Pearson `r = 0.942043`, Spearman `rho = 0.954409`, Mean `|ΔPD| = 0.016666`, P95 `|ΔPD| = 0.061246`, Top-Decile Jaccard Overlap = `0.68752`.

### Predicted vs. Observed Default Rate by Decile (`6,150–6,151` rows per decile)

| Decile | CB Pred PD | CB Obs Rate | CB |Err| | EBM Pred PD | EBM Obs Rate | EBM |Err| |
|---:|---:|---:|---:|---:|---:|---:|
| 1 | `0.01016` | `0.00992` | `0.00024` | `0.01014` | `0.00975` | `0.00039` |
| 2 | `0.01759` | `0.01496` | `0.00264` | `0.01828` | `0.01821` | `0.00006` |
| 3 | `0.02452` | `0.02211` | `0.00241` | `0.02566` | `0.02862` | `0.00296` |
| 4 | `0.03240` | `0.03252` | `0.00012` | `0.03399` | `0.02585` | `0.00813` |
| 5 | `0.04213` | `0.04129` | `0.00084` | `0.04402` | `0.04064` | `0.00337` |
| 6 | `0.05487` | `0.05886` | `0.00399` | `0.05697` | `0.05789` | `0.00091` |
| 7 | `0.07198` | `0.07041` | `0.00157` | `0.07426` | `0.07252` | `0.00174` |
| 8 | `0.09836` | `0.10163` | `0.00326` | `0.10039` | `0.10260` | `0.00221` |
| 9 | `0.14483` | `0.15415` | `0.00932` | `0.14660` | `0.15350` | `0.00690` |
| 10 | `0.29438` | `0.30141` | `0.00703` | `0.29367` | `0.29768` | `0.00401` |

---

## 4. Explainability: CatBoost TreeSHAP vs. EBM Glass-Box Responses

### 4.1 CatBoost Top-15 Global TreeSHAP Drivers (`n=10,000` stratified validation subsample, units = log-odds)

| Rank | Feature | Unit | Mean(|SHAP|) | P95(|SHAP|) | Spearman(Value, SHAP) |
|---:|---|---|---:|---:|---:|
| 1 | `APP_EXT_SOURCE_MEAN` | normalized score (0..1) | `0.26860` | `0.63380` | `-0.9922` |
| 2 | `APP_CREDIT_TO_ANNUITY` | payment periods (ratio) | `0.12284` | `0.36533` | `-0.2336` |
| 3 | `PREV_CREDIT_TO_APP_MEAN` | ratio | `0.12061` | `0.24907` | `+0.9565` |
| 4 | `POS_MONTHS_CNT` | months count | `0.10917` | `0.21054` | `-0.9420` |
| 5 | `APP_EXT_SOURCE_MIN` | normalized score (0..1) | `0.10400` | `0.34910` | `-0.9666` |
| 6 | `APP_EXT_SOURCE_MAX` | normalized score (0..1) | `0.09728` | `0.16752` | `-0.9591` |
| 7 | `NAME_EDUCATION_TYPE` | category | `0.09108` | `0.20524` | `+nan` |
| 8 | `EXT_SOURCE_1` | normalized score (0..1) | `0.08921` | `0.19856` | `-0.6812` |
| 9 | `AMT_ANNUITY` | currency units/period | `0.08602` | `0.17175` | `+0.9162` |
| 10 | `INST_RECENT_12M_LATE_RATIO` | ratio (0..1) | `0.08269` | `0.23063` | `+0.7864` |
| 11 | `APP_AGE_YEARS` | years | `0.07929` | `0.17148` | `-0.3177` |
| 12 | `APP_DOWN_PAYMENT_IMPLIED` | currency units | `0.07146` | `0.18338` | `-0.8915` |
| 13 | `BUREAU_DEBT_TO_CREDIT_RATIO` | ratio | `0.06568` | `0.23451` | `+0.5204` |
| 14 | `BUREAU_CREDIT_SUM_TOTAL` | currency units | `0.06455` | `0.15884` | `-0.1316` |
| 15 | `APP_EMPLOYED_TO_AGE_RATIO` | ratio | `0.06215` | `0.14127` | `-0.9808` |

### 4.2 EBM Top-15 Global Term Importances & Nonlinear Shape Findings

| Rank | Feature | Unit | Type | Mean(|Score|) | Log-Odds Swing | Monotonic `r` | Nonlinear? |
|---:|---|---|---|---:|---:|---:|---|
| 1 | `APP_CREDIT_TO_ANNUITY` | payment periods (ratio) | continuous | `0.16261` | `1.1020` (`[37.91, 45.31]` to `[12.62, 12.63]`) | `-0.031` | Yes (39 turns) |
| 2 | `POS_MONTHS_CNT` | months count | continuous | `0.16070` | `0.6043` (`[135.5, 137.5]` to `[2.5, 3.5]`) | `-0.822` | Yes (10 turns) |
| 3 | `APP_EXT_SOURCE_MEAN` | normalized score (0..1) | continuous | `0.14974` | `0.8358` (`[0.7384, 0.7421]` to `[1.147e-05, 0.05729]`) | `-0.999` | Yes (13 turns) |
| 4 | `AMT_GOODS_PRICE` | currency units | continuous | `0.13536` | `0.4653` (`[2.248e+06, 2.252e+06]` to `[1.102e+05, 1.131e+05]`) | `-0.902` | Yes (38 turns) |
| 5 | `AMT_ANNUITY` | currency units/period | continuous | `0.13442` | `0.5396` (`[1616, 5164]` to `[4.5e+04, 4.534e+04]`) | `+0.954` | Yes (36 turns) |
| 6 | `EXT_SOURCE_3` | normalized score (0..1) | continuous | `0.12494` | `0.8304` (`[0.0005273, 0.005936]` to `[0.005936, 0.05011]`) | `-0.883` | Yes (8 turns) |
| 7 | `EXT_SOURCE_2` | normalized score (0..1) | continuous | `0.11462` | `0.8913` (`[0.7934, 0.855]` to `[8.174e-08, 0.00971]`) | `-0.999` | Yes (19 turns) |
| 8 | `PREV_CREDIT_TO_APP_MEAN` | ratio | continuous | `0.11093` | `0.6635` (`[0.5999, 0.6813]` to `[1.308, 3.519]`) | `+0.990` | Yes (19 turns) |
| 9 | `BUREAU_ACTIVE_DEBT_TO_INCOME` | ratio | continuous | `0.10021` | `0.5264` (`[57.05, 1652]` to `[15.4, 16.01]`) | `+0.915` | Yes (11 turns) |
| 10 | `NAME_EDUCATION_TYPE` | category | nominal (5) | `0.09547` | `1.7668` | — | Categorical |
| 11 | `ORGANIZATION_TYPE` | category | nominal (58) | `0.09448` | `1.6706` | — | Categorical |
| 12 | `APP_EXT_SOURCE_1_IS_MISSING` | binary flag (0/1) | continuous | `0.08059` | `0.1638` (`[0, 0.5]` to `[0.5, 1]`) | `+0.000` | Yes (0 turns) |
| 13 | `APP_AGE_YEARS` | years | continuous | `0.07902` | `0.3558` (`[24.37, 24.67]` to `[67.22, 67.8]`) | `-0.462` | Yes (22 turns) |
| 14 | `FLAG_OWN_CAR` | binary category (Y/N) | nominal (2) | `0.07494` | `0.1670` | — | Categorical |
| 15 | `OCCUPATION_TYPE` | category | nominal (19) | `0.06999` | `0.5676` | — | Categorical |

---

## 5. Fairness Disparity Audit (Validation Metadata Only — Not Regulatory Certification)

`CODE_GENDER` was **excluded** from all `81` training inputs and aligned solely via `SK_ID_CURR` from `fairness_metadata_train.csv.gz`.

- **Validation `CODE_GENDER` counts:** `{'F': 40561, 'M': 20940, '__MISSING__': 2}` (note: `__MISSING__` corresponds to rare `'XNA'` rows; groups with `n < 30` carry a low-sample warning and are excluded from inter-group disparity ratios).
- **Validation `AGE_BRACKET` counts:** `{'35-44': 16889, '25-34': 14368, '45-54': 14039, '55+': 13815, '<25': 2392}`.

| Model | Attribute | Group | Threshold | N | Obs Default Rate | Mean Pred PD | ROC-AUC | Sel Rate | Recall (TPR) | FPR | Precision |
|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| `catboost` | `CODE_GENDER` | `F` | `0.0807` | 40,561 | `0.0699` | `0.0726` | `0.7775` | `0.2747` | `0.6671` | `0.2452` | `0.1698` |
| `catboost` | `CODE_GENDER` | `M` | `0.0807` | 20,940 | `0.1017` | `0.0919` | `0.7835` | `0.3749` | `0.7421` | `0.3334` | `0.2013` |
| `catboost` | `CODE_GENDER` | `__MISSING__` | `0.0807` | 2 | `0.0000` | `0.1240` | `N/A (<30)` | `0.5000` | `N/A` | `0.5000` | `0.0000` |
| `ebm` | `CODE_GENDER` | `F` | `0.0807` | 40,561 | `0.0699` | `0.0733` | `0.7728` | `0.2828` | `0.6657` | `0.2540` | `0.1646` |
| `ebm` | `CODE_GENDER` | `M` | `0.0807` | 20,940 | `0.1017` | `0.0942` | `0.7802` | `0.3895` | `0.7581` | `0.3477` | `0.1979` |
| `ebm` | `CODE_GENDER` | `__MISSING__` | `0.0807` | 2 | `0.0000` | `0.1620` | `N/A (<30)` | `0.5000` | `N/A` | `0.5000` | `0.0000` |
| `catboost` | `AGE_BRACKET` | `25-34` | `0.0807` | 14,368 | `0.1053` | `0.1043` | `0.7800` | `0.4326` | `0.7964` | `0.3898` | `0.1938` |
| `catboost` | `AGE_BRACKET` | `35-44` | `0.0807` | 16,889 | `0.0828` | `0.0829` | `0.7889` | `0.3271` | `0.7162` | `0.2920` | `0.1814` |
| `catboost` | `AGE_BRACKET` | `45-54` | `0.0807` | 14,039 | `0.0734` | `0.0698` | `0.7883` | `0.2638` | `0.6592` | `0.2325` | `0.1833` |
| `catboost` | `AGE_BRACKET` | `55+` | `0.0807` | 13,815 | `0.0538` | `0.0507` | `0.7411` | `0.1621` | `0.4778` | `0.1441` | `0.1585` |
| `catboost` | `AGE_BRACKET` | `<25` | `0.0807` | 2,392 | `0.1171` | `0.1198` | `0.7434` | `0.5481` | `0.8250` | `0.5114` | `0.1762` |
| `ebm` | `AGE_BRACKET` | `25-34` | `0.0807` | 14,368 | `0.1053` | `0.1059` | `0.7754` | `0.4413` | `0.7918` | `0.4001` | `0.1889` |
| `ebm` | `AGE_BRACKET` | `35-44` | `0.0807` | 16,889 | `0.0828` | `0.0834` | `0.7865` | `0.3364` | `0.7305` | `0.3008` | `0.1799` |
| `ebm` | `AGE_BRACKET` | `45-54` | `0.0807` | 14,039 | `0.0734` | `0.0713` | `0.7869` | `0.2737` | `0.6748` | `0.2419` | `0.1809` |
| `ebm` | `AGE_BRACKET` | `55+` | `0.0807` | 13,815 | `0.0538` | `0.0521` | `0.7317` | `0.1771` | `0.4711` | `0.1604` | `0.1430` |
| `ebm` | `AGE_BRACKET` | `<25` | `0.0807` | 2,392 | `0.1171` | `0.1226` | `0.7430` | `0.5493` | `0.8464` | `0.5099` | `0.1804` |

*(Full threshold `0.50` fairness rows and computed inter-group disparity gaps are stored in `fairness_group_metrics.csv` and `fairness_disparity_audit.json`.)*

---

## 6. Model Comparison & Recommended Next Investigations

1. **CatBoost vs. EBM Trade-Off:** CatBoost achieves slightly stronger discrimination (`ROC-AUC 0.78348` vs. `0.77960`, `PR-AUC 0.27907` vs. `0.27489`, `Brier 0.06600` vs. `0.06625`), whereas additive EBM matches closely within `-0.00388 AUC` with exact closed-form bin curves and practically zero global calibration-in-the-large drift (`-0.00033` vs. CatBoost `-0.00160`).
2. **Next Experiment Candidate (Pending Approval):** Evaluate `Extended V2` (`140` features — especially recent 12M/6M windows and bureau depth) with CatBoost (`5-fold StratifiedKFold`) and test top-2 pairwise interactions (`interactions=5..10`) on EBM to close the small `0.0039` AUC gap.
3. **Post-Hoc Calibration & Threshold Governance:** Before assigning bank risk bands, evaluate OOF isotonic/Platt calibration on `246,008` CV predictions and assess cost-weighted cutoffs separately from held-out validation verification.
