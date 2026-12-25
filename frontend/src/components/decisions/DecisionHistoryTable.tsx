import React from 'react';
import { Badge, Card } from '../ui';
import { StoredAssessmentCase } from '../../types/assessment';
import { LoanApplicationStatus } from '../../types/dashboard';

interface DecisionHistoryTableProps {
  cases: StoredAssessmentCase[];
  selectedCaseId: string | null;
  onSelectCase: (caseId: string) => void;
}

const DECISION_TONE: Record<LoanApplicationStatus, 'low' | 'medium' | 'high' | 'neutral'> = {
  Approved: 'low',
  'Pending Review': 'neutral',
  'Docs Requested': 'medium',
  Rejected: 'high',
};

export const DecisionHistoryTable: React.FC<DecisionHistoryTableProps> = ({
  cases,
  selectedCaseId,
  onSelectCase,
}) => {
  return (
    <Card className="p-0 overflow-hidden">
      <div className="px-5 py-4 border-b border-[#ECEAE2] flex items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-[#111C17]">
            Assessment &amp; Decision History ({cases.length})
          </h3>
          <p className="text-xs text-[#5A6962]">
            Saved bank underwriting assessments and officer decision audit records
          </p>
        </div>
      </div>

      {cases.length === 0 ? (
        <div className="p-8 text-center text-xs text-[#5A6962]">
          No saved assessment records found for this institution yet. Complete and save an
          assessment from Credit Assessment to begin review.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="sticky top-0 z-10 bg-surface-subtle border-b border-border-subtle text-[11px] font-semibold uppercase tracking-[0.06em] text-ink-500">
                <th className="py-3 px-5">Case / Customer</th>
                <th className="py-3 px-4">Product &amp; Amount</th>
                <th className="py-3 px-4">Assessment Results</th>
                <th className="py-3 px-4">Decision</th>
                <th className="py-3 px-4">Policy Status</th>
                <th className="py-3 px-5">Remarks &amp; Audit Trail</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECEAE2]">
              {cases.map((item) => {
                const isSelected = item.caseId === selectedCaseId;
                const auditTimestamp = item.decidedAt ?? item.updatedAt;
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
                    <td className="py-3.5 px-4 tabular-nums text-[#111C17]">
                      <span className="font-semibold block">
                        Repayment:{' '}
                        {item.catboostPredictedStatus === 'Approved' ? 'Favorable' : 'Caution'} (
                        {item.catboostApprovalProbability.toFixed(3)})
                      </span>
                      <span className="block text-[11px] text-[#5A6962]">
                        Additional Review:{' '}
                        {item.ebmPredictedStatus === 'Approved' ? 'Favorable' : 'Caution'} (
                        {item.ebmApprovalProbability.toFixed(3)})
                      </span>
                      <span className="block text-[10px] text-[#7E8C85]">
                        Indicative 0–1 historical score (not default probability)
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <Badge tone={DECISION_TONE[item.decisionStatus]}>
                        {item.decisionStatus}
                      </Badge>
                    </td>
                    <td className="py-3.5 px-4 text-[#111C17] font-medium">
                      <span>{item.policyOverallStatus ?? '—'}</span>
                      {item.policyProjectedFoirPercent !== null && (
                        <span className="block text-[11px] font-normal text-[#5A6962]">
                          Monthly Debt-to-Income Ratio: {item.policyProjectedFoirPercent}%
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-5 max-w-xs">
                      <p className="text-[#111C17] truncate">
                        {item.decisionRemarks || '—'}
                      </p>
                      <p className="text-[11px] text-[#5A6962]">
                        Assessed: {item.assessedByName}
                        {item.decidedByEmployeeId ? ` • Decided: ${item.decidedByEmployeeId}` : ''}
                        {' • '}
                        {new Date(auditTimestamp).toLocaleString('en-IN', {
                          dateStyle: 'medium',
                          timeStyle: 'short',
                        })}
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
