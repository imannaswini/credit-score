import React from 'react';
import { Mail } from 'lucide-react';
import { Badge, Card } from '../ui';
import { StoredAssessmentCase } from '../../types/assessment';
import { LoanApplicationStatus } from '../../types/dashboard';
import { StatusTone } from '../../types/common';

interface DecisionHistoryTableProps {
  cases: StoredAssessmentCase[];
  selectedCaseId: string | null;
  onSelectCase: (caseId: string) => void;
}

const DECISION_TONE: Record<LoanApplicationStatus, StatusTone> = {
  Approved: 'success',
  'Pending Review': 'forest',
  'Docs Requested': 'warning',
  Rejected: 'danger',
};

export const DecisionHistoryTable: React.FC<DecisionHistoryTableProps> = ({
  cases,
  selectedCaseId,
  onSelectCase,
}) => {
  return (
    <Card variant="default" padding="none" className="overflow-hidden">
      <div className="px-5 py-4 border-b border-[#ECEAE2] flex items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-[#111C17]">
            Assessment &amp; Decision History ({cases.length})
          </h3>
          <p className="text-xs text-[#5A6962]">
            Institutional sanction audit log and outbound email notification tracking
          </p>
        </div>
      </div>

      {cases.length === 0 ? (
        <div className="p-8 text-center text-xs text-[#5A6962]">
          No assessment records available for this institution.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="sticky top-0 z-10 bg-surface-subtle border-b border-border-subtle text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-500">
                <th className="py-3 px-5">Case / Customer</th>
                <th className="py-3 px-4">Product &amp; Amount</th>
                <th className="py-3 px-4">Risk (PD)</th>
                <th className="py-3 px-4">Decision</th>
                <th className="py-3 px-4">Email Notification</th>
                <th className="py-3 px-5">Remarks &amp; Officer</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEAE2]">
              {cases.map((item) => {
                const isSelected = item.caseId === selectedCaseId;
                return (
                  <tr
                    key={item.caseId}
                    onClick={() => onSelectCase(item.caseId)}
                    className={`cursor-pointer transition-colors duration-150 ${
                      isSelected ? 'bg-forest-50' : 'hover:bg-surface-subtle'
                    }`}
                  >
                    <td className="py-3.5 px-5">
                      <p className="font-semibold text-[#111C17]">{item.customerName}</p>
                      <p className="text-[11px] font-['JetBrains_Mono',monospace] text-[#5A6962]">
                        {item.caseId}
                      </p>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium text-[#111C17]">{item.productName}</p>
                      <p className="text-[11px] text-[#5A6962] tabular-nums">
                        ₹{item.requestedAmountInr.toLocaleString('en-IN')} &bull;{' '}
                        {item.requestedTenureMonths}m
                      </p>
                    </td>
                    <td className="py-3.5 px-4 tabular-nums font-semibold text-[#111C17]">
                      {item.predictedPdPercent}%
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge tone={DECISION_TONE[item.decisionStatus]} dot>
                        {item.decisionStatus}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          item.emailNotificationStatus === 'Sent'
                            ? 'text-[#176944]'
                            : 'text-[#5A6962]'
                        }`}
                      >
                        <Mail className="h-3.5 w-3.5" />
                        {item.emailNotificationStatus ?? 'Not Dispatched'}
                      </span>
                    </td>
                    <td className="py-3.5 px-5 max-w-xs">
                      <p className="text-[#111C17] truncate">
                        {item.decisionRemarks || '—'}
                      </p>
                      <p className="text-[11px] text-[#5A6962]">
                        {item.assessedByName} &bull; {item.decisionTimestamp}
                      </p>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
};
