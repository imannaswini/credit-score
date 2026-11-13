import React from 'react';
import {
  Percent,
  ArrowRight,
  CheckCircle2,
} from 'lucide-react';
import { LoanProduct } from '../../types/loanProduct';

interface LoanProductCardProps {
  product: LoanProduct;
  bankAccent: string;
  onViewPolicy: (product: LoanProduct) => void;
  onStartAssessment: (product: LoanProduct) => void;
}

export const LoanProductCard: React.FC<LoanProductCardProps> = ({
  product,
  onViewPolicy,
  onStartAssessment,
}) => {
  return (
    <div className="group relative flex flex-col justify-between rounded-xl bg-white border border-[#E3E8EF] hover:border-[#1F5EFF]/50 shadow-card hover:shadow-md transition-all duration-200 p-5 overflow-hidden">
      {/* Top Header: Category & Sample Badge */}
      <div>
        <div className="flex items-center justify-between gap-2 mb-3">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-[#EBF1FF] text-[#1F5EFF] border border-[#1F5EFF]/20">
            <span className="w-1.5 h-1.5 rounded-full bg-[#1F5EFF]" />
            {product.category}
          </span>

          <span
            className="text-[10px] font-semibold px-2 py-0.5 rounded bg-[#FFF4E0] border border-[#B45F06]/30 text-[#B45F06]"
            title="Development sandbox policy. Real rates sync with core banking ALCO."
          >
            Sample Policy
          </span>
        </div>

        {/* Product Title */}
        <h3 className="text-base sm:text-lg font-bold font-['Manrope'] text-[#0F1C2E] leading-snug">
          {product.name}
        </h3>

        {/* Short Summary */}
        <p className="text-xs text-[#5B6B7F] mt-1.5 line-clamp-2 leading-relaxed">
          {product.summary}
        </p>

        {/* Prominent Interest Rate Box */}
        <div className="my-4 p-3.5 rounded-lg bg-[#F6F8FB] border border-[#E3E8EF] flex items-center justify-between">
          <div>
            <span className="text-[10px] uppercase font-bold tracking-wider text-[#5B6B7F] block">
              Annual Interest Rate
            </span>
            <div className="flex items-baseline gap-1 mt-0.5">
              <span className="text-xl sm:text-2xl font-black font-['Manrope'] text-[#0F1C2E] tracking-tight">
                {product.minInterestRate.toFixed(2)}% – {product.maxInterestRate.toFixed(2)}%
              </span>
              <span className="text-xs font-bold text-[#1F5EFF]">p.a.</span>
            </div>
            <span className="text-[11px] text-[#5B6B7F] block mt-0.5">
              {product.interestType} · {product.rateBenchmark}
            </span>
          </div>

          <div className="w-9 h-9 rounded-lg bg-[#EBF1FF] border border-[#1F5EFF]/20 flex items-center justify-center text-[#1F5EFF] shrink-0">
            <Percent size={17} />
          </div>
        </div>

        {/* Key Product Parameters Grid */}
        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="p-2.5 rounded-lg bg-[#F6F8FB] border border-[#E3E8EF]">
            <span className="text-[10px] text-[#5B6B7F] uppercase font-semibold block">
              Loan Amount Range
            </span>
            <span className="font-bold text-[#0F1C2E] text-xs mt-0.5 block truncate">
              {product.formattedAmountRange}
            </span>
          </div>

          <div className="p-2.5 rounded-lg bg-[#F6F8FB] border border-[#E3E8EF]">
            <span className="text-[10px] text-[#5B6B7F] uppercase font-semibold block">
              Available Tenure
            </span>
            <span className="font-bold text-[#0F1C2E] text-xs mt-0.5 block truncate">
              {product.tenureDisplay}
            </span>
          </div>

          <div className="p-2.5 rounded-lg bg-[#F6F8FB] border border-[#E3E8EF]">
            <span className="text-[10px] text-[#5B6B7F] uppercase font-semibold block">
              Processing Fee
            </span>
            <span className="text-[#0F1C2E] text-xs mt-0.5 block truncate" title={product.processingFee}>
              {product.processingFee}
            </span>
          </div>

          <div className="p-2.5 rounded-lg bg-[#F6F8FB] border border-[#E3E8EF]">
            <span className="text-[10px] text-[#5B6B7F] uppercase font-semibold block">
              Max LTV / Collateral
            </span>
            <span className="text-[#0F1C2E] text-xs mt-0.5 block truncate" title={product.maxLtv}>
              {product.maxLtv}
            </span>
          </div>
        </div>

        {/* Eligibility Highlights */}
        <div className="mt-3.5 space-y-1.5 pt-3 border-t border-[#E3E8EF] text-[11px] text-[#5B6B7F]">
          <span className="text-[10px] uppercase font-bold text-[#5B6B7F] block">
            Key Underwriting Criteria
          </span>
          {product.eligibilityCriteria.slice(0, 2).map((crit, idx) => (
            <div key={idx} className="flex items-start gap-1.5">
              <CheckCircle2 size={13} className="text-[#13806B] shrink-0 mt-0.5" />
              <span className="line-clamp-1 text-[#0F1C2E]">{crit}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Footer: Policy Version & Action Buttons */}
      <div className="pt-4 mt-4 border-t border-[#E3E8EF] space-y-3">
        <div className="flex items-center justify-between text-[11px] text-[#5B6B7F]">
          <span>Policy: <strong className="text-[#0F1C2E]">{product.policyVersion}</strong></span>
          <span>Effective: {product.effectiveDate}</span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onViewPolicy(product)}
            className="flex-1 px-3 py-2 rounded-lg bg-white hover:bg-[#F6F8FB] border border-[#E3E8EF] text-xs font-semibold text-[#0F1C2E] transition-colors text-center"
          >
            Policy Details
          </button>

          <button
            type="button"
            onClick={() => onStartAssessment(product)}
            className="flex-1 px-3 py-2 rounded-lg bg-[#1F5EFF] hover:bg-[#1749CC] text-white text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-xs"
          >
            <span>Start Assessment</span>
            <ArrowRight size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};
