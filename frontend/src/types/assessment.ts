import type { PolicyEvaluationResult } from './loanProduct';
import type { ExperimentalNotice } from '../api/healthService';
import type {
  ApiLoanApprovalPredictionResponse,
  LoanApprovalMlInputs,
} from '../api/assessmentService';
import type { LoanApplicationStatus } from './dashboard';

export interface ShapFeatureImpact {
  feature: string;
  observedValue: string;
  shapImpact: number;
  contributionPercent: number;
  direction: 'favorable' | 'risk';
}

export interface ExperimentalAssessmentSnapshot {
  customerId: string;
  customerName: string;
  productId: string;
  productName: string;
  requestedAmountInr: number;
  requestedTenureMonths: number;
  mlInputs: LoanApprovalMlInputs | null;
  mlPrediction: ApiLoanApprovalPredictionResponse | null;
  policyResult: PolicyEvaluationResult;
}

export interface StoredAssessmentCase {
  caseId: string;
  customerId: string;
  customerName: string;
  bankId: string;
  productId: string;
  productName: string;
  requestedAmountInr: number;
  requestedTenureMonths: number;
  pipeline: 'indian_loan_approval';
  isDefaultPrediction: false;
  productionReady: false;
  mlInputs: LoanApprovalMlInputs;
  catboostApprovalProbability: number;
  catboostPredictedStatus: 'Approved' | 'Rejected';
  ebmApprovalProbability: number;
  ebmPredictedStatus: 'Approved' | 'Rejected';
  residentialAssetsClipped: boolean;
  experimentalNotice: ExperimentalNotice | null;
  policyOverallStatus: string | null;
  policyProjectedFoirPercent: number | null;
  policyEstimatedEmiInr: number | null;
  assessedByEmployeeId: string;
  assessedByName: string;
  decisionStatus: LoanApplicationStatus;
  decisionRemarks: string | null;
  decidedByEmployeeId: string | null;
  decidedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
