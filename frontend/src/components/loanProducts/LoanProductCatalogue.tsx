import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { Badge, Card } from '../ui';
import { LoanCategory, LoanProduct } from '../../types/loanProduct';

interface LoanProductCatalogueProps {
  products: LoanProduct[];
  selectedProductId: string | null;
  onSelectProduct: (product: LoanProduct) => void;
}

const CATEGORIES: Array<'All' | LoanCategory> = [
  'All',
  'Home Loans',
  'Business Loans',
  'Personal Loans',
  'Vehicle Loans',
  'Education Loans',
];

function formatCompactInr(amount: number): string {
  if (amount >= 10000000) return `₹${(amount / 10000000).toFixed(1)} Cr`;
  if (amount >= 100000) return `₹${(amount / 100000).toFixed(1)} L`;
  return `₹${amount.toLocaleString('en-IN')}`;
}

export const LoanProductCatalogue: React.FC<LoanProductCatalogueProps> = ({
  products,
  selectedProductId,
  onSelectProduct,
}) => {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'All' | LoanCategory>('All');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      const catMatch = category === 'All' || p.category === category;
      const textMatch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.policyVersion.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q);
      return catMatch && textMatch;
    });
  }, [products, search, category]);

  return (
    <Card variant="default" padding="none" className="overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-[#ECEAE2] space-y-3.5">
        <div>
          <h2 className="text-sm font-semibold text-[#111C17]">
            Loan Product Catalogue ({filtered.length})
          </h2>
          <p className="text-[11px] text-[#5A6962]">
            Institution-approved lending facilities and underwriting policies
          </p>
        </div>

        <div className="relative">
          <Search className="h-3.5 w-3.5 text-[#5A6962] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search product or policy version..."
            className="w-full h-9 pl-8.5 pr-3 rounded-lg bg-[#FAF9F5] border border-[#E2DFD5] text-xs text-[#111C17] placeholder:text-[#7E8C85] focus:outline-none focus:border-[#14452F]"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                category === cat
                  ? 'bg-[#14452F] text-white border-[#14452F]'
                  : 'bg-[#FAF9F5] text-[#36453E] border-[#E2DFD5] hover:border-[#CCC8BB]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-8 text-center text-xs text-[#5A6962]">
          No loan products match the selected filter.
        </div>
      ) : (
        <div className="divide-y divide-[#ECEAE2]">
          {filtered.map((product) => {
            const isSelected = product.id === selectedProductId;
            return (
              <button
                key={product.id}
                type="button"
                onClick={() => onSelectProduct(product)}
                className={`w-full text-left p-4 space-y-2 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#F2F7F4] border-l-4 border-l-[#14452F]'
                    : 'bg-white hover:bg-[#FAF9F5]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#111C17] truncate">
                      {product.name}
                    </p>
                    <p className="text-[11px] font-['JetBrains_Mono',monospace] text-[#5A6962] mt-0.5">
                      {product.policyVersion}
                    </p>
                  </div>
                  <Badge tone="forest">{product.interestType}</Badge>
                </div>

                <div className="flex items-center justify-between text-[11px] text-[#5A6962]">
                  <span>
                    {product.minInterestRate}%–{product.maxInterestRate}% p.a.
                  </span>
                  <span className="font-semibold text-[#111C17] tabular-nums">
                    Up to {formatCompactInr(product.maxAmountInr)} &bull; CIBIL &ge;{' '}
                    {product.eligibilityRules.minBureauScore}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </Card>
  );
};
