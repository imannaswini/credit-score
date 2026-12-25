import React from 'react';
import { Info } from 'lucide-react';
import { Alert, Badge, Card } from '../ui';
import type { LoanApprovalMlInputs } from '../../api';

interface ShapContributionChartProps {
  mlInputs: LoanApprovalMlInputs | null;
  hasAssessmentResult: boolean;
}

export const ShapContributionChart: React.FC<ShapContributionChartProps> = ({
  mlInputs,
  hasAssessmentResult,
}) => {
  const inputRows: Array<{ label: string; value: string }> = mlInputs
    ? [
        { label: 'Annual Income', value: `₹${mlInputs.income_annum.toLocaleString('en-IN')}` },
        { label: 'Requested Loan Amount', value: `₹${mlInputs.loan_amount.toLocaleString('en-IN')}` },
        { label: 'Loan Term', value: `${mlInputs.loan_term} yrs` },
        { label: 'Credit Score', value: String(mlInputs.cibil_score) },
        { label: 'Number of Dependents', value: String(mlInputs.no_of_dependents) },
        { label: 'Education', value: mlInputs.education },
        { label: 'Employment Status', value: mlInputs.self_employed === 'Yes' ? 'Self-Employed' : 'Salaried' },
        { label: 'Residential Property Value', value: `₹${mlInputs.residential_assets_value.toLocaleString('en-IN')}` },
        { label: 'Commercial Property Value', value: `₹${mlInputs.commercial_assets_value.toLocaleString('en-IN')}` },
        { label: 'Other Asset Value', value: `₹${mlInputs.luxury_assets_value.toLocaleString('en-IN')}` },
        { label: 'Available Bank Savings', value: `₹${mlInputs.bank_asset_value.toLocaleString('en-IN')}` },
      ]
    : [];

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      <Card className="xl:col-span-7 p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#ECEAE2]">
          <div>
            <h3 className="text-base font-semibold text-[#111C17]">
              Factors Affecting the Assessment
            </h3>
            <p className="text-xs text-[#5A6962]">
              Applicant-level breakdown of key risk and affordability drivers
            </p>
          </div>
          <Badge tone="neutral">Manual Review Required</Badge>
        </div>

        <Alert tone="info" title="Detailed Factor Analysis Unavailable">
          <span className="inline-flex items-start gap-1.5">
            <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <span>
              Individual factor-by-factor weighting is not available automatically for this
              assessment. Review the applicant&apos;s verified income, existing financial
              commitments, savings, credit score, and supporting documents directly.
            </span>
          </span>
        </Alert>

        {hasAssessmentResult && (
          <div className="rounded-xl bg-[#FAF9F5] border border-[#E2DFD5] p-4 space-y-2 text-xs">
            <p className="font-semibold text-[#111C17]">
              How to Interpret Assessment Results
            </p>
            <p className="text-[#36453E] leading-relaxed">
              The Repayment Assessment and Additional Risk Review reflect patterns observed in
              historical loan applications. They provide a supplementary suitability check only
              and do not represent a confirmed prediction of loan default or a guarantee of
              repayment.
            </p>
          </div>
        )}
      </Card>

      <Card className="xl:col-span-5 p-5 space-y-4">
        <div className="pb-3 border-b border-[#ECEAE2]">
          <h3 className="text-base font-semibold text-[#111C17]">
            Applicant Information Review
          </h3>
          <p className="text-xs text-[#5A6962]">
            Financial figures used for the repayment assessment
          </p>
        </div>

        {inputRows.length === 0 ? (
          <p className="text-xs text-[#5A6962]">
            Complete all required financial details and select &quot;Assess Repayment Risk&quot;
            to review the complete applicant summary.
          </p>
        ) : (
          <div className="divide-y divide-[#ECEAE2] text-xs">
            {inputRows.map((row) => (
              <div key={row.label} className="py-2 flex items-center justify-between gap-2">
                <span className="text-[#5A6962]">{row.label}</span>
                <span className="font-['JetBrains_Mono',monospace] font-semibold text-[#111C17] tabular-nums">
                  {row.value}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
};
