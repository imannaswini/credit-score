import React from 'react';
import { AlertTriangle, CheckCircle2, Info, Sparkles } from 'lucide-react';
import { Alert, Badge, Card } from '../ui';
import type { CustomerRecord } from '../../types/customer';
import type { PolicyEvaluationResult } from '../../types/loanProduct';

interface LlmExplanationCardProps {
  customer: CustomerRecord;
  policyResult: PolicyEvaluationResult;
}

export const LlmExplanationCard: React.FC<LlmExplanationCardProps> = ({
  customer,
  policyResult,
}) => {
  const empYears =
    customer.employmentYears !== null ? `${customer.employmentYears} yrs tenure` : 'Tenure not provided';
  const existingDebt =
    customer.financials.existingMonthlyDebtInr !== null
      ? `₹${customer.financials.existingMonthlyDebtInr.toLocaleString('en-IN')} / mo`
      : 'Not provided';
  const savings =
    customer.financials.liquidSavingsInr !== null
      ? `₹${customer.financials.liquidSavingsInr.toLocaleString('en-IN')}`
      : 'Not provided';
  const delinq =
    customer.creditHistory.delinquencies24m !== null
      ? `${customer.creditHistory.delinquencies24m} delinquency event(s) in 24 months`
      : 'Delinquency count not provided';

  const keyFactors = [
    {
      title: 'Income and employment stability',
      detail: `Monthly Net Income: ₹${customer.financials.monthlyIncomeInr.toLocaleString('en-IN')} • ${empYears}`,
    },
    {
      title: 'Existing financial commitments',
      detail: `Existing Monthly Debt: ${existingDebt} • Projected Monthly Debt-to-Income Ratio: ${policyResult.projectedTotalFoirPercent}%`,
    },
    {
      title: 'Available savings and assets',
      detail: `Available Bank Savings: ${savings}`,
    },
    {
      title: 'Credit repayment history',
      detail: `Credit Score: ${customer.creditHistory.bureauScore} (${customer.creditHistory.scoreBand}) • ${delinq}`,
    },
  ];

  return (
    <Card className="p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#ECEAE2]">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#E7F0EB] border border-[#CFE0D7] flex items-center justify-center">
            <Sparkles className="h-4.5 w-4.5 text-[#14452F]" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-[#111C17]">
              What Influences Repayment Ability?
            </h3>
            <p className="text-xs text-[#5A6962]">
              Core financial factors and bank lending policy checks for this application
            </p>
          </div>
        </div>
        <Badge tone="neutral">Standard Underwriting Review</Badge>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {keyFactors.map((factor) => (
          <div
            key={factor.title}
            className="rounded-xl border border-[#E2DFD5] bg-[#FAF9F5] p-3.5 space-y-1"
          >
            <p className="text-xs font-semibold text-[#111C17]">{factor.title}</p>
            <p className="text-[11px] text-[#5A6962] leading-relaxed">{factor.detail}</p>
          </div>
        ))}
      </div>

      <Alert tone="info" title="Detailed Factor Analysis Unavailable">
        <span className="inline-flex items-start gap-1.5">
          <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
          <span>
            Automated written underwriting commentary is unavailable in this workspace. Please
            verify all financial ratios, policy rules below, and supporting borrower documents
            before recommending approval.
          </span>
        </span>
      </Alert>

      <div className="space-y-2">
        <p className="text-xs font-semibold text-[#111C17]">
          Bank Lending Policy Checks ({policyResult.overallStatus})
        </p>
        <div className="divide-y divide-[#ECEAE2] rounded-xl border border-[#E2DFD5] bg-[#FAF9F5]">
          {policyResult.ruleChecks.map((check) => (
            <div
              key={check.id}
              className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
            >
              <div>
                <span className="font-semibold text-[#111C17]">
                  {check.id === 'foir'
                    ? 'Projected Monthly Debt-to-Income Ratio Ceiling'
                    : check.ruleName}
                </span>
                <span className="text-[#5A6962] block text-[11px]">
                  Required: {check.requirement} &bull; Observed: {check.observedValue}
                </span>
              </div>
              <Badge
                tone={
                  check.status === 'passed'
                    ? 'low'
                    : check.status === 'warning'
                    ? 'medium'
                    : 'high'
                }
              >
                {check.status === 'passed' ? (
                  <span className="inline-flex items-center gap-1">
                    <CheckCircle2 className="h-3 w-3" /> Passed
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1">
                    <AlertTriangle className="h-3 w-3" />{' '}
                    {check.status === 'warning' ? 'Warning' : 'Exception'}
                  </span>
                )}
              </Badge>
            </div>
          ))}
        </div>
      </div>
    </Card>
  );
};
