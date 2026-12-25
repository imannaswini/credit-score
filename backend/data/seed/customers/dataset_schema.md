# AVENOR Synthetic Indian Customer Dataset Schema

These datasets (`meridian_customers.csv`, `pinnacle_customers.csv`, `crestline_customers.csv`, `harbor_customers.csv`) provide **40,000 synthetic operational demonstration customer profiles** (10,000 per bank) in INR. They are standalone synthetic profiles and **not ML training datasets**.

---

## 1. Field Definitions

| Column | Type | Unit / Format | Description & Constraints |
|---|---|---|---|
| `customer_id` | string | `{SHORT}-CUST-{00001..10000}` | Globally unique synthetic customer identifier across all 40,000 records. |
| `bank_id` | string | enum | Institutional bank namespace: `meridian`, `pinnacle`, `crestline`, `harbor`. |
| `customer_name` | string | text | Synthesized Indian name from gender-aligned combinatorial pools (never real PII). |
| `date_of_birth` | date | `YYYY-MM-DD` | Synthetic date of birth corresponding to ages 22–64. |
| `gender` | string | enum | `Male`, `Female`, or `Non-Binary`. |
| `state` | string | text | Indian state aligned to `city` and `pincode`. |
| `city` | string | text | Indian metro/tier-1/tier-2 city. |
| `pincode` | string | 6-digit string | Valid Indian PIN code matched to the assigned city range. |
| `synthetic_email` | string | email | Clearly synthetic `@demo-avenor.example` address (RFC 2606 reserved TLD). |
| `synthetic_phone` | string | phone | Synthetic demo number in `+91-900XXXXXXX` sequence. |
| `employment_type` | string | enum | `salaried`, `self-employed`, or `business owner`. |
| `occupation` | string | text | Role/profession consistent with `employment_type`. |
| `employer_or_business` | string | text | Synthesized Indian company, practice, or SME name. |
| `years_of_experience` | float | years | Career/business tenure (`0.5`–`40.0`, constrained `<= max(1, age - 21)`). |
| `monthly_income` | integer | INR / month | Primary gross monthly income in INR (multiples of ₹100). |
| `annual_income` | integer | INR / year | Exact annualization: `monthly_income * 12`. |
| `additional_income` | integer | INR / month | Monthly supplementary income in INR (`0` or 3%–25% of `monthly_income`). |
| `cibil_score` | integer | 300–900 | Synthetic Indian credit bureau score bounded strictly to `[300, 900]`. |
| `existing_loan_count` | integer | count (0–6) | Number of active existing credit lines. |
| `outstanding_debt` | integer | INR | Aggregate active principal outstanding (`0` iff `existing_loan_count == 0`). |
| `repayment_history` | string | enum | `Excellent (0 DPD)`, `Good (Minor 1-15 DPD)`, `Fair (30+ DPD Historical)`, `Irregular (60+ DPD)`. |
| `credit_utilization` | float | ratio (0.02–0.96) | Revolving/credit limit utilization expressed as a decimal ratio. |
| `bank_balance` | integer | INR | Liquid deposit balance (`>= 5,000` INR). |
| `monthly_expenses` | integer | INR / month | Recurring monthly household/operating expenditure (`>= 5,000` INR). |
| `total_assets` | integer | INR | Aggregate declared financial + physical assets (`>= bank_balance`). |
| `total_liabilities` | integer | INR | Total obligations (`>= outstanding_debt`). |
| `loan_type` | string | enum | `Home Loan`, `Personal Loan`, `MSME Term Loan`, `Auto Loan`, `Education Loan`, `Business Working Capital`, `Loan Against Property`. |
| `requested_loan_amount` | integer | INR | Requested principal capped by product bounds and bank maximum policy limit. |
| `loan_tenure_months` | integer | months | Requested repayment tenure selected from bank-permitted tenures. |
| `loan_purpose` | string | text | Purpose aligned with `loan_type`. |
| `foir` | float | ratio | Fixed Obligation to Income Ratio: `(outstanding_debt * 0.022 + proposed_monthly_emi) / (monthly_income + additional_income)`, where `proposed_monthly_emi` uses standard reducing-balance EMI at product nominal annual rate. |
| `debt_to_income_ratio` | float | ratio | `outstanding_debt / annual_income`. |
| `internal_risk_segment` | string | enum | Analytical risk tier (`Low Risk`, `Moderate Risk`, `Elevated Risk`, `High Risk`) derived transparently from `cibil_score`, `foir`, `credit_utilization`, and `repayment_history`. Never an automatic approval/rejection decision. |
| `is_demo` | boolean string | `"true"` | Explicit flag identifying records as operational demonstration fixtures. |
| `data_source` | string | `"synthetic_demo"` | Provenance tag separating synthetic demo data from live borrower records or ML training sets. |

---

## 2. Existing AVENOR ML Compatibility Analysis

AVENOR isolates two completely distinct ML pipelines (`backend/app/schemas/ml.py`). The customer CSVs **must not** be merged across pipelines or treated as ML training data.

### A. Indian Historical Loan Approval Model (`ml/models/loan_approval/`, 11 features)

| Model Feature | Synthetic Customer Column | Mapping Status & Caveats |
|---|---|---|
| `income_annum` | `annual_income` | **Direct map** (INR/year). |
| `loan_amount` | `requested_loan_amount` | **Direct map** (INR). |
| `loan_term` | `loan_tenure_months` | **Unit conversion needed** (`archit_loan.csv` `loan_term` is small integers typically treated as years/terms, whereas customer CSV stores months). |
| `cibil_score` | `cibil_score` | **Direct map** (`300–900`). |
| `bank_asset_value` | `bank_balance` | **Direct map** (INR). |
| `self_employed` | `employment_type` | **Approximate map** (`self-employed` / `business owner` → `"Yes"`, `salaried` → `"No"`). |
| `no_of_dependents` | *None* | **Cannot be mapped** without fabricating values (not present in customer CSV). |
| `education` | *None* | **Cannot be mapped** without fabricating values (not present in customer CSV). |
| `residential_assets_value` | *None* | **Cannot be mapped** (`total_assets` is aggregated and not split into residential/commercial/luxury buckets). |
| `commercial_assets_value` | *None* | **Cannot be mapped** (not broken out separately from `total_assets`). |
| `luxury_assets_value` | *None* | **Cannot be mapped** (not broken out separately from `total_assets`). |

> **Important:** Per `ml/models/loan_approval/model_api_metadata.json`, the Indian Loan Approval pipeline remains `experimental_synthetic_benchmark_only` and requires explicit user/workflow entry (or explicit non-fabricated collection) for the 5 unmapped features before scoring.

### B. US Mortgage Default Prediction Model (`ml/models/`, 28 features)

- Features: `loan_limit`, `Gender`, `approv_in_adv`, `loan_type`, `loan_purpose`, `Credit_Worthiness`, `open_credit`, `business_or_commercial`, `loan_amount`, `term`, `Neg_ammortization`, `interest_only`, `lump_sum_payment`, `property_value`, `construction_type`, `occupancy_type`, `Secured_by`, `total_units`, `income`, `credit_type`, `Credit_Score`, `co-applicant_credit_type`, `age`, `submission_of_application`, `LTV`, `Region`, `Security_Type`, `dtir1`.
- **Cannot be mapped:** Incompatible jurisdiction, currency (USD US mortgage originations vs. INR Indian retail/MSME banking), and mortgage-structuring fields (`loan_limit`, `Neg_ammortization`, `interest_only`, `occupancy_type`, `Secured_by`, `Region`, US `credit_type`, `LTV`). Do **not** cross-map Indian customer profiles into the US Mortgage Default schema.
