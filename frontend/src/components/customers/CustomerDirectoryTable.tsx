import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, RefreshCw, Search, UserPlus } from 'lucide-react';
import { Badge, Button, Card } from '../ui';
import {
  CustomerKycStatus,
  CustomerRecord,
  CustomerSegment,
  CustomerSourceType,
  SyntheticRiskSegment,
} from '../../types/customer';
import { StatusTone } from '../../types/common';

interface CustomerDirectoryTableProps {
  customers: CustomerRecord[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  isLoading: boolean;
  search: string;
  segmentFilter: '' | CustomerSegment;
  riskSegmentFilter: '' | SyntheticRiskSegment;
  sourceTypeFilter: '' | CustomerSourceType;
  selectedCustomerId: string | null;
  onSelectCustomer: (customer: CustomerRecord) => void;
  onOpenRegistration: () => void;
  onSearchChange: (search: string) => void;
  onSegmentFilterChange: (segment: '' | CustomerSegment) => void;
  onRiskSegmentFilterChange: (riskSegment: '' | SyntheticRiskSegment) => void;
  onSourceTypeFilterChange: (sourceType: '' | CustomerSourceType) => void;
  onPageChange: (page: number) => void;
  onPageSizeChange: (pageSize: number) => void;
  onResetFilters: () => void;
}

const SEGMENT_FILTERS: Array<{ value: '' | CustomerSegment; label: string }> = [
  { value: '', label: 'All' },
  { value: 'Retail Salaried', label: 'Retail Salaried' },
  { value: 'Self-Employed Professional', label: 'Self-Employed' },
  { value: 'MSME / Corporate', label: 'MSME / Corporate' },
];

const RISK_OPTIONS: Array<{ value: '' | SyntheticRiskSegment; label: string }> = [
  { value: '', label: 'All Risk Tiers' },
  { value: 'Low Risk', label: 'Low Risk' },
  { value: 'Moderate Risk', label: 'Moderate Risk' },
  { value: 'Elevated Risk', label: 'Elevated Risk' },
  { value: 'High Risk', label: 'High Risk' },
];

const SOURCE_OPTIONS: Array<{ value: '' | CustomerSourceType; label: string }> = [
  { value: '', label: 'All Sources' },
  { value: 'dataset_demo', label: 'Synthetic Demo' },
  { value: 'employee_registered', label: 'Officer Registered' },
];

const KYC_TONE: Record<CustomerKycStatus, StatusTone> = {
  Verified: 'success',
  'Pending Update': 'warning',
  Incomplete: 'danger',
};

function formatInr(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(amount);
}

export const CustomerDirectoryTable: React.FC<CustomerDirectoryTableProps> = ({
  customers,
  total,
  page,
  pageSize,
  totalPages,
  isLoading,
  search,
  segmentFilter,
  riskSegmentFilter,
  sourceTypeFilter,
  selectedCustomerId,
  onSelectCustomer,
  onOpenRegistration,
  onSearchChange,
  onSegmentFilterChange,
  onRiskSegmentFilterChange,
  onSourceTypeFilterChange,
  onPageChange,
  onPageSizeChange,
  onResetFilters,
}) => {
  const [searchInput, setSearchInput] = useState(search);
  const onSearchChangeRef = useRef(onSearchChange);

  useEffect(() => {
    onSearchChangeRef.current = onSearchChange;
  }, [onSearchChange]);

  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  useEffect(() => {
    const handle = window.setTimeout(() => {
      if (searchInput !== search) {
        onSearchChangeRef.current(searchInput);
      }
    }, 300);
    return () => window.clearTimeout(handle);
  }, [searchInput, search]);

  return (
    <Card variant="default" padding="none" className="overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-[#ECEAE2] space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-[#111C17]">
                Customer Directory ({total.toLocaleString('en-IN')})
              </h2>
              {isLoading && (
                <span
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#14452F]"
                  aria-live="polite"
                >
                  <RefreshCw className="h-3 w-3 animate-spin" />
                  <span>Updating...</span>
                </span>
              )}
            </div>
            <p className="text-[11px] text-[#5A6962]">
              Showing {customers.length} of {total.toLocaleString('en-IN')} bank-scoped records
            </p>
          </div>
          <Button
            variant="primary"
            onClick={onOpenRegistration}
          >
            <UserPlus className="h-3.5 w-3.5" />
            <span>Register</span>
          </Button>
        </div>

        <div className="relative">
          <Search className="h-3.5 w-3.5 text-[#5A6962] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search name, CUST ID, PAN, city..."
            aria-label="Search bank customer records"
            className="w-full h-9 pl-8.5 pr-3 rounded-lg bg-[#FAF9F5] border border-[#E2DFD5] text-xs text-[#111C17] placeholder:text-[#7E8C85] focus:outline-none focus:border-[#14452F]"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {SEGMENT_FILTERS.map((seg) => (
            <button
              key={seg.value || 'all'}
              type="button"
              onClick={() => onSegmentFilterChange(seg.value)}
              className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                segmentFilter === seg.value
                  ? 'bg-[#14452F] text-white border-[#14452F]'
                  : 'bg-[#FAF9F5] text-[#36453E] border-[#E2DFD5] hover:border-[#CCC8BB]'
              }`}
            >
              {seg.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <select
            value={riskSegmentFilter}
            onChange={(e) =>
              onRiskSegmentFilterChange(e.target.value as '' | SyntheticRiskSegment)
            }
            aria-label="Filter by risk segment"
            className="h-8 rounded-lg bg-[#FAF9F5] border border-[#E2DFD5] px-2 text-[11px] text-[#111C17] focus:outline-none focus:border-[#14452F]"
          >
            {RISK_OPTIONS.map((opt) => (
              <option key={opt.value || 'all-risk'} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <select
            value={sourceTypeFilter}
            onChange={(e) =>
              onSourceTypeFilterChange(e.target.value as '' | CustomerSourceType)
            }
            aria-label="Filter by source type"
            className="h-8 rounded-lg bg-[#FAF9F5] border border-[#E2DFD5] px-2 text-[11px] text-[#111C17] focus:outline-none focus:border-[#14452F]"
          >
            {SOURCE_OPTIONS.map((opt) => (
              <option key={opt.value || 'all-sources'} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {customers.length === 0 ? (
        <div className="p-8 text-center space-y-2">
          <p className="text-xs font-semibold text-[#111C17]">
            {isLoading ? 'Loading matching customers...' : 'No customers found'}
          </p>
          <p className="text-[11px] text-[#5A6962]">
            Adjust your search criteria or register a new customer record.
          </p>
          <Button
            variant="secondary"
            onClick={() => {
              setSearchInput('');
              onResetFilters();
            }}
          >
            Reset Filters
          </Button>
        </div>
      ) : (
        <div className="divide-y divide-[#ECEAE2] max-h-[600px] overflow-y-auto">
          {customers.map((customer) => {
            const isSelected = customer.id === selectedCustomerId;
            return (
              <button
                key={customer.id}
                type="button"
                onClick={() => onSelectCustomer(customer)}
                className={`w-full text-left p-4 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#F2F7F4] border-l-4 border-l-[#14452F]'
                    : 'bg-white hover:bg-[#FAF9F5]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#111C17] truncate">
                      {customer.fullName}
                    </p>
                    <p className="text-[11px] font-['JetBrains_Mono',monospace] text-[#5A6962] mt-0.5">
                      {customer.id} &bull; {customer.panMasked ?? 'Dataset Demo'}
                    </p>
                  </div>
                  <Badge tone={KYC_TONE[customer.kycStatus]}>{customer.kycStatus}</Badge>
                </div>

                <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5A6962]">
                  <span>
                    {customer.segment} &bull; {customer.city ?? 'City N/A'}
                  </span>
                  <span className="font-semibold text-[#111C17] tabular-nums">
                    {formatInr(customer.financials.monthlyIncomeInr)}/mo &bull; CIBIL{' '}
                    {customer.creditHistory.bureauScore}
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      <div className="px-4 py-3 bg-[#FAF9F5] border-t border-[#ECEAE2] flex flex-wrap items-center justify-between gap-2 text-[11px]">
        <div className="flex items-center gap-2 text-[#5A6962]">
          <span>Rows</span>
          <select
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            aria-label="Page size"
            className="h-7 rounded-md bg-white border border-[#E2DFD5] px-1.5 text-[11px] text-[#111C17] focus:outline-none focus:border-[#14452F]"
          >
            {[25, 50, 100, 200].map((size) => (
              <option key={size} value={size}>
                {size}
              </option>
            ))}
          </select>
          <span className="tabular-nums">
            Page {page} of {Math.max(1, totalPages)}
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={isLoading || page <= 1}
            onClick={() => onPageChange(Math.max(1, page - 1))}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#E2DFD5] bg-white text-[#111C17] hover:bg-[#F4F2EB] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
            aria-label="Previous customer page"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>Prev</span>
          </button>
          <button
            type="button"
            disabled={isLoading || totalPages === 0 || page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#E2DFD5] bg-white text-[#111C17] hover:bg-[#F4F2EB] disabled:opacity-45 cursor-pointer disabled:cursor-not-allowed"
            aria-label="Next customer page"
          >
            <span>Next</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </Card>
  );
};
