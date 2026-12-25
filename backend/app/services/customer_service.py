"""Customer management business logic without automatic legacy dataset seeding."""

from __future__ import annotations

import logging
import math
from typing import Optional
import uuid

from app.core.config import Settings, get_settings
from app.models.customer import (
    CustomerCreditHistory,
    CustomerDocument,
    CustomerFinancials,
    CustomerSegment,
    CustomerSourceType,
    mask_account_number,
    mask_pan,
    resolve_score_band,
    utc_now,
)
from app.models.employee import EmployeeDocument
from app.repositories.customer_repository import CustomerRepository
from app.schemas.customer import (
    CustomerCreateRequest,
    CustomerCreateResponse,
    CustomerListResponse,
    CustomerPublic,
)

logger = logging.getLogger("avenor.services.customer")


class CustomerNotFoundError(LookupError):
    """Raised when a customer_id does not exist within the authenticated employee's bank."""


class CustomerService:
    """Coordinates bank-scoped customer persistence and retrieval."""

    def __init__(
        self,
        repository: CustomerRepository,
        settings: Optional[Settings] = None,
    ) -> None:
        self._repository = repository
        self._settings = settings or get_settings()

    async def list_customers(
        self,
        employee: EmployeeDocument,
        *,
        page: int = 1,
        page_size: int = 50,
        search: Optional[str] = None,
        risk_segment: Optional[str] = None,
        segment: Optional[CustomerSegment] = None,
        source_type: Optional[CustomerSourceType] = None,
    ) -> CustomerListResponse:
        """Retrieve paginated, filtered, bank-scoped customer records without legacy auto-seeding."""
        records, total = await self._repository.list_paginated_by_bank(
            bank_id=employee.bank_id,
            page=page,
            page_size=page_size,
            search=search,
            risk_segment=risk_segment,
            segment=segment,
            source_type=source_type,
        )
        total_pages = math.ceil(total / page_size) if total > 0 else 0
        public_list = [CustomerPublic.model_validate(doc.model_dump()) for doc in records]
        return CustomerListResponse(
            bank_id=employee.bank_id,
            total=total,
            page=page,
            page_size=page_size,
            total_pages=total_pages,
            demo_records_imported=0,
            customers=public_list,
        )

    async def create_customer(
        self,
        employee: EmployeeDocument,
        payload: CustomerCreateRequest,
    ) -> CustomerCreateResponse:
        """Persist a new employee-registered customer strictly scoped to employee.bank_id."""
        now = utc_now()
        customer_id = f"CUST-{uuid.uuid4().hex[:6].upper()}"
        customer = CustomerDocument(
            customer_id=customer_id,
            bank_id=employee.bank_id,
            full_name=payload.full_name,
            segment=payload.segment,
            source_type="employee_registered",
            source_dataset=None,
            source_record_id=None,
            account_number_masked=mask_account_number(payload.account_number),
            pan_masked=mask_pan(payload.pan_number),
            aadhaar_last4=payload.aadhaar_last4,
            age=payload.age,
            city=payload.city,
            phone=payload.phone,
            email=payload.email,
            employer_or_entity=payload.employer_or_entity,
            employment_years=payload.employment_years,
            relationship_years=payload.relationship_years,
            kyc_status="Pending Update",
            registered_by_employee_id=employee.employee_id,
            registered_at=now.strftime("%d %b %Y"),
            financials=CustomerFinancials(
                annual_income_inr=round(payload.monthly_income_inr * 12.0, 2),
                monthly_income_inr=payload.monthly_income_inr,
                existing_monthly_debt_inr=payload.existing_monthly_debt_inr,
                declared_assets_inr=payload.declared_assets_inr,
                liquid_savings_inr=payload.liquid_savings_inr,
                bank_avg_balance_inr=None,
            ),
            dataset_attributes=None,
            credit_history=CustomerCreditHistory(
                bureau_provider="TransUnion CIBIL",
                bureau_score=payload.bureau_score,
                score_band=resolve_score_band(payload.bureau_score),
                active_accounts=None,
                closed_accounts=None,
                credit_utilization_percent=None,
                recent_inquiries_6m=None,
                delinquencies_24m=None,
                facilities=[],
            ),
            assessment_history=[],
            created_at=now,
            updated_at=now,
        )

        stored = await self._repository.create_customer(customer)
        logger.info(
            "Registered customer '%s' for bank '%s' by employee '%s'.",
            stored.customer_id,
            stored.bank_id,
            employee.employee_id,
        )
        return CustomerCreateResponse(
            message="Customer record created and persisted.",
            customer=CustomerPublic.model_validate(stored.model_dump()),
        )

    async def get_customer(
        self,
        employee: EmployeeDocument,
        customer_id: str,
    ) -> CustomerPublic:
        """Fetch one customer strictly within employee.bank_id."""
        doc = await self._repository.find_by_customer_id(
            bank_id=employee.bank_id,
            customer_id=customer_id,
        )
        if doc is None:
            raise CustomerNotFoundError("Customer record not found in your bank directory.")
        return CustomerPublic.model_validate(doc.model_dump())
