"""Validation and distribution audit script for AVENOR's synthetic customer CSV datasets."""

from __future__ import annotations

import csv
from datetime import date
import json
from pathlib import Path
import re
import sys
from typing import Any

import numpy as np

SCRIPTS_DIR = Path(__file__).resolve().parent
if str(SCRIPTS_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPTS_DIR))

from generate_synthetic_customers import (  # noqa: E402
    BANK_PROFILES,
    CSV_COLUMNS,
    OUTPUT_DIR,
    POLICIES_PATH,
    RECORDS_PER_BANK,
    classify_internal_risk_segment,
    compute_debt_to_income_ratio,
    compute_foir,
    generate_bank_records,
)

EMAIL_REGEX = re.compile(r"^[a-z0-9.]+@demo-avenor\.example$")
PHONE_REGEX = re.compile(r"^\+91-900\d{7}$")
PINCODE_REGEX = re.compile(r"^\d{6}$")


def _summarize_bank(rows: list[dict[str, str]]) -> dict[str, Any]:
    incomes = np.array([float(r["monthly_income"]) for r in rows], dtype=float)
    cibils = np.array([int(r["cibil_score"]) for r in rows], dtype=int)
    foirs = np.array([float(r["foir"]) for r in rows], dtype=float)
    loans = np.array([float(r["requested_loan_amount"]) for r in rows], dtype=float)

    emp_counts: dict[str, int] = {}
    risk_counts: dict[str, int] = {}
    loan_counts: dict[str, int] = {}
    for row in rows:
        emp = row["employment_type"]
        emp_counts[emp] = emp_counts.get(emp, 0) + 1
        risk = row["internal_risk_segment"]
        risk_counts[risk] = risk_counts.get(risk, 0) + 1
        lt = row["loan_type"]
        loan_counts[lt] = loan_counts.get(lt, 0) + 1

    return {
        "count": len(rows),
        "monthly_income_inr": {
            "min": int(incomes.min()),
            "median": int(np.median(incomes)),
            "mean": round(float(incomes.mean()), 2),
            "max": int(incomes.max()),
        },
        "cibil_score": {
            "min": int(cibils.min()),
            "median": int(np.median(cibils)),
            "mean": round(float(cibils.mean()), 2),
            "max": int(cibils.max()),
        },
        "foir_mean": round(float(foirs.mean()), 4),
        "requested_loan_median_inr": int(np.median(loans)),
        "employment_distribution": emp_counts,
        "risk_segment_distribution": risk_counts,
        "loan_type_distribution": loan_counts,
    }


def validate_all_datasets() -> dict[str, Any]:
    """Validate counts, uniqueness, ranges, ratio math, duplicates, and reproducibility."""
    policies = json.loads(POLICIES_PATH.read_text(encoding="utf-8"))["banks"]

    global_customer_ids: set[str] = set()
    global_emails: set[str] = set()
    global_phones: set[str] = set()
    total_records = 0
    summaries: dict[str, Any] = {}
    errors: list[str] = []

    for ordinal, profile in enumerate(BANK_PROFILES):
        csv_path = OUTPUT_DIR / profile.filename
        if not csv_path.is_file():
            errors.append(f"Missing CSV file: {csv_path}")
            continue

        with csv_path.open("r", encoding="utf-8", newline="") as handle:
            reader = csv.DictReader(handle)
            if tuple(reader.fieldnames or ()) != CSV_COLUMNS:
                errors.append(
                    f"{profile.filename}: column mismatch ({reader.fieldnames} != {list(CSV_COLUMNS)})"
                )
            rows = list(reader)

        if len(rows) != RECORDS_PER_BANK:
            errors.append(f"{profile.filename}: expected {RECORDS_PER_BANK} rows, found {len(rows)}")
        total_records += len(rows)

        bank_identity_keys: set[tuple[str, str, str]] = set()
        for row_num, row in enumerate(rows, start=1):
            for col in CSV_COLUMNS:
                val = row.get(col)
                if val is None or val == "":
                    errors.append(f"{profile.filename} row {row_num}: missing value in '{col}'")

            cid = row["customer_id"]
            if cid in global_customer_ids:
                errors.append(f"Duplicate customer_id across datasets: {cid}")
            global_customer_ids.add(cid)

            if row["bank_id"] != profile.bank_id:
                errors.append(f"{profile.filename} row {row_num}: wrong bank_id {row['bank_id']!r}")

            email = row["synthetic_email"]
            if email in global_emails or not EMAIL_REGEX.match(email):
                errors.append(f"{profile.filename} row {row_num}: invalid/duplicate email {email!r}")
            global_emails.add(email)

            phone = row["synthetic_phone"]
            if phone in global_phones or not PHONE_REGEX.match(phone):
                errors.append(f"{profile.filename} row {row_num}: invalid/duplicate phone {phone!r}")
            global_phones.add(phone)

            if not PINCODE_REGEX.match(row["pincode"]):
                errors.append(f"{profile.filename} row {row_num}: invalid pincode {row['pincode']!r}")

            try:
                date.fromisoformat(row["date_of_birth"])
            except ValueError:
                errors.append(f"{profile.filename} row {row_num}: invalid DOB {row['date_of_birth']!r}")

            id_key = (row["customer_name"], row["date_of_birth"], row["city"])
            if id_key in bank_identity_keys:
                errors.append(f"{profile.filename} row {row_num}: duplicate synthetic identity {id_key}")
            bank_identity_keys.add(id_key)

            cibil = int(row["cibil_score"])
            if not (300 <= cibil <= 900):
                errors.append(f"{profile.filename} row {row_num}: invalid CIBIL {cibil}")

            monthly_inc = float(row["monthly_income"])
            annual_inc = float(row["annual_income"])
            add_inc = float(row["additional_income"])
            if monthly_inc <= 0 or round(monthly_inc * 12, 2) != annual_inc or add_inc < 0:
                errors.append(f"{profile.filename} row {row_num}: income relationship violation")

            loan_count = int(row["existing_loan_count"])
            out_debt = float(row["outstanding_debt"])
            if (loan_count == 0 and out_debt != 0.0) or (loan_count > 0 and out_debt <= 0.0):
                errors.append(f"{profile.filename} row {row_num}: loan_count/debt mismatch")

            bank_bal = float(row["bank_balance"])
            expenses = float(row["monthly_expenses"])
            tot_assets = float(row["total_assets"])
            tot_liab = float(row["total_liabilities"])
            if bank_bal < 5000 or expenses <= 0 or tot_assets < bank_bal or tot_liab < out_debt:
                errors.append(f"{profile.filename} row {row_num}: asset/liability range violation")

            util = float(row["credit_utilization"])
            if not (0.0 < util < 1.0):
                errors.append(f"{profile.filename} row {row_num}: invalid utilization {util}")

            req_amt = float(row["requested_loan_amount"])
            tenure = int(row["loan_tenure_months"])
            if req_amt <= 0 or tenure <= 0:
                errors.append(f"{profile.filename} row {row_num}: invalid loan amount/tenure")

            expected_foir = compute_foir(
                outstanding_debt=out_debt,
                requested_loan_amount=req_amt,
                loan_type=row["loan_type"],
                loan_tenure_months=tenure,
                monthly_income=monthly_inc,
                additional_income=add_inc,
            )
            if abs(float(row["foir"]) - expected_foir) > 1e-4:
                errors.append(f"{profile.filename} row {row_num}: FOIR mismatch")

            expected_dti = compute_debt_to_income_ratio(
                outstanding_debt=out_debt,
                annual_income=annual_inc,
            )
            if abs(float(row["debt_to_income_ratio"]) - expected_dti) > 1e-4:
                errors.append(f"{profile.filename} row {row_num}: DTI mismatch")

            expected_risk = classify_internal_risk_segment(
                cibil_score=cibil,
                foir=float(row["foir"]),
                credit_utilization=util,
                repayment_history=row["repayment_history"],
            )
            if row["internal_risk_segment"] != expected_risk:
                errors.append(f"{profile.filename} row {row_num}: risk segment mismatch")

            if row["is_demo"] != "true" or row["data_source"] != "synthetic_demo":
                errors.append(f"{profile.filename} row {row_num}: provenance fields invalid")

        # Reproducibility check against fixed seed
        regen = generate_bank_records(
            profile,
            policies[profile.bank_id],
            record_count=RECORDS_PER_BANK,
            bank_ordinal=ordinal,
        )
        reproducible = all(
            {k: str(v) for k, v in regen_row.items()} == csv_row
            for regen_row, csv_row in zip(regen, rows)
        )
        if not reproducible:
            errors.append(f"{profile.filename}: reproducibility check failed!")

        summaries[profile.bank_id] = _summarize_bank(rows)
        summaries[profile.bank_id]["reproducible"] = reproducible

    if total_records != 40_000:
        errors.append(f"Expected 40,000 total records, found {total_records}")

    return {
        "valid": len(errors) == 0,
        "error_count": len(errors),
        "errors": errors[:25],
        "total_records": total_records,
        "unique_customer_ids": len(global_customer_ids),
        "unique_emails": len(global_emails),
        "unique_phones": len(global_phones),
        "banks": summaries,
    }


if __name__ == "__main__":
    report = validate_all_datasets()
    print(json.dumps(report, indent=2))
    if not report["valid"]:
        sys.exit(1)
