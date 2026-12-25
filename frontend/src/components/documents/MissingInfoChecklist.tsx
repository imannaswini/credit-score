import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, Upload } from 'lucide-react';
import { Badge, Button, Card } from '../ui';
import {
  BACKEND_DOCUMENT_CATEGORIES,
  CustomerDocumentRecord,
  DocumentCategory,
} from '../../types/document';

interface MissingInfoChecklistProps {
  documents: CustomerDocumentRecord[];
  onUploadForCategory: (category: DocumentCategory) => void;
}

export const MissingInfoChecklist: React.FC<MissingInfoChecklistProps> = ({
  documents,
  onUploadForCategory,
}) => {
  const verifiedCategoryCount = BACKEND_DOCUMENT_CATEGORIES.filter((rule) =>
    documents.some(
      (doc) => doc.category === rule.category && doc.verificationStatus === 'verified'
    )
  ).length;

  return (
    <Card className="p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#ECEAE2]">
        <div>
          <h3 className="text-sm font-semibold text-[#111C17]">
            Document Completeness Checklist
          </h3>
          <p className="text-[11px] text-[#5A6962]">
            Six institutional borrower document categories backed by persistent GridFS storage
          </p>
        </div>
        <Badge
          tone={
            verifiedCategoryCount === BACKEND_DOCUMENT_CATEGORIES.length
              ? 'low'
              : 'medium'
          }
        >
          {verifiedCategoryCount} / {BACKEND_DOCUMENT_CATEGORIES.length} Categories Verified
        </Badge>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {BACKEND_DOCUMENT_CATEGORIES.map((rule) => {
          const matchingDocs = documents.filter((d) => d.category === rule.category);
          const hasVerified = matchingDocs.some((d) => d.verificationStatus === 'verified');
          const hasRejected = matchingDocs.some((d) => d.verificationStatus === 'rejected');
          const hasPending = matchingDocs.some(
            (d) => d.verificationStatus === 'pending_review'
          );

          return (
            <div
              key={rule.category}
              className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${
                hasVerified
                  ? 'bg-[#EAF5EF]/60 border-[#C3E4D2]'
                  : hasRejected
                  ? 'bg-[#FDF4E7] border-[#F3DCBA]'
                  : matchingDocs.length === 0
                  ? 'bg-[#FBECEB]/55 border-[#F2CBC8]'
                  : 'bg-[#FAF9F5] border-[#E2DFD5]'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#111C17]">
                    {rule.label}
                  </span>
                  {hasVerified ? (
                    <CheckCircle2 className="h-4 w-4 text-[#176944] shrink-0" />
                  ) : hasRejected || matchingDocs.length === 0 ? (
                    <AlertTriangle className="h-4 w-4 text-[#A93226] shrink-0" />
                  ) : (
                    <Clock className="h-4 w-4 text-[#9A5B13] shrink-0" />
                  )}
                </div>
                <p className="text-[11px] font-medium text-[#36453E]">
                  {rule.mandatoryDocument}
                </p>
                <p className="text-[11px] text-[#5A6962]">
                  {matchingDocs.length === 0
                    ? 'Missing from customer folder'
                    : hasVerified
                    ? `Verified (${matchingDocs.length} file${matchingDocs.length > 1 ? 's' : ''})`
                    : hasRejected
                    ? 'Rejected / Discrepancy flagged'
                    : hasPending
                    ? `Pending review (${matchingDocs.length} file${matchingDocs.length > 1 ? 's' : ''})`
                    : 'Uploaded'}
                </p>
              </div>

              {matchingDocs.length === 0 && (
                <Button
                  type="button"
                  variant="secondary"
                  className="px-3 py-1.5 text-xs"
                  onClick={() => onUploadForCategory(rule.category)}
                >
                  <Upload className="h-3 w-3" />
                  Upload Missing Doc
                </Button>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
};
