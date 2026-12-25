"""Build bank-scoped dashboard summaries from persisted customer/assessment data."""

from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone

from app.core.security import normalize_bank_id
from app.models.employee import EmployeeDocument
from app.repositories.assessment_repository import AssessmentRepository
from app.repositories.customer_repository import CustomerRepository
from app.schemas.dashboard import (
    DashboardRecentAssessment,
    DashboardRiskBucket,
    DashboardSummary,
    DashboardTrendPoint,
)

_RISK_BANDS = (
    (0.75, "Low Risk"),
    (0.50, "Moderate Risk"),
    (0.25, "Elevated Risk"),
    (0.0, "High Risk"),
)


def _as_utc(value: datetime) -> datetime:
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


class DashboardService:
    def __init__(self, customers: CustomerRepository, assessments: AssessmentRepository) -> None:
        self._customers = customers
        self._assessments = assessments

    async def summary(self, employee: EmployeeDocument, *, today: date | None = None) -> DashboardSummary:
        bank_id = normalize_bank_id(employee.bank_id)
        customers, customer_total = await self._customers.list_paginated_by_bank(
            bank_id, page=1, page_size=1
        )
        del customers
        all_assessments, assessment_total = await self._assessments.list_paginated_by_bank(
            bank_id, page=1, page_size=200
        )
        # Read additional pages when needed to ensure totals and trends represent the full portfolio.
        if assessment_total > len(all_assessments):
            for page in range(2, (assessment_total + 199) // 200 + 1):
                more, _ = await self._assessments.list_paginated_by_bank(
                    bank_id, page=page, page_size=200
                )
                all_assessments.extend(more)

        current = today or datetime.now(timezone.utc).date()
        week_start = current - timedelta(days=current.weekday())
        weeks: dict[date, Counter[str]] = defaultdict(Counter)
        months: dict[str, Counter[str]] = defaultdict(Counter)
        risk_counts: Counter[str] = Counter()
        statuses = Counter(item.decision_status for item in all_assessments)
        recent: list[DashboardRecentAssessment] = []

        for item in all_assessments:
            created = _as_utc(item.created_at)
            monday = created.date() - timedelta(days=created.weekday())
            state = "pending" if item.decision_status == "Pending Review" else "completed"
            if week_start - timedelta(weeks=3) <= monday <= week_start:
                weeks[monday][state] += 1
            months[created.strftime("%Y-%m")][state] += 1
            approval_probability = (item.catboost_approval_probability + item.ebm_approval_probability) / 2
            risk = next(label for cutoff, label in _RISK_BANDS if approval_probability >= cutoff)
            risk_counts[risk] += 1
            recent.append(DashboardRecentAssessment(
                case_id=item.case_id,
                customer_id=item.customer_id,
                customer_name=item.customer_name,
                product_name=item.product_name,
                requested_amount_inr=item.requested_amount_inr,
                predicted_pd_percent=round((1.0 - approval_probability) * 100, 1),
                risk_tier=risk,
                policy_eligible=(item.policy_overall_status == "Eligible") if item.policy_overall_status else None,
                decision_status=item.decision_status,
                updated_at=_as_utc(item.updated_at).date(),
            ))

        weekly = [
            DashboardTrendPoint(period=(week_start - timedelta(weeks=offset)).strftime("%d %b"),
                                completed=weeks[week_start - timedelta(weeks=offset)]["completed"],
                                pending=weeks[week_start - timedelta(weeks=offset)]["pending"])
            for offset in range(3, -1, -1)
        ]
        month_keys = sorted(months)[-4:]
        monthly = [DashboardTrendPoint(period=datetime.strptime(key, "%Y-%m").strftime("%b"),
                                       completed=months[key]["completed"],
                                       pending=months[key]["pending"]) for key in month_keys]
        tiers = ["Low Risk", "Moderate Risk", "Elevated Risk", "High Risk"]
        distribution = [DashboardRiskBucket(tier=tier, count=risk_counts[tier],
                                             percentage=round(100 * risk_counts[tier] / assessment_total, 1) if assessment_total else 0.0)
                        for tier in tiers]
        recent.sort(key=lambda item: item.updated_at, reverse=True)
        return DashboardSummary(
            bank_id=bank_id,
            total_customers=customer_total,
            total_applications=assessment_total,
            approved=statuses["Approved"],
            rejected=statuses["Rejected"],
            pending=statuses["Pending Review"],
            weekly_trend=weekly,
            monthly_trend=monthly,
            risk_distribution=distribution,
            recent_assessments=recent[:10],
        )
