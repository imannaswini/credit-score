"""Bank-scoped dashboard aggregates derived from persisted records."""

from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict

from app.models.assessment import AssessmentDecisionStatus


class DashboardTrendPoint(BaseModel):
    period: str
    completed: int
    pending: int


class DashboardRiskBucket(BaseModel):
    tier: Literal["Low Risk", "Moderate Risk", "Elevated Risk", "High Risk"]
    count: int
    percentage: float


class DashboardRecentAssessment(BaseModel):
    case_id: str
    customer_id: str
    customer_name: str
    product_name: str
    requested_amount_inr: float
    predicted_pd_percent: float
    risk_tier: Literal["Low Risk", "Moderate Risk", "Elevated Risk", "High Risk"]
    policy_eligible: bool | None
    decision_status: AssessmentDecisionStatus
    updated_at: date


class DashboardSummary(BaseModel):
    model_config = ConfigDict(extra="forbid")

    bank_id: str
    total_customers: int
    total_applications: int
    approved: int
    rejected: int
    pending: int
    weekly_trend: list[DashboardTrendPoint]
    monthly_trend: list[DashboardTrendPoint]
    risk_distribution: list[DashboardRiskBucket]
    recent_assessments: list[DashboardRecentAssessment]

