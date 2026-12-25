import { CustomerRecord } from '../types/customer';
import {
  LoanProduct,
  PolicyEvaluationResult,
  PolicyRuleCheck,
} from '../types/loanProduct';

export const LOAN_PRODUCTS_DATA: LoanProduct[] = [
  {
    id: 'MCB-HL-01',
    bankId: 'meridian',
    name: 'Meridian Prime Home Loan',
    category: 'Home Loans',
    policyVersion: 'POL-MCB-HL-2026.2',
    summary:
      'Long-tenure residential mortgage facility for salaried and self-employed individuals with verified income.',
    interestType: 'Floating',
    minInterestRate: 8.45,
    maxInterestRate: 9.85,
    minAmountInr: 1000000,
    maxAmountInr: 50000000,
    minTenureMonths: 36,
    maxTenureMonths: 360,
    processingFeeNote: '0.25% of sanctioned amount (capped at ₹25,000)',
    collateralRequired: true,
    maxLtvPercent: 80,
    eligibilityRules: {
      minBureauScore: 700,
      minMonthlyIncomeInr: 50000,
      maxTotalFoirPercent: 55,
      minAge: 23,
      maxAge: 65,
      minEmploymentYears: 2,
      allowedSegments: ['Retail Salaried', 'Self-Employed Professional'],
    },
    policyNotes: [
      'Property valuation from an empaneled valuer is mandatory prior to sanction.',
      'Maximum LTV is 80% for loans up to ₹75,00,000 and 75% above ₹75,00,000.',
    ],
  },
  {
    id: 'MCB-MSME-02',
    bankId: 'meridian',
    name: 'MSME Working Capital Term',
    category: 'Business Loans',
    policyVersion: 'POL-MCB-MSME-2026.1',
    summary:
      'Structured working capital and capacity expansion term facility backed by GST cashflows and business assets.',
    interestType: 'Floating',
    minInterestRate: 10.25,
    maxInterestRate: 13.4,
    minAmountInr: 500000,
    maxAmountInr: 25000000,
    minTenureMonths: 12,
    maxTenureMonths: 84,
    processingFeeNote: '0.75% + applicable GST',
    collateralRequired: true,
    maxLtvPercent: 70,
    eligibilityRules: {
      minBureauScore: 710,
      minMonthlyIncomeInr: 150000,
      maxTotalFoirPercent: 60,
      minAge: 25,
      maxAge: 68,
      minEmploymentYears: 3,
      allowedSegments: ['MSME / Corporate', 'Self-Employed Professional'],
    },
    policyNotes: [
      'Minimum 6 consecutive monthly GSTR-3B filings required.',
      'Zero SMA-2 or NPA classification across reported bureau lines.',
    ],
  },
  {
    id: 'MCB-PL-03',
    bankId: 'meridian',
    name: 'Salaried Personal Facility',
    category: 'Personal Loans',
    policyVersion: 'POL-MCB-PL-2026.4',
    summary:
      'Unsecured term loan for verified corporate salaried and established professional borrowers.',
    interestType: 'Fixed',
    minInterestRate: 11.2,
    maxInterestRate: 15.75,
    minAmountInr: 100000,
    maxAmountInr: 2500000,
    minTenureMonths: 12,
    maxTenureMonths: 60,
    processingFeeNote: '1.00% flat processing fee',
    collateralRequired: false,
    eligibilityRules: {
      minBureauScore: 720,
      minMonthlyIncomeInr: 40000,
      maxTotalFoirPercent: 50,
      minAge: 21,
      maxAge: 60,
      minEmploymentYears: 1.5,
      allowedSegments: ['Retail Salaried', 'Self-Employed Professional'],
    },
    policyNotes: [
      'Strict 50% total FOIR ceiling inclusive of proposed personal loan EMI.',
      'Requires 3 months verified salary slips or audited ITR for professionals.',
    ],
  },
  {
    id: 'MCB-EV-04',
    bankId: 'meridian',
    name: 'Meridian EV Auto Loan',
    category: 'Vehicle Loans',
    policyVersion: 'POL-MCB-EV-2026.1',
    summary:
      'Preferential fixed-rate financing for electric passenger and executive vehicles.',
    interestType: 'Fixed',
    minInterestRate: 8.65,
    maxInterestRate: 10.45,
    minAmountInr: 300000,
    maxAmountInr: 6000000,
    minTenureMonths: 12,
    maxTenureMonths: 84,
    processingFeeNote: '₹2,500 flat documentation charge',
    collateralRequired: true,
    maxLtvPercent: 85,
    eligibilityRules: {
      minBureauScore: 690,
      minMonthlyIncomeInr: 35000,
      maxTotalFoirPercent: 55,
      minAge: 21,
      maxAge: 65,
      minEmploymentYears: 1,
      allowedSegments: ['Retail Salaried', 'Self-Employed Professional', 'MSME / Corporate'],
    },
    policyNotes: [
      'Hypothecation of financed electric vehicle required upon disbursement.',
    ],
  },
  {
    id: 'MCB-EDU-05',
    bankId: 'meridian',
    name: 'Global Higher Education Loan',
    category: 'Education Loans',
    policyVersion: 'POL-MCB-ED-2026.1',
    summary:
      'Structured tuition and living expense financing for accredited domestic and international universities.',
    interestType: 'Hybrid',
    minInterestRate: 9.15,
    maxInterestRate: 11.4,
    minAmountInr: 200000,
    maxAmountInr: 7500000,
    minTenureMonths: 24,
    maxTenureMonths: 180,
    processingFeeNote: 'Nil fee for premier institution list',
    collateralRequired: false,
    eligibilityRules: {
      minBureauScore: 680,
      minMonthlyIncomeInr: 30000,
      maxTotalFoirPercent: 55,
      minAge: 18,
      maxAge: 62,
      minEmploymentYears: 1,
      allowedSegments: ['Retail Salaried', 'Self-Employed Professional'],
    },
    policyNotes: [
      'Co-borrower income verification mandatory above ₹7,50,000.',
    ],
  },
  {
    id: 'PNB-HL-01',
    bankId: 'pinnacle',
    name: 'Pinnacle Urban Housing Loan',
    category: 'Home Loans',
    policyVersion: 'POL-PNB-HL-2026.3',
    summary:
      'Residential housing acquisition and refinance credit line across Tier-1 and Tier-2 urban centers.',
    interestType: 'Floating',
    minInterestRate: 8.55,
    maxInterestRate: 9.95,
    minAmountInr: 800000,
    maxAmountInr: 60000000,
    minTenureMonths: 36,
    maxTenureMonths: 300,
    processingFeeNote: '0.30% capped at ₹30,000',
    collateralRequired: true,
    maxLtvPercent: 80,
    eligibilityRules: {
      minBureauScore: 705,
      minMonthlyIncomeInr: 55000,
      maxTotalFoirPercent: 55,
      minAge: 23,
      maxAge: 65,
      minEmploymentYears: 2,
      allowedSegments: ['Retail Salaried', 'Self-Employed Professional'],
    },
    policyNotes: [
      'Clear legal search report for minimum 13 years required.',
    ],
  },
  {
    id: 'PNB-HC-02',
    bankId: 'pinnacle',
    name: 'Healthcare Expansion Term Loan',
    category: 'Business Loans',
    policyVersion: 'POL-PNB-HC-2026.2',
    summary:
      'Specialized capital expenditure financing for diagnostic labs, clinics, and medical technology entities.',
    interestType: 'Floating',
    minInterestRate: 9.75,
    maxInterestRate: 12.6,
    minAmountInr: 1000000,
    maxAmountInr: 40000000,
    minTenureMonths: 12,
    maxTenureMonths: 96,
    processingFeeNote: '0.50% + GST',
    collateralRequired: true,
    maxLtvPercent: 75,
    eligibilityRules: {
      minBureauScore: 715,
      minMonthlyIncomeInr: 200000,
      maxTotalFoirPercent: 60,
      minAge: 25,
      maxAge: 68,
      minEmploymentYears: 3,
      allowedSegments: ['MSME / Corporate', 'Self-Employed Professional'],
    },
    policyNotes: [
      'Audited financials for last 2 FYs and clinical accreditation required.',
    ],
  },
  {
    id: 'CCB-MSME-01',
    bankId: 'crestline',
    name: 'Crestline MSME Term Loan',
    category: 'Business Loans',
    policyVersion: 'POL-CCB-MSME-2026.1',
    summary:
      'Enterprise term credit for manufacturing capacity expansion and corporate equipment modernization.',
    interestType: 'Floating',
    minInterestRate: 9.65,
    maxInterestRate: 12.85,
    minAmountInr: 500000,
    maxAmountInr: 30000000,
    minTenureMonths: 12,
    maxTenureMonths: 96,
    processingFeeNote: '0.50% + applicable GST',
    collateralRequired: true,
    maxLtvPercent: 75,
    eligibilityRules: {
      minBureauScore: 700,
      minMonthlyIncomeInr: 75000,
      maxTotalFoirPercent: 55,
      minAge: 23,
      maxAge: 65,
      minEmploymentYears: 2,
      allowedSegments: ['MSME / Corporate', 'Self-Employed Professional'],
    },
    policyNotes: [
      'Last 24 months GST returns and primary bank cashflow statement required.',
    ],
  },
  {
    id: 'CCB-HL-02',
    bankId: 'crestline',
    name: 'Crestline Prime Home Loan',
    category: 'Home Loans',
    policyVersion: 'POL-CCB-HL-2026.1',
    summary:
      'Residential acquisition and renovation mortgage facility tailored for salaried and professional borrowers.',
    interestType: 'Floating',
    minInterestRate: 8.55,
    maxInterestRate: 9.95,
    minAmountInr: 1000000,
    maxAmountInr: 45000000,
    minTenureMonths: 36,
    maxTenureMonths: 360,
    processingFeeNote: '0.25% of sanctioned principal',
    collateralRequired: true,
    maxLtvPercent: 80,
    eligibilityRules: {
      minBureauScore: 705,
      minMonthlyIncomeInr: 50000,
      maxTotalFoirPercent: 55,
      minAge: 23,
      maxAge: 65,
      minEmploymentYears: 2,
      allowedSegments: ['Retail Salaried', 'Self-Employed Professional', 'MSME / Corporate'],
    },
    policyNotes: [
      'Independent legal title search and valuation certificate required before disbursement.',
    ],
  },
  {
    id: 'HTC-MSME-01',
    bankId: 'harbor',
    name: 'Harbor MSME Term Loan',
    category: 'Business Loans',
    policyVersion: 'POL-HTC-MSME-2026.1',
    summary:
      'Commercial working capital and term expansion facility supporting regional MSMEs and logistics operators.',
    interestType: 'Floating',
    minInterestRate: 9.85,
    maxInterestRate: 13.1,
    minAmountInr: 500000,
    maxAmountInr: 25000000,
    minTenureMonths: 12,
    maxTenureMonths: 84,
    processingFeeNote: '0.60% + applicable GST',
    collateralRequired: true,
    maxLtvPercent: 75,
    eligibilityRules: {
      minBureauScore: 695,
      minMonthlyIncomeInr: 60000,
      maxTotalFoirPercent: 55,
      minAge: 22,
      maxAge: 65,
      minEmploymentYears: 2,
      allowedSegments: ['MSME / Corporate', 'Self-Employed Professional'],
    },
    policyNotes: [
      '12-month operating bank statement and GST compliance check required.',
    ],
  },
  {
    id: 'HTC-HL-02',
    bankId: 'harbor',
    name: 'Harbor Urban Home Loan',
    category: 'Home Loans',
    policyVersion: 'POL-HTC-HL-2026.1',
    summary:
      'Long-tenure housing finance for metro and tier-1 residential properties across southern regional hubs.',
    interestType: 'Floating',
    minInterestRate: 8.6,
    maxInterestRate: 10.1,
    minAmountInr: 800000,
    maxAmountInr: 40000000,
    minTenureMonths: 36,
    maxTenureMonths: 360,
    processingFeeNote: '0.25% (capped at ₹25,000)',
    collateralRequired: true,
    maxLtvPercent: 80,
    eligibilityRules: {
      minBureauScore: 700,
      minMonthlyIncomeInr: 45000,
      maxTotalFoirPercent: 55,
      minAge: 22,
      maxAge: 65,
      minEmploymentYears: 2,
      allowedSegments: ['Retail Salaried', 'Self-Employed Professional', 'MSME / Corporate'],
    },
    policyNotes: [
      'Approved building plan and empaneled valuation report mandatory prior to sanction.',
    ],
  },
];

export function evaluateProductPolicy(
  product: LoanProduct,
  customer: CustomerRecord,
  requestedAmountInr: number,
  requestedTenureMonths: number
): PolicyEvaluationResult {
  const rules = product.eligibilityRules;
  const checks: PolicyRuleCheck[] = [];

  // 1. Segment alignment
  const segmentOk = rules.allowedSegments.includes(customer.segment);
  checks.push({
    id: 'segment',
    ruleName: 'Customer Segment Eligibility',
    requirement: rules.allowedSegments.join(' / '),
    observedValue: customer.segment,
    status: segmentOk ? 'passed' : 'failed',
  });

  // 2. Bureau Score
  const score = customer.creditHistory.bureauScore;
  checks.push({
    id: 'bureau',
    ruleName: 'Minimum Bureau Score (CIBIL)',
    requirement: `>= ${rules.minBureauScore}`,
    observedValue: `${score} (${customer.creditHistory.scoreBand})`,
    status:
      score >= rules.minBureauScore
        ? 'passed'
        : score >= rules.minBureauScore - 20
        ? 'warning'
        : 'failed',
  });

  // 3. Loan Amount Bounds
  const amountOk =
    requestedAmountInr >= product.minAmountInr &&
    requestedAmountInr <= product.maxAmountInr;
  checks.push({
    id: 'amount',
    ruleName: 'Loan Amount Policy Bounds',
    requirement: `₹${product.minAmountInr.toLocaleString('en-IN')} – ₹${product.maxAmountInr.toLocaleString('en-IN')}`,
    observedValue: `₹${requestedAmountInr.toLocaleString('en-IN')}`,
    status: amountOk ? 'passed' : 'failed',
  });

  // 4. Tenure Bounds
  const tenureOk =
    requestedTenureMonths >= product.minTenureMonths &&
    requestedTenureMonths <= product.maxTenureMonths;
  checks.push({
    id: 'tenure',
    ruleName: 'Repayment Tenure Bounds',
    requirement: `${product.minTenureMonths} – ${product.maxTenureMonths} months`,
    observedValue: `${requestedTenureMonths} months`,
    status: tenureOk ? 'passed' : 'failed',
  });

  // 5. Indicative Interest Rate & EMI Calculation
  let indicativeRate = product.maxInterestRate;
  let rateTierLabel = 'Standard Policy Ceiling';
  if (score >= 760) {
    indicativeRate = product.minInterestRate;
    rateTierLabel = 'Prime Floor Rate';
  } else if (score >= 710) {
    indicativeRate =
      product.minInterestRate +
      (product.maxInterestRate - product.minInterestRate) * 0.4;
    rateTierLabel = 'Standard Tier Pricing';
  }

  const monthlyRate = indicativeRate / 12 / 100;
  const n = Math.max(1, requestedTenureMonths);
  const emi =
    monthlyRate > 0
      ? (requestedAmountInr * monthlyRate * Math.pow(1 + monthlyRate, n)) /
        (Math.pow(1 + monthlyRate, n) - 1)
      : requestedAmountInr / n;
  const roundedEmi = Math.round(emi);

  // 6. Income & Post-Loan FOIR
  const income = customer.financials.monthlyIncomeInr;
  const existingDebt = customer.financials.existingMonthlyDebtInr ?? 0;
  const projectedFoir =
    income > 0 ? ((existingDebt + roundedEmi) / income) * 100 : 100;

  checks.push({
    id: 'income',
    ruleName: 'Minimum Monthly Net Income',
    requirement: `>= ₹${rules.minMonthlyIncomeInr.toLocaleString('en-IN')}`,
    observedValue: `₹${income.toLocaleString('en-IN')}`,
    status: income >= rules.minMonthlyIncomeInr ? 'passed' : 'failed',
  });

  checks.push({
    id: 'foir',
    ruleName: 'Post-Loan Total FOIR Ceiling',
    requirement: `<= ${rules.maxTotalFoirPercent}%`,
    observedValue: `${projectedFoir.toFixed(1)}% (incl. ₹${roundedEmi.toLocaleString('en-IN')} est. EMI)`,
    status:
      projectedFoir <= rules.maxTotalFoirPercent
        ? 'passed'
        : projectedFoir <= rules.maxTotalFoirPercent + 5
        ? 'warning'
        : 'failed',
  });

  // 7. Age & Tenure
  const ageOk =
    customer.age !== null && customer.age >= rules.minAge && customer.age <= rules.maxAge;
  const empOk =
    customer.employmentYears !== null && customer.employmentYears >= rules.minEmploymentYears;
  checks.push({
    id: 'age_emp',
    ruleName: 'Age & Employment Continuity',
    requirement: `Age ${rules.minAge}–${rules.maxAge} yrs, >= ${rules.minEmploymentYears} yrs tenure`,
    observedValue: `${customer.age ?? 'N/A'} yrs, ${customer.employmentYears ?? 'N/A'} yrs tenure`,
    status: ageOk && empOk ? 'passed' : 'warning',
  });

  const hasFail = checks.some((c) => c.status === 'failed');
  const hasWarn = checks.some((c) => c.status === 'warning');

  return {
    overallStatus: hasFail
      ? 'Ineligible'
      : hasWarn
      ? 'Exception Review'
      : 'Eligible',
    indicativeInterestRate: Number(indicativeRate.toFixed(2)),
    rateTierLabel,
    estimatedMonthlyEmiInr: roundedEmi,
    projectedTotalFoirPercent: Number(projectedFoir.toFixed(1)),
    ruleChecks: checks,
  };
}
