from datetime import datetime, timezone, date
from types import SimpleNamespace

import pytest

from app.services.dashboard_service import DashboardService


class Customers:
    def __init__(self):
        self.bank_queries = []

    async def list_paginated_by_bank(self, bank_id, **kwargs):
        self.bank_queries.append(bank_id)
        return [], 12


class Assessments:
    def __init__(self, records):
        self.records = records
        self.bank_queries = []

    async def list_paginated_by_bank(self, bank_id, **kwargs):
        self.bank_queries.append(bank_id)
        return self.records, len(self.records)


@pytest.mark.asyncio
async def test_dashboard_aggregates_persisted_bank_scoped_records():
    now = datetime(2026, 12, 14, tzinfo=timezone.utc)
    records = [
        SimpleNamespace(case_id="C1", customer_id="U1", customer_name="A", product_name="P",
                        requested_amount_inr=1000, catboost_approval_probability=.96,
                        ebm_approval_probability=.94, policy_overall_status="Eligible",
                        decision_status="Approved", created_at=now, updated_at=now),
        SimpleNamespace(case_id="C2", customer_id="U2", customer_name="B", product_name="P",
                        requested_amount_inr=2000, catboost_approval_probability=.4,
                        ebm_approval_probability=.5, policy_overall_status=None,
                        decision_status="Pending Review", created_at=now, updated_at=now),
    ]
    customers, assessments = Customers(), Assessments(records)
    employee = SimpleNamespace(bank_id="MERIDIAN")
    result = await DashboardService(customers, assessments).summary(employee, today=date(2026, 12, 14))
    assert (result.total_customers, result.total_applications, result.approved, result.pending) == (12, 2, 1, 1)
    assert result.risk_distribution[0].count == 1
    assert result.risk_distribution[3].count == 1
    assert result.recent_assessments[0].case_id == "C1"
    assert customers.bank_queries == ["MERIDIAN"]
    assert assessments.bank_queries == ["MERIDIAN"]

