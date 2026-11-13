import React, { useState, useMemo } from 'react';
import {
  Search,
  ShieldCheck,
} from 'lucide-react';
import { LoanProduct, LoanCategory, InterestType } from '../../types/loanProduct';
import { BankConfig } from '../../config/banks';
import { LoanProductCard } from './LoanProductCard';
import { LoanPolicyDetailModal } from './LoanPolicyDetailModal';

interface LoanCatalogueViewProps {
  products: LoanProduct[];
  bank: BankConfig;
  onStartAssessment: (product: LoanProduct) => void;
}

export const LoanCatalogueView: React.FC<LoanCatalogueViewProps> = ({
  products,
  bank,
  onStartAssessment,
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

  // Summary Metrics
  const floatingCount = products.filter((p) => p.interestType.includes('Floating')).length;
  const fixedCount = products.filter((p) => p.interestType.includes('Fixed')).length;

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      {/* Top Hero Banner in Light Theme */}
      <section
        className="relative overflow-hidden rounded-xl bg-white border border-[#E3E8EF] p-6 sm:p-8 shadow-card"
        style={{
          background: `radial-gradient(circle at 10% 20%, ${bank.accent}12 0%, transparent 50%), linear-gradient(135deg, ${bank.accent}06 0%, transparent 60%)`,
        }}
      >
        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white border border-[#E3E8EF] text-xs font-semibold text-[#1F5EFF] shadow-xs">
              <span className="w-2 h-2 rounded-full bg-[#1F5EFF]" />
              <span>{bank.name.toUpperCase()} LENDING CATALOGUE</span>
              <span className="text-[#8896A6]">•</span>
              <span className="text-[#5B6B7F]">Version 2026.4</span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold font-['Manrope'] text-[#0F1C2E] tracking-tight">
              Institutional Loan Products & Policy Matrix
            </h1>

            <p className="text-xs sm:text-sm text-[#5B6B7F] max-w-2xl leading-relaxed">
              Explore {bank.name}'s complete portfolio of lending solutions across retail mortgages,
              executive personal credit, commercial fleets, higher education, and corporate enterprise debt.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <div className="px-4 py-3 rounded-lg bg-white border border-[#E3E8EF] text-center shadow-xs">
              <span className="text-[10px] text-[#5B6B7F] uppercase font-bold block">
                Total Products
              </span>
              <span className="text-xl font-black text-[#0F1C2E] mt-0.5 block">
                {products.length}
              </span>
            </div>

            <div className="px-4 py-3 rounded-lg bg-white border border-[#E3E8EF] text-center shadow-xs">
              <span className="text-[10px] text-[#5B6B7F] uppercase font-bold block">
                Floating Facilities
              </span>
              <span className="text-xl font-black text-[#1F5EFF] mt-0.5 block">
                {floatingCount}
              </span>
            </div>

            <div className="px-4 py-3 rounded-lg bg-white border border-[#E3E8EF] text-center shadow-xs">
              <span className="text-[10px] text-[#5B6B7F] uppercase font-bold block">
                Fixed Facilities
              </span>
              <span className="text-xl font-black text-[#13806B] mt-0.5 block">
                {fixedCount}
              </span>
            </div>
          </div>
        </div>

        {/* Development Mode Advisory Notice */}
        <div className="relative z-10 mt-6 pt-4 border-t border-[#E3E8EF] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs text-[#5B6B7F]">
          <div className="flex items-center gap-2">
            <ShieldCheck size={15} className="text-[#13806B]" />
            <span>
              Lending policies are retrieved from the <strong>{bank.name} Core Banking ALCO Policy DB</strong>.
              All sandbox policies are flagged for development evaluation.
            </span>
          </div>

          <span className="text-xs font-semibold px-2 py-0.5 rounded bg-[#FFF4E0] border border-[#B45F06]/30 text-[#B45F06]">
            Sample Policy Configuration
          </span>
        </div>
      </section>

      {/* Filter Toolbar */}
      <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 p-4 rounded-xl bg-white border border-[#E3E8EF] shadow-card">
        {/* Category Pills */}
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

        {/* Search & Interest Filter */}
        <div className="flex items-center gap-2.5">
          <div className="relative flex-1 sm:w-64">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#8896A6]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search catalogue..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-white border border-[#E3E8EF] text-xs text-[#0F1C2E] placeholder-[#8896A6] focus:outline-none focus:border-[#1F5EFF] transition-colors"
            />
          </div>

          <select
            value={selectedInterestType}
            onChange={(e) => setSelectedInterestType(e.target.value as any)}
            className="px-3 py-1.5 rounded-lg bg-white border border-[#E3E8EF] text-xs text-[#0F1C2E] focus:outline-none focus:border-[#1F5EFF] cursor-pointer"
          >
            <option value="All">All Interest Rates</option>
            <option value="Fixed">Fixed Only</option>
            <option value="Floating">Floating Only</option>
            <option value="Hybrid (Fixed + Floating)">Hybrid Facilities</option>
          </select>
        </div>
      </div>

      {/* Grid of Light Theme Product Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {filteredProducts.map((product) => (
          <LoanProductCard
            key={product.id}
            product={product}
            bankAccent={bank.accent}
            onViewPolicy={(p) => setActiveModalProduct(p)}
            onStartAssessment={(p) => onStartAssessment(p)}
          />
        ))}
      </div>

      {/* Policy Details Inspection Modal */}
      <LoanPolicyDetailModal
        product={activeModalProduct}
        bank={bank}
        isOpen={Boolean(activeModalProduct)}
        onClose={() => setActiveModalProduct(null)}
        onStartAssessment={(p) => onStartAssessment(p)}
      />
    </div>
  );
};
