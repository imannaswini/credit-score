// Loan Product & Policy Configuration Types
// Used for bank-specific lending catalogues, policy underwriting rules, and risk assessment intake.

export type LoanCategory =
  | 'Home Loans'
  | 'Personal Loans'
  | 'Vehicle Loans'
  | 'Education Loans'
  | 'Business Loans';

export type InterestType = 'Fixed' | 'Floating' | 'Hybrid (Fixed + Floating)';

export interface EligibilityRule {
  criterion: string;
  minimumRequirement: string;
  mandatory: boolean;
}

export interface LoanProduct {
  id: string;
  bankId: string;
  name: string;
  category: LoanCategory;
  summary: string;
  minInterestRate: number; // in percentage e.g. 8.40
  maxInterestRate: number; // in percentage e.g. 9.75
  interestType: InterestType;
  rateBenchmark: string; // e.g. "Bank Base Rate + 1.25% spread" or "SOFR + 2.15%"
  minAmount: number;
  maxAmount: number;
  currency: string; // e.g. "₹"
  formattedAmountRange: string; // e.g. "₹ 5,00,000 – ₹ 5,00,00,000"
  minTenureMonths: number;
  maxTenureMonths: number;
  tenureDisplay: string; // e.g. "12 – 360 Months (1 – 30 Years)"
  processingFee: string; // e.g. "0.50% of loan value (Min ₹ 5,000, Max ₹ 25,000)"
  prepaymentCharges: string; // e.g. "Zero penalty after 24 months for floating rate"
  maxLtv: string; // e.g. "80% of registered property value"
  eligibilityCriteria: string[];
  detailedEligibilityRules?: EligibilityRule[];
  policyVersion: string; // e.g. "POL-MB-HL-2026.4"
  effectiveDate: string; // e.g. "2026-10-01"
  reviewFrequency: string; // e.g. "Quarterly ALCO Review"
  targetBorrower: string; // e.g. "Salaried professionals & self-employed business owners"
  requiredDocuments: string[];
  isDevelopmentSample: boolean; // Flag verifying this is demo/sandbox configuration
  sampleDataDisclaimer: string;
}

export interface LoanProductFilterState {
  category: 'All' | LoanCategory;
  interestType: 'All' | InterestType;
  searchQuery: string;
}

