// Institutional Policy Gateway & Loan Products Service
// Queries policy configuration from the bank's underwriting repository.
// Enforces clear separation between rules-based Bank Eligibility & Interest Determination
// vs Avenor Explainable ML Credit-Risk Prediction.

import { LOAN_PRODUCTS } from '../data/loanProductsData';
import { LoanProduct, LoanCategory } from '../types/loanProduct';

export interface PolicyEligibilityAssessment {
  eligible: boolean;
  violations: string[];
  calculatedInterestRate: number;
  rateSpread: string;
  monthlyEmiEstimate: number;
  policyNotes: string[];
  isDevelopmentSample: boolean;
}

export const LOAN_CATEGORIES: LoanCategory[] = [
  'Home Loans',
  'Personal Loans',
  'Vehicle Loans',
  'Education Loans',
  'Business Loans',
];

/**
 * Retrieves loan products strictly offered by the authenticated bank.
 */
export function getLoanProductsForBank(bankId: string): LoanProduct[] {
  const products = LOAN_PRODUCTS.filter((p) => p.bankId.toLowerCase() === bankId.toLowerCase());
  // If a bank hasn't specified dedicated items, fallback to meridian standard sample
  if (products.length === 0) {
    return LOAN_PRODUCTS.filter((p) => p.bankId === 'meridian');
  }
  return products;
}

/**
 * Async policy repository query simulation (simulates network roundtrip to core banking ALCO gateway)
 */
export async function fetchLoanProductsFromPolicyDb(bankId: string): Promise<LoanProduct[]> {
  await new Promise((resolve) => setTimeout(resolve, 150));
  return getLoanProductsForBank(bankId);
}

/**
 * Retrieve a single product by its unique product ID
 */
export function getLoanProductById(productId: string): LoanProduct | undefined {
  return LOAN_PRODUCTS.find((p) => p.id === productId);
}

/**
 * Bank Policy & Interest Rate Determination Engine
 * Evaluates applicant inputs strictly against the bank's published underwriting rules.
 * Keeps eligibility determination strictly isolated from AI credit-risk probability modeling.
 */
export function evaluatePolicyEligibility(
  product: LoanProduct,
  applicant: {
    age?: number;
    monthlyIncome?: number;
    creditScore?: number;
    requestedAmount?: number;
    requestedTenureMonths?: number;
  }
): PolicyEligibilityAssessment {
  const violations: string[] = [];
  const notes: string[] = [];

  const age = applicant.age ?? 32;
  const income = applicant.monthlyIncome ?? 75000;
  const score = applicant.creditScore ?? 740;
  const amount = applicant.requestedAmount ?? product.minAmount * 1.5;
  const tenure = applicant.requestedTenureMonths ?? product.minTenureMonths + 12;

  // 1. Amount Thresholds Check
  if (amount < product.minAmount) {
    violations.push(`Requested amount (${product.currency} ${amount.toLocaleString('en-IN')}) is below policy minimum of ${product.currency} ${product.minAmount.toLocaleString('en-IN')}`);
  }
  if (amount > product.maxAmount) {
    violations.push(`Requested amount (${product.currency} ${amount.toLocaleString('en-IN')}) exceeds policy ceiling of ${product.currency} ${product.maxAmount.toLocaleString('en-IN')}`);
  }

  // 2. Tenure Bounds Check
  if (tenure < product.minTenureMonths) {
    violations.push(`Requested tenure (${tenure} mos) is under minimum tenure (${product.minTenureMonths} mos)`);
  }
  if (tenure > product.maxTenureMonths) {
    violations.push(`Requested tenure (${tenure} mos) exceeds maximum tenure (${product.maxTenureMonths} mos)`);
  }

  // 3. Minimum Credit Bureau Check
  const minBureauScore = product.category === 'Home Loans' ? 700 : product.category === 'Business Loans' ? 710 : 660;
  if (score < minBureauScore) {
    violations.push(`Bureau score (${score}) falls below policy minimum threshold (${minBureauScore}) for ${product.category}`);
  }

  // 4. Interest Rate Determination based on Risk & Bureau Score Banding
  let determinedRate = product.minInterestRate;
  if (score >= 760) {
    determinedRate = product.minInterestRate; // Prime tier
    notes.push(`Prime Bureau rating (${score}) qualifies for floor rate: ${determinedRate.toFixed(2)}% p.a.`);
  } else if (score >= 710) {
    determinedRate = product.minInterestRate + (product.maxInterestRate - product.minInterestRate) * 0.35;
    notes.push(`Standard Tier rating (${score}) priced at benchmark + spread: ${determinedRate.toFixed(2)}% p.a.`);
  } else {
    determinedRate = product.maxInterestRate;
    notes.push(`Elevated risk bracket priced at policy ceiling: ${determinedRate.toFixed(2)}% p.a.`);
  }

  // 5. Estimated Monthly EMI Calculation
  const monthlyRate = determinedRate / 12 / 100;
  const n = tenure;
  const emi = (amount * monthlyRate * Math.pow(1 + monthlyRate, n)) / (Math.pow(1 + monthlyRate, n) - 1);

  // Income Affordability (Debt-to-income check)
  if (emi > income * 0.6) {
    violations.push(`Estimated EMI (₹ ${Math.round(emi).toLocaleString('en-IN')}/mo) exceeds 60% of monthly net income (₹ ${income.toLocaleString('en-IN')})`);
  } else {
    notes.push(`EMI-to-Income ratio healthy at ${Math.round((emi / income) * 100)}% of verifiable net earnings`);
  }

  return {
    eligible: violations.length === 0,
    violations,
    calculatedInterestRate: Number(determinedRate.toFixed(2)),
    rateSpread: `${determinedRate.toFixed(2)}% (${product.interestType} · ${product.rateBenchmark})`,
    monthlyEmiEstimate: Math.round(emi),
    policyNotes: notes,
    isDevelopmentSample: true,
  };
}

