import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { Badge, Card } from '../ui';
import { LoanProduct } from '../../types/loanProduct';

interface LoanProductDetailsPanelProps {
  product: LoanProduct;
}

function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export const LoanProductDetailsPanel: React.FC<LoanProductDetailsPanelProps> = ({
  product,
}) => {
  const { eligibilityRules } = product;

  return (
    <Card variant="default" padding="md" className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#ECEAE2]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="forest">{product.category}</Badge>
            <span className="font-['JetBrains_Mono',monospace] text-xs text-[#5A6962]">
              {product.policyVersion}
            </span>
          </div>
          <h2 className="font-['Newsreader',Georgia,serif] text-2xl font-medium text-[#111C17]">
            {product.name}
          </h2>
          <p className="text-xs text-[#5A6962] leading-relaxed max-w-2xl">
            {product.summary}
          </p>
        </div>

        <Badge tone={product.collateralRequired ? 'warning' : 'success'}>
          {product.collateralRequired ? 'Secured Facility' : 'Unsecured Facility'}
        </Badge>
      </div>

      {/* Product Bounds */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3.5">
          <p className="text-[11px] text-[#5A6962]">Interest Rate Band</p>
          <p className="mt-1 text-base font-bold text-[#14452F] tabular-nums">
            {product.minInterestRate}% – {product.maxInterestRate}%
          </p>
          <p className="text-[10px] text-[#5A6962]">{product.interestType} p.a.</p>
        </div>

        <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3.5">
          <p className="text-[11px] text-[#5A6962]">Facility Amount Range</p>
          <p className="mt-1 text-xs font-bold text-[#111C17] tabular-nums">
            {formatInr(product.minAmountInr)}
          </p>
          <p className="text-[11px] text-[#5A6962] tabular-nums">
            to {formatInr(product.maxAmountInr)}
          </p>
        </div>

        <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3.5">
          <p className="text-[11px] text-[#5A6962]">Tenure Bounds</p>
          <p className="mt-1 text-base font-bold text-[#111C17] tabular-nums">
            {product.minTenureMonths}–{product.maxTenureMonths}
          </p>
          <p className="text-[10px] text-[#5A6962]">months</p>
        </div>

        <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3.5">
          <p className="text-[11px] text-[#5A6962]">Processing / LTV</p>
          <p className="mt-1 text-xs font-semibold text-[#111C17]">
            {product.maxLtvPercent ? `Max ${product.maxLtvPercent}% LTV` : 'No Collateral LTV'}
          </p>
          <p className="text-[10px] text-[#5A6962] truncate">{product.processingFeeNote}</p>
        </div>
      </div>

      {/* Eligibility Requirements Matrix */}
      <div className="space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#5A6962]">
          Published Eligibility Requirements
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
          <div className="rounded-xl border border-[#ECEAE2] bg-white p-3">
            <span className="text-[11px] text-[#5A6962] block">Min. CIBIL Score</span>
            <span className="font-semibold text-[#111C17]">
              {eligibilityRules.minBureauScore}
            </span>
          </div>
          <div className="rounded-xl border border-[#ECEAE2] bg-white p-3">
            <span className="text-[11px] text-[#5A6962] block">Min. Monthly Income</span>
            <span className="font-semibold text-[#111C17] tabular-nums">
              {formatInr(eligibilityRules.minMonthlyIncomeInr)}
            </span>
          </div>
          <div className="rounded-xl border border-[#ECEAE2] bg-white p-3">
            <span className="text-[11px] text-[#5A6962] block">Max. Total FOIR</span>
            <span className="font-semibold text-[#111C17]">
              {eligibilityRules.maxTotalFoirPercent}% of net income
            </span>
          </div>
          <div className="rounded-xl border border-[#ECEAE2] bg-white p-3">
            <span className="text-[11px] text-[#5A6962] block">Applicant Age</span>
            <span className="font-semibold text-[#111C17]">
              {eligibilityRules.minAge} – {eligibilityRules.maxAge} years
            </span>
          </div>
          <div className="rounded-xl border border-[#ECEAE2] bg-white p-3">
            <span className="text-[11px] text-[#5A6962] block">Min. Work Continuity</span>
            <span className="font-semibold text-[#111C17]">
              {eligibilityRules.minEmploymentYears} years
            </span>
          </div>
          <div className="rounded-xl border border-[#ECEAE2] bg-white p-3">
            <span className="text-[11px] text-[#5A6962] block">Permitted Segments</span>
            <span className="font-semibold text-[#111C17]">
              {eligibilityRules.allowedSegments.join(', ')}
            </span>
          </div>
        </div>
      </div>

      {/* Policy Notes */}
      <div className="rounded-xl bg-[#F4F2EB] border border-[#E2DFD5] p-4 space-y-1.5">
        <p className="text-xs font-semibold text-[#111C17] flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-[#14452F]" />
          Underwriting Policy Clauses
        </p>
        <ul className="list-disc pl-5 space-y-1 text-xs text-[#36453E]">
          {product.policyNotes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      </div>
    </Card>
  );
};
