import { StatusTone } from './common';

export type LoanApplicationStatus =
  | 'Approved'
  | 'Pending Review'
  | 'Docs Requested'
  | 'Rejected';

export type RiskTierLabel = 'Low Risk' | 'Moderate Risk' | 'Elevated Risk' | 'High Risk';

export interface EmployeeSessionProfile {
  employeeId: string;
  fullName: string;
  designation: string;
  department: string;
  branchName: string;
  branchCode: string;
  workEmail: string;
  initials: string;
  bankId: string;
  kycVerified: boolean;
}

export interface DashboardKpiMetric {
  id: string;
  label: string;
  value: string;
  delta: string;
  deltaTone: StatusTone;
  sublabel: string;
  icon: 'assessments' | 'approval' | 'risk' | 'docs';
}

export interface AssessmentStatPoint {
  period: string;
  completed: number;
  pending: number;
}

export interface RiskDistributionItem {
  tier: RiskTierLabel;
  count: number;
  percentage: number;
  color: string;
}

export interface LoanStatusRecord {
  caseId: string;
  customerName: string;
  customerId: string;
  loanProduct: string;
  requestedAmountInr: number;
  predictedPdPercent: number;
  riskTier: RiskTierLabel;
  policyEligible: boolean;
  status: LoanApplicationStatus;
  updatedAt: string;
}

export interface DashboardNotification {
  id: string;
  title: string;
  message: string;
  category: 'document' | 'policy' | 'assessment' | 'system';
  timestamp: string;
  unread: boolean;
}

export interface BankDashboardDataset {
  bankId: string;
  bankName: string;
  shortCode: string;
  accentLabel: string;
  employee: EmployeeSessionProfile;
  kpis: DashboardKpiMetric[];
  weeklyStats: AssessmentStatPoint[];
  monthlyStats: AssessmentStatPoint[];
  riskDistribution: RiskDistributionItem[];
  recentLoans: LoanStatusRecord[];
  notifications: DashboardNotification[];
}
