import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  ClipboardCheck,
  CreditCard,
  History,
  Landmark,
  MapPin,
  ShieldCheck,
} from 'lucide-react';
import { Badge, Button, Card } from '../ui';
import { CustomerRecord } from '../../types/customer';
import { LoanApplicationStatus, RiskTierLabel } from '../../types/dashboard';
import { StatusTone } from '../../types/common';

interface CustomerProfileViewProps {
  customer: CustomerRecord | null;
}

type ProfileTab = 'profile_financials' | 'credit_history' | 'assessment_history';

const DECISION_TONE: Record<LoanApplicationStatus, StatusTone> = {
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

export const CustomerProfileView: React.FC<CustomerProfileViewProps> = ({ customer }) => {
  const [activeTab, setActiveTab] = useState<ProfileTab>('profile_financials');

  if (!customer) {
    return (
      <Card variant="default" padding="lg" className="text-center py-16 space-y-2">
        <p className="text-sm font-semibold text-[#111C17]">No customer selected</p>
        <p className="text-xs text-[#5A6962]">
          Select a customer from the directory or register a new customer record.
        </p>
      </Card>
    );
  }

  const foirPercent =
    customer.financials.monthlyIncomeInr > 0 &&
    customer.financials.existingMonthlyDebtInr !== null
      ? (customer.financials.existingMonthlyDebtInr / customer.financials.monthlyIncomeInr) * 100
      : null;
  const netDisposableInr =
    customer.financials.existingMonthlyDebtInr !== null
      ? customer.financials.monthlyIncomeInr - customer.financials.existingMonthlyDebtInr
      : null;

  const bureauScoreTone: StatusTone =
    customer.creditHistory.bureauScore >= 750
      ? 'success'
      : customer.creditHistory.bureauScore >= 700
      ? 'forest'
      : customer.creditHistory.bureauScore >= 650
      ? 'warning'
      : 'danger';

  return (
    <div className="space-y-5">
      {/* Header Summary Card */}
      <Card variant="default" padding="md" className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="forest">{customer.segment}</Badge>
              <span className="font-['JetBrains_Mono',monospace] text-xs text-[#5A6962]">
                {customer.id}
              </span>
              <Badge tone={customer.kycStatus === 'Verified' ? 'success' : 'warning'} dot>
                KYC {customer.kycStatus}
              </Badge>
              {customer.syntheticProfile?.internalRiskSegment && (
                <Badge tone={RISK_TONE[customer.syntheticProfile.internalRiskSegment]}>
                  {customer.syntheticProfile.internalRiskSegment}
                </Badge>
              )}
            </div>
            <h2 className="font-['Newsreader',Georgia,serif] text-2xl font-medium text-[#111C17]">
              {customer.fullName}
            </h2>
            <p className="text-xs text-[#5A6962] flex flex-wrap items-center gap-x-3 gap-y-1">
              <span className="inline-flex items-center gap-1">
                <Building2 className="h-3.5 w-3.5" />
                {customer.employerOrEntity ?? 'Employer / Entity Not Provided'}
              </span>
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" />
                {customer.city ?? 'City Not Provided'}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link to="/dashboard/documents">
              <Button variant="outline" size="sm">
                View Documents
              </Button>
            </Link>
            <Link to="/dashboard/assessments">
              <Button
                variant="primary"
                size="sm"
                rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
              >
                Start Assessment
              </Button>
            </Link>
          </div>
        </div>

        {/* Sub-Navigation Tabs */}
        <div className="flex flex-wrap gap-1 pt-2 border-t border-[#ECEAE2]">
          {[
            {
              id: 'profile_financials' as const,
              label: 'Profile & Financials',
              icon: Landmark,
            },
            {
              id: 'credit_history' as const,
              label: 'Credit History',
              icon: CreditCard,
            },
            {
              id: 'assessment_history' as const,
              label: `Assessment History (${customer.assessmentHistory.length})`,
              icon: History,
            },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#E7F0EB] text-[#14452F] font-semibold'
                    : 'text-[#5A6962] hover:bg-[#FAF9F5] hover:text-[#111C17]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </Card>

      {/* TAB 1: Profile & Financial Information */}
      {activeTab === 'profile_financials' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
          <Card variant="default" padding="md" className="xl:col-span-5 space-y-4">
            <h3 className="text-sm font-semibold text-[#111C17] pb-2.5 border-b border-[#ECEAE2]">
              Customer Profile Details
            </h3>
            <dl className="grid grid-cols-2 gap-y-3.5 gap-x-4 text-xs">
              <div>
                <dt className="text-[11px] text-[#5A6962]">Age</dt>
                <dd className="font-semibold text-[#111C17] mt-0.5">
                  {customer.age !== null ? `${customer.age} yrs` : 'Not provided'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#5A6962]">Account Number</dt>
                <dd className="font-['JetBrains_Mono',monospace] font-semibold text-[#111C17] mt-0.5">
                  {customer.accountNumberMasked ?? 'Not provided'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#5A6962]">PAN (Masked)</dt>
                <dd className="font-['JetBrains_Mono',monospace] font-semibold text-[#111C17] mt-0.5">
                  {customer.panMasked ?? 'Not provided'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#5A6962]">Aadhaar Token</dt>
                <dd className="font-['JetBrains_Mono',monospace] font-semibold text-[#111C17] mt-0.5">
                  {customer.aadhaarLast4 ? `XXXX-XXXX-${customer.aadhaarLast4}` : 'Not provided'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#5A6962]">Work / Business Tenure</dt>
                <dd className="font-semibold text-[#111C17] mt-0.5">
                  {customer.employmentYears !== null ? `${customer.employmentYears} yrs` : 'Not provided'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] text-[#5A6962]">Bank Relationship</dt>
                <dd className="font-semibold text-[#111C17] mt-0.5">
                  {customer.relationshipYears !== null ? `${customer.relationshipYears} yrs` : 'Not provided'}
                </dd>
              </div>
              {customer.syntheticProfile && (
                <>
                  <div>
                    <dt className="text-[11px] text-[#5A6962]">Date of Birth</dt>
                    <dd className="font-semibold text-[#111C17] mt-0.5">
                      {customer.syntheticProfile.dateOfBirth ?? 'Not provided'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#5A6962]">Gender</dt>
                    <dd className="font-semibold text-[#111C17] mt-0.5">
                      {customer.syntheticProfile.gender ?? 'Not provided'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#5A6962]">State &amp; PIN</dt>
                    <dd className="font-semibold text-[#111C17] mt-0.5">
                      {customer.syntheticProfile.state || customer.syntheticProfile.pincode
                        ? `${customer.syntheticProfile.state ?? '—'} (${customer.syntheticProfile.pincode ?? '—'})`
                        : 'Not provided'}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[11px] text-[#5A6962]">Occupation</dt>
                    <dd className="font-semibold text-[#111C17] mt-0.5">
                      {customer.syntheticProfile.occupation ?? 'Not provided'}
                    </dd>
                  </div>
                </>
              )}
              <div className="col-span-2">
                <dt className="text-[11px] text-[#5A6962]">Contact</dt>
                <dd className="font-medium text-[#111C17] mt-0.5">
                  {customer.phone || customer.email
                    ? `${customer.phone ?? 'Phone unavailable'} • ${customer.email ?? 'Email unavailable'}`
                    : 'Not provided (Demo Dataset Record)'}
                </dd>
              </div>
            </dl>
            <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3 text-[11px] text-[#5A6962] flex items-start gap-2">
              <ShieldCheck className="h-4 w-4 text-[#14452F] shrink-0 mt-0.5" />
              <span>
                Customer profiles are maintained solely by authorized bank officers. No
                customer login credentials are created.
              </span>
            </div>
          </Card>

          <Card variant="default" padding="md" className="xl:col-span-7 space-y-4">
            <h3 className="text-sm font-semibold text-[#111C17] pb-2.5 border-b border-[#ECEAE2]">
              Financial Information &amp; Repayment Capacity
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3.5">
                <p className="text-[11px] text-[#5A6962]">Monthly Net Income</p>
                <p className="mt-1 text-xl font-bold text-[#111C17] tabular-nums">
                  {formatInr(customer.financials.monthlyIncomeInr)}
                </p>
                {customer.financials.annualIncomeInr != null && (
                  <p className="text-[11px] text-[#5A6962] tabular-nums">
                    Annual: {formatInr(customer.financials.annualIncomeInr)}
                  </p>
                )}
              </div>
              <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3.5">
                <p className="text-[11px] text-[#5A6962]">Existing Monthly Debt (EMIs)</p>
                <p className="mt-1 text-xl font-bold text-[#111C17] tabular-nums">
                  {customer.financials.existingMonthlyDebtInr !== null
                    ? formatInr(customer.financials.existingMonthlyDebtInr)
                    : 'Not provided'}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3.5">
                <p className="text-[11px] text-[#5A6962]">Net Monthly Disposable Income</p>
                <p className="mt-1 text-lg font-bold text-[#14452F] tabular-nums">
                  {netDisposableInr !== null ? formatInr(netDisposableInr) : 'Not provided'}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3.5">
                <p className="text-[11px] text-[#5A6962]">Declared Assets / Liquid Savings</p>
                <p className="mt-1 text-sm font-semibold text-[#111C17] tabular-nums">
                  {customer.financials.declaredAssetsInr !== null
                    ? formatInr(customer.financials.declaredAssetsInr)
                    : 'Not provided'}
                </p>
                <p className="text-[11px] text-[#5A6962] tabular-nums">
                  Liquid / Bank Balance:{' '}
                  {customer.financials.liquidSavingsInr !== null
                    ? formatInr(customer.financials.liquidSavingsInr)
                    : 'Not provided'}
                </p>
              </div>
            </div>

            {customer.syntheticProfile && (
              <div className="rounded-xl border border-[#ECEAE2] bg-[#FAF9F5] p-3.5 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5A6962]">
                    Synthetic Underwriting &amp; Proposed Loan Profile ({customer.syntheticProfile.dataSource})
                  </p>
                  {customer.syntheticProfile.employmentType && (
                    <span className="text-[11px] text-[#5A6962] capitalize">
                      {customer.syntheticProfile.employmentType}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-[11px]">
                  <div>
                    <span className="text-[#5A6962]">Additional Income:</span>{' '}
                    <strong className="text-[#111C17] tabular-nums">
                      {customer.syntheticProfile.additionalIncomeInr != null
                        ? `${formatInr(customer.syntheticProfile.additionalIncomeInr)}/mo`
                        : '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[#5A6962]">Monthly Expenses:</span>{' '}
                    <strong className="text-[#111C17] tabular-nums">
                      {customer.syntheticProfile.monthlyExpensesInr != null
                        ? `${formatInr(customer.syntheticProfile.monthlyExpensesInr)}/mo`
                        : '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[#5A6962]">Outstanding Debt:</span>{' '}
                    <strong className="text-[#111C17] tabular-nums">
                      {customer.syntheticProfile.outstandingDebtInr != null
                        ? formatInr(customer.syntheticProfile.outstandingDebtInr)
                        : '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[#5A6962]">Total Liabilities:</span>{' '}
                    <strong className="text-[#111C17] tabular-nums">
                      {customer.syntheticProfile.totalLiabilitiesInr != null
                        ? formatInr(customer.syntheticProfile.totalLiabilitiesInr)
                        : '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[#5A6962]">Debt-to-Income Ratio:</span>{' '}
                    <strong className="text-[#111C17] tabular-nums">
                      {customer.syntheticProfile.debtToIncomeRatio != null
                        ? customer.syntheticProfile.debtToIncomeRatio.toFixed(2)
                        : '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[#5A6962]">Proposed Post-EMI FOIR:</span>{' '}
                    <strong className="text-[#111C17] tabular-nums">
                      {customer.syntheticProfile.foir != null
                        ? `${(customer.syntheticProfile.foir * 100).toFixed(1)}%`
                        : '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[#5A6962]">Loan Product Type:</span>{' '}
                    <strong className="text-[#111C17]">
                      {customer.syntheticProfile.loanType ?? '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[#5A6962]">Requested Amount:</span>{' '}
                    <strong className="text-[#111C17] tabular-nums">
                      {customer.syntheticProfile.requestedLoanAmountInr != null
                        ? formatInr(customer.syntheticProfile.requestedLoanAmountInr)
                        : '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-[#5A6962]">Tenure / Purpose:</span>{' '}
                    <strong className="text-[#111C17]">
                      {customer.syntheticProfile.loanTenureMonths != null
                        ? `${customer.syntheticProfile.loanTenureMonths} mo`
                        : '—'}
                      {customer.syntheticProfile.loanPurpose
                        ? ` — ${customer.syntheticProfile.loanPurpose}`
                        : ''}
                    </strong>
                  </div>
                </div>
              </div>
            )}

            {/* FOIR Ratio Indicator */}
            <div className="rounded-xl border border-[#E2DFD5] bg-white p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-[#111C17]">
                  Existing Debt-to-Income (FOIR) Ratio
                </span>
                <span className="font-bold tabular-nums text-[#111C17]">
                  {foirPercent !== null ? `${foirPercent.toFixed(1)}%` : 'Not provided'}
                </span>
              </div>
              <div className="h-2.5 w-full rounded-full bg-[#ECEAE2] overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    foirPercent === null
                      ? 'bg-[#C5C2B7]'
                      : foirPercent <= 35
                      ? 'bg-[#14452F]'
                      : foirPercent <= 50
                      ? 'bg-[#9A5B13]'
                      : 'bg-[#A93226]'
                  }`}
                  style={{ width: `${foirPercent !== null ? Math.min(100, foirPercent) : 0}%` }}
                />
              </div>
              <p className="text-[11px] text-[#5A6962]">
                Institutional policy benchmark: &le; 40% preferred prior to proposed EMI;
                60% total ceiling.
              </p>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: Credit History */}
      {activeTab === 'credit_history' && (
        <div className="space-y-5">
          <Card variant="default" padding="md" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-[#ECEAE2]">
              <div>
                <h3 className="text-sm font-semibold text-[#111C17]">
                  Credit Bureau Summary ({customer.creditHistory.bureauProvider})
                </h3>
                <p className="text-xs text-[#5A6962]">
                  Bureau score, utilization, inquiry velocity, and active obligations
                </p>
              </div>
              <Badge tone={bureauScoreTone} dot>
                {customer.creditHistory.scoreBand}
              </Badge>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
              <div className="rounded-xl bg-[#F2F7F4] border border-[#CFE0D7] p-3.5">
                <p className="text-[11px] text-[#14452F] font-medium">Bureau Score</p>
                <p className="mt-1 text-2xl font-bold text-[#14452F] tabular-nums">
                  {customer.creditHistory.bureauScore}
                </p>
                <p className="text-[10px] text-[#5A6962]">Scale 300–900</p>
              </div>
              <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3.5">
                <p className="text-[11px] text-[#5A6962]">Active / Closed Lines</p>
                <p className="mt-1 text-lg font-bold text-[#111C17] tabular-nums">
                  {customer.creditHistory.activeAccounts ?? '—'} /{' '}
                  {customer.creditHistory.closedAccounts ?? '—'}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3.5">
                <p className="text-[11px] text-[#5A6962]">Credit Utilization</p>
                <p className="mt-1 text-lg font-bold text-[#111C17] tabular-nums">
                  {customer.creditHistory.creditUtilizationPercent !== null
                    ? `${customer.creditHistory.creditUtilizationPercent}%`
                    : '—'}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3.5">
                <p className="text-[11px] text-[#5A6962]">6-Month Inquiries</p>
                <p className="mt-1 text-lg font-bold text-[#111C17] tabular-nums">
                  {customer.creditHistory.recentInquiries6m ?? '—'}
                </p>
              </div>
              <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3.5">
                <p className="text-[11px] text-[#5A6962]">24M Delinquencies</p>
                <p
                  className={`mt-1 text-lg font-bold tabular-nums ${
                    (customer.creditHistory.delinquencies24m ?? 0) > 0
                      ? 'text-[#A93226]'
                      : 'text-[#176944]'
                  }`}
                >
                  {customer.creditHistory.delinquencies24m ?? '—'}
                </p>
              </div>
            </div>

            {customer.syntheticProfile?.repaymentHistory && (
              <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                <span className="text-[#5A6962]">Reported Repayment Conduct</span>
                <span className="font-semibold text-[#111C17]">
                  {customer.syntheticProfile.repaymentHistory}
                </span>
              </div>
            )}
          </Card>

          <Card variant="default" padding="none" className="overflow-hidden">
            <div className="px-5 py-4 border-b border-[#ECEAE2]">
              <h3 className="text-sm font-semibold text-[#111C17]">
                Reported Credit Facilities
              </h3>
            </div>
            {customer.creditHistory.facilities.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#5A6962]">
                No prior external credit facility lines recorded for this newly onboarded
                customer.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#FAF9F5] border-b border-[#ECEAE2] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5A6962]">
                      <th className="py-2.5 px-5">Facility Type</th>
                      <th className="py-2.5 px-4">Lender</th>
                      <th className="py-2.5 px-4 text-right">Sanctioned Limit</th>
                      <th className="py-2.5 px-4 text-right">Current Balance</th>
                      <th className="py-2.5 px-5 text-right">DPD Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#ECEAE2]">
                    {customer.creditHistory.facilities.map((line) => (
                      <tr key={line.id}>
                        <td className="py-3 px-5 font-semibold text-[#111C17]">
                          {line.facilityType}
                        </td>
                        <td className="py-3 px-4 text-[#5A6962]">{line.lenderType}</td>
                        <td className="py-3 px-4 text-right tabular-nums text-[#111C17]">
                          {formatInr(line.sanctionedLimitInr)}
                        </td>
                        <td className="py-3 px-4 text-right tabular-nums font-medium text-[#111C17]">
                          {formatInr(line.currentBalanceInr)}
                        </td>
                        <td className="py-3 px-5 text-right">
                          <Badge
                            tone={
                              line.dpdStatus === '000 (Standard)' ? 'success' : 'warning'
                            }
                          >
                            {line.dpdStatus}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 3: Assessment History */}
      {activeTab === 'assessment_history' && (
        <Card variant="default" padding="none" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-[#ECEAE2] flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#111C17]">
                AVENOR Credit Assessment History
              </h3>
              <p className="text-[11px] text-[#5A6962]">
                Historical risk predictions, officer remarks, and decisions
              </p>
            </div>
            <Link to="/dashboard/assessments">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<ClipboardCheck className="h-3.5 w-3.5" />}
              >
                New Assessment
              </Button>
            </Link>
          </div>

          {customer.assessmentHistory.length === 0 ? (
            <div className="p-10 text-center space-y-2.5">
              <p className="text-sm font-semibold text-[#111C17]">
                No assessments recorded yet
              </p>
              <p className="text-xs text-[#5A6962] max-w-md mx-auto">
                This customer profile was recently added. Upload borrower documents and run
                an explainable credit assessment to generate an audit record.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#ECEAE2]">
              {customer.assessmentHistory.map((entry) => (
                <div key={entry.caseId} className="p-5 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-['JetBrains_Mono',monospace] text-xs font-semibold text-[#111C17]">
                        {entry.caseId}
                      </span>
                      <Badge tone={RISK_TONE[entry.riskTier]}>
                        {entry.riskTier} ({entry.predictedPdPercent}% PD)
                      </Badge>
                      <Badge tone={DECISION_TONE[entry.decision]} dot>
                        {entry.decision}
                      </Badge>
                    </div>
                    <span className="text-[11px] text-[#5A6962]">{entry.date}</span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#111C17]">
                      {entry.loanProduct} — {formatInr(entry.requestedAmountInr)}
                    </span>
                    <span className="text-[#5A6962]">Assessed by {entry.assessedBy}</span>
                  </div>

                  <p className="text-xs text-[#5A6962] bg-[#FAF9F5] border border-[#ECEAE2] rounded-lg px-3 py-2">
                    <strong className="text-[#111C17]">Officer Remarks:</strong>{' '}
                    {entry.remarks}
                  </p>
                </div>
              ))}
            </div>
          )}
        </Card>
      )}
    </div>
  );
};
