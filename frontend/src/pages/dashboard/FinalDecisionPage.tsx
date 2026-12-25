import React, { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { Search } from 'lucide-react';
import { Alert, Badge, Card } from '../../components/ui';
import { WorkspaceShell } from '../../components/dashboard/WorkspaceShell';
import { DecisionActionPanel } from '../../components/decisions/DecisionActionPanel';
import { DecisionHistoryTable } from '../../components/decisions/DecisionHistoryTable';
import { useWorkspace } from '../../context/WorkspaceContext';
import { LoanApplicationStatus } from '../../types/dashboard';

const STATUS_FILTERS: Array<'All' | LoanApplicationStatus> = [
  'All',
  'Pending Review',
  'Docs Requested',
  'Approved',
  'Rejected',
];

const DECISION_TONE: Record<LoanApplicationStatus, 'low' | 'medium' | 'high' | 'neutral'> = {
  Approved: 'low',
  'Pending Review': 'neutral',
  'Docs Requested': 'medium',
  Rejected: 'high',
};

export const FinalDecisionPage: React.FC = () => {
  const location = useLocation();
  const routeState = (location.state as { highlightCaseId?: string } | null) ?? null;

  const {
    dataset,
    notifications,
    markAllNotificationsRead,
    customers,
    assessments,
    assessmentsLoading,
    assessmentsError,
    submitFinalDecision,
  } = useWorkspace();

  const [statusFilter, setStatusFilter] = useState<'All' | LoanApplicationStatus>('All');
  const [search, setSearch] = useState('');
  const [selectedCaseId, setSelectedCaseId] = useState<string>(
    routeState?.highlightCaseId ?? assessments[0]?.caseId ?? ''
  );
  const [confirmationBanner, setConfirmationBanner] = useState('');

  useEffect(() => {
    if (routeState?.highlightCaseId) {
      setSelectedCaseId(routeState.highlightCaseId);
    }
  }, [routeState?.highlightCaseId]);

  const filteredCases = useMemo(() => {
    const q = search.trim().toLowerCase();
    return assessments.filter((c) => {
      const statusOk = statusFilter === 'All' || c.decisionStatus === statusFilter;
      const queryOk =
        !q ||
        c.caseId.toLowerCase().includes(q) ||
        c.customerName.toLowerCase().includes(q) ||
        c.productName.toLowerCase().includes(q);
      return statusOk && queryOk;
    });
  }, [assessments, statusFilter, search]);

  useEffect(() => {
    if (!assessments.some((c) => c.caseId === selectedCaseId)) {
      setSelectedCaseId(assessments[0]?.caseId ?? '');
    }
  }, [assessments, selectedCaseId]);

  const activeCase =
    assessments.find((c) => c.caseId === selectedCaseId) ?? assessments[0] ?? null;

  const activeCustomer = customers.find((c) => c.id === activeCase?.customerId);

  return (
    <WorkspaceShell
      dataset={dataset}
      notifications={notifications}
      onMarkAllRead={markAllNotificationsRead}
      pageTitle="Final Decisions"
      pageSubtitle={
        dataset
          ? `${dataset.bankName} — Persisted sanction review, audit remarks, and decision history`
          : undefined
      }
    >
      <div className="max-w-7xl mx-auto space-y-6">
        {confirmationBanner && (
          <Alert tone="success" title="Decision Persisted">
            {confirmationBanner}
          </Alert>
        )}

        {assessmentsError && (
          <Alert tone="error" title="Unable to Load Assessments">
            {assessmentsError}
          </Alert>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Queue Sidebar */}
          <Card className="lg:col-span-4 p-0 overflow-hidden">
            <div className="p-4 border-b border-[#ECEAE2] space-y-3">
              <div className="relative">
                <Search className="h-4 w-4 text-[#7E8C85] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Filter cases, customers..."
                  className="w-full h-9 pl-9 pr-3 rounded-lg bg-[#FAF9F5] border border-[#E2DFD5] text-xs text-[#111C17] focus:outline-none focus:border-[#14452F]"
                />
              </div>

              <div className="flex flex-wrap gap-1.5">
                {STATUS_FILTERS.map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setStatusFilter(st)}
                    className={`px-2.5 py-1 rounded-full text-[11px] font-medium border transition-colors cursor-pointer ${
                      statusFilter === st
                        ? 'bg-[#14452F] text-white border-[#14452F]'
                        : 'bg-white text-[#36453E] border-[#E2DFD5]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {assessmentsLoading && filteredCases.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#5A6962]">
                Loading persisted assessments...
              </div>
            ) : filteredCases.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#5A6962]">
                No assessment cases match the active filter.
              </div>
            ) : (
              <div className="divide-y divide-[#ECEAE2] max-h-[520px] overflow-y-auto">
                {filteredCases.map((item) => {
                  const selected = item.caseId === activeCase?.caseId;
                  return (
                    <button
                      key={item.caseId}
                      type="button"
                      onClick={() => {
                        setSelectedCaseId(item.caseId);
                        setConfirmationBanner('');
                      }}
                      className={`w-full text-left p-4 space-y-2 transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#F2F7F4] border-l-4 border-l-[#14452F]'
                          : 'bg-white hover:bg-[#FAF9F5]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-[#111C17] truncate">
                            {item.customerName}
                          </p>
                          <p className="text-[11px] font-['JetBrains_Mono',monospace] text-[#5A6962]">
                            {item.caseId}
                          </p>
                        </div>
                        <Badge tone={DECISION_TONE[item.decisionStatus]}>
                          {item.decisionStatus}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[#5A6962]">
                        <span className="truncate">{item.productName}</span>
                        <span className="font-semibold text-[#111C17] tabular-nums shrink-0">
                          {item.catboostPredictedStatus === 'Approved' ? 'Favorable' : 'Caution'} ({item.catboostApprovalProbability.toFixed(3)})
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Right Review & Action Pane */}
          <div className="lg:col-span-8 space-y-6">
            {activeCase ? (
              <>
                <Card className="p-5 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#ECEAE2]">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-['JetBrains_Mono',monospace] text-xs font-semibold text-[#14452F]">
                          {activeCase.caseId}
                        </span>
                        <Badge tone="medium">
                          Historical Assessment Reference
                        </Badge>
                        <Badge tone={DECISION_TONE[activeCase.decisionStatus]}>
                          {activeCase.decisionStatus}
                        </Badge>
                      </div>
                      <h2 className="mt-1.5 font-['Newsreader',Georgia,serif] text-2xl font-medium text-[#111C17]">
                        {activeCase.customerName}
                      </h2>
                      <p className="text-xs text-[#5A6962]">
                        {activeCase.productName} &bull; Assessed by{' '}
                        {activeCase.assessedByName} ({activeCase.assessedByEmployeeId})
                        {activeCase.decidedByEmployeeId && activeCase.decidedAt
                          ? ` • Decision by ${activeCase.decidedByEmployeeId} on ${new Date(activeCase.decidedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}`
                          : ''}
                      </p>
                    </div>
                  </div>

                  <Alert tone="info" title="Historical Assessment Reference">
                    Historical assessment figures reflect patterns from past loan applications
                    as an indicative reference only — they are not a probability of loan
                    default or a final lending decision.
                  </Alert>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3">
                      <span className="text-[11px] text-[#5A6962] block">
                        Requested Amount
                      </span>
                      <span className="mt-1 font-bold text-[#111C17] tabular-nums block">
                        ₹{activeCase.requestedAmountInr.toLocaleString('en-IN')}
                      </span>
                      <span className="text-[10px] text-[#5A6962] block mt-0.5">
                        Tenure: {activeCase.requestedTenureMonths} months
                      </span>
                    </div>
                    <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3">
                      <span className="text-[11px] text-[#5A6962] block">
                        Repayment Assessment
                      </span>
                      <span className="mt-1 font-bold text-[#111C17] block">
                        {activeCase.catboostPredictedStatus === 'Approved'
                          ? 'Favorable Suitability'
                          : 'Requires Caution'}
                      </span>
                      <span className="text-[10px] text-[#5A6962] tabular-nums block mt-0.5">
                        Actual output: {activeCase.catboostApprovalProbability.toFixed(3)} (0–1 scale)
                      </span>
                    </div>
                    <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3">
                      <span className="text-[11px] text-[#5A6962] block">
                        Additional Risk Review
                      </span>
                      <span className="mt-1 font-bold text-[#111C17] block">
                        {activeCase.ebmPredictedStatus === 'Approved'
                          ? 'Favorable'
                          : 'Caution'}
                      </span>
                      <span className="text-[10px] text-[#5A6962] tabular-nums block mt-0.5">
                        Actual output: {activeCase.ebmApprovalProbability.toFixed(3)} (0–1 scale)
                      </span>
                    </div>
                    <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3">
                      <span className="text-[11px] text-[#5A6962] block">
                        Policy Check
                      </span>
                      <span className="mt-1 font-bold text-[#14452F] block">
                        {activeCase.policyOverallStatus ?? 'N/A'}
                      </span>
                      {activeCase.policyProjectedFoirPercent !== null && (
                        <span className="text-[10px] text-[#5A6962] block mt-0.5">
                          Monthly Debt-to-Income Ratio: {activeCase.policyProjectedFoirPercent}%
                        </span>
                      )}
                    </div>
                  </div>

                  {activeCase.decisionRemarks && (
                    <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3.5 text-xs text-[#36453E] leading-relaxed">
                      <strong className="text-[#111C17]">Officer Remarks: </strong>
                      {activeCase.decisionRemarks}
                    </div>
                  )}
                </Card>

                <DecisionActionPanel
                  assessment={activeCase}
                  customerEmail={activeCustomer?.email ?? activeCase.customerId}
                  officerName={dataset?.employee.fullName ?? ''}
                  officerId={dataset?.employee.employeeId ?? ''}
                  onConfirmDecision={async (params) => {
                    const updated = await submitFinalDecision(params);
                    setConfirmationBanner(
                      `Case ${updated.caseId} updated to "${updated.decisionStatus}" and saved to the decision audit log.`
                    );
                  }}
                />
              </>
            ) : (
              <Card className="text-center py-12 text-xs text-[#5A6962]">
                Select a persisted assessment case from the queue to record a final decision.
              </Card>
            )}
          </div>
        </div>

        <DecisionHistoryTable
          cases={assessments}
          selectedCaseId={activeCase?.caseId ?? null}
          onSelectCase={setSelectedCaseId}
        />
      </div>
    </WorkspaceShell>
  );
};
