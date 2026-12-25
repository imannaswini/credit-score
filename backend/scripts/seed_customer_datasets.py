"""Safe, idempotent MongoDB bulk importer for AVENOR synthetic banking customer CSVs.

Usage examples (run from D:\\credit-score\\backend):
  # Validate all 4 CSVs (40,000 rows) without touching MongoDB:
  .\\.venv\\Scripts\\python.exe scripts\\seed_customer_datasets.py --dry-run

  # Validate a single bank CSV:
  .\\.venv\\Scripts\\python.exe scripts\\seed_customer_datasets.py --bank harbor --dry-run

  # Authorized live import (only run when explicitly approved):
  .\\.venv\\Scripts\\python.exe scripts\\seed_customer_datasets.py --bank all --batch-size 500
"""

from __future__ import annotations

import argparse
import asyncio
import csv
from dataclasses import dataclass, field
from datetime import date, datetime, timezone
import json
import logging
import math
from pathlib import Path
import sys
from typing import Any, Literal, Mapping, Optional, Sequence

from pydantic import ValidationError
from pymongo import UpdateOne
from pymongo.errors import BulkWriteError, PyMongoError

logger = logging.getLogger("avenor.scripts.seed_customer_datasets")

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.config import Settings, get_settings  # noqa: E402
from app.core.database import DatabaseManager  # noqa: E402
from app.models.customer import (  # noqa: E402
    CUSTOMERS_COLLECTION,
    CustomerCreditHistory,
    CustomerDocument,
    CustomerFinancials,
    CustomerSegment,
    SyntheticCustomerProfile,
    customer_bank_filter,
    resolve_score_band,
)

DEFAULT_SEED_DIR = BACKEND_DIR / "data" / "seed" / "customers"
DEFAULT_BATCH_SIZE = 500
MAX_BATCH_SIZE = 1000
EXPECTED_RECORDS_PER_BANK = 10_000
REFERENCE_DATE = date(2026, 12, 14)

BANK_DATASET_FILES: dict[str, str] = {
    "meridian": "meridian_customers.csv",
    "pinnacle": "pinnacle_customers.csv",
    "crestline": "crestline_customers.csv",
    "harbor": "harbor_customers.csv",
}

EXPECTED_CSV_COLUMNS: tuple[str, ...] = (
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

EMPLOYMENT_TO_SEGMENT: dict[str, CustomerSegment] = {
    "salaried": "Retail Salaried",
    "self-employed": "Self-Employed Professional",
    "business owner": "MSME / Corporate",
}


class CsvMappingError(ValueError):
    """Raised when a CSV row fails required-field, numeric, or schema validation."""


@dataclass
class BatchFailureRecord:
    """Structured diagnostic for a partially or completely failed bulk_write batch."""

    batch_number: int
    bank_id: str
    attempted_operations: int
    upserts_succeeded: int
    matched_existing: int
    duplicate_key_errors: int
    other_errors: int
    failed_operations: list[dict[str, Any]]
    exception_type: str
    exception_message: str

    def to_dict(self) -> dict[str, Any]:
        return {
            "batch_number": self.batch_number,
            "bank_id": self.bank_id,
            "attempted_operations": self.attempted_operations,
            "upserts_succeeded": self.upserts_succeeded,
            "matched_existing": self.matched_existing,
            "duplicate_key_errors": self.duplicate_key_errors,
            "other_errors": self.other_errors,
            "failed_operations": self.failed_operations[:50],
            "exception_type": self.exception_type,
            "exception_message": self.exception_message,
        }


@dataclass
class BankImportReport:
    """Structured summary for one bank CSV validation or bulk import."""

    bank_id: str
    filename: str
    records_read: int = 0
    records_eligible: int = 0
    records_attempted: int = 0
    records_skipped_collision: int = 0
    records_upserted: int = 0
    records_already_present: int = 0
    records_failed: int = 0
    duplicate_key_failures: int = 0
    batch_count: int = 0
    skipped_collision_ids: list[str] = field(default_factory=list)
    batch_failures: list[BatchFailureRecord] = field(default_factory=list)
    validation_errors: list[str] = field(default_factory=list)


@dataclass
class ImportRunReport:
    """Aggregate report across all selected banks."""

    dry_run: bool
    batch_size: int
    banks_selected: list[str]
    total_read: int = 0
    total_eligible: int = 0
    total_attempted: int = 0
    total_skipped_collision: int = 0
    total_upserted: int = 0
    total_already_present: int = 0
    total_failed: int = 0
    total_duplicate_key_failures: int = 0
    total_validation_errors: int = 0
    aborted_early: bool = False
    fatal_error: Optional[str] = None
    per_bank: dict[str, BankImportReport] = field(default_factory=dict)
    verification: Optional[dict[str, Any]] = None

    @property
    def success(self) -> bool:
        return (
            self.total_validation_errors == 0
            and self.total_failed == 0
            and not self.aborted_early
        )

    def to_dict(self) -> dict[str, Any]:
        return {
            "success": self.success,
            "dry_run": self.dry_run,
            "batch_size": self.batch_size,
            "banks_selected": self.banks_selected,
            "total_read": self.total_read,
            "total_eligible": self.total_eligible,
            "total_attempted": self.total_attempted,
            "total_skipped_collision": self.total_skipped_collision,
            "total_upserted": self.total_upserted,
            "total_already_present": self.total_already_present,
            "total_failed": self.total_failed,
            "total_duplicate_key_failures": self.total_duplicate_key_failures,
            "total_validation_errors": self.total_validation_errors,
            "aborted_early": self.aborted_early,
            "fatal_error": self.fatal_error,
            "per_bank": {
                k: {
                    "bank_id": v.bank_id,
                    "filename": v.filename,
                    "records_read": v.records_read,
                    "records_eligible": v.records_eligible,
                    "records_attempted": v.records_attempted,
                    "records_skipped_collision": v.records_skipped_collision,
                    "records_upserted": v.records_upserted,
                    "records_already_present": v.records_already_present,
                    "records_failed": v.records_failed,
                    "duplicate_key_failures": v.duplicate_key_failures,
                    "batch_count": v.batch_count,
                    "skipped_collision_ids": v.skipped_collision_ids[:20],
                    "batch_failures": [bf.to_dict() for bf in v.batch_failures],
                    "validation_errors": v.validation_errors[:25],
                }
                for k, v in self.per_bank.items()
            },
            "verification": self.verification,
        }


def _require_non_empty(row: Mapping[str, Any], field_name: str) -> str:
    raw = row.get(field_name)
    if raw is None:
        raise CsvMappingError(f"Missing required field '{field_name}'.")
    cleaned = str(raw).strip()
    if not cleaned:
        raise CsvMappingError(f"Blank required field '{field_name}'.")
    return cleaned


def _parse_finite_float(row: Mapping[str, Any], field_name: str) -> float:
    text = _require_non_empty(row, field_name)
    try:
        val = float(text)
    except ValueError as exc:
        raise CsvMappingError(f"Invalid float in '{field_name}': {text!r}") from exc
    if math.isnan(val) or math.isinf(val):
        raise CsvMappingError(f"Non-finite float in '{field_name}': {text!r}")
    return val


def _parse_int(row: Mapping[str, Any], field_name: str) -> int:
    text = _require_non_empty(row, field_name)
    try:
        num = float(text)
    except ValueError as exc:
        raise CsvMappingError(f"Invalid integer in '{field_name}': {text!r}") from exc
    if math.isnan(num) or math.isinf(num) or not num.is_integer():
        raise CsvMappingError(f"Non-integer value in '{field_name}': {text!r}")
    return int(num)


def _parse_strict_true(row: Mapping[str, Any], field_name: str) -> Literal[True]:
    text = _require_non_empty(row, field_name).lower()
    if text != "true":
        raise CsvMappingError(f"Field '{field_name}' must be 'true' for synthetic seed data, got {text!r}.")
    return True


def _compute_age_from_dob(dob_str: str, ref_date: date = REFERENCE_DATE) -> int:
    try:
        dob = date.fromisoformat(dob_str)
    except ValueError as exc:
        raise CsvMappingError(f"Invalid ISO date_of_birth: {dob_str!r}") from exc
    age = ref_date.year - dob.year - ((ref_date.month, ref_date.day) < (dob.month, dob.day))
    if not (18 <= age <= 100):
        raise CsvMappingError(f"Derived age {age} out of valid range [18, 100] for DOB {dob_str!r}.")
    return age


def map_csv_row_to_customer_document(
    row: Mapping[str, Any],
    *,
    expected_bank_id: str,
    source_dataset: str,
    import_timestamp: Optional[datetime] = None,
) -> CustomerDocument:
    """Map one validated CSV row (all 35 fields) into a CustomerDocument with synthetic_profile."""
    for col in EXPECTED_CSV_COLUMNS:
        _require_non_empty(row, col)

    customer_id = _require_non_empty(row, "customer_id").upper()
    bank_id = _require_non_empty(row, "bank_id").lower()
    if bank_id != expected_bank_id:
        raise CsvMappingError(
            f"bank_id mismatch: expected {expected_bank_id!r}, got {bank_id!r}."
        )

    customer_name = _require_non_empty(row, "customer_name")
    date_of_birth = _require_non_empty(row, "date_of_birth")
    age = _compute_age_from_dob(date_of_birth)
    gender = _require_non_empty(row, "gender")
    state = _require_non_empty(row, "state")
    city = _require_non_empty(row, "city")
    pincode = _require_non_empty(row, "pincode")
    synthetic_email = _require_non_empty(row, "synthetic_email").lower()
    synthetic_phone = _require_non_empty(row, "synthetic_phone")

    employment_type = _require_non_empty(row, "employment_type").lower()
    if employment_type not in EMPLOYMENT_TO_SEGMENT:
        raise CsvMappingError(f"Unsupported employment_type: {employment_type!r}")
    segment = EMPLOYMENT_TO_SEGMENT[employment_type]

    occupation = _require_non_empty(row, "occupation")
    employer_or_business = _require_non_empty(row, "employer_or_business")
    years_of_experience = _parse_finite_float(row, "years_of_experience")

    monthly_income = _parse_finite_float(row, "monthly_income")
    annual_income = _parse_finite_float(row, "annual_income")
    additional_income = _parse_finite_float(row, "additional_income")
    if monthly_income <= 0 or round(monthly_income * 12.0, 2) != round(annual_income, 2):
        raise CsvMappingError(
            f"Income mismatch: monthly_income={monthly_income} vs annual_income={annual_income}."
        )

    cibil_score = _parse_int(row, "cibil_score")
    if not (300 <= cibil_score <= 900):
        raise CsvMappingError(f"cibil_score out of range [300, 900]: {cibil_score}")

    existing_loan_count = _parse_int(row, "existing_loan_count")
    outstanding_debt = _parse_finite_float(row, "outstanding_debt")
    if (existing_loan_count == 0 and outstanding_debt != 0.0) or (
        existing_loan_count > 0 and outstanding_debt <= 0.0
    ):
        raise CsvMappingError(
            f"existing_loan_count={existing_loan_count} inconsistent with outstanding_debt={outstanding_debt}."
        )

    repayment_history = _require_non_empty(row, "repayment_history")
    credit_utilization = _parse_finite_float(row, "credit_utilization")
    if not (0.0 < credit_utilization < 1.0):
        raise CsvMappingError(f"credit_utilization out of range (0, 1): {credit_utilization}")

    bank_balance = _parse_finite_float(row, "bank_balance")
    monthly_expenses = _parse_finite_float(row, "monthly_expenses")
    total_assets = _parse_finite_float(row, "total_assets")
    total_liabilities = _parse_finite_float(row, "total_liabilities")
    if total_assets < bank_balance:
        raise CsvMappingError("total_assets cannot be less than bank_balance.")
    if total_liabilities < outstanding_debt:
        raise CsvMappingError("total_liabilities cannot be less than outstanding_debt.")

    loan_type = _require_non_empty(row, "loan_type")
    requested_loan_amount = _parse_finite_float(row, "requested_loan_amount")
    loan_tenure_months = _parse_int(row, "loan_tenure_months")
    loan_purpose = _require_non_empty(row, "loan_purpose")
    foir = _parse_finite_float(row, "foir")
    debt_to_income_ratio = _parse_finite_float(row, "debt_to_income_ratio")
    internal_risk_segment = _require_non_empty(row, "internal_risk_segment")

    is_demo = _parse_strict_true(row, "is_demo")
    data_source = _require_non_empty(row, "data_source")
    if data_source != "synthetic_demo":
        raise CsvMappingError(f"Unexpected data_source {data_source!r}; expected 'synthetic_demo'.")

    ts = import_timestamp or datetime.now(timezone.utc)
    utilization_percent = round(credit_utilization * 100.0, 2)

    try:
        synthetic_profile = SyntheticCustomerProfile(
            date_of_birth=date_of_birth,
            gender=gender,  # type: ignore[arg-type]
            state=state,
            pincode=pincode,
            employment_type=employment_type,  # type: ignore[arg-type]
            occupation=occupation,
            additional_income_inr=additional_income,
            outstanding_debt_inr=outstanding_debt,
            repayment_history=repayment_history,
            monthly_expenses_inr=monthly_expenses,
            total_liabilities_inr=total_liabilities,
            loan_type=loan_type,
            requested_loan_amount_inr=requested_loan_amount,
            loan_tenure_months=loan_tenure_months,
            loan_purpose=loan_purpose,
            foir=foir,
            debt_to_income_ratio=debt_to_income_ratio,
            internal_risk_segment=internal_risk_segment,  # type: ignore[arg-type]
            is_demo=is_demo,
            data_source=data_source,
        )

        return CustomerDocument(
            customer_id=customer_id,
            bank_id=bank_id,
            full_name=customer_name,
            segment=segment,
            source_type="dataset_demo",
            source_dataset=source_dataset,
            source_record_id=customer_id,
            account_number_masked=None,
            pan_masked=None,
            aadhaar_last4=None,
            age=age,
            city=city,
            phone=synthetic_phone,
            email=synthetic_email,
            employer_or_entity=employer_or_business,
            employment_years=years_of_experience,
            relationship_years=None,
            kyc_status="Pending Update",
            registered_by_employee_id="SYSTEM_SYNTHETIC_SEED",
            registered_at=f"Seed Import ({source_dataset})",
            financials=CustomerFinancials(
                annual_income_inr=annual_income,
                monthly_income_inr=monthly_income,
                existing_monthly_debt_inr=None,
                declared_assets_inr=total_assets,
                liquid_savings_inr=bank_balance,
                bank_avg_balance_inr=None,
            ),
            dataset_attributes=None,
            synthetic_profile=synthetic_profile,
            credit_history=CustomerCreditHistory(
                bureau_provider="TransUnion CIBIL",
                bureau_score=cibil_score,
                score_band=resolve_score_band(cibil_score),
                active_accounts=existing_loan_count,
                closed_accounts=None,
                credit_utilization_percent=utilization_percent,
                recent_inquiries_6m=None,
                delinquencies_24m=None,
                facilities=[],
            ),
            assessment_history=[],
            created_at=ts,
            updated_at=ts,
        )
    except ValidationError as exc:
        raise CsvMappingError(f"CustomerDocument validation failed: {exc}") from exc


def load_and_validate_bank_csv(
    *,
    bank_id: str,
    csv_path: Path,
    expected_count: Optional[int] = EXPECTED_RECORDS_PER_BANK,
) -> tuple[list[CustomerDocument], list[str]]:
    """Read, validate, and map all rows from one bank CSV file without touching MongoDB."""
    errors: list[str] = []
    if not csv_path.is_file():
        return [], [f"Missing CSV dataset file: {csv_path}"]

    docs: list[CustomerDocument] = []
    seen_ids: set[str] = set()
    now = datetime.now(timezone.utc)

    with csv_path.open("r", encoding="utf-8", newline="") as handle:
        reader = csv.DictReader(handle)
        if tuple(reader.fieldnames or ()) != EXPECTED_CSV_COLUMNS:
            return [], [
                f"{csv_path.name}: unexpected CSV columns {reader.fieldnames}; "
                f"expected {list(EXPECTED_CSV_COLUMNS)}"
            ]

        for row_idx, raw_row in enumerate(reader, start=1):
            try:
                doc = map_csv_row_to_customer_document(
                    raw_row,
                    expected_bank_id=bank_id,
                    source_dataset=csv_path.name,
                    import_timestamp=now,
                )
            except CsvMappingError as exc:
                errors.append(f"{csv_path.name} row {row_idx}: {exc}")
                continue

            if doc.customer_id in seen_ids:
                errors.append(
                    f"{csv_path.name} row {row_idx}: duplicate customer_id {doc.customer_id!r}"
                )
                continue

            seen_ids.add(doc.customer_id)
            docs.append(doc)

    if expected_count is not None and len(docs) + len(errors) != expected_count:
        errors.append(
            f"{csv_path.name}: expected {expected_count} rows, read {len(docs) + len(errors)}"
        )

    return docs, errors


def build_bulk_upsert_operations(documents: Sequence[CustomerDocument]) -> list[UpdateOne]:
    """Build non-destructive idempotent UpdateOne($setOnInsert) operations keyed by bank_id + customer_id."""
    operations: list[UpdateOne] = []
    for doc in documents:
        filter_query = customer_bank_filter(bank_id=doc.bank_id, customer_id=doc.customer_id)
        operations.append(
            UpdateOne(
                filter_query,
                {"$setOnInsert": doc.to_mongo_document()},
                upsert=True,
            )
        )
    return operations


def _chunked(items: Sequence[CustomerDocument], size: int) -> Sequence[Sequence[CustomerDocument]]:
    for start in range(0, len(items), size):
        yield items[start : start + size]


async def _find_non_synthetic_collisions(
    collection: Any,
    bank_id: str,
    customer_ids: Sequence[str],
) -> set[str]:
    """Identify any existing non-demo or legacy records sharing a customer_id in bank_id."""
    if collection is None or not customer_ids:
        return set()
    query = {
        **customer_bank_filter(bank_id=bank_id),
        "customer_id": {"$in": list(customer_ids)},
    }
    cursor = collection.find(query, {"customer_id": 1, "source_type": 1, "source_dataset": 1})
    existing_docs = await cursor.to_list(length=len(customer_ids))
    collisions: set[str] = set()
    for existing in existing_docs:
        source_type = existing.get("source_type")
        source_dataset = existing.get("source_dataset")
        if source_type != "dataset_demo" or source_dataset == "archit_loan.csv":
            collisions.add(str(existing["customer_id"]))
    return collisions


async def verify_imported_database_state(
    collection: Any,
    banks: Sequence[str],
) -> dict[str, Any]:
    """Verify imported counts, preservation of employee/legacy records, and zero identity duplicates."""
    per_bank_stats: dict[str, Any] = {}
    total_synthetic = 0
    total_employee = 0
    total_legacy_harbor = 0

    for bank_id in banks:
        synth_count = int(
            await collection.count_documents(
                {
                    **customer_bank_filter(bank_id=bank_id),
                    "source_type": "dataset_demo",
                    "synthetic_profile.data_source": "synthetic_demo",
                }
            )
        )
        emp_count = int(
            await collection.count_documents(
                {
                    **customer_bank_filter(bank_id=bank_id),
                    "source_type": "employee_registered",
                }
            )
        )
        legacy_count = int(
            await collection.count_documents(
                {
                    **customer_bank_filter(bank_id=bank_id),
                    "source_type": "dataset_demo",
                    "source_dataset": "archit_loan.csv",
                }
            )
        )
        total_synthetic += synth_count
        total_employee += emp_count
        if bank_id == "harbor":
            total_legacy_harbor += legacy_count

        per_bank_stats[bank_id] = {
            "synthetic_demo_records": synth_count,
            "employee_registered_records": emp_count,
            "legacy_archit_loan_records": legacy_count,
        }

    # Verify logical identity uniqueness across the collection
    cursor = collection.find({}, {"bank_id": 1, "customer_id": 1})
    all_keys = [(doc["bank_id"], doc["customer_id"]) for doc in await cursor.to_list(length=100_000)]
    duplicate_identities = len(all_keys) - len(set(all_keys))

    return {
        "total_synthetic_demo_records": total_synthetic,
        "total_employee_registered_records": total_employee,
        "harbor_legacy_archit_loan_records": total_legacy_harbor,
        "duplicate_logical_identities": duplicate_identities,
        "per_bank": per_bank_stats,
    }


def _prepare_and_validate_banks(
    *,
    banks: Sequence[str],
    seed_dir: Path,
    batch_size: int,
    dry_run: bool,
    expected_records_per_bank: Optional[int],
) -> tuple[ImportRunReport, dict[str, list[CustomerDocument]]]:
    """Validate selected bank CSV files and build structured initial report."""
    if batch_size < 1 or batch_size > MAX_BATCH_SIZE:
        raise ValueError(f"batch_size must be between 1 and {MAX_BATCH_SIZE}.")

    selected_banks = list(banks)
    for bank_id in selected_banks:
        if bank_id not in BANK_DATASET_FILES:
            raise ValueError(f"Unsupported bank_id {bank_id!r}.")

    report = ImportRunReport(
        dry_run=dry_run,
        batch_size=batch_size,
        banks_selected=selected_banks,
    )
    loaded_by_bank: dict[str, list[CustomerDocument]] = {}
    global_seen_ids: set[str] = set()

    for bank_id in selected_banks:
        filename = BANK_DATASET_FILES[bank_id]
        csv_path = seed_dir / filename
        docs, errors = load_and_validate_bank_csv(
            bank_id=bank_id,
            csv_path=csv_path,
            expected_count=expected_records_per_bank,
        )

        filtered_docs: list[CustomerDocument] = []
        for doc in docs:
            if doc.customer_id in global_seen_ids:
                errors.append(
                    f"{filename}: duplicate customer_id across selected files: {doc.customer_id!r}"
                )
            else:
                global_seen_ids.add(doc.customer_id)
                filtered_docs.append(doc)

        bank_report = BankImportReport(
            bank_id=bank_id,
            filename=filename,
            records_read=len(docs) + len(errors),
            validation_errors=errors,
        )
        if expected_records_per_bank is not None and csv_path.is_file():
            with csv_path.open("r", encoding="utf-8", newline="") as h:
                bank_report.records_read = max(0, sum(1 for _ in h) - 1)

        report.per_bank[bank_id] = bank_report
        report.total_read += bank_report.records_read
        report.total_validation_errors += len(errors)
        loaded_by_bank[bank_id] = filtered_docs

    return report, loaded_by_bank


def run_dry_run_preview(
    *,
    banks: Sequence[str],
    seed_dir: Path = DEFAULT_SEED_DIR,
    batch_size: int = DEFAULT_BATCH_SIZE,
    expected_records_per_bank: Optional[int] = EXPECTED_RECORDS_PER_BANK,
) -> ImportRunReport:
    """Validate CSV datasets and compute dry-run preview without creating an event loop or DB client."""
    report, loaded_by_bank = _prepare_and_validate_banks(
        banks=banks,
        seed_dir=seed_dir,
        batch_size=batch_size,
        dry_run=True,
        expected_records_per_bank=expected_records_per_bank,
    )
    if report.total_validation_errors > 0:
        return report

    for bank_id in report.banks_selected:
        bank_docs = loaded_by_bank[bank_id]
        bank_report = report.per_bank[bank_id]
        bank_report.records_eligible = len(bank_docs)
        bank_report.batch_count = len(list(_chunked(bank_docs, batch_size)))
        report.total_eligible += bank_report.records_eligible
    return report


def _parse_bulk_write_failure(
    *,
    exc: BulkWriteError,
    batch_number: int,
    bank_id: str,
    batch: Sequence[CustomerDocument],
) -> BatchFailureRecord:
    """Extract partial upsert counts and failing bank/customer identities from BulkWriteError."""
    details = exc.details if isinstance(exc.details, dict) else {}
    upserted_count = int(details.get("nUpserted", len(details.get("upserted", []) or [])))
    matched_count = int(details.get("nMatched", 0))
    write_errors = details.get("writeErrors", []) or []
    write_concern_errors = details.get("writeConcernErrors", []) or []

    failed_operations: list[dict[str, Any]] = []
    duplicate_key_errors = 0
    other_errors = 0

    for err in write_errors:
        if not isinstance(err, dict):
            continue
        idx = err.get("index")
        code = err.get("code")
        errmsg = str(err.get("errmsg") or err.get("message") or "Bulk write operation failed.")
        is_duplicate = code == 11000 or "E11000" in errmsg
        customer_id = (
            batch[idx].customer_id
            if isinstance(idx, int) and 0 <= idx < len(batch)
            else None
        )
        if is_duplicate:
            duplicate_key_errors += 1
        else:
            other_errors += 1
        failed_operations.append(
            {
                "operation_index": idx,
                "bank_id": bank_id,
                "customer_id": customer_id,
                "error_code": code,
                "is_duplicate_key": is_duplicate,
                "message": errmsg[:240],
            }
        )

    for wc_err in write_concern_errors:
        other_errors += 1
        msg = str(wc_err.get("errmsg") if isinstance(wc_err, dict) else wc_err)[:240]
        failed_operations.append(
            {
                "operation_index": None,
                "bank_id": bank_id,
                "customer_id": None,
                "error_code": wc_err.get("code") if isinstance(wc_err, dict) else None,
                "is_duplicate_key": False,
                "message": msg,
            }
        )

    if not failed_operations:
        remaining = max(1, len(batch) - upserted_count - matched_count)
        other_errors = remaining
        failed_operations.append(
            {
                "operation_index": None,
                "bank_id": bank_id,
                "customer_id": None,
                "error_code": None,
                "is_duplicate_key": False,
                "message": str(exc)[:240],
            }
        )

    return BatchFailureRecord(
        batch_number=batch_number,
        bank_id=bank_id,
        attempted_operations=len(batch),
        upserts_succeeded=upserted_count,
        matched_existing=matched_count,
        duplicate_key_errors=duplicate_key_errors,
        other_errors=other_errors,
        failed_operations=failed_operations,
        exception_type=type(exc).__name__,
        exception_message=f"BulkWriteError in bank '{bank_id}' batch {batch_number}: "
        f"{upserted_count} upserted, {matched_count} existing, "
        f"{duplicate_key_errors} duplicate-key errors, {other_errors} other write errors.",
    )


async def run_customer_import(
    *,
    banks: Sequence[str],
    seed_dir: Path = DEFAULT_SEED_DIR,
    batch_size: int = DEFAULT_BATCH_SIZE,
    dry_run: bool = True,
    collection: Any = None,
    expected_records_per_bank: Optional[int] = EXPECTED_RECORDS_PER_BANK,
    settings: Optional[Settings] = None,
) -> ImportRunReport:
    """Validate all selected bank CSVs and either preview (--dry-run) or execute idempotent bulk_write."""
    report, loaded_by_bank = _prepare_and_validate_banks(
        banks=banks,
        seed_dir=seed_dir,
        batch_size=batch_size,
        dry_run=dry_run,
        expected_records_per_bank=expected_records_per_bank,
    )
    selected_banks = report.banks_selected

    if report.total_validation_errors > 0:
        return report

    # Phase 2: Collision filtering + dry-run preview OR authorized batched bulk_write.
    managed_db: Optional[DatabaseManager] = None
    active_collection = collection

    try:
        if not dry_run and active_collection is None:
            resolved_settings = settings or get_settings()
            managed_db = DatabaseManager()
            connected = await managed_db.connect(settings=resolved_settings)
            if not connected:
                raise RuntimeError("MONGODB_URI is not configured; cannot perform live import.")
            active_collection = managed_db.get_database()[CUSTOMERS_COLLECTION]

        for bank_id in selected_banks:
            bank_docs = loaded_by_bank[bank_id]
            bank_report = report.per_bank[bank_id]

            try:
                eligible_docs: list[CustomerDocument] = []
                for chunk in _chunked(bank_docs, batch_size):
                    chunk_ids = [d.customer_id for d in chunk]
                    collisions = await _find_non_synthetic_collisions(
                        active_collection, bank_id, chunk_ids
                    )
                    for doc in chunk:
                        if doc.customer_id in collisions:
                            bank_report.records_skipped_collision += 1
                            bank_report.skipped_collision_ids.append(doc.customer_id)
                        else:
                            eligible_docs.append(doc)

                bank_report.records_eligible = len(eligible_docs)
                batches = list(_chunked(eligible_docs, batch_size))
                bank_report.batch_count = len(batches)

                if not dry_run:
                    assert active_collection is not None
                    for batch_number, batch in enumerate(batches, start=1):
                        ops = build_bulk_upsert_operations(batch)
                        if not ops:
                            continue
                        bank_report.records_attempted += len(ops)
                        try:
                            result = await active_collection.bulk_write(ops, ordered=False)
                            upserted_count = int(
                                getattr(
                                    result,
                                    "upserted_count",
                                    len(getattr(result, "upserted_ids", {})),
                                )
                            )
                            matched_count = int(getattr(result, "matched_count", 0))
                            bank_report.records_upserted += upserted_count
                            bank_report.records_already_present += matched_count
                        except BulkWriteError as exc:
                            failure = _parse_bulk_write_failure(
                                exc=exc,
                                batch_number=batch_number,
                                bank_id=bank_id,
                                batch=batch,
                            )
                            bank_report.records_upserted += failure.upserts_succeeded
                            bank_report.records_already_present += failure.matched_existing
                            failed_count = (
                                failure.duplicate_key_errors + failure.other_errors
                            )
                            bank_report.records_failed += failed_count
                            bank_report.duplicate_key_failures += failure.duplicate_key_errors
                            bank_report.batch_failures.append(failure)
                            logger.warning(
                                "Batch %d for bank '%s' encountered BulkWriteError "
                                "(attempted=%d, upserted=%d, matched=%d, dup_errors=%d, other_errors=%d).",
                                batch_number,
                                bank_id,
                                len(ops),
                                failure.upserts_succeeded,
                                failure.matched_existing,
                                failure.duplicate_key_errors,
                                failure.other_errors,
                            )
                            # Recovery policy: duplicate-key conflicts leave partial inserts safe
                            # and allow remaining batches to finish while flagging failure totals;
                            # non-duplicate write errors halt immediately so DB faults are never ignored.
                            if failure.other_errors > 0:
                                report.aborted_early = True
                                report.fatal_error = failure.exception_message
                                break
            except PyMongoError as exc:
                batch_no = len(bank_report.batch_failures) + 1
                err_msg = (
                    f"Database error during import for bank '{bank_id}': "
                    f"{type(exc).__name__}: {exc}"
                )
                logger.error(err_msg)
                bank_report.batch_failures.append(
                    BatchFailureRecord(
                        batch_number=batch_no,
                        bank_id=bank_id,
                        attempted_operations=bank_report.records_attempted,
                        upserts_succeeded=bank_report.records_upserted,
                        matched_existing=bank_report.records_already_present,
                        duplicate_key_errors=0,
                        other_errors=1,
                        failed_operations=[],
                        exception_type=type(exc).__name__,
                        exception_message=err_msg[:240],
                    )
                )
                bank_report.records_failed += 1
                report.aborted_early = True
                report.fatal_error = err_msg[:240]

            report.total_eligible += bank_report.records_eligible
            report.total_attempted += bank_report.records_attempted
            report.total_skipped_collision += bank_report.records_skipped_collision
            report.total_upserted += bank_report.records_upserted
            report.total_already_present += bank_report.records_already_present
            report.total_failed += bank_report.records_failed
            report.total_duplicate_key_failures += bank_report.duplicate_key_failures

            if report.aborted_early:
                break

        if not dry_run and active_collection is not None and not report.aborted_early:
            report.verification = await verify_imported_database_state(
                active_collection, selected_banks
            )
    finally:
        if managed_db is not None:
            await managed_db.close()

    return report


def parse_args(argv: Optional[Sequence[str]] = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Idempotent batched MongoDB importer for AVENOR synthetic customer CSVs."
    )
    parser.add_argument(
        "--bank",
        choices=("all", "meridian", "pinnacle", "crestline", "harbor"),
        default="all",
        help="Target bank dataset to import or validate (default: all).",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate CSV schemas and preview counts with zero database writes.",
    )
    parser.add_argument(
        "--batch-size",
        type=int,
        default=DEFAULT_BATCH_SIZE,
        help=f"Upsert batch size for bulk_write (default: {DEFAULT_BATCH_SIZE}, max: {MAX_BATCH_SIZE}).",
    )
    parser.add_argument(
        "--seed-dir",
        type=Path,
        default=DEFAULT_SEED_DIR,
        help="Directory containing the four synthetic bank customer CSV files.",
    )
    return parser.parse_args(argv)


def main(argv: Optional[Sequence[str]] = None) -> int:
    args = parse_args(argv)
    if args.batch_size < 1 or args.batch_size > MAX_BATCH_SIZE:
        print(
            f"ERROR: --batch-size must be between 1 and {MAX_BATCH_SIZE} (got {args.batch_size}).",
            file=sys.stderr,
        )
        return 2

    banks = (
        list(BANK_DATASET_FILES.keys())
        if args.bank == "all"
        else [args.bank]
    )

    if args.dry_run:
        report = run_dry_run_preview(
            banks=banks,
            seed_dir=args.seed_dir,
            batch_size=args.batch_size,
        )
    else:
        report = asyncio.run(
            run_customer_import(
                banks=banks,
                seed_dir=args.seed_dir,
                batch_size=args.batch_size,
                dry_run=False,
            )
        )
    print(json.dumps(report.to_dict(), indent=2))
    return 0 if report.success else 1


if __name__ == "__main__":
    raise SystemExit(main())
