# AVENOR Synthetic Customer Dataset Generation Report

- **Generated At:** 2026-12-14
- **Master Seed:** `20261214` (NumPy `PCG64`, per-bank deterministic seed offsets `101`, `202`, `303`, `404`)
- **Generator Script:** `backend/scripts/generate_synthetic_customers.py`
- **Validator Script:** `backend/scripts/validate_synthetic_customers.py`
- **Total Records:** **40,000** (`10,000` per bank)
- **Provenance Tags:** `is_demo=true`, `data_source=synthetic_demo`
- **Validation Status:** **PASSED** (`error_count = 0`, `reproducible = true` across all 4 banks)

---

## 1. Generated Artifacts (`backend/data/seed/customers/`)

| File | Description | Record Count |
|---|---|---:|
| `meridian_customers.csv` | Meridian Commercial Bank (MCB) synthetic customer profiles | 10,000 |
| `pinnacle_customers.csv` | Pinnacle National Bank (PNB) synthetic customer profiles | 10,000 |
| `crestline_customers.csv` | Crestline Corporate Bank (CCB) synthetic customer profiles | 10,000 |
| `harbor_customers.csv` | Harbor Trust & Credit (HTC) synthetic customer profiles | 10,000 |
| `bank_policies.json` | Illustrative fictional bank underwriting policy thresholds (no auto-decisions) | — |
| `dataset_schema.md` | Field definitions, units, ratio formulas, and AVENOR ML schema mapping notes | — |
| `generation_report.md` | Generation methodology, validation results, and distribution summary | — |

---

## 2. Validation Checks Executed

All checks passed with **0 errors**:

- Exact record counts: 10,000 per CSV, **40,000 total**.
- Global uniqueness: **40,000** unique `customer_id`, `synthetic_email`, and `synthetic_phone` values; zero `(customer_name, date_of_birth, city)` collisions within any bank.
- Bank IDs & formatting: exact 35-column header order, valid ISO dates (`YYYY-MM-DD`), 6-digit Indian PIN codes, `@demo-avenor.example` synthetic emails, `+91-900XXXXXXX` synthetic phones, zero missing values.
- Credit & financial invariants: `cibil_score` in `[300, 900]`, `annual_income == monthly_income * 12`, `existing_loan_count == 0` iff `outstanding_debt == 0`, `total_assets >= bank_balance`, `total_liabilities >= outstanding_debt`, `0 < credit_utilization < 1`.
- Formula verification across all 40,000 rows: `foir`, `debt_to_income_ratio`, and `internal_risk_segment` match deterministic reference calculations within `1e-4`.
- Deterministic reproducibility: regenerating all 40,000 rows from `MASTER_SEED = 20261214` matches all 4 CSVs byte-for-row identically (`reproducible: true`).

---

## 3. Bank-Specific Distribution Summary

### A. Meridian Commercial Bank (`meridian` / MCB)
- **Profile Focus:** Conservative retail & salaried-heavy portfolio.
- **Monthly Income (INR):** min `₹26,000`, median `₹1,06,300`, mean `₹1,21,835.99`, max `₹4,50,000`
- **CIBIL Score:** min `507`, median `746`, mean `745.87`, max `900`
- **Mean FOIR:** `0.3803` | **Median Requested Loan:** `₹15,99,650`
- **Employment Mix:** `salaried` 7,075 (70.75%), `self-employed` 1,776 (17.76%), `business owner` 1,149 (11.49%)
- **Risk Segments:** `Low Risk` 5,438 (54.38%), `Moderate Risk` 3,014 (30.14%), `Elevated Risk` 1,215 (12.15%), `High Risk` 333 (3.33%)

### B. Pinnacle National Bank (`pinnacle` / PNB)
- **Profile Focus:** Diversified pan-India retail mix across income tiers and employment types.
- **Monthly Income (INR):** min `₹18,000`, median `₹75,500`, mean `₹91,215.43`, max `₹3,80,000`
- **CIBIL Score:** min `417`, median `705`, mean `703.60`, max `900`
- **Mean FOIR:** `0.4244` | **Median Requested Loan:** `₹10,00,000`
- **Employment Mix:** `salaried` 4,862 (48.62%), `self-employed` 2,752 (27.52%), `business owner` 2,386 (23.86%)
- **Risk Segments:** `Low Risk` 2,993 (29.93%), `Moderate Risk` 3,077 (30.77%), `Elevated Risk` 2,170 (21.70%), `High Risk` 1,760 (17.60%)

### C. Crestline Corporate Bank (`crestline` / CCB)
- **Profile Focus:** Higher-income salaried professionals and corporate borrowers.
- **Monthly Income (INR):** min `₹48,000`, median `₹1,85,650`, mean `₹2,09,217.06`, max `₹8,50,000`
- **CIBIL Score:** min `544`, median `761`, mean `760.20`, max `900`
- **Mean FOIR:** `0.3761` | **Median Requested Loan:** `₹30,00,000`
- **Employment Mix:** `salaried` 7,761 (77.61%), `self-employed` 1,450 (14.50%), `business owner` 789 (7.89%)
- **Risk Segments:** `Low Risk` 6,249 (62.49%), `Moderate Risk` 2,631 (26.31%), `Elevated Risk` 904 (9.04%), `High Risk` 216 (2.16%)

### D. Harbor Trust & Credit (`harbor` / HTC)
- **Profile Focus:** Self-employed practitioners, MSMEs, and business owners with wider income & cash-flow spread.
- **Monthly Income (INR):** min `₹22,000`, median `₹90,700`, mean `₹1,16,212.26`, max `₹6,50,000`
- **CIBIL Score:** min `334`, median `689`, mean `689.63`, max `900`
- **Mean FOIR:** `0.4943` | **Median Requested Loan:** `₹13,04,700`
- **Employment Mix:** `self-employed` 3,864 (38.64%), `business owner` 3,545 (35.45%), `salaried` 2,591 (25.91%)
- **Risk Segments:** `Low Risk` 2,171 (21.71%), `Moderate Risk` 2,789 (27.89%), `Elevated Risk` 2,421 (24.21%), `High Risk` 2,619 (26.19%)

---

## 4. Isolation & Non-Modification Confirmation

- No MongoDB connections or writes were performed.
- No existing frontend, backend API, authentication, or ML model/training files were modified.
