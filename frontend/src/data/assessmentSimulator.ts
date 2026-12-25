import { CustomerRecord } from '../types/customer';
import { LoanProduct } from '../types/loanProduct';
import {
  ShapFeatureImpact,
  SimulatedCreditAssessment,
} from '../types/assessment';
import { RiskTierLabel } from '../types/dashboard';
import { evaluateProductPolicy } from './loanProductsMockData';

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function resolveRiskTier(pd: number): RiskTierLabel {
  if (pd < 15) return 'Low Risk';
  if (pd < 28) return 'Moderate Risk';
  if (pd < 45) return 'Elevated Risk';
  return 'High Risk';
}

/**
 * Pure UI-preview risk & SHAP attribution generator (no ML backend call).
 * Produces consistent, responsive outputs for frontend design & what-if testing.
 */
export function buildSimulatedAssessment(params: {
  customer: CustomerRecord;
  product: LoanProduct;
  requestedAmountInr: number;
  requestedTenureMonths: number;
  additionalMonthlyIncomeInr?: number;
  caseId?: string;
}): SimulatedCreditAssessment {
  const {
    customer,
    product,
    requestedAmountInr,
    requestedTenureMonths,
    additionalMonthlyIncomeInr = 0,
    caseId,
  } = params;

  const adjustedCustomer: CustomerRecord =
    additionalMonthlyIncomeInr > 0
      ? {
          ...customer,
          financials: {
            ...customer.financials,
            monthlyIncomeInr:
              customer.financials.monthlyIncomeInr + additionalMonthlyIncomeInr,
          },
        }
      : customer;

  const policyResult = evaluateProductPolicy(
    product,
    adjustedCustomer,
    requestedAmountInr,
    requestedTenureMonths
  );

  const score = customer.creditHistory.bureauScore;
  const foir = policyResult.projectedTotalFoirPercent;
  const util = customer.creditHistory.creditUtilizationPercent ?? 35;
  const delinq = customer.creditHistory.delinquencies24m ?? 0;
  const empYears = customer.employmentYears ?? 0;
  const liquidCoverage =
    requestedAmountInr > 0
      ? customer.financials.liquidSavingsInr / requestedAmountInr
      : 0.25;

  // Deterministic SHAP-like component impacts (negative lowers default risk)
  const scoreImpact = Number((((720 - score) / 100) * 0.48).toFixed(3));
  const foirImpact = Number((((foir - 38) / 25) * 0.34).toFixed(3));
  const utilImpact = Number((((util - 35) / 40) * 0.22).toFixed(3));
  const delinqImpact = Number((delinq * 0.24).toFixed(3));
  const empImpact = Number((((4 - Math.min(10, empYears)) / 10) * 0.16).toFixed(3));
  const liquidityImpact = Number(
    (liquidCoverage >= 0.2 ? -0.14 : liquidCoverage >= 0.1 ? -0.05 : 0.08).toFixed(3)
  );

  const rawImpacts: Array<{
    feature: string;
    observedValue: string;
    shapImpact: number;
  }> = [
    {
      feature: 'CIBIL Bureau Score',
      observedValue: `${score} (${customer.creditHistory.scoreBand})`,
      shapImpact: scoreImpact,
    },
    {
      feature: 'Post-Loan Total FOIR',
      observedValue: `${foir.toFixed(1)}%`,
      shapImpact: foirImpact,
    },
    {
      feature: 'Credit Utilization Ratio',
      observedValue: `${util}%`,
      shapImpact: utilImpact,
    },
    {
      feature: '24M Delinquency Count',
      observedValue: `${delinq} event(s)`,
      shapImpact: delinqImpact,
    },
    {
      feature: 'Employment / Entity Tenure',
      observedValue: `${empYears} yrs`,
      shapImpact: empImpact,
    },
    {
      feature: 'Liquid Reserve Ratio',
      observedValue: `${Math.round(liquidCoverage * 100)}% of loan`,
      shapImpact: liquidityImpact,
    },
  ];

  const totalAbs =
    rawImpacts.reduce((acc, item) => acc + Math.abs(item.shapImpact), 0) || 1;

  const shapContributions: ShapFeatureImpact[] = rawImpacts
    .map((item) => ({
      feature: item.feature,
      observedValue: item.observedValue,
      shapImpact: item.shapImpact,
      contributionPercent: Math.round((Math.abs(item.shapImpact) / totalAbs) * 100),
      direction: (item.shapImpact <= 0 ? 'favorable' : 'risk') as 'favorable' | 'risk',
    }))
    .sort((a, b) => Math.abs(b.shapImpact) - Math.abs(a.shapImpact));

  const baseLogOdds = -1.25;
  const totalLogOdds =
    baseLogOdds + shapContributions.reduce((acc, item) => acc + item.shapImpact, 0);
  const logisticPd = (1 / (1 + Math.exp(-totalLogOdds))) * 100;

  const catboostPdPercent = Number(clamp(logisticPd, 3.2, 82.0).toFixed(1));
  const ebmPdPercent = Number(
    clamp(logisticPd + (delinq > 0 ? 1.4 : -0.9), 3.0, 84.0).toFixed(1)
  );
  const predictedPdPercent = Number(
    ((catboostPdPercent + ebmPdPercent) / 2).toFixed(1)
  );
  const riskTier = resolveRiskTier(predictedPdPercent);

  const topPositive = shapContributions.filter((c) => c.direction === 'favorable').slice(0, 2);
  const topRisk = shapContributions.filter((c) => c.direction === 'risk').slice(0, 2);

  const executive = `${customer.fullName} is assessed under ${product.name} for ₹${requestedAmountInr.toLocaleString(
    'en-IN'
  )} over ${requestedTenureMonths} months, yielding an illustrative ${riskTier} rating (${predictedPdPercent}% predicted PD) and "${policyResult.overallStatus}" policy status. Primary risk-mitigating factors are ${
    topPositive.map((p) => `${p.feature} (${p.observedValue})`).join(' and ') ||
    'stable borrower profile'
  }${
    topRisk.length > 0
      ? `, partially offset by ${topRisk
          .map((r) => `${r.feature} (${r.observedValue})`)
          .join(' and ')}.`
      : '.'
  }`;

  const technical = `UI Preview Model Comparison: CatBoost PD = ${catboostPdPercent}% vs. EBM Glassbox PD = ${ebmPdPercent}% (base log-odds ${baseLogOdds.toFixed(
    2
  )}). Projected total FOIR stands at ${foir.toFixed(1)}% including an estimated monthly EMI of ₹${policyResult.estimatedMonthlyEmiInr.toLocaleString(
    'en-IN'
  )} at ${policyResult.indicativeInterestRate}% p.a. (${policyResult.rateTierLabel}).`;

  const conditions =
    policyResult.overallStatus === 'Eligible' && riskTier === 'Low Risk'
      ? 'No structural policy exceptions detected. Verify complete OCR-verified document sign-off prior to final disbursement.'
      : `Review required: ${
          policyResult.overallStatus !== 'Eligible'
            ? 'One or more policy thresholds triggered warning/failure; '
            : ''
        }consider tenure extension or verified co-applicant income to compress projected FOIR below ${product.eligibilityRules.maxTotalFoirPercent}%.`;

  return {
    caseId: caseId ?? `AV-ASM-${Math.floor(1000 + Math.random() * 8999)}`,
    customerId: customer.id,
    customerName: customer.fullName,
    productId: product.id,
    productName: product.name,
    requestedAmountInr,
    requestedTenureMonths,
    predictedPdPercent,
    catboostPdPercent,
    ebmPdPercent,
    riskTier,
    baseLogOdds,
    policyResult,
    shapContributions,
    narrativeSummaries: {
      executive,
      technical,
      conditions,
    },
    generatedAt: new Date().toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    }),
  };
}
