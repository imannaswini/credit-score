"""Offline mocked unit tests for AVENOR Task 3 synthetic customer bulk importer."""

from __future__ import annotations

import asyncio
import csv
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Optional
from unittest.mock import MagicMock

import pytest
from pymongo import UpdateOne
from pymongo.errors import BulkWriteError, PyMongoError

from app.models.customer import (
    CustomerCreditHistory,
    CustomerDocument,
    CustomerFinancials,
    DatasetFinancialAttributes,
)
from scripts.seed_customer_datasets import (
    EXPECTED_CSV_COLUMNS,
    build_bulk_upsert_operations,
    map_csv_row_to_customer_document,
    parse_args,
    run_customer_import,
)


def _sample_csv_row(
    *,
    customer_id: str = "MCB-CUST-00001",
    bank_id: str = "meridian",
    employment_type: str = "salaried",
    **overrides: Any,
) -> dict[str, str]:
    row = {
        "customer_id": customer_id,
        "bank_id": bank_id,
        "customer_name": "Madhuri Sethi",
        "date_of_birth": "1989-12-19",
        "gender": "Female",
        "state": "West Bengal",
        "city": "Kolkata",
        "pincode": "700043",
        "synthetic_email": f"madhuri.sethi.{customer_id.lower()}@demo-avenor.example",
        "synthetic_phone": "+91-9000000001",
        "employment_type": employment_type,
        "occupation": "Senior Financial Analyst",
        "employer_or_business": "Kaveri Cloud Services Pvt Ltd",
        "years_of_experience": "2.5",
        "monthly_income": "105100",
        "annual_income": "1261200",
        "additional_income": "0",
        "cibil_score": "753",
        "existing_loan_count": "1",
        "outstanding_debt": "300000",
        "repayment_history": "Excellent (0 DPD)",
        "credit_utilization": "0.3358",
        "bank_balance": "290900",
        "monthly_expenses": "49600",
        "total_assets": "1797700",
        "total_liabilities": "409600",
        "loan_type": "Home Loan",
        "requested_loan_amount": "3168200",
        "loan_tenure_months": "240",
        "loan_purpose": "Residential Renovation & Extension",
        "foir": "0.3324",
        "debt_to_income_ratio": "0.2379",
        "internal_risk_segment": "Low Risk",
        "is_demo": "true",
        "data_source": "synthetic_demo",
    }
    row.update({k: str(v) for k, v in overrides.items()})
    return row


def _write_csv(path: Path, rows: list[dict[str, str]]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=EXPECTED_CSV_COLUMNS)
        writer.writeheader()
        writer.writerows(rows)


class _InMemoryCursor:
    def __init__(self, docs: list[dict[str, Any]], projection: Optional[dict[str, int]] = None) -> None:
        self._docs = docs
        self._projection = projection

    async def to_list(self, length: Optional[int] = None) -> list[dict[str, Any]]:
        selected = self._docs[:length] if length is not None else self._docs
        if not self._projection:
            return [dict(d) for d in selected]
        allowed_keys = {k for k, v in self._projection.items() if v}
        return [{k: d[k] for k in allowed_keys if k in d} for d in selected]


class InMemoryBulkCustomersCollection:
    """In-memory MongoDB collection supporting batched UpdateOne($setOnInsert) upserts."""

    def __init__(self) -> None:
        self.docs: list[dict[str, Any]] = []
        self.bulk_write_calls: int = 0

    def _matches(self, doc: dict[str, Any], query: dict[str, Any]) -> bool:
        for key, expected in query.items():
            if isinstance(expected, dict) and "$in" in expected:
                if doc.get(key) not in expected["$in"]:
                    return False
            elif "." in key:
                cur: Any = doc
                for part in key.split("."):
                    if not isinstance(cur, dict) or part not in cur:
                        cur = None
                        break
                    cur = cur[part]
                if cur != expected:
                    return False
            elif doc.get(key) != expected:
                return False
        return True

    def find(self, query: dict[str, Any], projection: Optional[dict[str, int]] = None) -> _InMemoryCursor:
        matched = [d for d in self.docs if self._matches(d, query)]
        return _InMemoryCursor(matched, projection=projection)

    async def count_documents(self, query: dict[str, Any]) -> int:
        return sum(1 for d in self.docs if self._matches(d, query))

    async def bulk_write(self, operations: list[UpdateOne], ordered: bool = False) -> Any:
        self.bulk_write_calls += 1
        upserted_count = 0
        matched_count = 0
        for op in operations:
            filter_q = op._filter
            update_doc = op._doc
            existing = next((d for d in self.docs if self._matches(d, filter_q)), None)
            if existing is not None:
                matched_count += 1
                # $setOnInsert is a no-op when document exists
                continue
            if op._upsert and "$setOnInsert" in update_doc:
                inserted = dict(update_doc["$setOnInsert"])
                inserted["_id"] = f"mock-oid-{len(self.docs) + 1}"
                self.docs.append(inserted)
                upserted_count += 1
        return MagicMock(
            upserted_count=upserted_count,
            matched_count=matched_count,
            modified_count=0,
        )


def test_csv_parsing_and_full_35_field_mapping() -> None:
    """All 35 CSV columns map cleanly into CustomerDocument + synthetic_profile without data loss."""
    row = _sample_csv_row(employment_type="business owner", bank_id="harbor", customer_id="HTC-CUST-00001")
    doc = map_csv_row_to_customer_document(
        row,
        expected_bank_id="harbor",
        source_dataset="harbor_customers.csv",
    )
    assert doc.customer_id == "HTC-CUST-00001"
    assert doc.bank_id == "harbor"
    assert doc.segment == "MSME / Corporate"
    assert doc.source_type == "dataset_demo"
    assert doc.source_dataset == "harbor_customers.csv"
    assert doc.source_record_id == "HTC-CUST-00001"
    assert doc.kyc_status == "Pending Update"
    assert doc.age == 36
    assert doc.financials.monthly_income_inr == 105100.0
    assert doc.financials.annual_income_inr == 1261200.0
    assert doc.financials.existing_monthly_debt_inr is None
    assert doc.financials.liquid_savings_inr == 290900.0
    assert doc.financials.bank_avg_balance_inr is None
    assert doc.credit_history.bureau_score == 753
    assert doc.credit_history.score_band == "Prime (750+)"
    assert doc.credit_history.credit_utilization_percent == 33.58
    assert doc.synthetic_profile is not None
    assert doc.synthetic_profile.outstanding_debt_inr == 300000.0
    assert doc.synthetic_profile.foir == 0.3324
    assert doc.synthetic_profile.employment_type == "business owner"
    assert doc.synthetic_profile.state == "West Bengal"
    assert doc.synthetic_profile.pincode == "700043"
    assert doc.synthetic_profile.is_demo is True
    assert doc.synthetic_profile.data_source == "synthetic_demo"


def test_invalid_rows_rejected_before_any_database_write(tmp_path: Path) -> None:
    """Invalid CIBIL, wrong bank_id, mismatched income, or non-demo flags abort without writes."""
    _write_csv(
        tmp_path / "meridian_customers.csv",
        [
            _sample_csv_row(customer_id="MCB-CUST-00001", cibil_score="950"),  # invalid CIBIL
            _sample_csv_row(customer_id="MCB-CUST-00002", bank_id="harbor"),  # wrong bank
            _sample_csv_row(customer_id="MCB-CUST-00003", is_demo="false"),  # non-demo forbidden
        ],
    )
    collection = InMemoryBulkCustomersCollection()

    report = asyncio.run(
        run_customer_import(
            banks=["meridian"],
            seed_dir=tmp_path,
            batch_size=500,
            dry_run=False,
            collection=collection,
            expected_records_per_bank=3,
        )
    )
    assert report.success is False
    assert report.total_validation_errors == 3
    assert collection.bulk_write_calls == 0
    assert len(collection.docs) == 0


def test_dry_run_performs_zero_writes_and_reports_preview(tmp_path: Path) -> None:
    """--dry-run validates, checks collisions read-only, counts batches, and executes zero writes."""
    _write_csv(
        tmp_path / "crestline_customers.csv",
        [
            _sample_csv_row(customer_id="CCB-CUST-00001", bank_id="crestline"),
            _sample_csv_row(customer_id="CCB-CUST-00002", bank_id="crestline"),
            _sample_csv_row(customer_id="CCB-CUST-00003", bank_id="crestline"),
        ],
    )
    collection = InMemoryBulkCustomersCollection()
    # Pre-seed a manual employee-registered customer sharing CCB-CUST-00002
    collection.docs.append(
        {
            "_id": "emp-reg-1",
            "bank_id": "crestline",
            "customer_id": "CCB-CUST-00002",
            "source_type": "employee_registered",
            "full_name": "Manually Registered Officer Client",
        }
    )

    report = asyncio.run(
        run_customer_import(
            banks=["crestline"],
            seed_dir=tmp_path,
            batch_size=2,
            dry_run=True,
            collection=collection,
            expected_records_per_bank=3,
        )
    )
    assert report.success is True
    assert report.dry_run is True
    assert collection.bulk_write_calls == 0
    assert len(collection.docs) == 1
    assert report.total_read == 3
    assert report.total_skipped_collision == 1
    assert report.total_eligible == 2
    assert report.per_bank["crestline"].skipped_collision_ids == ["CCB-CUST-00002"]
    assert report.per_bank["crestline"].batch_count == 1


def test_batch_operation_construction_and_cli_limits() -> None:
    """UpdateOne operations use bank_id+customer_id filter and non-destructive $setOnInsert."""
    docs = [
        map_csv_row_to_customer_document(
            _sample_csv_row(customer_id=f"MCB-CUST-{i:05d}", bank_id="meridian"),
            expected_bank_id="meridian",
            source_dataset="meridian_customers.csv",
        )
        for i in range(1, 4)
    ]
    ops = build_bulk_upsert_operations(docs)
    assert len(ops) == 3
    for i, op in enumerate(ops, start=1):
        assert isinstance(op, UpdateOne)
        assert op._filter == {"bank_id": "meridian", "customer_id": f"MCB-CUST-{i:05d}"}
        assert "$setOnInsert" in op._doc
        assert op._upsert is True

    args = parse_args(["--bank", "pinnacle", "--batch-size", "750", "--dry-run"])
    assert args.bank == "pinnacle"
    assert args.batch_size == 750
    assert args.dry_run is True

    with pytest.raises(ValueError, match="batch_size"):
        asyncio.run(run_customer_import(banks=["meridian"], batch_size=1001, dry_run=True))


def test_idempotent_upsert_protects_employee_and_harbor_legacy_records(tmp_path: Path) -> None:
    """Import preserves employee-registered & Harbor archit_loan.csv records and is idempotent on re-run."""
    _write_csv(
        tmp_path / "harbor_customers.csv",
        [
            _sample_csv_row(customer_id="HTC-CUST-00001", bank_id="harbor"),
            _sample_csv_row(customer_id="HTC-CUST-00002", bank_id="harbor"),
            _sample_csv_row(customer_id="HTC-CUST-00003", bank_id="harbor"),
        ],
    )
    _write_csv(
        tmp_path / "meridian_customers.csv",
        [_sample_csv_row(customer_id="MCB-CUST-00001", bank_id="meridian")],
    )

    collection = InMemoryBulkCustomersCollection()
    now = datetime.now(timezone.utc)

    # 1. Existing employee-registered Harbor customer colliding on HTC-CUST-00002
    collection.docs.append(
        {
            "_id": "emp-coll-1",
            "bank_id": "harbor",
            "customer_id": "HTC-CUST-00002",
            "source_type": "employee_registered",
            "full_name": "Preserved Real Borrower",
            "kyc_status": "Verified",
        }
    )

    # 2. Existing 15 Harbor legacy archit_loan.csv demo records
    for idx in range(1, 16):
        legacy_doc = CustomerDocument(
            customer_id=f"DEMO-LA-{idx:04d}",
            bank_id="harbor",
            full_name=f"Dataset Demo Applicant #{idx}",
            segment="Retail Salaried",
            source_type="dataset_demo",
            source_dataset="archit_loan.csv",
            source_record_id=str(idx),
            kyc_status="Pending Update",
            registered_by_employee_id="SYSTEM_DATASET_IMPORT",
            registered_at="Dataset Import (archit_loan.csv)",
            financials=CustomerFinancials(
                annual_income_inr=5000000.0,
                monthly_income_inr=416666.67,
                declared_assets_inr=6000000.0,
                liquid_savings_inr=500000.0,
            ),
            dataset_attributes=DatasetFinancialAttributes(education="Graduate", self_employed="No"),
            credit_history=CustomerCreditHistory(bureau_score=760, score_band="Prime (750+)"),
            created_at=now,
            updated_at=now,
        ).to_mongo_document()
        collection.docs.append({**legacy_doc, "_id": f"legacy-{idx}"})

    # Select ONLY harbor (single-bank import selection leaves meridian untouched)
    first_run = asyncio.run(
        run_customer_import(
            banks=["harbor"],
            seed_dir=tmp_path,
            batch_size=2,
            dry_run=False,
            collection=collection,
            expected_records_per_bank=3,
        )
    )
    assert first_run.success is True
    assert first_run.banks_selected == ["harbor"]
    assert first_run.total_skipped_collision == 1
    assert first_run.total_upserted == 2
    assert first_run.verification is not None
    assert first_run.verification["total_synthetic_demo_records"] == 2
    assert first_run.verification["total_employee_registered_records"] == 1
    assert first_run.verification["harbor_legacy_archit_loan_records"] == 15
    assert first_run.verification["duplicate_logical_identities"] == 0

    # Confirm employee-registered collision record was NOT overwritten
    preserved_emp = next(d for d in collection.docs if d["customer_id"] == "HTC-CUST-00002")
    assert preserved_emp["full_name"] == "Preserved Real Borrower"
    assert preserved_emp["source_type"] == "employee_registered"

    # Confirm meridian_customers.csv was NOT imported because only harbor was selected
    assert sum(1 for d in collection.docs if d["bank_id"] == "meridian") == 0

    # Second run is 100% idempotent (0 new inserts)
    second_run = asyncio.run(
        run_customer_import(
            banks=["harbor"],
            seed_dir=tmp_path,
            batch_size=2,
            dry_run=False,
            collection=collection,
            expected_records_per_bank=3,
        )
    )
    assert second_run.success is True
    assert second_run.total_upserted == 0
    assert second_run.total_already_present == 2
    assert second_run.verification is not None
    assert second_run.verification["total_synthetic_demo_records"] == 2
    assert second_run.verification["duplicate_logical_identities"] == 0


def test_partial_bulk_write_duplicate_key_error_reports_counts_and_identities(
    tmp_path: Path,
) -> None:
    """Partial BulkWriteError(11000) preserves upserts, captures failing IDs, and flags report."""
    _write_csv(
        tmp_path / "meridian_customers.csv",
        [
            _sample_csv_row(customer_id="MCB-CUST-00001", bank_id="meridian"),
            _sample_csv_row(customer_id="MCB-CUST-00002", bank_id="meridian"),
            _sample_csv_row(customer_id="MCB-CUST-00003", bank_id="meridian"),
            _sample_csv_row(customer_id="MCB-CUST-00004", bank_id="meridian"),
        ],
    )

    class _PartialDuplicateCollection(InMemoryBulkCustomersCollection):
        async def bulk_write(self, operations: list[UpdateOne], ordered: bool = False) -> Any:
            self.bulk_write_calls += 1
            if self.bulk_write_calls == 1:
                # Batch 1: operation 0 succeeds, operation 1 hits duplicate key (11000)
                await super().bulk_write([operations[0]], ordered=False)
                raise BulkWriteError(
                    {
                        "nUpserted": 1,
                        "nMatched": 0,
                        "writeErrors": [
                            {
                                "index": 1,
                                "code": 11000,
                                "errmsg": "E11000 duplicate key error uq_bank_dataset_record",
                            }
                        ],
                        "writeConcernErrors": [],
                    }
                )
            return await super().bulk_write(operations, ordered=False)

    collection = _PartialDuplicateCollection()
    report = asyncio.run(
        run_customer_import(
            banks=["meridian"],
            seed_dir=tmp_path,
            batch_size=2,
            dry_run=False,
            collection=collection,
            expected_records_per_bank=4,
        )
    )

    assert report.success is False
    assert report.aborted_early is False
    assert report.total_attempted == 4
    assert report.total_upserted == 3  # 1 from partial batch 1 + 2 from batch 2
    assert report.total_failed == 1
    assert report.total_duplicate_key_failures == 1

    bank_rep = report.per_bank["meridian"]
    assert len(bank_rep.batch_failures) == 1
    bf = bank_rep.batch_failures[0]
    assert bf.batch_number == 1
    assert bf.bank_id == "meridian"
    assert bf.attempted_operations == 2
    assert bf.upserts_succeeded == 1
    assert bf.duplicate_key_errors == 1
    assert bf.other_errors == 0
    assert bf.failed_operations[0]["customer_id"] == "MCB-CUST-00002"
    assert bf.failed_operations[0]["bank_id"] == "meridian"
    assert bf.failed_operations[0]["is_duplicate_key"] is True


def test_non_duplicate_bulk_write_and_pymongo_errors_halt_safely_and_surface(
    tmp_path: Path,
) -> None:
    """Non-duplicate write errors and PyMongoError abort safely without masking exceptions."""
    _write_csv(
        tmp_path / "pinnacle_customers.csv",
        [
            _sample_csv_row(customer_id="PNB-CUST-00001", bank_id="pinnacle"),
            _sample_csv_row(customer_id="PNB-CUST-00002", bank_id="pinnacle"),
            _sample_csv_row(customer_id="PNB-CUST-00003", bank_id="pinnacle"),
        ],
    )

    class _NonDupErrorCollection(InMemoryBulkCustomersCollection):
        async def bulk_write(self, operations: list[UpdateOne], ordered: bool = False) -> Any:
            self.bulk_write_calls += 1
            raise BulkWriteError(
                {
                    "nUpserted": 1,
                    "nMatched": 0,
                    "writeErrors": [
                        {
                            "index": 1,
                            "code": 121,
                            "errmsg": "Document failed validation",
                        }
                    ],
                    "writeConcernErrors": [],
                }
            )

    col1 = _NonDupErrorCollection()
    rep1 = asyncio.run(
        run_customer_import(
            banks=["pinnacle"],
            seed_dir=tmp_path,
            batch_size=2,
            dry_run=False,
            collection=col1,
            expected_records_per_bank=3,
        )
    )
    assert rep1.success is False
    assert rep1.aborted_early is True
    assert rep1.fatal_error is not None
    assert col1.bulk_write_calls == 1  # Halted after batch 1 non-duplicate failure
    assert rep1.total_upserted == 1  # Partial upsert count still preserved
    assert rep1.total_failed == 1
    assert rep1.per_bank["pinnacle"].batch_failures[0].failed_operations[0]["customer_id"] == "PNB-CUST-00002"

    class _ConnectionDropCollection(InMemoryBulkCustomersCollection):
        async def bulk_write(self, operations: list[UpdateOne], ordered: bool = False) -> Any:
            raise PyMongoError("Simulated Atlas network drop")

    col2 = _ConnectionDropCollection()
    rep2 = asyncio.run(
        run_customer_import(
            banks=["pinnacle"],
            seed_dir=tmp_path,
            batch_size=2,
            dry_run=False,
            collection=col2,
            expected_records_per_bank=3,
        )
    )
    assert rep2.success is False
    assert rep2.aborted_early is True
    assert rep2.fatal_error is not None
    assert "PyMongoError" in rep2.fatal_error
    assert rep2.per_bank["pinnacle"].batch_failures[0].exception_type == "PyMongoError"
