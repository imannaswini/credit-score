export type LoanCategory =
  | 'Home Loans'
  | 'Personal Loans'
  | 'Vehicle Loans'
  | 'Education Loans'
  | 'Business Loans';

export type InterestType = 'Floating' | 'Fixed' | 'Hybrid';

export interface LoanProduct {
  id: string;
  bankId: string;
  name: string;
  category: LoanCategory;
  policyVersion: string;
  summary: string;
  interestType: InterestType;
  minInterestRate: number;
  maxInterestRate: number;
  minAmountInr: number;
  maxAmountInr: number;
  minTenureMonths: number;
  maxTenureMonths: number;
  processingFeeNote: string;
  collateralRequired: boolean;
  maxLtvPercent?: number;
  eligibilityRules: {
    minBureauScore: number;
    minMonthlyIncomeInr: number;
    maxTotalFoirPercent: number;
    minAge: number;
    maxAge: number;
    minEmploymentYears: number;
    allowedSegments: string[];
  };
  policyNotes: string[];
}

export interface PolicyRuleCheck {
  id: string;
  ruleName: string;
  requirement: string;
  observedValue: string;
  status: 'passed' | 'warning' | 'failed';
}

export interface PolicyEvaluationResult {
  overallStatus: 'Eligible' | 'Exception Review' | 'Ineligible';
  indicativeInterestRate: number;
  rateTierLabel: string;
  estimatedMonthlyEmiInr: number;
  projectedTotalFoirPercent: number;
  ruleChecks: PolicyRuleCheck[];
}
