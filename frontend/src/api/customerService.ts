import { apiGet, apiPost } from './client';
import { isApiClientError, isRequestAbortedError } from './errors';
import {
  CreditFacilityLine,
  CustomerAssessmentEntry,
  CustomerKycStatus,
  CustomerListQuery,
  CustomerListResult,
  CustomerRecord,
  CustomerSegment,
  CustomerSourceType,
  NewCustomerFormValues,
  SyntheticCustomerProfile,
  SyntheticEmploymentType,
  SyntheticGender,
  SyntheticRiskSegment,
} from '../types/customer';
import { LoanApplicationStatus, RiskTierLabel } from '../types/dashboard';

export interface ApiCustomerFinancials {
  annual_income_inr: number | null;
  monthly_income_inr: number;
  existing_monthly_debt_inr: number | null;
  declared_assets_inr: number | null;
  liquid_savings_inr: number | null;
  bank_avg_balance_inr: number | null;
}

export interface ApiSyntheticCustomerProfile {
  date_of_birth: string | null;
  gender: SyntheticGender | null;
  state: string | null;
  pincode: string | null;
  employment_type: SyntheticEmploymentType | null;
  occupation: string | null;
  additional_income_inr: number | null;
  outstanding_debt_inr: number | null;
  repayment_history: string | null;
  monthly_expenses_inr: number | null;
  total_liabilities_inr: number | null;
  loan_type: string | null;
  requested_loan_amount_inr: number | null;
  loan_tenure_months: number | null;
  loan_purpose: string | null;
  foir: number | null;
  debt_to_income_ratio: number | null;
  internal_risk_segment: SyntheticRiskSegment | null;
  is_demo: boolean;
  data_source: string;
}

export interface ApiDatasetFinancialAttributes {
  education?: string | null;
  self_employed?: string | null;
  no_of_dependents?: number | null;
  residential_assets_value_inr?: number | null;
  commercial_assets_value_inr?: number | null;
  luxury_assets_value_inr?: number | null;
  bank_asset_value_inr?: number | null;
}

export interface ApiCustomerCreditFacility {
  id: string;
  facility_type: string;
  lender_type: 'Bank' | 'NBFC';
  sanctioned_limit_inr: number;
  current_balance_inr: number;
  dpd_status: '000 (Standard)' | '030 (SMA-0)' | 'Closed - Settled';
}

export interface ApiCustomerCreditHistory {
  bureau_provider: string;
  bureau_score: number;
  score_band:
    | 'Prime (750+)'
    | 'Good (700-749)'
    | 'Moderate (650-699)'
    | 'Subprime (<650)';
  active_accounts: number | null;
  closed_accounts: number | null;
  credit_utilization_percent: number | null;
  recent_inquiries_6m: number | null;
  delinquencies_24m: number | null;
  facilities: ApiCustomerCreditFacility[];
}

export interface ApiCustomerAssessmentEntry {
  case_id: string;
  date: string;
  loan_product: string;
  requested_amount_inr: number;
  predicted_pd_percent: number;
  risk_tier: RiskTierLabel;
  decision: LoanApplicationStatus;
  assessed_by: string;
  remarks: string;
}

export interface ApiCustomerPublic {
  customer_id: string;
  bank_id: string;
  full_name: string;
  segment: CustomerSegment;
  source_type: CustomerSourceType;
  source_dataset: string | null;
  source_record_id: string | null;
  account_number_masked: string | null;
  pan_masked: string | null;
  aadhaar_last4: string | null;
  age: number | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  employer_or_entity: string | null;
  employment_years: number | null;
  relationship_years: number | null;
  kyc_status: CustomerKycStatus;
  registered_by_employee_id: string;
  registered_at: string;
  financials: ApiCustomerFinancials;
  dataset_attributes: ApiDatasetFinancialAttributes | null;
  synthetic_profile: ApiSyntheticCustomerProfile | null;
  credit_history: ApiCustomerCreditHistory;
  assessment_history: ApiCustomerAssessmentEntry[];
  created_at: string;
  updated_at: string;
}

export interface ApiCustomerListResponse {
  bank_id: string;
  total: number;
  page: number;
  page_size: number;
  total_pages: number;
  demo_records_imported: number;
  customers: ApiCustomerPublic[];
}

export type ApiCustomerCreatePayload = {
  full_name: string;
  segment: CustomerSegment;
  age: number;
  pan_number: string;
  aadhaar_last4: string;
  account_number: string;
  city: string;
  phone: string | null;
  email: string;
  employer_or_entity: string;
  employment_years: number;
  relationship_years: number;
  monthly_income_inr: number;
  existing_monthly_debt_inr: number;
  declared_assets_inr: number | null;
  liquid_savings_inr: number | null;
  bureau_score: number;
};

export interface ApiCustomerCreateResponse {
  message: string;
  customer: ApiCustomerPublic;
}

export function mapApiCustomerToRecord(api: ApiCustomerPublic): CustomerRecord {
  const facilities: CreditFacilityLine[] = (api.credit_history.facilities ?? []).map(
    (line) => ({
      id: line.id,
      facilityType: line.facility_type,
      lenderType: line.lender_type,
      sanctionedLimitInr: line.sanctioned_limit_inr,
      currentBalanceInr: line.current_balance_inr,
      dpdStatus: line.dpd_status,
    })
  );

  const assessmentHistory: CustomerAssessmentEntry[] = (api.assessment_history ?? []).map(
    (item) => ({
      caseId: item.case_id,
      date: item.date,
      loanProduct: item.loan_product,
      requestedAmountInr: item.requested_amount_inr,
      predictedPdPercent: item.predicted_pd_percent,
      riskTier: item.risk_tier,
      decision: item.decision,
      assessedBy: item.assessed_by,
      remarks: item.remarks,
    })
  );

  const syntheticProfile: SyntheticCustomerProfile | null = api.synthetic_profile
    ? {
        dateOfBirth: api.synthetic_profile.date_of_birth,
        gender: api.synthetic_profile.gender,
        state: api.synthetic_profile.state,
        pincode: api.synthetic_profile.pincode,
        employmentType: api.synthetic_profile.employment_type,
        occupation: api.synthetic_profile.occupation,
        additionalIncomeInr: api.synthetic_profile.additional_income_inr,
        outstandingDebtInr: api.synthetic_profile.outstanding_debt_inr,
        repaymentHistory: api.synthetic_profile.repayment_history,
        monthlyExpensesInr: api.synthetic_profile.monthly_expenses_inr,
        totalLiabilitiesInr: api.synthetic_profile.total_liabilities_inr,
        loanType: api.synthetic_profile.loan_type,
        requestedLoanAmountInr: api.synthetic_profile.requested_loan_amount_inr,
        loanTenureMonths: api.synthetic_profile.loan_tenure_months,
        loanPurpose: api.synthetic_profile.loan_purpose,
        foir: api.synthetic_profile.foir,
        debtToIncomeRatio: api.synthetic_profile.debt_to_income_ratio,
        internalRiskSegment: api.synthetic_profile.internal_risk_segment,
        isDemo: api.synthetic_profile.is_demo,
        dataSource: api.synthetic_profile.data_source,
      }
    : null;

  return {
    id: api.customer_id,
    bankId: api.bank_id,
    fullName: api.full_name,
    segment: api.segment,
    sourceType: api.source_type,
    sourceDataset: api.source_dataset,
    sourceRecordId: api.source_record_id,
    accountNumberMasked: api.account_number_masked,
    panMasked: api.pan_masked,
    aadhaarLast4: api.aadhaar_last4,
    age: api.age,
    city: api.city,
    phone: api.phone,
    email: api.email,
    employerOrEntity: api.employer_or_entity,
    employmentYears: api.employment_years,
    relationshipYears: api.relationship_years,
    kycStatus: api.kyc_status,
    registeredByEmployeeId: api.registered_by_employee_id,
    registeredAt: api.registered_at,
    financials: {
      annualIncomeInr: api.financials.annual_income_inr,
      monthlyIncomeInr: api.financials.monthly_income_inr,
      existingMonthlyDebtInr: api.financials.existing_monthly_debt_inr,
      declaredAssetsInr: api.financials.declared_assets_inr,
      liquidSavingsInr: api.financials.liquid_savings_inr,
      bankAvgBalanceInr: api.financials.bank_avg_balance_inr,
    },
    datasetAttributes: api.dataset_attributes
      ? {
          education: api.dataset_attributes.education,
          selfEmployed: api.dataset_attributes.self_employed,
          noOfDependents: api.dataset_attributes.no_of_dependents,
          residentialAssetsValueInr: api.dataset_attributes.residential_assets_value_inr,
          commercialAssetsValueInr: api.dataset_attributes.commercial_assets_value_inr,
          luxuryAssetsValueInr: api.dataset_attributes.luxury_assets_value_inr,
          bankAssetValueInr: api.dataset_attributes.bank_asset_value_inr,
        }
      : null,
    syntheticProfile,
    creditHistory: {
      bureauProvider: api.credit_history.bureau_provider,
      bureauScore: api.credit_history.bureau_score,
      scoreBand: api.credit_history.score_band,
      activeAccounts: api.credit_history.active_accounts,
      closedAccounts: api.credit_history.closed_accounts,
      creditUtilizationPercent: api.credit_history.credit_utilization_percent,
      recentInquiries6m: api.credit_history.recent_inquiries_6m,
      delinquencies24m: api.credit_history.delinquencies_24m,
      facilities,
    },
    assessmentHistory,
  };
}

export function validateCustomerRegistrationForm(
  values: NewCustomerFormValues
): Record<string, string> {
  const errs: Record<string, string> = {};
  if (!values.fullName.trim() || values.fullName.trim().length < 3) {
    errs.fullName = 'Enter applicant or entity legal name (min 3 characters).';
  }
  const ageText = values.age.trim();
  const ageNum = Number(ageText);
  if (!ageText || !Number.isInteger(ageNum) || ageNum < 18 || ageNum > 85) {
    errs.age = 'Age must be a whole number between 18 and 85.';
  }
  if (!/^[A-Za-z]{5}[0-9]{4}[A-Za-z]$/.test(values.panNumber.trim())) {
    errs.panNumber = 'Enter valid 10-character PAN (e.g. ABCDE1234F).';
  }
  if (!/^[0-9]{4}$/.test(values.aadhaarLast4.trim())) {
    errs.aadhaarLast4 = 'Enter last 4 digits only.';
  }
  if (values.accountNumber.trim().length < 6 || values.accountNumber.trim().length > 32) {
    errs.accountNumber = 'Enter valid bank account number (6–32 characters).';
  }
  if (values.city.trim().length < 2) {
    errs.city = 'City must be at least 2 characters.';
  }
  if (values.employerOrEntity.trim().length < 2) {
    errs.employerOrEntity = 'Employer or entity must be at least 2 characters.';
  }
  const cleanPhone = values.phone.trim();
  if (cleanPhone) {
    const digits = cleanPhone.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) {
      errs.phone = 'Phone must contain 10 to 15 digits when provided.';
    }
  }
  if (!values.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim())) {
    errs.email = 'Enter a valid email address.';
  }
  const incomeText = values.monthlyIncomeInr.trim();
  const income = Number(incomeText);
  if (!incomeText || !Number.isFinite(income) || income <= 0) {
    errs.monthlyIncomeInr = 'Enter monthly net income (> 0).';
  }
  const debtText = values.existingMonthlyDebtInr.trim();
  const debt = Number(debtText);
  if (!debtText || !Number.isFinite(debt) || debt < 0) {
    errs.existingMonthlyDebtInr = 'Enter valid monthly debt (>= 0).';
  }
  const empYearsText = values.employmentYears.trim();
  const empYears = Number(empYearsText);
  if (!empYearsText || !Number.isFinite(empYears) || empYears < 0 || empYears > 70) {
    errs.employmentYears = 'Employment tenure must be between 0 and 70 years.';
  }
  const relYearsText = values.relationshipYears.trim();
  const relYears = Number(relYearsText);
  if (!relYearsText || !Number.isFinite(relYears) || relYears < 0 || relYears > 70) {
    errs.relationshipYears = 'Bank relationship tenure must be between 0 and 70 years.';
  }
  const assetsText = values.declaredAssetsInr.trim();
  if (assetsText) {
    const assets = Number(assetsText);
    if (!Number.isFinite(assets) || assets < 0) {
      errs.declaredAssetsInr = 'Declared assets must be 0 or greater when provided.';
    }
  }
  const savingsText = values.liquidSavingsInr.trim();
  if (savingsText) {
    const savings = Number(savingsText);
    if (!Number.isFinite(savings) || savings < 0) {
      errs.liquidSavingsInr = 'Liquid savings must be 0 or greater when provided.';
    }
  }
  const scoreText = values.bureauScore.trim();
  const score = Number(scoreText);
  if (!scoreText || !Number.isInteger(score) || score < 300 || score > 900) {
    errs.bureauScore = 'Bureau score must be an integer between 300 and 900.';
  }
  return errs;
}

export function buildCustomerCreatePayload(
  values: NewCustomerFormValues
): ApiCustomerCreatePayload {
  const cleanPhone = values.phone.trim();
  const cleanDeclaredAssets = values.declaredAssetsInr.trim();
  const cleanLiquidSavings = values.liquidSavingsInr.trim();
  return {
    full_name: values.fullName.trim(),
    segment: values.segment,
    age: Number(values.age),
    pan_number: values.panNumber.trim().toUpperCase(),
    aadhaar_last4: values.aadhaarLast4.trim(),
    account_number: values.accountNumber.trim(),
    city: values.city.trim(),
    phone: cleanPhone ? cleanPhone : null,
    email: values.email.trim().toLowerCase(),
    employer_or_entity: values.employerOrEntity.trim(),
    employment_years: Number(values.employmentYears),
    relationship_years: Number(values.relationshipYears),
    monthly_income_inr: Number(values.monthlyIncomeInr),
    existing_monthly_debt_inr: Number(values.existingMonthlyDebtInr),
    declared_assets_inr: cleanDeclaredAssets ? Number(cleanDeclaredAssets) : null,
    liquid_savings_inr: cleanLiquidSavings ? Number(cleanLiquidSavings) : null,
    bureau_score: Number(values.bureauScore),
  };
}

export async function fetchBankCustomers(
  query: CustomerListQuery = {},
  signal?: AbortSignal
): Promise<CustomerListResult> {
  const params = new URLSearchParams();
  const page = Math.max(1, Math.trunc(query.page ?? 1));
  const pageSize = Math.min(200, Math.max(1, Math.trunc(query.pageSize ?? 50)));
  params.set('page', String(page));
  params.set('page_size', String(pageSize));
  if (query.search && query.search.trim()) {
    params.set('search', query.search.trim());
  }
  if (query.riskSegment) {
    params.set('risk_segment', query.riskSegment);
  }
  if (query.segment) {
    params.set('segment', query.segment);
  }
  if (query.sourceType) {
    params.set('source_type', query.sourceType);
  }

  const response = await apiGet<ApiCustomerListResponse>(
    `/api/customers?${params.toString()}`,
    { signal }
  );
  return {
    bankId: response.bank_id,
    total: response.total,
    page: response.page,
    pageSize: response.page_size,
    totalPages: response.total_pages,
    demoRecordsImported: response.demo_records_imported,
    customers: response.customers.map(mapApiCustomerToRecord),
  };
}

export type CustomerListFetchOutcome =
  | { status: 'ok'; result: CustomerListResult }
  | { status: 'stale' }
  | { status: 'error'; error: unknown };

export interface CustomerListCoordinator {
  fetchLatest: (query: CustomerListQuery) => Promise<CustomerListFetchOutcome>;
  cancelPending: () => void;
  hasInFlightRequest: () => boolean;
}

/**
 * Coordinates customer-list fetches using both AbortController cancellation
 * and a monotonic request sequence guard so cancelled or out-of-order responses
 * never overwrite newer results or surface spurious errors.
 */
export function createCustomerListCoordinator(
  fetcher: (query: CustomerListQuery, signal?: AbortSignal) => Promise<CustomerListResult> = fetchBankCustomers
): CustomerListCoordinator {
  let latestSeq = 0;
  let activeController: AbortController | null = null;

  const cancelPending = () => {
    latestSeq += 1;
    if (activeController) {
      activeController.abort();
      activeController = null;
    }
  };

  const fetchLatest = async (query: CustomerListQuery): Promise<CustomerListFetchOutcome> => {
    if (activeController) {
      activeController.abort();
    }
    const controller = new AbortController();
    activeController = controller;
    const seq = ++latestSeq;

    try {
      const result = await fetcher(query, controller.signal);
      if (controller.signal.aborted || seq !== latestSeq) {
        return { status: 'stale' };
      }
      if (activeController === controller) {
        activeController = null;
      }
      return { status: 'ok', result };
    } catch (error) {
      if (activeController === controller && seq === latestSeq) {
        activeController = null;
      }
      if (controller.signal.aborted || isRequestAbortedError(error) || seq !== latestSeq) {
        return { status: 'stale' };
      }
      return { status: 'error', error };
    }
  };

  return {
    fetchLatest,
    cancelPending,
    hasInFlightRequest: () => activeController !== null,
  };
}

export async function createBankCustomer(
  values: NewCustomerFormValues,
  signal?: AbortSignal
): Promise<{ message: string; customer: CustomerRecord }> {
  const payload = buildCustomerCreatePayload(values);
  const response = await apiPost<ApiCustomerCreateResponse>('/api/customers', payload, {
    signal,
  });
  return {
    message: response.message,
    customer: mapApiCustomerToRecord(response.customer),
  };
}

export async function fetchBankCustomerById(
  customerId: string,
  signal?: AbortSignal
): Promise<CustomerRecord> {
  const response = await apiGet<ApiCustomerPublic>(
    `/api/customers/${encodeURIComponent(customerId)}`,
    { signal }
  );
  return mapApiCustomerToRecord(response);
}

export function formatCustomerApiError(error: unknown): string {
  if (!isApiClientError(error)) {
    return error instanceof Error && error.message
      ? error.message
      : 'Unable to communicate with customer service.';
  }
  if (error.kind === 'network' || error.kind === 'timeout') {
    return error.message;
  }
  if (error.status === 401) {
    return 'Your employee session has expired. Sign in again to manage customer records.';
  }
  if (error.status === 403) {
    return error.message || 'Verified employee access is required for customer operations.';
  }
  return error.message;
}
