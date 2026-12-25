import { apiGet } from './client';
import type { RiskTierLabel } from '../types/dashboard';

export interface ApiDashboardSummary {
  bank_id: string;
  total_customers: number;
  total_applications: number;
  approved: number;
  rejected: number;
  pending: number;
  weekly_trend: Array<{ period: string; completed: number; pending: number }>;
  monthly_trend: Array<{ period: string; completed: number; pending: number }>;
  risk_distribution: Array<{ tier: RiskTierLabel; count: number; percentage: number }>;
  recent_assessments: Array<{
    case_id: string;
    customer_id: string;
    customer_name: string;
    product_name: string;
    requested_amount_inr: number;
    predicted_pd_percent: number;
    risk_tier: RiskTierLabel;
    policy_eligible: boolean | null;
    decision_status: 'Approved' | 'Pending Review' | 'Docs Requested' | 'Rejected';
    updated_at: string;
  }>;
}

export function fetchDashboardSummary(signal?: AbortSignal): Promise<ApiDashboardSummary> {
  return apiGet('/api/dashboard/summary', { signal });
}
