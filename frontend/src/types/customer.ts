import { LoanApplicationStatus, RiskTierLabel } from './dashboard';

export type CustomerSegment =
  | 'Retail Salaried'
  | 'Self-Employed Professional'
  | 'MSME / Corporate';

export type CustomerKycStatus = 'Verified' | 'Pending Update' | 'Incomplete';
export type CustomerSourceType = 'dataset_demo' | 'employee_registered';
export type SyntheticGender = 'Male' | 'Female' | 'Non-Binary';
export type SyntheticEmploymentType = 'salaried' | 'self-employed' | 'business owner';
export type SyntheticRiskSegment = RiskTierLabel;

export interface SyntheticCustomerProfile {
  dateOfBirth: string | null;
  gender: SyntheticGender | null;
  state: string | null;
  pincode: string | null;
  employmentType: SyntheticEmploymentType | null;
  occupation: string | null;
  additionalIncomeInr: number | null;
  outstandingDebtInr: number | null;
  repaymentHistory: string | null;
  monthlyExpensesInr: number | null;
  totalLiabilitiesInr: number | null;
  loanType: string | null;
  requestedLoanAmountInr: number | null;
  loanTenureMonths: number | null;
  loanPurpose: string | null;
  foir: number | null;
  debtToIncomeRatio: number | null;
  internalRiskSegment: SyntheticRiskSegment | null;
  isDemo: boolean;
  dataSource: string;
}

export interface CustomerListQuery {
  page?: number;
  pageSize?: number;
  search?: string;
  riskSegment?: SyntheticRiskSegment | '';
  segment?: CustomerSegment | '';
  sourceType?: CustomerSourceType | '';
}

export interface CustomerListResult {
  bankId: string;
  customers: CustomerRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  demoRecordsImported: number;
}

export interface CreditFacilityLine {
  id: string;
  facilityType: string;
  lenderType: 'Bank' | 'NBFC';
  sanctionedLimitInr: number;
  currentBalanceInr: number;
  dpdStatus: '000 (Standard)' | '030 (SMA-0)' | 'Closed - Settled';
}

export interface CustomerCreditHistory {
  bureauProvider: 'TransUnion CIBIL' | string;
  bureauScore: number;
  scoreBand: 'Prime (750+)' | 'Good (700-749)' | 'Moderate (650-699)' | 'Subprime (<650)';
  activeAccounts: number | null;
  closedAccounts: number | null;
  creditUtilizationPercent: number | null;
  recentInquiries6m: number | null;
  delinquencies24m: number | null;
  facilities: CreditFacilityLine[];
}

export interface CustomerAssessmentEntry {
  caseId: string;
  date: string;
  loanProduct: string;
  requestedAmountInr: number;
  predictedPdPercent: number;
  riskTier: RiskTierLabel;
  decision: LoanApplicationStatus;
  assessedBy: string;
  remarks: string;
}

export interface DatasetFinancialAttributes {
  education?: string | null;
  selfEmployed?: string | null;
  noOfDependents?: number | null;
  residentialAssetsValueInr?: number | null;
  commercialAssetsValueInr?: number | null;
  luxuryAssetsValueInr?: number | null;
  bankAssetValueInr?: number | null;
}

export interface CustomerRecord {
  id: string;
  bankId: string;
  fullName: string;
  segment: CustomerSegment;
  sourceType?: CustomerSourceType;
  sourceDataset?: string | null;
  sourceRecordId?: string | null;
  accountNumberMasked: string | null;
  panMasked: string | null;
  aadhaarLast4: string | null;
  age: number | null;
  city: string | null;
  phone: string | null;
  email: string | null;
  employerOrEntity: string | null;
  employmentYears: number | null;
  relationshipYears: number | null;
  kycStatus: CustomerKycStatus;
  registeredByEmployeeId: string;
  registeredAt: string;
  financials: {
    annualIncomeInr?: number | null;
    monthlyIncomeInr: number;
    existingMonthlyDebtInr: number | null;
    declaredAssetsInr: number | null;
    liquidSavingsInr: number | null;
    bankAvgBalanceInr: number | null;
  };
  datasetAttributes?: DatasetFinancialAttributes | null;
  syntheticProfile?: SyntheticCustomerProfile | null;
  creditHistory: CustomerCreditHistory;
  assessmentHistory: CustomerAssessmentEntry[];
}

export interface NewCustomerFormValues {
  fullName: string;
  segment: CustomerSegment;
  age: string;
  panNumber: string;
  aadhaarLast4: string;
  accountNumber: string;
  city: string;
  phone: string;
  email: string;
  employerOrEntity: string;
  employmentYears: string;
  relationshipYears: string;
  monthlyIncomeInr: string;
  existingMonthlyDebtInr: string;
  declaredAssetsInr: string;
  liquidSavingsInr: string;
  bureauScore: string;
}
