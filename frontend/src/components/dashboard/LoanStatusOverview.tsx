import React, { useMemo, useState } from 'react';
import { CheckCircle2, Search, XCircle } from 'lucide-react';
import { Badge, Card, EmptyState } from '../ui';
import { LoanApplicationStatus, LoanStatusRecord, RiskTierLabel } from '../../types/dashboard';
import { StatusTone } from '../../types/common';

interface LoanStatusOverviewProps {
  records: LoanStatusRecord[];
}

const STATUS_FILTERS: Array<'All' | LoanApplicationStatus> = [
  'All',
  'Approved',
  'Pending Review',
  'Docs Requested',
  'Rejected',
];

const STATUS_TONE: Record<LoanApplicationStatus, StatusTone> = {
  Approved: 'success',
  'Pending Review': 'forest',
  'Docs Requested': 'warning',
  Rejected: 'danger',
};

const RISK_TONE: Record<RiskTierLabel, StatusTone> = {
  'Low Risk': 'success',
  'Moderate Risk': 'forest',
  'Elevated Risk': 'warning',
  'High Risk': 'danger',
};

function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export const LoanStatusOverview: React.FC<LoanStatusOverviewProps> = ({ records }) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | LoanApplicationStatus>('All');

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return records.filter((item) => {
      const matchesStatus = statusFilter === 'All' || item.status === statusFilter;
      const matchesQuery =
        !q ||
        item.customerName.toLowerCase().includes(q) ||
        item.caseId.toLowerCase().includes(q) ||
        item.loanProduct.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [records, searchQuery, statusFilter]);

  return (
    <Card variant="default" padding="none" className="overflow-hidden">
      <div className="p-5 sm:p-6 border-b border-[#ECEAE2] space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#111C17]">
              Loan Status Overview
            </h2>
            <p className="text-xs text-[#5A6962] mt-0.5">
              Recent borrower applications, policy checks, and underwriting outcomes
            </p>
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="h-3.5 w-3.5 text-[#5A6962] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search case ID or customer..."
              className="w-full h-9 pl-8.5 pr-3 rounded-lg bg-[#FAF9F5] border border-[#E2DFD5] text-xs text-[#111C17] placeholder:text-[#7E8C85] focus:outline-none focus:border-[#14452F]"
            />
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {STATUS_FILTERS.map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                statusFilter === status
                  ? 'bg-[#14452F] text-white border-[#14452F]'
                  : 'bg-[#FAF9F5] text-[#36453E] border-[#E2DFD5] hover:border-[#CCC8BB]'
              }`}
            >
              {status}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="p-5">
          <EmptyState
            title="No matching loan cases"
            description="Clear your search filter or switch status filter to view all applications."
          />
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="sticky top-0 z-10 bg-surface-subtle border-b border-border-subtle text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-500">
                <th className="py-3 px-5">Case / Customer</th>
                <th className="py-3 px-4">Loan Product</th>
                <th className="py-3 px-4 text-right">Amount</th>
                <th className="py-3 px-4">Risk Tier</th>
                <th className="py-3 px-4">Policy</th>
                <th className="py-3 px-5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEAE2] text-xs">
              {filtered.map((row) => (
                <tr key={row.caseId} className="hover:bg-forest-50/60 transition-colors duration-150">
                  <td className="py-3.5 px-5">
                    <p className="font-semibold text-[#111C17]">{row.customerName}</p>
                    <p className="text-[11px] font-['JetBrains_Mono',monospace] text-[#5A6962] mt-0.5">
                      {row.caseId} &bull; {row.updatedAt}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 text-[#36453E] font-medium">
                    {row.loanProduct}
                  </td>
                  <td className="py-3.5 px-4 text-right font-semibold text-[#111C17] tabular-nums">
                    {formatInr(row.requestedAmountInr)}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-2">
                      <Badge tone={RISK_TONE[row.riskTier]}>{row.riskTier}</Badge>
                      <span className="text-[11px] text-[#5A6962] tabular-nums">
                        {row.predictedPdPercent}%
                      </span>
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    {row.policyEligible ? (
                      <span className="inline-flex items-center gap-1 text-[#176944] font-medium">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Eligible
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[#A93226] font-medium">
                        <XCircle className="h-3.5 w-3.5" />
                        Exception
                      </span>
                    )}
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <Badge tone={STATUS_TONE[row.status]} dot>
                      {row.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
};
