import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  ExternalLink,
  FileText,
  RefreshCw,
  RotateCcw,
  Save,
  ScanText,
  Trash2,
  X,
} from 'lucide-react';
import { Alert, Badge, Button, Card } from '../ui';
import {
  CustomerDocumentRecord,
  DOCUMENT_CATEGORY_LABEL,
  DOCUMENT_PROCESSING_LABEL,
  DOCUMENT_VERIFICATION_LABEL,
  DocumentVerificationStatus,
  ExtractedOcrField,
  OCR_REVIEW_STATUS_LABEL,
  OcrConfidenceLevel,
  OcrFieldReviewAction,
} from '../../types/document';
import {
  downloadCustomerDocument,
  formatDocumentApiError,
} from '../../api';

interface OcrExtractionReviewerProps {
  document: CustomerDocumentRecord | null;
  onUpdateStatus: (
    docId: string,
    status: DocumentVerificationStatus,
    reviewRemarks?: string
  ) => Promise<CustomerDocumentRecord>;
  onRunOcr: (docId: string) => Promise<CustomerDocumentRecord>;
  onSaveOcrReview: (
    docId: string,
    fields: Array<{
      fieldKey: string;
      editedValue?: string | null;
      reviewAction: OcrFieldReviewAction;
    }>
  ) => Promise<CustomerDocumentRecord>;
  onDeleteDocument: (docId: string) => Promise<void>;
}

const DOC_STATUS_TONE: Record<DocumentVerificationStatus, 'low' | 'medium' | 'high'> = {
  verified: 'low',
  pending_review: 'medium',
  rejected: 'high',
};

const CONFIDENCE_TONE: Record<OcrConfidenceLevel, 'low' | 'medium' | 'high'> = {
  high: 'low',
  medium: 'medium',
  low: 'high',
};

const CONFIDENCE_BAR_CLASS: Record<OcrConfidenceLevel, string> = {
  high: 'bg-[#176944]',
  medium: 'bg-[#9A5B13]',
  low: 'bg-[#A93226]',
};

const CONFIDENCE_LABEL: Record<OcrConfidenceLevel, string> = {
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

const OCR_ENGINE_LABEL: Record<string, string> = {
  rapidocr_onnxruntime: 'Automated Image OCR',
  pymupdf_text: 'Digital PDF Text Extraction',
  pymupdf_hybrid: 'Hybrid PDF + Image OCR',
};

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString('en-IN')} KB`;
}

function formatTimestamp(isoString: string | null): string {
  if (!isoString) return '—';
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return isoString;
  }
  return parsed.toLocaleString('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
}

interface DraftFieldState {
  value: string;
  reviewAction: OcrFieldReviewAction;
}

function buildDraftMap(fields: ExtractedOcrField[]): Record<string, DraftFieldState> {
  const next: Record<string, DraftFieldState> = {};
  for (const field of fields) {
    next[field.fieldKey] = {
      value: field.finalValue,
      reviewAction: field.reviewAction,
    };
  }
  return next;
}

export const OcrExtractionReviewer: React.FC<OcrExtractionReviewerProps> = ({
  document,
  onUpdateStatus,
  onRunOcr,
  onSaveOcrReview,
  onDeleteDocument,
}) => {
  const [remarks, setRemarks] = useState('');
  const [feedback, setFeedback] = useState('');
  const [actionError, setActionError] = useState('');
  const [isUpdating, setIsUpdating] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isRunningOcr, setIsRunningOcr] = useState(false);
  const [isSavingOcr, setIsSavingOcr] = useState(false);
  const [showRawText, setShowRawText] = useState(false);
  const [draftFields, setDraftFields] = useState<Record<string, DraftFieldState>>({});

  useEffect(() => {
    setRemarks(document?.reviewRemarks ?? '');
    setFeedback('');
    setActionError('');
    setShowRawText(false);
    setDraftFields(buildDraftMap(document?.ocrExtractedFields ?? []));
  }, [document]);

  const extractedFields = document?.ocrExtractedFields ?? [];

  const hasUnsavedOcrChanges = useMemo(() => {
    return extractedFields.some((field) => {
      const draft = draftFields[field.fieldKey];
      if (!draft) return false;
      return (
        draft.value.trim() !== field.finalValue.trim() ||
        draft.reviewAction !== field.reviewAction
      );
    });
  }, [extractedFields, draftFields]);

  const ocrSummaryCounts = useMemo(() => {
    let accepted = 0;
    let rejected = 0;
    let pending = 0;
    let edited = 0;
    for (const field of extractedFields) {
      const draft = draftFields[field.fieldKey];
      const currentVal = (draft?.value ?? field.finalValue).trim();
      const action = draft?.reviewAction ?? field.reviewAction;
      if (action === 'accepted') accepted += 1;
      else if (action === 'rejected') rejected += 1;
      else pending += 1;
      if (currentVal !== field.extractedValue.trim()) edited += 1;
    }
    return { accepted, rejected, pending, edited };
  }, [extractedFields, draftFields]);

  if (!document) {
    return (
      <Card className="text-center py-16 space-y-2">
        <p className="text-sm font-semibold text-[#111C17]">No document selected</p>
        <p className="text-xs text-[#5A6962]">
          Select an uploaded borrower file to inspect OCR-extracted fields, review confidence
          scores, edit values, or record an officer verification decision.
        </p>
      </Card>
    );
  }

  const buildReviewPatchPayload = () =>
    extractedFields.map((field) => {
      const draft = draftFields[field.fieldKey];
      const trimmedValue = (draft?.value ?? field.finalValue).trim();
      const editedValue =
        trimmedValue && trimmedValue !== field.extractedValue.trim()
          ? trimmedValue
          : null;
      return {
        fieldKey: field.fieldKey,
        editedValue,
        reviewAction: draft?.reviewAction ?? field.reviewAction,
      };
    });

  const handleSaveOcrReview = async (): Promise<boolean> => {
    if (isSavingOcr || extractedFields.length === 0) return true;
    setActionError('');
    setFeedback('');
    setIsSavingOcr(true);
    try {
      const updated = await onSaveOcrReview(document.id, buildReviewPatchPayload());
      setDraftFields(buildDraftMap(updated.ocrExtractedFields));
      setFeedback(
        `Saved OCR review (${OCR_REVIEW_STATUS_LABEL[updated.ocrReviewStatus]}) for "${updated.documentName}".`
      );
      return true;
    } catch (err) {
      setActionError(formatDocumentApiError(err));
      return false;
    } finally {
      setIsSavingOcr(false);
    }
  };

  const handleRunOcr = async () => {
    if (isRunningOcr) return;
    setActionError('');
    setFeedback('');
    setIsRunningOcr(true);
    try {
      const updated = await onRunOcr(document.id);
      setDraftFields(buildDraftMap(updated.ocrExtractedFields));
      if (updated.processingStatus === 'ocr_completed') {
        setFeedback(
          `Automated OCR extracted ${updated.ocrExtractedFields.length} structured field${
            updated.ocrExtractedFields.length === 1 ? '' : 's'
          } from "${updated.documentName}".`
        );
      } else {
        setActionError(
          updated.ocrError || 'Automated OCR could not extract text from this document.'
        );
      }
    } catch (err) {
      setActionError(formatDocumentApiError(err));
    } finally {
      setIsRunningOcr(false);
    }
  };

  const handleAction = async (status: DocumentVerificationStatus) => {
    if (isUpdating) return;
    setActionError('');
    setFeedback('');
    setIsUpdating(true);
    try {
      if (extractedFields.length > 0 && hasUnsavedOcrChanges) {
        await onSaveOcrReview(document.id, buildReviewPatchPayload());
      }
      const updated = await onUpdateStatus(
        document.id,
        status,
        remarks.trim() || undefined
      );
      setFeedback(
        updated.verificationStatus === 'verified'
          ? `Document "${updated.documentName}" marked as Verified.`
          : `Document "${updated.documentName}" marked as Rejected.`
      );
    } catch (err) {
      setActionError(formatDocumentApiError(err));
    } finally {
      setIsUpdating(false);
    }
  };

  const handleDownloadOrPreview = async (inline: boolean) => {
    if (isDownloading) return;
    setActionError('');
    setIsDownloading(true);
    try {
      const result = await downloadCustomerDocument(document.id, { inline });
      const blobUrl = URL.createObjectURL(result.blob);
      if (inline) {
        window.open(blobUrl, '_blank', 'noopener,noreferrer');
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
      } else {
        const anchor = window.document.createElement('a');
        anchor.href = blobUrl;
        anchor.download = result.filename || document.originalFilename;
        window.document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
      }
    } catch (err) {
      setActionError(formatDocumentApiError(err));
    } finally {
      setIsDownloading(false);
    }
  };

  const handleDelete = async () => {
    if (isDeleting) return;
    setActionError('');
    setFeedback('');
    setIsDeleting(true);
    try {
      await onDeleteDocument(document.id);
    } catch (err) {
      setActionError(formatDocumentApiError(err));
    } finally {
      setIsDeleting(false);
    }
  };

  const setFieldValue = (fieldKey: string, value: string) => {
    setDraftFields((prev) => ({
      ...prev,
      [fieldKey]: {
        value,
        reviewAction: prev[fieldKey]?.reviewAction ?? 'pending',
      },
    }));
  };

  const setFieldReviewAction = (fieldKey: string, reviewAction: OcrFieldReviewAction) => {
    setDraftFields((prev) => {
      const current = prev[fieldKey];
      const nextAction: OcrFieldReviewAction =
        current?.reviewAction === reviewAction ? 'pending' : reviewAction;
      return {
        ...prev,
        [fieldKey]: {
          value: current?.value ?? '',
          reviewAction: nextAction,
        },
      };
    });
  };

  const applyBulkAccept = (onlyHighConfidence: boolean) => {
    setDraftFields((prev) => {
      const next = { ...prev };
      for (const field of extractedFields) {
        if (onlyHighConfidence && field.confidenceLevel !== 'high') continue;
        next[field.fieldKey] = {
          value: next[field.fieldKey]?.value ?? field.finalValue,
          reviewAction: 'accepted',
        };
      }
      return next;
    });
  };

  return (
    <Card className="p-5 space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#ECEAE2]">
        <div className="flex items-start gap-3">
          <div className="h-10 w-10 rounded-xl bg-[#E7F0EB] border border-[#CFE0D7] flex items-center justify-center shrink-0">
            <FileText className="h-5 w-5 text-[#14452F]" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="neutral">{DOCUMENT_CATEGORY_LABEL[document.category]}</Badge>
              <Badge tone={DOC_STATUS_TONE[document.verificationStatus]}>
                {DOCUMENT_VERIFICATION_LABEL[document.verificationStatus]}
              </Badge>
              <Badge
                tone={
                  document.processingStatus === 'ocr_completed'
                    ? 'low'
                    : document.processingStatus === 'failed'
                    ? 'high'
                    : 'neutral'
                }
              >
                {DOCUMENT_PROCESSING_LABEL[document.processingStatus]}
              </Badge>
            </div>
            <h3 className="mt-1.5 text-base font-semibold text-[#111C17]">
              {document.documentName}
            </h3>
            <p className="text-[11px] font-['JetBrains_Mono',monospace] text-[#5A6962] mt-0.5">
              {document.originalFilename} ({formatFileSize(document.fileSizeBytes)}) &bull;{' '}
              Uploaded {formatTimestamp(document.uploadedAt)} by {document.uploadedByEmployeeId}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="secondary"
            className="px-3 py-1.5 text-xs"
            loading={isRunningOcr}
            disabled={isDownloading || isUpdating || isDeleting}
            onClick={() => void handleRunOcr()}
          >
            <RefreshCw className="h-3.5 w-3.5" />
            {document.processingStatus === 'ocr_completed' ? 'Re-run OCR' : 'Run OCR'}
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="px-3 py-1.5 text-xs"
            loading={isDownloading}
            onClick={() => void handleDownloadOrPreview(true)}
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Preview
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="px-3 py-1.5 text-xs"
            loading={isDownloading}
            onClick={() => void handleDownloadOrPreview(false)}
          >
            <Download className="h-3.5 w-3.5" />
            Download
          </Button>
        </div>
      </div>

      {feedback && <Alert tone="success">{feedback}</Alert>}
      {actionError && <Alert tone="error">{actionError}</Alert>}

      {/* Real Automated OCR Status & Structured Field Review */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ScanText className="h-4 w-4 text-[#14452F]" />
            <p className="text-xs font-semibold text-[#111C17]">
              Automated OCR Extraction &amp; Field Review
            </p>
            {document.ocrEngine && (
              <Badge tone="neutral">
                {OCR_ENGINE_LABEL[document.ocrEngine] ?? document.ocrEngine}
              </Badge>
            )}
            {document.ocrPageCount && (
              <span className="text-[11px] text-[#5A6962]">
                {document.ocrPageCount} page{document.ocrPageCount > 1 ? 's' : ''}
                {document.ocrProcessingMs ? ` • ${document.ocrProcessingMs} ms` : ''}
              </span>
            )}
          </div>

          {extractedFields.length > 0 && (
            <Badge
              tone={
                document.ocrReviewStatus === 'reviewed'
                  ? 'low'
                  : document.ocrReviewStatus === 'rejected'
                  ? 'high'
                  : 'medium'
              }
            >
              {OCR_REVIEW_STATUS_LABEL[document.ocrReviewStatus]}
            </Badge>
          )}
        </div>

        {(document.processingStatus === 'failed' ||
          document.processingStatus === 'ocr_unavailable') && (
          <Alert tone="warning" title="OCR Extraction Incomplete">
            {document.ocrError ||
              'Automated OCR could not parse this document. Preview or download the stored file and review manually, or click Run OCR to retry.'}
          </Alert>
        )}

        {document.processingStatus === 'stored' && (
          <Alert tone="info" title="OCR Not Yet Executed on Stored File">
            This document was stored before Automated OCR was enabled. Click{' '}
            <strong>Run OCR</strong> above to extract structured fields and confidence scores.
          </Alert>
        )}

        {document.processingStatus === 'ocr_completed' && extractedFields.length === 0 && (
          <Alert tone="info" title="No Structured Key-Value Fields Matched">
            Automated OCR processed the document
            {document.ocrRawText
              ? ' and captured raw text below, but no standard structured banking fields were recognized automatically.'
              : ', but no readable text was detected in this file.'}
          </Alert>
        )}

        {extractedFields.length > 0 && (
          <div className="rounded-xl border border-[#E2DFD5] bg-white overflow-hidden">
            {/* Review Toolbar */}
            <div className="px-4 py-2.5 bg-[#FAF9F5] border-b border-[#ECEAE2] flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-3 text-[11px] text-[#5A6962]">
                <span>
                  <strong className="text-[#176944]">{ocrSummaryCounts.accepted}</strong> Accepted
                </span>
                <span>
                  <strong className="text-[#A93226]">{ocrSummaryCounts.rejected}</strong> Rejected
                </span>
                <span>
                  <strong className="text-[#9A5B13]">{ocrSummaryCounts.pending}</strong> Pending
                </span>
                {ocrSummaryCounts.edited > 0 && (
                  <span>
                    <strong className="text-[#14452F]">{ocrSummaryCounts.edited}</strong> Edited
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => applyBulkAccept(true)}
                  className="text-[11px] font-semibold text-[#14452F] hover:underline cursor-pointer"
                >
                  Accept High-Confidence
                </button>
                <span className="text-[#D2CFC4]">|</span>
                <button
                  type="button"
                  onClick={() => applyBulkAccept(false)}
                  className="text-[11px] font-semibold text-[#14452F] hover:underline cursor-pointer"
                >
                  Accept All
                </button>
                <Button
                  type="button"
                  variant={hasUnsavedOcrChanges ? 'primary' : 'secondary'}
                  className="px-2.5 py-1 text-[11px]"
                  loading={isSavingOcr}
                  disabled={isUpdating || isDeleting}
                  onClick={() => void handleSaveOcrReview()}
                >
                  <Save className="h-3 w-3" />
                  Save OCR Review
                </Button>
              </div>
            </div>

            {/* Editable Extracted Fields List */}
            <div className="divide-y divide-[#ECEAE2]">
              {extractedFields.map((field) => {
                const draft = draftFields[field.fieldKey] ?? {
                  value: field.finalValue,
                  reviewAction: field.reviewAction,
                };
                const confidencePct = Math.round(field.confidence * 100);
                const isModified = draft.value.trim() !== field.extractedValue.trim();

                return (
                  <div
                    key={field.fieldKey}
                    className={`p-3.5 transition-colors ${
                      draft.reviewAction === 'accepted'
                        ? 'bg-[#F5FAF7]/70'
                        : draft.reviewAction === 'rejected'
                        ? 'bg-[#FDF5F4]/80'
                        : 'bg-white'
                    }`}
                  >
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-start">
                      {/* Label & Source */}
                      <div className="xl:col-span-4 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs font-semibold text-[#111C17]">
                            {field.label}
                          </span>
                          {isModified && <Badge tone="medium">Edited</Badge>}
                        </div>
                        {field.sourceLine && (
                          <p
                            className="text-[11px] font-['JetBrains_Mono',monospace] text-[#6B7A73] truncate"
                            title={field.sourceLine}
                          >
                            p.{field.pageNumber}: {field.sourceLine}
                          </p>
                        )}
                      </div>

                      {/* Editable Value */}
                      <div className="xl:col-span-4 space-y-1">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            aria-label={field.label}
                            value={draft.value}
                            onChange={(e) => setFieldValue(field.fieldKey, e.target.value)}
                            className="w-full rounded-lg bg-white border border-[#D8D4C9] px-2.5 py-1.5 text-xs font-medium text-[#111C17] focus:outline-none focus:border-[#14452F]"
                          />
                          {isModified && (
                            <button
                              type="button"
                              title="Reset to raw OCR text"
                              onClick={() =>
                                setFieldValue(field.fieldKey, field.extractedValue)
                              }
                              className="p-1.5 rounded-lg border border-[#E2DFD5] text-[#5A6962] hover:text-[#111C17] hover:bg-[#FAF9F5] cursor-pointer"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                        {isModified && (
                          <p className="text-[10px] text-[#5A6962]">
                            OCR raw: <span className="font-mono">{field.extractedValue}</span>
                          </p>
                        )}
                      </div>

                      {/* Confidence Indicator */}
                      <div className="xl:col-span-2 space-y-1.5">
                        <div className="flex items-center justify-between gap-1.5">
                          <Badge tone={CONFIDENCE_TONE[field.confidenceLevel]}>
                            {CONFIDENCE_LABEL[field.confidenceLevel]} ({confidencePct}%)
                          </Badge>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-[#ECEAE2] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${CONFIDENCE_BAR_CLASS[field.confidenceLevel]}`}
                            style={{ width: `${Math.max(4, confidencePct)}%` }}
                          />
                        </div>
                      </div>

                      {/* Accept / Reject Controls */}
                      <div className="xl:col-span-2 flex items-center xl:justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setFieldReviewAction(field.fieldKey, 'accepted')}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${
                            draft.reviewAction === 'accepted'
                              ? 'bg-[#14452F] text-white border-[#14452F]'
                              : 'bg-white text-[#36453E] border-[#D8D4C9] hover:border-[#14452F]'
                          }`}
                        >
                          <Check className="h-3 w-3" />
                          Accept
                        </button>
                        <button
                          type="button"
                          onClick={() => setFieldReviewAction(field.fieldKey, 'rejected')}
                          className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold border transition-colors cursor-pointer ${
                            draft.reviewAction === 'rejected'
                              ? 'bg-[#A93226] text-white border-[#A93226]'
                              : 'bg-white text-[#36453E] border-[#D8D4C9] hover:border-[#A93226]'
                          }`}
                        >
                          <X className="h-3 w-3" />
                          Reject
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {document.ocrReviewedByEmployeeId && (
              <div className="px-4 py-2 bg-[#FAF9F5] border-t border-[#ECEAE2] text-[11px] text-[#5A6962]">
                Last OCR field review saved by{' '}
                <strong className="text-[#111C17]">{document.ocrReviewedByEmployeeId}</strong> on{' '}
                {formatTimestamp(document.ocrReviewedAt)}.
              </div>
            )}
          </div>
        )}

        {/* Collapsible Raw OCR Text */}
        {document.ocrRawText && (
          <div className="rounded-xl border border-[#E2DFD5] bg-[#FAF9F5] overflow-hidden">
            <button
              type="button"
              onClick={() => setShowRawText((prev) => !prev)}
              className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-semibold text-[#111C17] hover:bg-[#F3F1EA] cursor-pointer"
            >
              <span>Raw Extracted Document Text ({document.ocrRawText.length} chars)</span>
              {showRawText ? (
                <ChevronUp className="h-4 w-4 text-[#5A6962]" />
              ) : (
                <ChevronDown className="h-4 w-4 text-[#5A6962]" />
              )}
            </button>
            {showRawText && (
              <pre className="px-4 pb-3 pt-1 text-[11px] font-['JetBrains_Mono',monospace] text-[#36453E] whitespace-pre-wrap max-h-56 overflow-y-auto border-t border-[#E2DFD5] bg-white">
                {document.ocrRawText}
              </pre>
            )}
          </div>
        )}
      </div>

      {/* Persisted Storage & Integrity Metadata */}
      <div className="space-y-2">
        <p className="text-xs font-semibold text-[#111C17]">
          Persisted Document &amp; Integrity Metadata
        </p>
        <div className="overflow-x-auto rounded-xl border border-[#E2DFD5]">
          <table className="w-full text-left border-collapse text-xs">
            <tbody className="divide-y divide-[#ECEAE2]">
              <tr>
                <th className="py-2.5 px-4 font-medium text-[#5A6962] bg-[#FAF9F5] w-48">
                  Document ID
                </th>
                <td className="py-2.5 px-4 font-['JetBrains_Mono',monospace] text-[#111C17]">
                  {document.id}
                </td>
              </tr>
              <tr>
                <th className="py-2.5 px-4 font-medium text-[#5A6962] bg-[#FAF9F5]">
                  MIME Content Type
                </th>
                <td className="py-2.5 px-4 font-['JetBrains_Mono',monospace] text-[#111C17]">
                  {document.contentType} ({formatFileSize(document.fileSizeBytes)})
                </td>
              </tr>
              <tr>
                <th className="py-2.5 px-4 font-medium text-[#5A6962] bg-[#FAF9F5]">
                  SHA-256 Checksum
                </th>
                <td className="py-2.5 px-4 font-['JetBrains_Mono',monospace] text-[11px] text-[#111C17] break-all">
                  {document.sha256Checksum}
                </td>
              </tr>
              <tr>
                <th className="py-2.5 px-4 font-medium text-[#5A6962] bg-[#FAF9F5]">
                  Storage Reference
                </th>
                <td className="py-2.5 px-4 font-['JetBrains_Mono',monospace] text-[11px] text-[#111C17]">
                  {document.storageBackend} &bull; {document.storageKey}
                </td>
              </tr>
              <tr>
                <th className="py-2.5 px-4 font-medium text-[#5A6962] bg-[#FAF9F5]">
                  Uploaded By
                </th>
                <td className="py-2.5 px-4 text-[#111C17]">
                  {document.uploadedByEmployeeId} on {formatTimestamp(document.uploadedAt)}
                </td>
              </tr>
              <tr>
                <th className="py-2.5 px-4 font-medium text-[#5A6962] bg-[#FAF9F5]">
                  Last Officer Review
                </th>
                <td className="py-2.5 px-4 text-[#111C17]">
                  {document.reviewedByEmployeeId
                    ? `${document.reviewedByEmployeeId} on ${formatTimestamp(document.reviewedAt)}`
                    : 'Not reviewed yet'}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* Officer Review & Delete Controls */}
      <div className="rounded-xl bg-[#FAF9F5] border border-[#E2DFD5] p-4 space-y-3">
        {hasUnsavedOcrChanges && (
          <Alert tone="info">
            You have unsaved OCR field edits or accept/reject choices. Saving OCR Review or
            submitting verification will persist them automatically.
          </Alert>
        )}
        <label
          htmlFor="doc-review-remarks"
          className="block text-xs font-semibold text-[#111C17]"
        >
          Officer Verification Remarks
        </label>
        <textarea
          id="doc-review-remarks"
          rows={2}
          value={remarks}
          onChange={(e) => setRemarks(e.target.value)}
          placeholder="Record inspection notes, OCR discrepancy findings, or rejection reason..."
          className="w-full rounded-lg bg-white border border-[#E2DFD5] px-3 py-2 text-xs text-[#111C17] placeholder:text-[#7E8C85] focus:outline-none focus:border-[#14452F]"
        />
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <Button
            type="button"
            variant="secondary"
            className="px-3 py-1.5 text-xs"
            loading={isDeleting}
            disabled={isUpdating || isSavingOcr}
            onClick={() => void handleDelete()}
          >
            <Trash2 className="h-3.5 w-3.5 text-[#A93226]" />
            Delete Document
          </Button>
          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              type="button"
              variant="secondary"
              className="px-3 py-1.5 text-xs"
              loading={isUpdating}
              disabled={isDeleting || isSavingOcr}
              onClick={() => void handleAction('rejected')}
            >
              <AlertTriangle className="h-3.5 w-3.5 text-[#A93226]" />
              Reject / Flag Discrepancy
            </Button>
            <Button
              type="button"
              variant="primary"
              className="px-3 py-1.5 text-xs"
              loading={isUpdating}
              disabled={isDeleting || isSavingOcr}
              onClick={() => void handleAction('verified')}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Mark Document Verified
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
};
