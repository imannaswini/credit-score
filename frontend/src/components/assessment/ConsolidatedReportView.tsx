import React from 'react';
import { ArrowRight, FileCheck2, Printer } from 'lucide-react';
import { Alert, Badge, Button, Card } from '../ui';
import { CustomerRecord } from '../../types/customer';
import { CustomerDocumentRecord } from '../../types/document';
import { LoanProduct } from '../../types/loanProduct';
import type { PolicyEvaluationResult } from '../../types/loanProduct';
import type { StoredAssessmentCase } from '../../types/assessment';
import type {
  ApiLoanApprovalPredictionResponse,
  LoanApprovalMlInputs,
} from '../../api';

interface ConsolidatedReportViewProps {
  bankName: string;
  officerName: string;
  officerId: string;
  customer: CustomerRecord;
  product: LoanProduct;
  requestedAmountInr: number;
  requestedTenureMonths: number;
  documents: CustomerDocumentRecord[];
  mlInputs: LoanApprovalMlInputs | null;
  mlPrediction: ApiLoanApprovalPredictionResponse | null;
  policyResult: PolicyEvaluationResult;
  persistedCase: StoredAssessmentCase | null;
  isSaving: boolean;
  saveError: string | null;
  onSaveAndForward: () => Promise<void>;
}

export const ConsolidatedReportView: React.FC<ConsolidatedReportViewProps> = ({
  bankName,
  officerName,
  officerId,
  customer,
  product,
  requestedAmountInr,
  requestedTenureMonths,
  documents,
  mlInputs,
  mlPrediction,
  policyResult,
  persistedCase,
  isSaving,
  saveError,
  onSaveAndForward,
}) => {
  const verifiedDocsCount = documents.filter(
    (d) => d.verificationStatus === 'verified'
  ).length;

  return (
    <Card className="p-6 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#ECEAE2]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Badge tone="neutral">{bankName}</Badge>
            <span className="font-['JetBrains_Mono',monospace] text-xs text-[#5A6962]">
              {persistedCase ? persistedCase.caseId : 'DRAFT-UNSAVED'}
            </span>
          </div>
          <h2 className="font-['Newsreader',Georgia,serif] text-2xl font-medium text-[#111C17]">
            Assessment Summary
          </h2>
          <p className="text-xs text-[#5A6962]">
            Prepared by {officerName} ({officerId})
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <Button
            type="button"
            variant="secondary"
            className="px-3 py-1.5 text-xs"
            onClick={() => window.print()}
          >
            <Printer className="h-3.5 w-3.5" />
            Print Summary
          </Button>
          <Button
            type="button"
            variant="primary"
            disabled={!mlInputs || isSaving}
            loading={isSaving}
            onClick={() => void onSaveAndForward()}
          >
            Save Assessment &amp; Generate Report
            <ArrowRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {saveError && <Alert tone="error">{saveError}</Alert>}

      {!mlInputs && (
        <Alert tone="warning" title="Complete Applicant Financial Information First">
          Please enter all required financial details in the Applicant Financial Information
          section above before saving this assessment and generating the final report.
        </Alert>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3.5">
          <p className="text-[11px] text-[#5A6962]">Customer &amp; Facility</p>
          <p className="mt-1 text-xs font-bold text-[#111C17]">{customer.fullName}</p>
          <p className="text-[11px] text-[#5A6962]">
            {product.name} &bull; ₹{requestedAmountInr.toLocaleString('en-IN')} ({requestedTenureMonths}m)
          </p>
        </div>
        <div className="rounded-xl bg-[#F2F7F4] border border-[#CFE0D7] p-3.5">
          <p className="text-[11px] font-medium text-[#14452F]">
            Repayment Assessment
          </p>
          <p className="mt-1 text-sm font-bold text-[#14452F] tabular-nums">
            {mlPrediction
              ? `${mlPrediction.catboost_approval.predicted_status === 'Approved' ? 'Favorable Suitability' : 'Requires Caution'} (${mlPrediction.catboost_approval.approval_probability.toFixed(3)} on 0–1 historical scale)`
              : 'Calculated on save'}
          </p>
          <Badge tone="medium">Uncalibrated Historical Indicator</Badge>
        </div>
        <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3.5">
          <p className="text-[11px] text-[#5A6962]">Loan Affordability</p>
          <p className="mt-1 text-sm font-bold text-[#111C17]">
            {policyResult.overallStatus}
          </p>
          <p className="text-[11px] text-[#5A6962]">
            Projected Monthly Debt-to-Income Ratio {policyResult.projectedTotalFoirPercent}% &bull;{' '}
            {policyResult.indicativeInterestRate}% p.a.
          </p>
        </div>
        <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3.5">
          <p className="text-[11px] text-[#5A6962]">Supporting Documents</p>
          <p className="mt-1 text-sm font-bold text-[#111C17] flex items-center gap-1.5">
            <FileCheck2 className="h-4 w-4 text-[#14452F]" />
            {verifiedDocsCount} / {documents.length} Verified
          </p>
          <p className="text-[11px] text-[#5A6962]">
            Credit Score {customer.creditHistory.bureauScore}
          </p>
        </div>
      </div>

      <Alert tone="info" title="Assessment Record Notice">
        Saving this assessment records the applicant&apos;s verified financial details, loan
        affordability figures, and indicative historical repayment suitability checks to your
        institution&apos;s assessment queue for final sanctioning review. It is not an automated
        lending approval or confirmed default forecast.
      </Alert>
    </Card>
  );
};
