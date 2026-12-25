import { apiGet, apiPatch, apiPost } from './client';
import { isApiClientError } from './errors';
import type { CustomerRecord } from '../types/customer';
import type { ExperimentalNotice } from './healthService';

export type EducationLevel = 'Graduate' | 'Not Graduate';
export type SelfEmployedFlag = 'Yes' | 'No';
export type AssessmentDecisionStatus =
  | 'Pending Review'
  | 'Approved'
  | 'Rejected'
  | 'Docs Requested';

export interface LoanApprovalMlInputs {
  no_of_dependents: number;
  education: EducationLevel;
  self_employed: SelfEmployedFlag;
  income_annum: number;
  loan_amount: number;
  loan_term: number;
  cibil_score: number;
  residential_assets_value: number;
  commercial_assets_value: number;
  luxury_assets_value: number;
  bank_asset_value: number;
}

export interface PartialLoanApprovalMlDraft {
  no_of_dependents: string;
  education: EducationLevel | '';
  self_employed: SelfEmployedFlag | '';
  income_annum: string;
  loan_amount: string;
  loan_term: string;
  cibil_score: string;
  residential_assets_value: string;
  commercial_assets_value: string;
  luxury_assets_value: string;
  bank_asset_value: string;
}

export interface ApiLoanApprovalModelPrediction {
  model_name: 'catboost_approval' | 'ebm_approval';
  approval_probability: number;
  predicted_class: 0 | 1;
  predicted_status: 'Approved' | 'Rejected';
}

export interface ApiLoanApprovalPredictionResponse {
  pipeline: 'indian_loan_approval';
  task_type: 'historical_loan_approval_classification';
  is_default_prediction: false;
  production_ready: false;
  target_name: 'loan_approved';
  positive_class_meaning: string;
  classification_threshold: number;
  probability_semantics: string;
  residential_assets_clipped: boolean;
  feature_count: number;
  catboost_approval: ApiLoanApprovalModelPrediction;
  ebm_approval: ApiLoanApprovalModelPrediction;
  experimental_notice: ExperimentalNotice;
}

export interface ApiAssessmentPublic {
  case_id: string;
  bank_id: string;
  customer_id: string;
  customer_name: string;
  product_id: string;
  product_name: string;
  requested_amount_inr: number;
  requested_tenure_months: number;
  pipeline: 'indian_loan_approval';
  is_default_prediction: false;
  production_ready: false;
  ml_inputs: LoanApprovalMlInputs;
  catboost_approval_probability: number;
  catboost_predicted_status: 'Approved' | 'Rejected';
  ebm_approval_probability: number;
  ebm_predicted_status: 'Approved' | 'Rejected';
  residential_assets_clipped: boolean;
  experimental_notice: ExperimentalNotice | null;
  policy_overall_status: string | null;
  policy_projected_foir_percent: number | null;
  policy_estimated_emi_inr: number | null;
  decision_status: AssessmentDecisionStatus;
  decision_remarks: string | null;
  assessed_by_employee_id: string;
  assessed_by_name: string;
  decided_by_employee_id: string | null;
  decided_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface ApiAssessmentCreateResponse {
  message: string;
  assessment: ApiAssessmentPublic;
}

export interface ApiAssessmentListResponse {
  bank_id: string;
  customer_id: string | null;
  total: number;
  page: number;
  page_size: number;
  assessments: ApiAssessmentPublic[];
}

/**
 * Derive initial 11-feature form values ONLY from genuine fields present on the customer record.
 * Fields not present on the customer record stay blank so the officer can supply/confirm real values.
 */
export function buildInitialMlDraftFromCustomer(
  customer: CustomerRecord,
  requestedAmountInr: number,
  requestedTenureMonths: number
): PartialLoanApprovalMlDraft {
  const ds = customer.datasetAttributes;
  const syn = customer.syntheticProfile;

  const annualIncome =
    customer.financials.annualIncomeInr ??
    (customer.financials.monthlyIncomeInr > 0
      ? Math.round(customer.financials.monthlyIncomeInr * 12)
      : null);

  let derivedSelfEmployed: SelfEmployedFlag | '' = '';
  if (ds?.selfEmployed === 'Yes' || ds?.selfEmployed === 'No') {
    derivedSelfEmployed = ds.selfEmployed;
  } else if (syn?.employmentType) {
    derivedSelfEmployed =
      syn.employmentType === 'salaried' ? 'No' : 'Yes';
  }

  let derivedEducation: EducationLevel | '' = '';
  if (ds?.education === 'Graduate' || ds?.education === 'Not Graduate') {
    derivedEducation = ds.education;
  }

  const bankAssets =
    ds?.bankAssetValueInr ?? customer.financials.liquidSavingsInr ?? null;

  const termYears = Math.min(
    30,
    Math.max(1, Math.round(requestedTenureMonths / 12))
  );

  return {
    no_of_dependents:
      ds?.noOfDependents !== null && ds?.noOfDependents !== undefined
        ? String(ds.noOfDependents)
        : '',
    education: derivedEducation,
    self_employed: derivedSelfEmployed,
    income_annum: annualIncome !== null ? String(Math.round(annualIncome)) : '',
    loan_amount:
      requestedAmountInr > 0 ? String(Math.round(requestedAmountInr)) : '',
    loan_term: String(termYears),
    cibil_score: String(customer.creditHistory.bureauScore),
    residential_assets_value:
      ds?.residentialAssetsValueInr !== null &&
      ds?.residentialAssetsValueInr !== undefined
        ? String(Math.round(ds.residentialAssetsValueInr))
        : '',
    commercial_assets_value:
      ds?.commercialAssetsValueInr !== null &&
      ds?.commercialAssetsValueInr !== undefined
        ? String(Math.round(ds.commercialAssetsValueInr))
        : '',
    luxury_assets_value:
      ds?.luxuryAssetsValueInr !== null &&
      ds?.luxuryAssetsValueInr !== undefined
        ? String(Math.round(ds.luxuryAssetsValueInr))
        : '',
    bank_asset_value:
      bankAssets !== null ? String(Math.round(bankAssets)) : '',
  };
}

export function validateAndBuildMlInputs(
  draft: PartialLoanApprovalMlDraft
): { valid: true; inputs: LoanApprovalMlInputs } | { valid: false; error: string } {
  const deps = Number(draft.no_of_dependents);
  if (
    draft.no_of_dependents.trim() === '' ||
    !Number.isInteger(deps) ||
    deps < 0 ||
    deps > 20
  ) {
    return {
      valid: false,
      error: 'Number of dependents is required (integer 0–20).',
    };
  }
  if (draft.education !== 'Graduate' && draft.education !== 'Not Graduate') {
    return { valid: false, error: 'Select borrower education status.' };
  }
  if (draft.self_employed !== 'Yes' && draft.self_employed !== 'No') {
    return { valid: false, error: 'Select self-employed status (Yes / No).' };
  }

  const incomeAnnum = Number(draft.income_annum);
  if (!Number.isFinite(incomeAnnum) || incomeAnnum <= 0) {
    return { valid: false, error: 'Annual income must be greater than 0.' };
  }

  const loanAmount = Number(draft.loan_amount);
  if (!Number.isFinite(loanAmount) || loanAmount <= 0) {
    return { valid: false, error: 'Requested loan amount must be greater than 0.' };
  }

  const loanTerm = Number(draft.loan_term);
  if (!Number.isInteger(loanTerm) || loanTerm < 1 || loanTerm > 30) {
    return { valid: false, error: 'Loan term must be an integer between 1 and 30 years.' };
  }

  const cibilScore = Number(draft.cibil_score);
  if (!Number.isFinite(cibilScore) || cibilScore < 300 || cibilScore > 900) {
    return { valid: false, error: 'CIBIL score must be between 300 and 900.' };
  }

  const resAssets = Number(draft.residential_assets_value);
  const comAssets = Number(draft.commercial_assets_value);
  const luxAssets = Number(draft.luxury_assets_value);
  const bankAssets = Number(draft.bank_asset_value);

  if (draft.residential_assets_value.trim() === '' || !Number.isFinite(resAssets)) {
    return { valid: false, error: 'Residential assets value is required.' };
  }
  if (draft.commercial_assets_value.trim() === '' || !Number.isFinite(comAssets) || comAssets < 0) {
    return { valid: false, error: 'Commercial property value is required (0 or greater).' };
  }
  if (draft.luxury_assets_value.trim() === '' || !Number.isFinite(luxAssets) || luxAssets < 0) {
    return { valid: false, error: 'Other asset value is required (0 or greater).' };
  }
  if (draft.bank_asset_value.trim() === '' || !Number.isFinite(bankAssets) || bankAssets < 0) {
    return { valid: false, error: 'Available bank savings amount is required (0 or greater).' };
  }

  return {
    valid: true,
    inputs: {
      no_of_dependents: deps,
      education: draft.education,
      self_employed: draft.self_employed,
      income_annum: incomeAnnum,
      loan_amount: loanAmount,
      loan_term: loanTerm,
      cibil_score: cibilScore,
      residential_assets_value: resAssets,
      commercial_assets_value: comAssets,
      luxury_assets_value: luxAssets,
      bank_asset_value: bankAssets,
    },
  };
}

export async function predictLoanApproval(
  inputs: LoanApprovalMlInputs,
  signal?: AbortSignal
): Promise<ApiLoanApprovalPredictionResponse> {
  return apiPost<ApiLoanApprovalPredictionResponse>(
    '/api/loan-approval/predict',
    inputs as unknown as Record<string, unknown>,
    { signal }
  );
}

export async function fetchBankAssessments(params?: {
  customerId?: string;
  decisionStatus?: AssessmentDecisionStatus;
  page?: number;
  pageSize?: number;
  signal?: AbortSignal;
}): Promise<ApiAssessmentListResponse> {
  return apiGet<ApiAssessmentListResponse>('/api/assessments', {
    query: {
      customer_id: params?.customerId,
      decision_status: params?.decisionStatus,
      page: params?.page ?? 1,
      page_size: params?.pageSize ?? 50,
    },
    signal: params?.signal,
  });
}

export async function createAndPersistAssessment(payload: {
  customerId: string;
  productId: string;
  productName: string;
  requestedAmountInr: number;
  requestedTenureMonths: number;
  mlInputs: LoanApprovalMlInputs;
  policyOverallStatus?: string;
  policyProjectedFoirPercent?: number;
  policyEstimatedEmiInr?: number;
  decisionRemarks?: string;
}): Promise<ApiAssessmentCreateResponse> {
  return apiPost<ApiAssessmentCreateResponse>('/api/assessments', {
    customer_id: payload.customerId,
    product_id: payload.productId,
    product_name: payload.productName,
    requested_amount_inr: payload.requestedAmountInr,
    requested_tenure_months: payload.requestedTenureMonths,
    ml_inputs: payload.mlInputs,
    policy_overall_status: payload.policyOverallStatus ?? null,
    policy_projected_foir_percent: payload.policyProjectedFoirPercent ?? null,
    policy_estimated_emi_inr: payload.policyEstimatedEmiInr ?? null,
    decision_remarks: payload.decisionRemarks ?? null,
  });
}

export async function updateAssessmentDecision(
  caseId: string,
  payload: {
    decisionStatus: AssessmentDecisionStatus;
    decisionRemarks?: string;
  }
): Promise<ApiAssessmentCreateResponse> {
  return apiPatch<ApiAssessmentCreateResponse>(
    `/api/assessments/${encodeURIComponent(caseId.trim())}/decision`,
    {
      decision_status: payload.decisionStatus,
      decision_remarks: payload.decisionRemarks?.trim() || null,
    }
  );
}

const BANKING_FIELD_LABELS: Record<string, string> = {
  no_of_dependents: 'Number of Dependents',
  education: 'Education',
  self_employed: 'Employment Status',
  income_annum: 'Annual Income',
  loan_amount: 'Requested Loan Amount',
  loan_term: 'Repayment Period',
  cibil_score: 'Credit Score',
  residential_assets_value: 'Residential Property Value',
  commercial_assets_value: 'Commercial Property Value',
  luxury_assets_value: 'Other Asset Value',
  bank_asset_value: 'Available Bank Savings',
  customer_id: 'Applicant',
  product_id: 'Loan Product',
  product_name: 'Loan Product',
  requested_amount_inr: 'Requested Amount',
  requested_tenure_months: 'Requested Tenure',
};

function resolveBankingFieldLabel(loc: unknown): string {
  if (!Array.isArray(loc) || loc.length === 0) {
    return 'Application Information';
  }
  for (let idx = loc.length - 1; idx >= 0; idx -= 1) {
    const part = loc[idx];
    if (typeof part === 'string' && BANKING_FIELD_LABELS[part]) {
      return BANKING_FIELD_LABELS[part];
    }
  }
  return 'Application Information';
}

function translatePydanticIssue(issue: Record<string, unknown>): string {
  const label = resolveBankingFieldLabel(issue.loc);
  const issueType = typeof issue.type === 'string' ? issue.type : '';
  const rawMsg = typeof issue.msg === 'string' ? issue.msg : '';
  const ctx =
    issue.ctx && typeof issue.ctx === 'object'
      ? (issue.ctx as Record<string, unknown>)
      : {};

  if (issueType === 'missing') {
    return `${label} is required.`;
  }
  if (issueType === 'literal_error') {
    return `Please select a valid option for ${label}.`;
  }
  if (issueType === 'greater_than' && ctx.gt !== undefined) {
    return `${label} must be greater than ${ctx.gt}.`;
  }
  if (issueType === 'greater_than_equal' && ctx.ge !== undefined) {
    return `${label} must be ${ctx.ge} or greater.`;
  }
  if (issueType === 'less_than_equal' && ctx.le !== undefined) {
    return `${label} must not exceed ${ctx.le}.`;
  }
  if (issueType === 'int_parsing' || issueType === 'int_type') {
    return `${label} must be a whole number.`;
  }
  if (issueType === 'float_parsing' || issueType === 'float_type') {
    return `${label} must be a valid numeric amount.`;
  }

  const cleanedMsg = rawMsg
    .replace(/^Value error,\s*/i, '')
    .replace(/Feature must be/i, 'Value must be')
    .replace(/no_of_dependents/gi, 'Number of Dependents')
    .replace(/income_annum/gi, 'Annual Income')
    .replace(/loan_amount/gi, 'Requested Loan Amount')
    .replace(/loan_term/gi, 'Repayment Period')
    .replace(/cibil_score/gi, 'Credit Score')
    .trim();

  if (!cleanedMsg || /input should be/i.test(cleanedMsg)) {
    return `Please enter a valid value for ${label}.`;
  }
  return `${label}: ${cleanedMsg}`;
}

function translate422Details(details: unknown): string | null {
  if (!details || typeof details !== 'object') {
    return null;
  }
  const detail = (details as Record<string, unknown>).detail;
  if (Array.isArray(detail) && detail.length > 0) {
    const messages = detail
      .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
      .map(translatePydanticIssue);
    if (messages.length > 0) {
      return messages.slice(0, 3).join(' ');
    }
  }
  if (typeof detail === 'string' && detail.trim()) {
    return detail.replace(/Feature/gi, 'Field').trim();
  }
  return null;
}

export function formatAssessmentApiError(error: unknown): string {
  if (isApiClientError(error)) {
    if (error.kind === 'network') {
      return 'Unable to reach the banking assessment server. Verify the backend service is running.';
    }
    if (error.kind === 'timeout') {
      return 'Assessment request timed out. Please retry.';
    }
    if (error.status === 422) {
      return (
        translate422Details(error.details) ??
        'Please review the entered applicant financial values and ensure all required fields are valid.'
      );
    }
    if (error.status === 404) {
      return 'The selected applicant record could not be found for your institution.';
    }
    if (error.status === 503 || error.status === 500) {
      return 'The risk assessment service is temporarily unavailable. Please retry shortly.';
    }
    return 'Unable to complete the credit assessment with the provided details.';
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return 'Unable to complete the credit assessment request.';
}
