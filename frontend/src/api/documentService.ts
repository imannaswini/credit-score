import {
  apiDelete,
  apiDownloadBlob,
  apiGet,
  apiPatch,
  apiPost,
  apiUpload,
  type BinaryDownloadResult,
} from './client';
import { isApiClientError } from './errors';
import type {
  CustomerDocumentRecord,
  DocumentCategory,
  DocumentProcessingStatus,
  DocumentVerificationStatus,
  ExtractedOcrField,
  OcrConfidenceLevel,
  OcrExtractionReviewStatus,
  OcrFieldReviewAction,
} from '../types/document';

export interface ApiExtractedOcrField {
  field_key: string;
  label: string;
  extracted_value: string;
  edited_value: string | null;
  final_value: string;
  confidence: number;
  confidence_level: OcrConfidenceLevel;
  source_line: string | null;
  page_number: number;
  review_action: OcrFieldReviewAction;
  was_edited: boolean;
}

export interface ApiDocumentPublic {
  document_id: string;
  bank_id: string;
  customer_id: string;
  category: DocumentCategory;
  document_name: string;
  original_filename: string;
  content_type: 'application/pdf' | 'image/png' | 'image/jpeg' | 'image/webp';
  file_size_bytes: number;
  sha256_checksum: string;
  storage_backend: 'gridfs';
  storage_key: string;
  processing_status: DocumentProcessingStatus;
  verification_status: DocumentVerificationStatus;
  uploaded_by_employee_id: string;
  uploaded_at: string;
  reviewed_by_employee_id: string | null;
  reviewed_at: string | null;
  review_remarks: string | null;
  ocr_engine: string | null;
  ocr_page_count: number | null;
  ocr_raw_text: string | null;
  ocr_extracted_fields: ApiExtractedOcrField[];
  ocr_review_status: OcrExtractionReviewStatus;
  ocr_completed_at: string | null;
  ocr_reviewed_by_employee_id: string | null;
  ocr_reviewed_at: string | null;
  ocr_error: string | null;
  ocr_processing_ms: number | null;
}

export interface ApiDocumentListResponse {
  bank_id: string;
  customer_id: string | null;
  total: number;
  page: number;
  page_size: number;
  documents: ApiDocumentPublic[];
}

export interface ApiDocumentUploadResponse {
  message: string;
  document: ApiDocumentPublic;
}

export interface ApiDocumentReviewResponse {
  message: string;
  document: ApiDocumentPublic;
}

export interface ApiDocumentOcrResponse {
  message: string;
  document: ApiDocumentPublic;
}

export interface ApiDocumentDeleteResponse {
  message: string;
  document_id: string;
  customer_id: string;
  bank_id: string;
}

export function mapApiOcrField(field: ApiExtractedOcrField): ExtractedOcrField {
  return {
    fieldKey: field.field_key,
    label: field.label,
    extractedValue: field.extracted_value,
    editedValue: field.edited_value,
    finalValue: field.final_value,
    confidence: field.confidence,
    confidenceLevel: field.confidence_level,
    sourceLine: field.source_line,
    pageNumber: field.page_number,
    reviewAction: field.review_action,
    wasEdited: field.was_edited,
  };
}

export function mapApiDocumentToRecord(apiDoc: ApiDocumentPublic): CustomerDocumentRecord {
  return {
    id: apiDoc.document_id,
    customerId: apiDoc.customer_id,
    bankId: apiDoc.bank_id,
    category: apiDoc.category,
    documentName: apiDoc.document_name,
    originalFilename: apiDoc.original_filename,
    contentType: apiDoc.content_type,
    fileSizeBytes: apiDoc.file_size_bytes,
    sha256Checksum: apiDoc.sha256_checksum,
    storageBackend: apiDoc.storage_backend,
    storageKey: apiDoc.storage_key,
    processingStatus: apiDoc.processing_status,
    verificationStatus: apiDoc.verification_status,
    uploadedByEmployeeId: apiDoc.uploaded_by_employee_id,
    uploadedAt: apiDoc.uploaded_at,
    reviewedByEmployeeId: apiDoc.reviewed_by_employee_id,
    reviewedAt: apiDoc.reviewed_at,
    reviewRemarks: apiDoc.review_remarks,
    ocrEngine: apiDoc.ocr_engine ?? null,
    ocrPageCount: apiDoc.ocr_page_count ?? null,
    ocrRawText: apiDoc.ocr_raw_text ?? null,
    ocrExtractedFields: (apiDoc.ocr_extracted_fields ?? []).map(mapApiOcrField),
    ocrReviewStatus: apiDoc.ocr_review_status ?? 'not_applicable',
    ocrCompletedAt: apiDoc.ocr_completed_at ?? null,
    ocrReviewedByEmployeeId: apiDoc.ocr_reviewed_by_employee_id ?? null,
    ocrReviewedAt: apiDoc.ocr_reviewed_at ?? null,
    ocrError: apiDoc.ocr_error ?? null,
    ocrProcessingMs: apiDoc.ocr_processing_ms ?? null,
  };
}

export async function fetchCustomerDocuments(
  customerId: string,
  params?: {
    category?: DocumentCategory;
    verificationStatus?: DocumentVerificationStatus;
    page?: number;
    pageSize?: number;
    signal?: AbortSignal;
  }
): Promise<{ total: number; documents: CustomerDocumentRecord[] }> {
  const response = await apiGet<ApiDocumentListResponse>(
    `/api/documents/customer/${encodeURIComponent(customerId.trim())}`,
    {
      query: {
        category: params?.category,
        verification_status: params?.verificationStatus,
        page: params?.page ?? 1,
        page_size: params?.pageSize ?? 100,
      },
      signal: params?.signal,
    }
  );
  return {
    total: response.total,
    documents: response.documents.map(mapApiDocumentToRecord),
  };
}

export async function fetchBankDocuments(params?: {
  customerId?: string;
  category?: DocumentCategory;
  verificationStatus?: DocumentVerificationStatus;
  page?: number;
  pageSize?: number;
  signal?: AbortSignal;
}): Promise<{ total: number; documents: CustomerDocumentRecord[] }> {
  const response = await apiGet<ApiDocumentListResponse>('/api/documents', {
    query: {
      customer_id: params?.customerId,
      category: params?.category,
      verification_status: params?.verificationStatus,
      page: params?.page ?? 1,
      page_size: params?.pageSize ?? 100,
    },
    signal: params?.signal,
  });
  return {
    total: response.total,
    documents: response.documents.map(mapApiDocumentToRecord),
  };
}

export async function uploadCustomerDocumentFile(params: {
  customerId: string;
  category: DocumentCategory;
  documentName: string;
  file: File;
  signal?: AbortSignal;
}): Promise<{ message: string; document: CustomerDocumentRecord }> {
  const formData = new FormData();
  formData.append('customer_id', params.customerId.trim());
  formData.append('category', params.category);
  formData.append('document_name', params.documentName.trim());
  formData.append('file', params.file, params.file.name);

  const response = await apiUpload<ApiDocumentUploadResponse>(
    '/api/documents/upload',
    formData,
    { signal: params.signal, timeoutMs: 60_000 }
  );
  return {
    message: response.message,
    document: mapApiDocumentToRecord(response.document),
  };
}

export async function runDocumentOcr(
  documentId: string
): Promise<{ message: string; document: CustomerDocumentRecord }> {
  const response = await apiPost<ApiDocumentOcrResponse>(
    `/api/documents/${encodeURIComponent(documentId.trim())}/ocr`,
    undefined,
    { timeoutMs: 60_000 }
  );
  return {
    message: response.message,
    document: mapApiDocumentToRecord(response.document),
  };
}

export async function reviewDocumentOcrFields(
  documentId: string,
  fields: Array<{
    fieldKey: string;
    editedValue?: string | null;
    reviewAction: OcrFieldReviewAction;
  }>
): Promise<{ message: string; document: CustomerDocumentRecord }> {
  const response = await apiPatch<ApiDocumentOcrResponse>(
    `/api/documents/${encodeURIComponent(documentId.trim())}/ocr-review`,
    {
      fields: fields.map((item) => ({
        field_key: item.fieldKey,
        edited_value: item.editedValue ?? null,
        review_action: item.reviewAction,
      })),
    }
  );
  return {
    message: response.message,
    document: mapApiDocumentToRecord(response.document),
  };
}

export async function reviewCustomerDocument(
  documentId: string,
  payload: {
    verificationStatus: DocumentVerificationStatus;
    reviewRemarks?: string;
  }
): Promise<{ message: string; document: CustomerDocumentRecord }> {
  const response = await apiPatch<ApiDocumentReviewResponse>(
    `/api/documents/${encodeURIComponent(documentId.trim())}/review`,
    {
      verification_status: payload.verificationStatus,
      review_remarks: payload.reviewRemarks?.trim() || null,
    }
  );
  return {
    message: response.message,
    document: mapApiDocumentToRecord(response.document),
  };
}

export async function downloadCustomerDocument(
  documentId: string,
  options?: { inline?: boolean; signal?: AbortSignal }
): Promise<BinaryDownloadResult> {
  return apiDownloadBlob(
    `/api/documents/${encodeURIComponent(documentId.trim())}/download`,
    {
      query: options?.inline ? { inline: true } : undefined,
      signal: options?.signal,
      timeoutMs: 45_000,
    }
  );
}

export async function deleteCustomerDocument(
  documentId: string
): Promise<ApiDocumentDeleteResponse> {
  return apiDelete<ApiDocumentDeleteResponse>(
    `/api/documents/${encodeURIComponent(documentId.trim())}`
  );
}

export function formatDocumentApiError(error: unknown): string {
  if (isApiClientError(error)) {
    if (error.kind === 'network') {
      return 'Unable to reach AVENOR backend. Verify the FastAPI server is running.';
    }
    if (error.kind === 'timeout') {
      return 'Document request timed out. Please retry.';
    }
    return error.message;
  }
  if (error instanceof Error && error.message.trim()) {
    return error.message;
  }
  return 'Document operation failed. Please retry.';
}
