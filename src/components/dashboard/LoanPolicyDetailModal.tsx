import React from 'react';
import {
  X,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react';
import { LoanProduct } from '../../types/loanProduct';
import { BankConfig } from '../../config/banks';

interface LoanPolicyDetailModalProps {
  product: LoanProduct | null;
  bank: BankConfig;
  isOpen: boolean;
  onClose: () => void;
  onStartAssessment: (product: LoanProduct) => void;
}

export const LoanPolicyDetailModal: React.FC<LoanPolicyDetailModalProps> = ({
  product,
  bank,
  isOpen,
  onClose,
  onStartAssessment,
}) => {
  if (!isOpen || !product) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-xs animate-in fade-in"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="relative max-w-3xl w-full max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-[#E3E8EF] shadow-elevated text-[#0F1C2E] p-6 sm:p-8 space-y-6">
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E3E8EF]">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#EBF1FF] text-[#1F5EFF] border border-[#1F5EFF]/20">
                {product.category}
              </span>
              <span className="text-xs text-[#5B6B7F]">
                {bank.name} Underwriting Framework
              </span>
            </div>

            <h2 className="text-xl sm:text-2xl font-black font-['Manrope'] text-[#0F1C2E]">
              {product.name}
            </h2>
            <p className="text-xs text-[#5B6B7F] max-w-2xl leading-relaxed">
              {product.summary}
            </p>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#8896A6] hover:text-[#0F1C2E] hover:bg-[#F6F8FB] transition-colors shrink-0"
            title="Close Policy Sheet"
          >
            <X size={20} />
          </button>
        </div>

        {/* Development Mode Notice Box */}
        <div className="p-3.5 rounded-xl bg-[#FFF4E0] border border-[#B45F06]/30 text-[#B45F06] text-xs flex items-start gap-3">
          <AlertTriangle size={18} className="shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <strong className="block font-bold">
              Development Benchmark Policy (Sandbox Environment)
            </strong>
            <span className="text-xs text-[#0F1C2E]">
              {product.sampleDataDisclaimer}
            </span>
          </div>
        </div>

        {/* Core Interest Rate & Facility Matrix */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="p-4 rounded-xl bg-[#F6F8FB] border border-[#E3E8EF]">
            <span className="text-[10px] text-[#5B6B7F] uppercase font-bold tracking-wider block">
              Annual Interest Rate
            </span>
            <div className="text-2xl font-black font-['Manrope'] text-[#0F1C2E] mt-1">
              {product.minInterestRate.toFixed(2)}% – {product.maxInterestRate.toFixed(2)}%
            </div>
            <span className="text-xs text-[#1F5EFF] font-semibold block mt-0.5">
              {product.interestType} Facility
            </span>
            <span className="text-[11px] text-[#5B6B7F] block mt-1">
              Benchmark: {product.rateBenchmark}
            </span>
          </div>

          <div className="p-4 rounded-xl bg-[#F6F8FB] border border-[#E3E8EF]">
            <span className="text-[10px] text-[#5B6B7F] uppercase font-bold tracking-wider block">
              Loan Amount Ceiling
            </span>
            <div className="text-2xl font-black font-['Manrope'] text-[#0F1C2E] mt-1">
              {product.formattedAmountRange}
            </div>
            <span className="text-xs text-[#1F5EFF] font-semibold block mt-0.5">
              Currency: {product.currency} INR (Indian Rupees)
            </span>
            <span className="text-[11px] text-[#5B6B7F] block mt-1">
              Max LTV: {product.maxLtv}
            </span>
          </div>

          <div className="p-4 rounded-xl bg-[#F6F8FB] border border-[#E3E8EF]">
            <span className="text-[10px] text-[#5B6B7F] uppercase font-bold tracking-wider block">
              Repayment Tenure
            </span>
            <div className="text-xl font-black font-['Manrope'] text-[#0F1C2E] mt-1">
              {product.tenureDisplay}
            </div>
            <span className="text-xs text-[#13806B] font-semibold block mt-0.5">
              Amortisation: Monthly EMI
            </span>
            <span className="text-[11px] text-[#5B6B7F] block mt-1">
              Prepayment: {product.prepaymentCharges}
            </span>
          </div>
        </div>

        {/* Detailed Underwriting Eligibility Criteria */}
        <div className="space-y-3">
          <h4 className="text-xs uppercase font-extrabold tracking-wider text-[#5B6B7F] flex items-center gap-1.5">
            <ShieldCheck size={14} className="text-[#1F5EFF]" />
            <span>Bank Underwriting Eligibility Matrix</span>
          </h4>

          <div className="rounded-xl bg-[#F6F8FB] border border-[#E3E8EF] p-4 space-y-2.5">
            {product.eligibilityCriteria.map((criterion, idx) => (
              <div key={idx} className="flex items-start gap-2.5 text-xs text-[#0F1C2E]">
                <CheckCircle2 size={15} className="text-[#13806B] shrink-0 mt-0.5" />
                <span>{criterion}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Fee Schedule & Documentation Requirements */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="p-4 rounded-xl bg-[#F6F8FB] border border-[#E3E8EF] space-y-2">
            <span className="text-[10px] uppercase font-bold text-[#5B6B7F] block">
              Fees & Surcharges
            </span>
            <div className="space-y-1.5 text-[#0F1C2E]">
              <div>
                <strong className="text-[#0F1C2E] block">Processing Fee:</strong>
                <span className="text-[#5B6B7F]">{product.processingFee}</span>
              </div>
              <div>
                <strong className="text-[#0F1C2E] block">Foreclosure / Prepayment:</strong>
                <span className="text-[#5B6B7F]">{product.prepaymentCharges}</span>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[#F6F8FB] border border-[#E3E8EF] space-y-2">
            <span className="text-[10px] uppercase font-bold text-[#5B6B7F] block">
              Required Documentation
            </span>
            <ul className="space-y-1 text-[#5B6B7F] list-disc list-inside">
              {product.requiredDocuments.map((doc, i) => (
                <li key={i} className="truncate">{doc}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Institutional Governance Footer */}
        <div className="p-3.5 rounded-xl bg-[#F6F8FB] border border-[#E3E8EF] flex flex-wrap items-center justify-between gap-3 text-xs text-[#5B6B7F]">
          <div className="flex items-center gap-4 text-[11px]">
            <span>Policy: <strong className="text-[#0F1C2E]">{product.policyVersion}</strong></span>
            <span>Effective: <strong className="text-[#0F1C2E]">{product.effectiveDate}</strong></span>
            <span>Review: <strong className="text-[#0F1C2E]">{product.reviewFrequency}</strong></span>
          </div>

          <span className="text-[11px] text-[#8896A6]">
            Governed by {bank.name} ALCO Committee
          </span>
        </div>

        {/* Action Button Bar */}
        <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#E3E8EF]">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2.5 rounded-lg bg-white hover:bg-[#F6F8FB] border border-[#E3E8EF] text-xs font-semibold text-[#0F1C2E] transition-colors"
          >
            Close
          </button>

          <button
            type="button"
            onClick={() => {
              onClose();
              onStartAssessment(product);
            }}
            className="px-6 py-2.5 rounded-lg bg-[#1F5EFF] hover:bg-[#1749CC] text-white text-xs font-bold transition-colors flex items-center gap-2 shadow-xs"
          >
            <span>Start Assessment with this Policy</span>
            <ArrowRight size={15} />
          </button>
        </div>
      </div>
    </div>
  );
};
