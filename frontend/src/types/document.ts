export type DocumentCategory =
  | 'identity_proof'
  | 'address_proof'
  | 'income_proof'
  | 'bank_statement'
  | 'employment_proof'
  | 'other_supporting_documents';

export type DocumentProcessingStatus =
  | 'stored'
  | 'awaiting_ocr'
  | 'ocr_completed'
  | 'ocr_unavailable'
  | 'failed';

export type DocumentVerificationStatus =
  | 'pending_review'
  | 'verified'
  | 'rejected';

export type OcrConfidenceLevel = 'high' | 'medium' | 'low';
export type OcrFieldReviewAction = 'pending' | 'accepted' | 'rejected';
export type OcrExtractionReviewStatus =
  | 'not_applicable'
  | 'pending_review'
  | 'reviewed'
  | 'rejected';

export interface ExtractedOcrField {
  fieldKey: string;
  label: string;
  extractedValue: string;
  editedValue: string | null;
  finalValue: string;
  confidence: number;
  confidenceLevel: OcrConfidenceLevel;
  sourceLine: string | null;
  pageNumber: number;
  reviewAction: OcrFieldReviewAction;
  wasEdited: boolean;
}

export interface CustomerDocumentRecord {
  id: string;
  customerId: string;
  bankId: string;
  category: DocumentCategory;
  documentName: string;
  originalFilename: string;
  contentType: 'application/pdf' | 'image/png' | 'image/jpeg' | 'image/webp';
  fileSizeBytes: number;
  sha256Checksum: string;
  storageBackend: 'gridfs';
  storageKey: string;
  processingStatus: DocumentProcessingStatus;
  verificationStatus: DocumentVerificationStatus;
  uploadedByEmployeeId: string;
  uploadedAt: string;
  reviewedByEmployeeId: string | null;
  reviewedAt: string | null;
  reviewRemarks: string | null;
  ocrEngine: string | null;
  ocrPageCount: number | null;
  ocrRawText: string | null;
  ocrExtractedFields: ExtractedOcrField[];
  ocrReviewStatus: OcrExtractionReviewStatus;
  ocrCompletedAt: string | null;
  ocrReviewedByEmployeeId: string | null;
  ocrReviewedAt: string | null;
  ocrError: string | null;
  ocrProcessingMs: number | null;
}

export interface DocumentCategoryMeta {
  category: DocumentCategory;
  label: string;
  mandatoryDocument: string;
  description: string;
}

export const BACKEND_DOCUMENT_CATEGORIES: DocumentCategoryMeta[] = [
  {
    category: 'identity_proof',
    label: 'Identity Proof',
    mandatoryDocument: 'PAN Card / Officially Valid ID',
    description: 'Primary statutory borrower KYC identity verification.',
  },
  {
    category: 'address_proof',
    label: 'Address Proof',
    mandatoryDocument: 'Aadhaar / Utility / Passport Address',
    description: 'Verified residential or registered entity address document.',
  },
  {
    category: 'income_proof',
    label: 'Income Proof',
    mandatoryDocument: 'Salary Slips / Audited ITR',
    description: 'Verified earnings computation and tax assessment return.',
  },
  {
    category: 'bank_statement',
    label: 'Bank Statement',
    mandatoryDocument: '6-Month Operative Bank Statement',
    description: 'Cashflow credits, average balance, and existing EMI obligations.',
  },
  {
    category: 'employment_proof',
    label: 'Employment Proof',
    mandatoryDocument: 'Employment Letter / Business Registration',
    description: 'Salaried employer verification or MSME business registration.',
  },
  {
    category: 'other_supporting_documents',
    label: 'Other Supporting Docs',
    mandatoryDocument: 'Collateral / Sanction / Misc. Records',
    description: 'Supplementary valuation, property title, or sanction schedules.',
  },
];

export const DOCUMENT_CATEGORY_LABEL: Record<DocumentCategory, string> = {
  identity_proof: 'Identity Proof',
  address_proof: 'Address Proof',
  income_proof: 'Income Proof',
  bank_statement: 'Bank Statement',
  employment_proof: 'Employment Proof',
  other_supporting_documents: 'Other Supporting Docs',
};

export const DOCUMENT_VERIFICATION_LABEL: Record<DocumentVerificationStatus, string> = {
  pending_review: 'Pending Review',
  verified: 'Verified',
  rejected: 'Rejected',
};

export const DOCUMENT_PROCESSING_LABEL: Record<DocumentProcessingStatus, string> = {
  stored: 'Stored (OCR Pending)',
  awaiting_ocr: 'Running Automated OCR',
  ocr_completed: 'OCR Completed',
  ocr_unavailable: 'OCR Unavailable',
  failed: 'OCR Extraction Failed',
};

export const OCR_REVIEW_STATUS_LABEL: Record<OcrExtractionReviewStatus, string> = {
  not_applicable: 'No Structured Fields',
  pending_review: 'OCR Review Pending',
  reviewed: 'OCR Fields Reviewed',
  rejected: 'OCR Fields Rejected',
};
