import React, { useState, useMemo } from 'react';
import {
  Search,
  ArrowRight,
  Info,
  ShieldCheck,
} from 'lucide-react';
import { LoanProduct, LoanCategory, InterestType } from '../../types/loanProduct';
import { BankConfig } from '../../config/banks';
import { LoanProductCard } from './LoanProductCard';
import { LoanPolicyDetailModal } from './LoanPolicyDetailModal';

interface LoanProductsSectionProps {
  products: LoanProduct[];
  bank: BankConfig;
  onStartAssessment: (product: LoanProduct) => void;
  onNavigateToCatalogue?: () => void;
  showCatalogueLink?: boolean;
}

export const LoanProductsSection: React.FC<LoanProductsSectionProps> = ({
  products,
  bank,
  onStartAssessment,
  onNavigateToCatalogue,
  showCatalogueLink = true,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<'All' | LoanCategory>('All');
  const [selectedInterestType, setSelectedInterestType] = useState<'All' | InterestType>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeModalProduct, setActiveModalProduct] = useState<LoanProduct | null>(null);

  const categories: ('All' | LoanCategory)[] = [
    'All',
    'Home Loans',
    'Personal Loans',
    'Vehicle Loans',
    'Education Loans',
    'Business Loans',
  ];

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const matchCategory = selectedCategory === 'All' || p.category === selectedCategory;
      const matchInterest = selectedInterestType === 'All' || p.interestType === selectedInterestType;
      const matchSearch =
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.summary.toLowerCase().includes(searchQuery.toLowerCase()) ||
        p.policyVersion.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCategory && matchInterest && matchSearch;
    });
  }, [products, selectedCategory, selectedInterestType, searchQuery]);

  return (
    <section className="rounded-xl bg-white border border-[#E3E8EF] p-6 sm:p-8 shadow-card space-y-6">
      {/* Top Header & Bank Affiliation Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-[#E3E8EF]">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#EBF1FF] text-[#1F5EFF] border border-[#1F5EFF]/20">
              <span className="w-1.5 h-1.5 rounded-full bg-[#1F5EFF]" />
              Institutional Lending Suite
            </span>
            <span className="text-xs text-[#5B6B7F]">
              {bank.name} Policy Matrix
            </span>
          </div>

          <h2 className="text-2xl sm:text-3xl font-extrabold font-['Manrope'] text-[#0F1C2E] tracking-tight">
            Loan Products & Interest Rates
          </h2>
          <p className="text-xs sm:text-sm text-[#5B6B7F] max-w-2xl leading-relaxed">
            Bank-specific lending facilities, underwriting limits, and benchmark pricing. Select any
            product to inspect policy rules and initiate credit evaluation.
          </p>
        </div>

        {showCatalogueLink && onNavigateToCatalogue && (
          <button
            type="button"
            onClick={onNavigateToCatalogue}
            className="self-start md:self-auto inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white hover:bg-[#F6F8FB] border border-[#E3E8EF] text-xs font-semibold text-[#0F1C2E] transition-colors shadow-xs shrink-0"
          >
            <span>Open Loan Catalogue</span>
            <ArrowRight size={14} className="text-[#1F5EFF]" />
          </button>
        )}
      </div>

      {/* Filter Strip: Category Tabs + Search Input + Interest Type Filter */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
        {/* Category Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {categories.map((cat) => {
            const isActive = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition-all shrink-0 ${
                  isActive
                    ? 'bg-[#1F5EFF] text-white shadow-xs'
                    : 'bg-[#F6F8FB] text-[#5B6B7F] hover:text-[#0F1C2E] hover:bg-[#EBF1FF] border border-[#E3E8EF]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Search & Interest Type Controls */}
        <div className="flex items-center gap-2.5">
          <div className="relative flex-1 sm:w-64">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8896A6]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search products or policies..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-white border border-[#E3E8EF] text-xs text-[#0F1C2E] placeholder-[#8896A6] focus:outline-none focus:border-[#1F5EFF] transition-colors"
            />
          </div>

          <select
            value={selectedInterestType}
            onChange={(e) => setSelectedInterestType(e.target.value as any)}
            className="px-3 py-1.5 rounded-lg bg-white border border-[#E3E8EF] text-xs text-[#0F1C2E] focus:outline-none focus:border-[#1F5EFF] cursor-pointer"
          >
            <option value="All">All Rates (Fixed / Floating)</option>
            <option value="Fixed">Fixed Only</option>
            <option value="Floating">Floating Only</option>
            <option value="Hybrid (Fixed + Floating)">Hybrid Facility</option>
          </select>
        </div>
      </div>

      {/* Product Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredProducts.map((product) => (
          <LoanProductCard
            key={product.id}
            product={product}
            bankAccent={bank.accent}
            onViewPolicy={(p) => setActiveModalProduct(p)}
            onStartAssessment={(p) => onStartAssessment(p)}
          />
        ))}

        {filteredProducts.length === 0 && (
          <div className="col-span-full py-12 text-center space-y-2 rounded-xl bg-[#F6F8FB] border border-[#E3E8EF]">
            <Info size={28} className="mx-auto text-[#8896A6]" />
            <h4 className="text-sm font-bold text-[#0F1C2E]">No Loan Products Found</h4>
            <p className="text-xs text-[#5B6B7F] max-w-sm mx-auto">
              No products match your current search and filter criteria for {bank.name}.
            </p>
            <button
              onClick={() => {
                setSelectedCategory('All');
                setSelectedInterestType('All');
                setSearchQuery('');
              }}
              className="text-xs text-[#1F5EFF] hover:underline font-semibold mt-2"
            >
              Reset Filters
            </button>
          </div>
        )}
      </div>

      {/* Institutional Notice & Sandbox Labeling */}
      <div className="pt-4 border-t border-[#E3E8EF] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#5B6B7F]">
        <div className="flex items-center gap-2">
          <ShieldCheck size={15} className="text-[#13806B] shrink-0" />
          <span>
            Underwriting rates strictly isolated to <strong className="text-[#0F1C2E]">{bank.name}</strong>.
            AI Credit Risk Scoring runs independently of bank policy criteria.
          </span>
        </div>

        <span className="text-[11px] text-[#8896A6]">
          Environment: Sandbox ALCO Engine v2.4
        </span>
      </div>

      {/* Policy Details Inspection Modal */}
      <LoanPolicyDetailModal
        product={activeModalProduct}
        bank={bank}
        isOpen={Boolean(activeModalProduct)}
        onClose={() => setActiveModalProduct(null)}
        onStartAssessment={(p) => onStartAssessment(p)}
      />
    </section>
  );
};
