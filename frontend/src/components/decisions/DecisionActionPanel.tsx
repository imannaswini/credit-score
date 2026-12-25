import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  FilePlus2,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import { Alert, Badge, Button, Card } from '../ui';
import { StoredAssessmentCase } from '../../types/assessment';
import { LoanApplicationStatus } from '../../types/dashboard';

interface DecisionActionPanelProps {
  assessment: StoredAssessmentCase;
  customerEmail: string;
  officerName: string;
  officerId: string;
  onConfirmDecision: (params: {
    caseId: string;
    decisionStatus: LoanApplicationStatus;
    remarks: string;
  }) => Promise<void>;
}

type ActionOption = 'Approved' | 'Docs Requested' | 'Rejected';

const ACTION_CARDS: Array<{
  status: ActionOption;
  title: string;
  subtitle: string;
  icon: React.ReactNode;
}> = [
  {
    status: 'Approved',
    title: 'Approve Facility',
    subtitle: 'Sanction credit subject to standard closing checks.',
    icon: <CheckCircle2 className="h-4.5 w-4.5 text-[#176944]" />,
  },
  {
    status: 'Docs Requested',
    title: 'Request Additional Docs',
    subtitle: 'Hold sanction pending clarification or missing uploads.',
    icon: <FilePlus2 className="h-4.5 w-4.5 text-[#9A5B13]" />,
  },
  {
    status: 'Rejected',
    title: 'Reject Application',
    subtitle: 'Decline facility based on risk or policy breach.',
    icon: <XCircle className="h-4.5 w-4.5 text-[#A93226]" />,
  },
];

export const DecisionActionPanel: React.FC<DecisionActionPanelProps> = ({
  assessment,
  customerEmail,
  officerName,
  officerId,
  onConfirmDecision,
}) => {
  const [selectedAction, setSelectedAction] = useState<ActionOption>('Approved');
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    setRemarks(assessment.decisionRemarks ?? '');
    if (
      assessment.decisionStatus === 'Approved' ||
      assessment.decisionStatus === 'Docs Requested' ||
      assessment.decisionStatus === 'Rejected'
    ) {
      setSelectedAction(assessment.decisionStatus);
    } else {
      setSelectedAction('Approved');
    }
    setError('');
  }, [assessment.caseId, assessment.decisionRemarks, assessment.decisionStatus]);

  const handleOpenConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (remarks.trim().length < 10) {
      setError('Enter decision remarks (minimum 10 characters) for the audit trail.');
      return;
    }
    setConfirmOpen(true);
  };

  const handleCommit = async () => {
    if (isSubmitting) return;
    setError('');
    setIsSubmitting(true);
    try {
      await onConfirmDecision({
        caseId: assessment.caseId,
        decisionStatus: selectedAction,
        remarks: remarks.trim(),
      });
      setConfirmOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save final decision.');
      setConfirmOpen(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const applyQuickRemark = (text: string) => {
    setRemarks(text);
    setError('');
  };

  return (
    <>
      <Card className="p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ECEAE2]">
          <div>
            <h3 className="text-base font-semibold text-[#111C17]">
              Sanctioning Decision &amp; Remarks
            </h3>
            <p className="text-xs text-[#5A6962]">
              Authorize and persist final credit outcome for {assessment.caseId}
            </p>
          </div>
          <Badge tone="neutral">
            {assessment.decidedByEmployeeId
              ? `Decided by ${assessment.decidedByEmployeeId}`
              : 'Pending Sanctioning Review'}
          </Badge>
        </div>

        <form onSubmit={handleOpenConfirm} className="space-y-4">
          {/* 3-Way Action Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {ACTION_CARDS.map((card) => {
              const active = selectedAction === card.status;
              const activeTone = card.status === 'Approved'
                ? 'bg-risk-low-bg border-risk-low ring-risk-low text-risk-low'
                : card.status === 'Rejected'
                ? 'bg-risk-high-bg border-risk-high ring-risk-high text-risk-high'
                : 'bg-risk-medium-bg border-risk-medium ring-risk-medium text-risk-medium';
              return (
                <button
                  key={card.status}
                  type="button"
                  onClick={() => setSelectedAction(card.status)}
                  className={`text-left rounded-xl border p-3.5 space-y-1.5 transition-colors cursor-pointer ${
                    active
                      ? `${activeTone} ring-1`
                      : 'bg-surface-subtle border-border-default hover:border-border-strong'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    {card.icon}
                    <span className={`text-xs font-semibold ${active ? '' : 'text-ink-950'}`}>
                      {card.title}
                    </span>
                  </div>
                  <p className="text-[11px] text-[#5A6962] leading-relaxed">
                    {card.subtitle}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Decision Remarks */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="final-decision-remarks"
                className="text-xs font-semibold text-[#111C17]"
              >
                Mandatory Decision Remarks <span className="text-[#A93226]">*</span>
              </label>
              <div className="flex flex-wrap gap-1.5">
                {[
                  {
                    label: 'Standard Approval',
                    text: 'Approved in line with bank lending policy and verified financial records.',
                  },
                  {
                    label: 'Request ITR / Docs',
                    text: 'Hold pending submission of audited ITR and clear 6-month bank statement.',
                  },
                  {
                    label: 'Decline Application',
                    text: 'Rejected due to elevated risk indicators and Monthly Debt-to-Income Ratio exceeding policy limit.',
                  },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => applyQuickRemark(preset.text)}
                    className="text-[11px] font-medium px-2 py-0.5 rounded-md bg-[#F4F2EB] text-[#36453E] hover:bg-[#E7F0EB] hover:text-[#14452F] cursor-pointer"
                  >
                    + {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <textarea
              id="final-decision-remarks"
              rows={3}
              value={remarks}
              onChange={(e) => {
                setRemarks(e.target.value);
                if (error) setError('');
              }}
              placeholder="Document supporting rationale, policy exceptions, or required borrower documents..."
              className="w-full rounded-xl bg-white border border-[#E2DFD5] px-3.5 py-2.5 text-xs text-[#111C17] placeholder:text-[#7E8C85] focus:outline-none focus:border-[#14452F] focus:ring-2 focus:ring-[#14452F]/15"
            />
            {error && <Alert tone="error">{error}</Alert>}
          </div>

          <div className="rounded-xl bg-[#FAF9F5] border border-[#E2DFD5] p-3.5 text-xs text-[#5A6962]">
            Decision updates are saved to the bank&apos;s audit record for{' '}
            {customerEmail || assessment.customerId}. Outbound applicant email dispatch is not
            enabled in this workspace.
          </div>

          <div className="flex justify-end pt-2 border-t border-[#ECEAE2]">
            <Button type="submit" variant="primary" loading={isSubmitting}>
              Review &amp; Confirm Decision
            </Button>
          </div>
        </form>
      </Card>

      {/* Confirmation Modal */}
      {confirmOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
          onMouseDown={(e) => e.target === e.currentTarget && setConfirmOpen(false)}
        >
          <div className="bg-white border border-[#E2DFD5] rounded-2xl shadow-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 bg-[#FAF9F5] border-b border-[#E2DFD5] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4.5 w-4.5 text-[#14452F]" />
                <h4 className="text-sm font-semibold text-[#111C17]">
                  Confirm Sanctioning Action
                </h4>
              </div>
              <button
                type="button"
                onClick={() => setConfirmOpen(false)}
                className="p-1 rounded-lg text-[#5A6962] hover:text-[#111C17] cursor-pointer"
                aria-label="Close confirmation dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 text-xs">
              <div className="rounded-xl bg-[#F4F2EB] border border-[#E2DFD5] p-3.5 space-y-2">
                <div className="flex justify-between">
                  <span className="text-[#5A6962]">Case Reference</span>
                  <span className="font-['JetBrains_Mono',monospace] font-semibold text-[#111C17]">
                    {assessment.caseId}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5A6962]">Customer</span>
                  <span className="font-semibold text-[#111C17]">
                    {assessment.customerName}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5A6962]">Final Action</span>
                  <Badge
                    tone={
                      selectedAction === 'Approved'
                        ? 'low'
                        : selectedAction === 'Docs Requested'
                        ? 'medium'
                        : 'high'
                    }
                  >
                    {selectedAction}
                  </Badge>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#5A6962]">Authorizing Officer</span>
                  <span className="font-medium text-[#111C17]">
                    {officerName} ({officerId})
                  </span>
                </div>
              </div>

              <div className="rounded-xl border border-[#ECEAE2] bg-white p-3 space-y-1">
                <p className="text-[11px] font-semibold text-[#5A6962]">
                  Recorded Remarks
                </p>
                <p className="text-[#111C17] leading-relaxed">{remarks}</p>
              </div>

              {selectedAction === 'Rejected' && (
                <Alert tone="warning">
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Declined cases are logged in the institutional audit history.
                  </span>
                </Alert>
              )}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => setConfirmOpen(false)}
                >
                  Cancel
                </Button>
                <Button type="button" variant="primary" loading={isSubmitting} onClick={() => void handleCommit()}>
                  Confirm &amp; Record Decision
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
