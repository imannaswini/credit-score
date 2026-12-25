"""Bank-scoped Credit Assessment service coordinating verified customer lookup, ML inference, and persistence."""

from __future__ import annotations

import logging
from typing import Optional
import uuid

from app.core.security import normalize_bank_id
from app.models.assessment import (
    AssessmentDecisionStatus,
    AssessmentDocument,
    utc_now,
)
from app.models.employee import EmployeeDocument
from app.repositories.assessment_repository import AssessmentRepository
from app.repositories.customer_repository import CustomerRepository
from app.schemas.assessment import (
    AssessmentCreateRequest,
    AssessmentCreateResponse,
    AssessmentDecisionUpdateRequest,
    AssessmentListResponse,
    AssessmentPublic,
)
from app.schemas.ml import ExperimentalNotice
from app.services.loan_approval_service import LoanApprovalService

logger = logging.getLogger("avenor.services.assessment")


class AssessmentNotFoundError(LookupError):
    """Raised when an assessment case does not exist in the authenticated employee's bank."""


class AssessmentCustomerNotFoundError(LookupError):
    """Raised when the target customer does not exist in the authenticated employee's bank."""


def to_assessment_public(
    doc: AssessmentDocument,
    experimental_notice: Optional[ExperimentalNotice] = None,
) -> AssessmentPublic:
    """Convert internal AssessmentDocument into sanitized API representation."""
    return AssessmentPublic(
        case_id=doc.case_id,
        bank_id=doc.bank_id,
        customer_id=doc.customer_id,
        customer_name=doc.customer_name,
        product_id=doc.product_id,
        product_name=doc.product_name,
        requested_amount_inr=doc.requested_amount_inr,
        requested_tenure_months=doc.requested_tenure_months,
        pipeline=doc.pipeline,
        is_default_prediction=doc.is_default_prediction,
        production_ready=doc.production_ready,
        ml_inputs=doc.ml_inputs,
        catboost_approval_probability=doc.catboost_approval_probability,
        catboost_predicted_status=doc.catboost_predicted_status,
        ebm_approval_probability=doc.ebm_approval_probability,
        ebm_predicted_status=doc.ebm_predicted_status,
        residential_assets_clipped=doc.residential_assets_clipped,
        experimental_notice=experimental_notice,
        policy_overall_status=doc.policy_overall_status,
        policy_projected_foir_percent=doc.policy_projected_foir_percent,
        policy_estimated_emi_inr=doc.policy_estimated_emi_inr,
        decision_status=doc.decision_status,
        decision_remarks=doc.decision_remarks,
        assessed_by_employee_id=doc.assessed_by_employee_id,
        assessed_by_name=doc.assessed_by_name,
        decided_by_employee_id=doc.decided_by_employee_id,
        decided_at=doc.decided_at,
        created_at=doc.created_at,
        updated_at=doc.updated_at,
    )


class AssessmentService:
    """Computes server-side experimental ML predictions and manages bank-scoped assessment records."""

    def __init__(
        self,
        assessment_repository: AssessmentRepository,
        customer_repository: CustomerRepository,
        loan_approval_service: LoanApprovalService,
    ) -> None:
        self._assessment_repository = assessment_repository
        self._customer_repository = customer_repository
        self._loan_approval_service = loan_approval_service

    async def create_assessment(
        self,
        current_employee: EmployeeDocument,
        payload: AssessmentCreateRequest,
    ) -> AssessmentCreateResponse:
        """Verify customer ownership, compute real CatBoost & EBM predictions, and persist assessment."""
        bank_id = normalize_bank_id(current_employee.bank_id)
        cleaned_customer_id = payload.customer_id.strip().upper()

        customer = await self._customer_repository.find_by_customer_id(
            bank_id=bank_id,
            customer_id=cleaned_customer_id,
        )
        if customer is None:
            raise AssessmentCustomerNotFoundError(
                f"Customer '{cleaned_customer_id}' was not found in your bank."
            )

        prediction = await self._loan_approval_service.predict(payload.ml_inputs)
        now = utc_now()
        case_id = f"CASE-{uuid.uuid4().hex[:10].upper()}"

        doc = AssessmentDocument(
            case_id=case_id,
            bank_id=bank_id,
            customer_id=cleaned_customer_id,
            customer_name=customer.full_name,
            product_id=payload.product_id,
            product_name=payload.product_name,
            requested_amount_inr=payload.requested_amount_inr,
            requested_tenure_months=payload.requested_tenure_months,
            ml_inputs=payload.ml_inputs.model_dump(mode="python"),
            catboost_approval_probability=prediction.catboost_approval.approval_probability,
            catboost_predicted_status=prediction.catboost_approval.predicted_status,
            ebm_approval_probability=prediction.ebm_approval.approval_probability,
            ebm_predicted_status=prediction.ebm_approval.predicted_status,
            residential_assets_clipped=prediction.residential_assets_clipped,
            policy_overall_status=payload.policy_overall_status,
            policy_projected_foir_percent=payload.policy_projected_foir_percent,
            policy_estimated_emi_inr=payload.policy_estimated_emi_inr,
            decision_status="Pending Review",
            decision_remarks=payload.decision_remarks,
            assessed_by_employee_id=current_employee.employee_id,
            assessed_by_name=current_employee.full_name,
            created_at=now,
            updated_at=now,
        )

        created = await self._assessment_repository.create_assessment(doc)
        logger.info(
            "Persisted experimental credit assessment '%s' for bank '%s' customer '%s'.",
            created.case_id,
            bank_id,
            cleaned_customer_id,
        )
        return AssessmentCreateResponse(
            message="Assessment computed via experimental Indian loan-approval models and saved.",
            assessment=to_assessment_public(created, prediction.experimental_notice),
        )

    async def list_assessments(
        self,
        current_employee: EmployeeDocument,
        *,
        customer_id: Optional[str] = None,
        decision_status: Optional[AssessmentDecisionStatus] = None,
        page: int = 1,
        page_size: int = 50,
    ) -> AssessmentListResponse:
        """List bank-scoped persisted assessments."""
        bank_id = normalize_bank_id(current_employee.bank_id)
        cleaned_customer_id = customer_id.strip().upper() if customer_id and customer_id.strip() else None
        docs, total = await self._assessment_repository.list_paginated_by_bank(
            bank_id=bank_id,
            customer_id=cleaned_customer_id,
            decision_status=decision_status,
            page=page,
            page_size=page_size,
        )
        return AssessmentListResponse(
            bank_id=bank_id,
            customer_id=cleaned_customer_id,
            total=total,
            page=page,
            page_size=page_size,
            assessments=[to_assessment_public(d) for d in docs],
        )

    async def get_assessment(
        self,
        current_employee: EmployeeDocument,
        case_id: str,
    ) -> AssessmentPublic:
        """Fetch one assessment strictly scoped to authenticated employee's bank."""
        bank_id = normalize_bank_id(current_employee.bank_id)
        cleaned_case = case_id.strip().upper()
        doc = await self._assessment_repository.find_by_case_id(
            bank_id=bank_id,
            case_id=cleaned_case,
        )
        if doc is None:
            raise AssessmentNotFoundError(
                f"Assessment '{cleaned_case}' was not found in your bank."
            )
        return to_assessment_public(doc)

    async def update_decision(
        self,
        current_employee: EmployeeDocument,
        case_id: str,
        payload: AssessmentDecisionUpdateRequest,
    ) -> AssessmentCreateResponse:
        """Persist final underwriting decision status and remarks strictly within bank_id."""
        bank_id = normalize_bank_id(current_employee.bank_id)
        cleaned_case = case_id.strip().upper()
        updated = await self._assessment_repository.update_decision(
            bank_id=bank_id,
            case_id=cleaned_case,
            decision_status=payload.decision_status,
            decision_remarks=payload.decision_remarks,
            decided_by_employee_id=current_employee.employee_id,
            decided_at=utc_now(),
        )
        if updated is None:
            raise AssessmentNotFoundError(
                f"Assessment '{cleaned_case}' was not found in your bank."
            )
        return AssessmentCreateResponse(
            message=f"Decision updated to '{updated.decision_status}'.",
            assessment=to_assessment_public(updated),
        )
