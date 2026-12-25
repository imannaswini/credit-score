"""Reproducible generator for AVENOR's 4 synthetic Indian banking customer CSV datasets.

Generates 10,000 unique synthetic records per bank (40,000 total) into
``backend/data/seed/customers/`` with realistic bank-specific borrower distributions,
consistent INR values, verifiable financial ratios, and zero real PII.
"""

from __future__ import annotations

import csv
from dataclasses import dataclass
from datetime import date, timedelta
import json
from pathlib import Path
from typing import Any

import numpy as np

MASTER_SEED = 20261214
RECORDS_PER_BANK = 10_000

BASE_DIR = Path(__file__).resolve().parents[1]
OUTPUT_DIR = BASE_DIR / "data" / "seed" / "customers"
POLICIES_PATH = OUTPUT_DIR / "bank_policies.json"

CSV_COLUMNS: tuple[str, ...] = (
    "customer_id",
    "bank_id",
    "customer_name",
    "date_of_birth",
    "gender",
    "state",
    "city",
    "pincode",
    "synthetic_email",
    "synthetic_phone",
    "employment_type",
    "occupation",
    "employer_or_business",
    "years_of_experience",
    "monthly_income",
    "annual_income",
    "additional_income",
    "cibil_score",
    "existing_loan_count",
    "outstanding_debt",
    "repayment_history",
    "credit_utilization",
    "bank_balance",
    "monthly_expenses",
    "total_assets",
    "total_liabilities",
    "loan_type",
    "requested_loan_amount",
    "loan_tenure_months",
    "loan_purpose",
    "foir",
    "debt_to_income_ratio",
    "internal_risk_segment",
    "is_demo",
    "data_source",
)

# Illustrative nominal annual interest rates (% p.a.) used deterministically for proposed EMI / FOIR.
LOAN_TYPE_RATE_PA: dict[str, float] = {
    "Home Loan": 8.75,
    "Loan Against Property": 10.25,
    "Auto Loan": 9.50,
    "Education Loan": 9.75,
    "MSME Term Loan": 11.50,
    "Business Working Capital": 12.25,
    "Personal Loan": 13.25,
}

LOAN_TYPE_PURPOSES: dict[str, tuple[str, ...]] = {
    "Home Loan": (
        "Residential Apartment Purchase",
        "Independent House Purchase",
        "Residential Renovation & Extension",
    ),
    "Loan Against Property": (
        "Business Expansion Against Property",
        "Long-Term Liquidity & Debt Restructuring",
    ),
    "Auto Loan": (
        "New Passenger Vehicle Purchase",
        "Electric Utility Vehicle Purchase",
    ),
    "Education Loan": (
        "Domestic Postgraduate Tuition",
        "International University Studies",
    ),
    "MSME Term Loan": (
        "Machinery & Equipment Upgrade",
        "Manufacturing Capacity Expansion",
        "Commercial Fleet Acquisition",
    ),
    "Business Working Capital": (
        "Inventory & Supply-Chain Cycle",
        "Seasonal Working Capital Buffer",
        "Trade Receivables Financing",
    ),
    "Personal Loan": (
        "Family Medical & Emergency Buffer",
        "Household Event & Consolidation",
        "Personal Relocation & Setup",
    ),
}

LOAN_TYPE_AMOUNT_BOUNDS: dict[str, tuple[int, int]] = {
    "Home Loan": (1_200_000, 32_000_000),
    "Loan Against Property": (1_000_000, 28_000_000),
    "Auto Loan": (350_000, 3_500_000),
    "Education Loan": (300_000, 6_000_000),
    "MSME Term Loan": (500_000, 22_000_000),
    "Business Working Capital": (300_000, 15_000_000),
    "Personal Loan": (100_000, 3_000_000),
}

LOAN_TYPE_ALLOWED_TENURES: dict[str, tuple[int, ...]] = {
    "Home Loan": (120, 180, 240, 300, 360),
    "Loan Against Property": (60, 84, 120, 180),
    "Auto Loan": (24, 36, 48, 60, 84),
    "Education Loan": (36, 48, 60, 84, 120),
    "MSME Term Loan": (24, 36, 48, 60, 84),
    "Business Working Capital": (12, 24, 36, 48),
    "Personal Loan": (12, 24, 36, 48, 60),
}

INDIAN_LOCATIONS: tuple[tuple[str, str, int, int, float], ...] = (
    # (state, city, pin_start, pin_end, weight)
    ("Maharashtra", "Mumbai", 400001, 400104, 0.14),
    ("Maharashtra", "Pune", 411001, 411062, 0.08),
    ("Maharashtra", "Nagpur", 440001, 440037, 0.03),
    ("Delhi", "New Delhi", 110001, 110096, 0.10),
    ("Karnataka", "Bengaluru", 560001, 560103, 0.13),
    ("Tamil Nadu", "Chennai", 600001, 600119, 0.10),
    ("Tamil Nadu", "Coimbatore", 641001, 641048, 0.04),
    ("Telangana", "Hyderabad", 500001, 500095, 0.09),
    ("Gujarat", "Ahmedabad", 380001, 380063, 0.06),
    ("Gujarat", "Surat", 395001, 395023, 0.04),
    ("West Bengal", "Kolkata", 700001, 700108, 0.06),
    ("Rajasthan", "Jaipur", 302001, 302039, 0.03),
    ("Kerala", "Kochi", 682001, 682042, 0.03),
    ("Uttar Pradesh", "Lucknow", 226001, 226031, 0.03),
    ("Madhya Pradesh", "Indore", 452001, 452020, 0.02),
    ("Chandigarh", "Chandigarh", 160001, 160047, 0.02),
)

MALE_FIRST_NAMES: tuple[str, ...] = (
    "Aarav", "Vivaan", "Aditya", "Vihaan", "Arjun", "Reyansh", "Sai", "Krishna",
    "Ishaan", "Shaurya", "Atharv", "Rohan", "Kabir", "Karan", "Nikhil", "Siddharth",
    "Pranav", "Varun", "Manish", "Rahul", "Gaurav", "Deepak", "Suresh", "Vikram",
    "Anirudh", "Harsh", "Devansh", "Yash", "Tanmay", "Abhishek", "Nitin", "Rajesh",
    "Kunal", "Sandeep", "Mayank", "Tarun", "Ashwin", "Karthik", "Naveen", "Raghav",
    "Piyush", "Mohit", "Sumit", "Ajay", "Amit", "Alok", "Bhavesh", "Chirag",
    "Darshan", "Eshan", "Farhan", "Gopal", "Hemant", "Imran", "Jayesh", "Kishore",
)

FEMALE_FIRST_NAMES: tuple[str, ...] = (
    "Ananya", "Aadhya", "Diya", "Pari", "Saanvi", "Aarohi", "Navya", "Meera",
    "Kavya", "Riya", "Neha", "Pooja", "Priya", "Shruti", "Sneha", "Nisha",
    "Swati", "Divya", "Aditi", "Anjali", "Ishita", "Tanvi", "Rashmi", "Komal",
    "Pallavi", "Shreya", "Kritika", "Bhavana", "Deepika", "Gauri", "Harini", "Janani",
    "Kalyani", "Lavanya", "Madhuri", "Nandini", "Ojaswini", "Pranjal", "Radhika", "Rohini",
    "Sakshi", "Sonal", "Tara", "Urvashi", "Vaishali", "Vidya", "Yamini", "Zoya",
    "Aparna", "Charu", "Ekta", "Falguni", "Geeta", "Hema", "Indira", "Juhi",
)

NEUTRAL_FIRST_NAMES: tuple[str, ...] = (
    "Kiran", "Arya", "Samar", "Dev", "Rishi", "Noor", "Sukhbir", "Harpreet",
    "Jaspreet", "Manpreet", "Gurpreet", "Charan", "Surya", "Chandra", "Akshat", "Pavan",
)

LAST_NAMES: tuple[str, ...] = (
    "Sharma", "Verma", "Patel", "Nair", "Iyer", "Menon", "Deshmukh", "Kulkarni",
    "Joshi", "Rao", "Reddy", "Choudhary", "Mehta", "Kapoor", "Malhotra", "Bansal",
    "Agarwal", "Gupta", "Singh", "Bhattacharya", "Chatterjee", "Sen", "Bose", "Mukherjee",
    "Pillai", "Subramanian", "Krishnan", "Venkataraman", "Natarajan", "Desai", "Shah", "Parekh",
    "Trivedi", "Bhatt", "tiwari", "Mishra", "Pandey", "Dubey", "Shukla", "Saxena",
    "Khanna", "Bhatia", "Arora", "Sethi", "Chopra", "Tandon", "Gokhale", "Phadke",
    "Sawant", "Jadhav", "Pawar", "Shinde", "Patil", "Kamble", "Hegde", "Shetty",
)

OCCUPATIONS_BY_EMPLOYMENT: dict[str, tuple[str, ...]] = {
    "salaried": (
        "Software Engineer",
        "Senior Financial Analyst",
        "Operations Manager",
        "Product Manager",
        "Relationship Executive",
        "Civil Engineer",
        "Healthcare Specialist",
        "Supply Chain Lead",
        "Risk & Compliance Lead",
        "University Lecturer",
    ),
    "self-employed": (
        "Chartered Accountant",
        "Independent Architect",
        "Medical Practitioner",
        "Management Consultant",
        "Legal Advisor",
        "Tax & Audit Practitioner",
        "Interior Design Principal",
        "IT Systems Freelancer",
    ),
    "business owner": (
        "Manufacturing Proprietor",
        "Wholesale Distribution Partner",
        "Retail Chain Owner",
        "Logistics Fleet Operator",
        "Precision Engineering Director",
        "Pharma Trading Proprietor",
        "Hospitality Venture Partner",
        "Agro-Processing Proprietor",
    ),
}

SALARIED_EMPLOYERS: tuple[str, ...] = (
    "Sahyadri InfoSystems Pvt Ltd",
    "Deccan FinServe Solutions Ltd",
    "IndusGrid Engineering Corp",
    "Vindhya MedTech Industries",
    "Kaveri Cloud Services Pvt Ltd",
    "Narmada Infrastructure Ltd",
    "Ganga Logistics & Ports Ltd",
    "Aravalli Mobility Systems",
    "Coromandel AeroComponents",
    "Malabar Consumer Brands Ltd",
    "Satpura Energy & Power Ltd",
    "Konkan Precision Manufacturing",
)

SELF_EMPLOYED_PRACTICES: tuple[str, ...] = (
    "Independent Advisory Practice",
    "Certified Tax & Audit Chambers",
    "Urban Design & Studio Practice",
    "Specialist Clinic & Diagnostics",
    "Independent Tech Consulting",
    "Legal & Arbitration Chambers",
)

BUSINESS_PREFIXES: tuple[str, ...] = (
    "Sri", "Nav", "Apex", "Bharat", "Prime", "Surya", "Metro", "Kaveri",
    "Western", "Coastal", "Shakti", "Delta", "Vertex", "Horizon",
)
BUSINESS_SECTORS: tuple[str, ...] = (
    "Components", "Textiles", "Logistics", "Agro Foods", "Polymers",
    "Pharma Traders", "Auto Ancillaries", "Hardware", "Packaging", "Electricals",
)
BUSINESS_SUFFIXES: tuple[str, ...] = (
    "Enterprises", "Industries", "Trading Co.", "Solutions LLP", "Distributors",
)


@dataclass(frozen=True)
class BankProfile:
    """Distributional configuration differentiating each synthetic bank dataset."""

    bank_id: str
    short_code: str
    filename: str
    seed_offset: int
    employment_probs: tuple[float, float, float]  # salaried, self-employed, business owner
    income_log_mean: float
    income_log_sigma: float
    min_monthly_income: int
    max_monthly_income: int
    cibil_mean: float
    cibil_std: float
    loan_type_probs: dict[str, float]
    default_loan_probs: tuple[float, ...]
    utilization_alpha: float
    utilization_beta: float
    existing_loan_lambda: float


BANK_PROFILES: tuple[BankProfile, ...] = (
    BankProfile(
        bank_id="meridian",
        short_code="MCB",
        filename="meridian_customers.csv",
        seed_offset=101,
        employment_probs=(0.70, 0.18, 0.12),
        income_log_mean=11.45,  # median ~₹93,900/mo
        income_log_sigma=0.52,
        min_monthly_income=26_000,
        max_monthly_income=450_000,
        cibil_mean=742.0,
        cibil_std=64.0,
        loan_type_probs={
            "Home Loan": 0.34,
            "Personal Loan": 0.24,
            "Auto Loan": 0.15,
            "Loan Against Property": 0.09,
            "MSME Term Loan": 0.08,
            "Education Loan": 0.06,
            "Business Working Capital": 0.04,
        },
        default_loan_probs=(),
        utilization_alpha=2.0,
        utilization_beta=5.2,
        existing_loan_lambda=1.15,
    ),
    BankProfile(
        bank_id="pinnacle",
        short_code="PNB",
        filename="pinnacle_customers.csv",
        seed_offset=202,
        employment_probs=(0.48, 0.28, 0.24),
        income_log_mean=11.08,  # median ~₹64,900/mo
        income_log_sigma=0.62,
        min_monthly_income=18_000,
        max_monthly_income=380_000,
        cibil_mean=700.0,
        cibil_std=82.0,
        loan_type_probs={
            "Personal Loan": 0.26,
            "Home Loan": 0.24,
            "Auto Loan": 0.14,
            "MSME Term Loan": 0.14,
            "Business Working Capital": 0.10,
            "Education Loan": 0.07,
            "Loan Against Property": 0.05,
        },
        default_loan_probs=(),
        utilization_alpha=2.4,
        utilization_beta=4.1,
        existing_loan_lambda=1.45,
    ),
    BankProfile(
        bank_id="crestline",
        short_code="CCB",
        filename="crestline_customers.csv",
        seed_offset=303,
        employment_probs=(0.78, 0.14, 0.08),
        income_log_mean=12.00,  # median ~₹1,62,700/mo
        income_log_sigma=0.50,
        min_monthly_income=48_000,
        max_monthly_income=850_000,
        cibil_mean=756.0,
        cibil_std=64.0,
        loan_type_probs={
            "Home Loan": 0.40,
            "Personal Loan": 0.20,
            "Auto Loan": 0.16,
            "Loan Against Property": 0.12,
            "Education Loan": 0.06,
            "MSME Term Loan": 0.04,
            "Business Working Capital": 0.02,
        },
        default_loan_probs=(),
        utilization_alpha=1.9,
        utilization_beta=5.6,
        existing_loan_lambda=1.30,
    ),
    BankProfile(
        bank_id="harbor",
        short_code="HTC",
        filename="harbor_customers.csv",
        seed_offset=404,
        employment_probs=(0.26, 0.38, 0.36),
        income_log_mean=11.26,  # median ~₹77,600/mo with wider SME tail
        income_log_sigma=0.68,
        min_monthly_income=22_000,
        max_monthly_income=650_000,
        cibil_mean=686.0,
        cibil_std=86.0,
        loan_type_probs={
            "MSME Term Loan": 0.26,
            "Business Working Capital": 0.24,
            "Loan Against Property": 0.16,
            "Home Loan": 0.14,
            "Personal Loan": 0.10,
            "Auto Loan": 0.07,
            "Education Loan": 0.03,
        },
        default_loan_probs=(),
        utilization_alpha=2.6,
        utilization_beta=3.8,
        existing_loan_lambda=1.65,
    ),
)


def compute_proposed_monthly_emi(
    principal_inr: float,
    loan_type: str,
    tenure_months: int,
) -> float:
    """Compute standard reducing-balance monthly EMI for FOIR calculation."""
    annual_rate = LOAN_TYPE_RATE_PA[loan_type]
    monthly_rate = (annual_rate / 100.0) / 12.0
    if monthly_rate <= 0.0:
        return principal_inr / max(1, tenure_months)
    factor = (1.0 + monthly_rate) ** tenure_months
    return principal_inr * monthly_rate * factor / (factor - 1.0)


def compute_foir(
    *,
    outstanding_debt: float,
    requested_loan_amount: float,
    loan_type: str,
    loan_tenure_months: int,
    monthly_income: float,
    additional_income: float,
) -> float:
    """Compute deterministic Fixed Obligation to Income Ratio rounded to 4 decimals."""
    existing_monthly_emi = round(outstanding_debt * 0.022, 2) if outstanding_debt > 0 else 0.0
    proposed_emi = compute_proposed_monthly_emi(
        requested_loan_amount, loan_type, loan_tenure_months
    )
    total_monthly_income = monthly_income + additional_income
    return round((existing_monthly_emi + proposed_emi) / total_monthly_income, 4)


def compute_debt_to_income_ratio(*, outstanding_debt: float, annual_income: float) -> float:
    """Compute ratio of outstanding debt to annual income rounded to 4 decimals."""
    return round(outstanding_debt / annual_income, 4)


def classify_repayment_history(cibil_score: int, rng: np.random.Generator) -> str:
    """Assign realistic bureau repayment history category correlated with CIBIL score."""
    roll = float(rng.random())
    if cibil_score >= 760:
        if roll < 0.84:
            return "Excellent (0 DPD)"
        if roll < 0.97:
            return "Good (Minor 1-15 DPD)"
        return "Fair (30+ DPD Historical)"
    if cibil_score >= 700:
        if roll < 0.42:
            return "Excellent (0 DPD)"
        if roll < 0.88:
            return "Good (Minor 1-15 DPD)"
        return "Fair (30+ DPD Historical)"
    if cibil_score >= 630:
        if roll < 0.12:
            return "Excellent (0 DPD)"
        if roll < 0.50:
            return "Good (Minor 1-15 DPD)"
        if roll < 0.88:
            return "Fair (30+ DPD Historical)"
        return "Irregular (60+ DPD)"
    if roll < 0.20:
        return "Good (Minor 1-15 DPD)"
    if roll < 0.58:
        return "Fair (30+ DPD Historical)"
    return "Irregular (60+ DPD)"


def classify_internal_risk_segment(
    *,
    cibil_score: int,
    foir: float,
    credit_utilization: float,
    repayment_history: str,
) -> str:
    """Classify customer into an analytical risk tier (never an automatic loan decision)."""
    points = 0
    if cibil_score >= 760:
        points += 0
    elif cibil_score >= 700:
        points += 2
    elif cibil_score >= 640:
        points += 4
    else:
        points += 7

    if foir <= 0.40:
        points += 0
    elif foir <= 0.55:
        points += 1
    elif foir <= 0.68:
        points += 3
    else:
        points += 5

    if credit_utilization <= 0.30:
        points += 0
    elif credit_utilization <= 0.55:
        points += 1
    elif credit_utilization <= 0.75:
        points += 2
    else:
        points += 4

    if repayment_history == "Excellent (0 DPD)":
        points += 0
    elif repayment_history == "Good (Minor 1-15 DPD)":
        points += 1
    elif repayment_history == "Fair (30+ DPD Historical)":
        points += 3
    else:
        points += 5

    if points <= 3:
        return "Low Risk"
    if points <= 7:
        return "Moderate Risk"
    if points <= 11:
        return "Elevated Risk"
    return "High Risk"


def _round_to_hundred(val: float, minimum: int = 0) -> int:
    return max(minimum, int(round(val / 100.0) * 100))


def generate_bank_records(
    profile: BankProfile,
    policy: dict[str, Any],
    *,
    record_count: int = RECORDS_PER_BANK,
    bank_ordinal: int = 0,
) -> list[dict[str, Any]]:
    """Generate deterministic, realistic synthetic customer records for a single bank."""
    rng = np.random.Generator(np.random.PCG64(MASTER_SEED + profile.seed_offset))

    loc_weights = np.array([loc[4] for loc in INDIAN_LOCATIONS], dtype=float)
    loc_weights /= loc_weights.sum()

    loan_types = list(profile.loan_type_probs.keys())
    loan_probs = np.array(list(profile.loan_type_probs.values()), dtype=float)
    loan_probs /= loan_probs.sum()

    permitted_tenures = set(policy["permitted_loan_tenures_months"])
    employment_choices = ("salaried", "self-employed", "business owner")
    genders = ("Male", "Female", "Non-Binary")
    gender_probs = (0.54, 0.44, 0.02)

    ref_date = date(2026, 12, 14)
    seen_identity_keys: set[tuple[str, str, str]] = set()
    rows: list[dict[str, Any]] = []

    for idx in range(1, record_count + 1):
        customer_id = f"{profile.short_code}-CUST-{idx:05d}"

        gender = str(rng.choice(genders, p=gender_probs))
        first_pool = (
            MALE_FIRST_NAMES
            if gender == "Male"
            else FEMALE_FIRST_NAMES
            if gender == "Female"
            else NEUTRAL_FIRST_NAMES
        )

        # Guarantee (customer_name, date_of_birth, city) uniqueness per bank
        loc_idx = int(rng.choice(len(INDIAN_LOCATIONS), p=loc_weights))
        state, city, pin_lo, pin_hi, _ = INDIAN_LOCATIONS[loc_idx]
        pincode = f"{int(rng.integers(pin_lo, pin_hi + 1)):06d}"

        while True:
            first_name = first_pool[int(rng.integers(0, len(first_pool)))]
            last_name = LAST_NAMES[int(rng.integers(0, len(LAST_NAMES)))].capitalize()
            customer_name = f"{first_name} {last_name}"
            age_years = int(rng.integers(22, 65))
            day_offset = int(rng.integers(0, 365))
            dob = date(ref_date.year - age_years, 1, 1) + timedelta(days=day_offset)
            dob_str = dob.isoformat()
            id_key = (customer_name, dob_str, city)
            if id_key not in seen_identity_keys:
                seen_identity_keys.add(id_key)
                break

        slug = f"{first_name}.{last_name}".lower().replace(" ", "")
        synthetic_email = f"{slug}.{profile.short_code.lower()}{idx:05d}@demo-avenor.example"
        # Synthetic clearly non-personal range: +91-9000<bank_digit><6-digit index mod / seq>
        phone_seq = bank_ordinal * 100_000 + idx
        synthetic_phone = f"+91-900{phone_seq:07d}"

        employment_type = str(rng.choice(employment_choices, p=profile.employment_probs))
        occ_pool = OCCUPATIONS_BY_EMPLOYMENT[employment_type]
        occupation = occ_pool[int(rng.integers(0, len(occ_pool)))]

        if employment_type == "salaried":
            employer_or_business = SALARIED_EMPLOYERS[int(rng.integers(0, len(SALARIED_EMPLOYERS)))]
        elif employment_type == "self-employed":
            prefix = last_name
            practice = SELF_EMPLOYED_PRACTICES[int(rng.integers(0, len(SELF_EMPLOYED_PRACTICES)))]
            employer_or_business = f"{prefix} {practice}"
        else:
            b_pre = BUSINESS_PREFIXES[int(rng.integers(0, len(BUSINESS_PREFIXES)))]
            b_sec = BUSINESS_SECTORS[int(rng.integers(0, len(BUSINESS_SECTORS)))]
            b_suf = BUSINESS_SUFFIXES[int(rng.integers(0, len(BUSINESS_SUFFIXES)))]
            employer_or_business = f"{b_pre} {b_sec} {b_suf}"

        max_exp = max(1.0, float(age_years - 21))
        raw_exp = min(max_exp, max(0.5, float(rng.gamma(shape=2.6, scale=3.2))))
        years_of_experience = round(min(40.0, raw_exp), 1)

        # Income distribution differentiated by bank & employment type
        emp_income_factor = (
            1.15 if employment_type == "business owner" else 1.05 if employment_type == "self-employed" else 1.0
        )
        raw_income = float(rng.lognormal(mean=profile.income_log_mean, sigma=profile.income_log_sigma)) * emp_income_factor
        raw_income *= 1.0 + min(0.45, years_of_experience * 0.015)
        monthly_income = _round_to_hundred(
            min(profile.max_monthly_income, max(profile.min_monthly_income, raw_income)),
            minimum=profile.min_monthly_income,
        )
        annual_income = monthly_income * 12

        if float(rng.random()) < 0.48:
            add_ratio = float(rng.uniform(0.03, 0.25))
            additional_income = _round_to_hundred(monthly_income * add_ratio, minimum=1_000)
        else:
            additional_income = 0

        # CIBIL correlated slightly with income & experience, bounded strictly [300, 900]
        raw_cibil = (
            float(rng.normal(loc=profile.cibil_mean, scale=profile.cibil_std))
            + min(18.0, years_of_experience * 0.6)
        )
        cibil_score = int(min(900, max(300, round(raw_cibil))))

        repayment_history = classify_repayment_history(cibil_score, rng)

        # Credit utilization inversely related to CIBIL
        base_util = float(rng.beta(profile.utilization_alpha, profile.utilization_beta))
        cibil_util_shift = (720.0 - cibil_score) / 900.0
        credit_utilization = round(min(0.96, max(0.02, base_util + cibil_util_shift)), 4)

        existing_loan_count = int(min(6, rng.poisson(lam=profile.existing_loan_lambda)))
        if existing_loan_count == 0:
            outstanding_debt = 0
        else:
            debt_multiple = float(rng.uniform(0.10, 0.55)) * (1.0 + 0.15 * (existing_loan_count - 1))
            if cibil_score < 640:
                debt_multiple *= 1.15
            outstanding_debt = _round_to_hundred(annual_income * min(1.5, debt_multiple), minimum=15_000)

        # Financial assets & expenses consistent with income and debt
        balance_months = float(rng.lognormal(mean=0.95, sigma=0.75)) * (1.15 if cibil_score >= 730 else 0.85)
        bank_balance = _round_to_hundred(monthly_income * min(18.0, max(0.35, balance_months)), minimum=5_000)

        expense_ratio = float(rng.uniform(0.24, 0.62))
        if city in {"Mumbai", "New Delhi", "Bengaluru"}:
            expense_ratio = min(0.72, expense_ratio + 0.05)
        monthly_expenses = _round_to_hundred(monthly_income * expense_ratio, minimum=5_000)

        asset_multiple = float(rng.lognormal(mean=1.1, sigma=0.72)) * (1.0 + years_of_experience * 0.03)
        non_bank_assets = _round_to_hundred(annual_income * min(12.0, asset_multiple), minimum=0)
        total_assets = bank_balance + non_bank_assets

        non_debt_liabilities = _round_to_hundred(monthly_expenses * float(rng.uniform(0.0, 2.5)), minimum=0)
        total_liabilities = outstanding_debt + non_debt_liabilities

        # Loan requirement matched to bank distribution & permitted tenures
        loan_type = str(rng.choice(loan_types, p=loan_probs))
        purposes = LOAN_TYPE_PURPOSES[loan_type]
        loan_purpose = purposes[int(rng.integers(0, len(purposes)))]

        candidate_tenures = [t for t in LOAN_TYPE_ALLOWED_TENURES[loan_type] if t in permitted_tenures]
        if not candidate_tenures:
            candidate_tenures = list(LOAN_TYPE_ALLOWED_TENURES[loan_type])
        loan_tenure_months = int(candidate_tenures[int(rng.integers(0, len(candidate_tenures)))])

        lo_amt, hi_amt = LOAN_TYPE_AMOUNT_BOUNDS[loan_type]
        policy_cap = int(policy["maximum_loan_amount_inr"])
        eff_hi = min(hi_amt, policy_cap)

        # Anchor requested loan amount against annual income so FOIR stays realistic yet varied
        if loan_type in {"Home Loan", "Loan Against Property"}:
            income_target = annual_income * float(rng.uniform(1.3, 4.0))
        elif loan_type in {"MSME Term Loan", "Business Working Capital", "Education Loan"}:
            income_target = annual_income * float(rng.uniform(0.45, 1.65))
        else:
            income_target = annual_income * float(rng.uniform(0.25, 1.05))

        requested_loan_amount = _round_to_hundred(
            min(eff_hi, max(lo_amt, income_target)),
            minimum=lo_amt,
        )

        foir = compute_foir(
            outstanding_debt=float(outstanding_debt),
            requested_loan_amount=float(requested_loan_amount),
            loan_type=loan_type,
            loan_tenure_months=loan_tenure_months,
            monthly_income=float(monthly_income),
            additional_income=float(additional_income),
        )
        debt_to_income_ratio = compute_debt_to_income_ratio(
            outstanding_debt=float(outstanding_debt),
            annual_income=float(annual_income),
        )
        internal_risk_segment = classify_internal_risk_segment(
            cibil_score=cibil_score,
            foir=foir,
            credit_utilization=credit_utilization,
            repayment_history=repayment_history,
        )

        rows.append(
            {
                "customer_id": customer_id,
                "bank_id": profile.bank_id,
                "customer_name": customer_name,
                "date_of_birth": dob_str,
                "gender": gender,
                "state": state,
                "city": city,
                "pincode": pincode,
                "synthetic_email": synthetic_email,
                "synthetic_phone": synthetic_phone,
                "employment_type": employment_type,
                "occupation": occupation,
                "employer_or_business": employer_or_business,
                "years_of_experience": years_of_experience,
                "monthly_income": monthly_income,
                "annual_income": annual_income,
                "additional_income": additional_income,
                "cibil_score": cibil_score,
                "existing_loan_count": existing_loan_count,
                "outstanding_debt": outstanding_debt,
                "repayment_history": repayment_history,
                "credit_utilization": credit_utilization,
                "bank_balance": bank_balance,
                "monthly_expenses": monthly_expenses,
                "total_assets": total_assets,
                "total_liabilities": total_liabilities,
                "loan_type": loan_type,
                "requested_loan_amount": requested_loan_amount,
                "loan_tenure_months": loan_tenure_months,
                "loan_purpose": loan_purpose,
                "foir": foir,
                "debt_to_income_ratio": debt_to_income_ratio,
                "internal_risk_segment": internal_risk_segment,
                "is_demo": "true",
                "data_source": "synthetic_demo",
            }
        )

    return rows


def main() -> None:
    """Generate all four synthetic Indian banking customer CSV files cleanly."""
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    policies_data = json.loads(POLICIES_PATH.read_text(encoding="utf-8"))["banks"]

    total_written = 0
    for ordinal, profile in enumerate(BANK_PROFILES):
        records = generate_bank_records(
            profile,
            policies_data[profile.bank_id],
            record_count=RECORDS_PER_BANK,
            bank_ordinal=ordinal,
        )
        out_path = OUTPUT_DIR / profile.filename
        with out_path.open("w", encoding="utf-8", newline="") as handle:
            writer = csv.DictWriter(handle, fieldnames=CSV_COLUMNS)
            writer.writeheader()
            writer.writerows(records)
        total_written += len(records)
        print(f"Generated {len(records)} rows -> {out_path}")

    print(f"Total synthetic records generated: {total_written}")


if __name__ == "__main__":
    main()
