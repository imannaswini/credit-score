import React, { useEffect, useMemo, useState } from 'react';
import { FileText, Upload } from 'lucide-react';
import { Alert, Badge, Button, Card, Select } from '../../components/ui';
import { WorkspaceShell } from '../../components/dashboard/WorkspaceShell';
import { MissingInfoChecklist } from '../../components/documents/MissingInfoChecklist';
import { OcrExtractionReviewer } from '../../components/documents/OcrExtractionReviewer';
import { DocumentUploadModal } from '../../components/documents/DocumentUploadModal';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  BACKEND_DOCUMENT_CATEGORIES,
  DOCUMENT_CATEGORY_LABEL,
  DOCUMENT_PROCESSING_LABEL,
  DOCUMENT_VERIFICATION_LABEL,
  DocumentCategory,
  DocumentVerificationStatus,
} from '../../types/document';

const CATEGORY_TABS: Array<{ value: 'All' | DocumentCategory; label: string }> = [
  { value: 'All', label: 'All' },
  ...BACKEND_DOCUMENT_CATEGORIES.map((item) => ({
    value: item.category,
    label: item.label,
  })),
];

const STATUS_TONE: Record<DocumentVerificationStatus, 'low' | 'medium' | 'high'> = {
  verified: 'low',
  pending_review: 'medium',
  rejected: 'high',
};

export const DocumentManagementPage: React.FC = () => {
  const {
    dataset,
    notifications,
    markAllNotificationsRead,
    customers,
    customersLoading,
    documents,
    documentsLoading,
    documentsError,
    loadCustomerDocuments,
    uploadCustomerDocument,
    updateDocumentStatus,
    runDocumentOcr,
    saveDocumentOcrReview,
    deleteDocument,
  } = useWorkspace();

  const [selectedCustomerId, setSelectedCustomerId] = useState<string>(
    customers[0]?.id ?? ''
  );
  const [activeCategory, setActiveCategory] = useState<'All' | DocumentCategory>('All');
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadCategory, setUploadCategory] = useState<DocumentCategory>('income_proof');
  const [uploadNotice, setUploadNotice] = useState('');

  useEffect(() => {
    if (!customers.some((c) => c.id === selectedCustomerId)) {
      setSelectedCustomerId(customers[0]?.id ?? '');
    }
  }, [customers, selectedCustomerId]);

  const activeCustomer =
    customers.find((c) => c.id === selectedCustomerId) ?? customers[0] ?? null;

  useEffect(() => {
    if (activeCustomer?.id) {
      void loadCustomerDocuments(activeCustomer.id);
    }
  }, [activeCustomer?.id, loadCustomerDocuments]);

  const customerDocs = useMemo(
    () => documents.filter((d) => d.customerId === activeCustomer?.id),
    [documents, activeCustomer]
  );

  const visibleDocs = useMemo(
    () =>
      activeCategory === 'All'
        ? customerDocs
        : customerDocs.filter((d) => d.category === activeCategory),
    [customerDocs, activeCategory]
  );

  useEffect(() => {
    if (!visibleDocs.some((d) => d.id === selectedDocId)) {
      setSelectedDocId(visibleDocs[0]?.id ?? null);
    }
  }, [visibleDocs, selectedDocId]);

  const selectedDoc = visibleDocs.find((d) => d.id === selectedDocId) ?? null;

  const handleOpenUploadForCategory = (cat: DocumentCategory) => {
    setUploadCategory(cat);
    setUploadModalOpen(true);
  };

  return (
    <WorkspaceShell
      dataset={dataset}
      notifications={notifications}
      onMarkAllRead={markAllNotificationsRead}
      pageTitle="Document Management"
      pageSubtitle={
        dataset
          ? `${dataset.bankName} — Borrower document uploads, GridFS storage, automated OCR extraction, and officer verification`
          : undefined
      }
    >
      <div className="max-w-7xl mx-auto space-y-6">
        {/* Customer Selector & Upload Header */}
        <Card className="p-5 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="w-full sm:max-w-md">
            <Select
              label="Active Borrower Packet"
              value={activeCustomer?.id ?? ''}
              disabled={customersLoading || customers.length === 0}
              onChange={(e) => {
                setSelectedCustomerId(e.target.value);
                setActiveCategory('All');
                setUploadNotice('');
              }}
              options={
                customers.length === 0
                  ? [{ value: '', label: customersLoading ? 'Loading customers...' : 'No customers found' }]
                  : customers.map((c) => ({
                      value: c.id,
                      label: `${c.fullName} (${c.id}) — ${c.segment}`,
                    }))
              }
            />
          </div>

          {activeCustomer && (
            <Button
              variant="primary"
              onClick={() => handleOpenUploadForCategory('income_proof')}
            >
              <Upload className="h-4 w-4" />
              Upload Borrower Document
            </Button>
          )}
        </Card>

        {uploadNotice && (
          <Alert tone="success" title="Document Uploaded & Stored">
            {uploadNotice}
          </Alert>
        )}

        {documentsError && (
          <Alert tone="error" title="Unable to Load Customer Documents">
            {documentsError}
          </Alert>
        )}

        {/* Document Completeness Checklist */}
        {activeCustomer && (
          <MissingInfoChecklist
            documents={customerDocs}
            onUploadForCategory={handleOpenUploadForCategory}
          />
        )}

        {/* Category Filter Tabs */}
        <div className="flex flex-wrap gap-2">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.value}
              type="button"
              onClick={() => setActiveCategory(tab.value)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-medium border transition-colors cursor-pointer ${
                activeCategory === tab.value
                  ? 'bg-[#14452F] text-white border-[#14452F]'
                  : 'bg-white text-[#36453E] border-[#E2DFD5] hover:border-[#CCC8BB]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Document List + Metadata Review Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <Card className="lg:col-span-4 p-0 overflow-hidden">
            <div className="px-4 py-3.5 bg-[#FAF9F5] border-b border-[#ECEAE2] flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-[0.08em] text-[#5A6962]">
                Uploaded Files ({visibleDocs.length})
              </h3>
              {documentsLoading && (
                <span className="text-[11px] text-[#5A6962]">Refreshing...</span>
              )}
            </div>

            {documentsLoading && visibleDocs.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#5A6962]">
                Loading customer documents from MongoDB...
              </div>
            ) : visibleDocs.length === 0 ? (
              <div className="p-8 text-center space-y-2.5">
                <p className="text-xs font-semibold text-[#111C17]">
                  No documents in this category
                </p>
                <p className="text-[11px] text-[#5A6962]">
                  Upload a validated PDF, PNG, JPG, or WEBP borrower file to store in GridFS.
                </p>
                {activeCustomer && (
                  <Button
                    variant="secondary"
                    className="px-3 py-1.5 text-xs"
                    onClick={() =>
                      handleOpenUploadForCategory(
                        activeCategory === 'All' ? 'identity_proof' : activeCategory
                      )
                    }
                  >
                    Upload File
                  </Button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-[#ECEAE2]">
                {visibleDocs.map((doc) => {
                  const isSelected = doc.id === selectedDoc?.id;
                  return (
                    <button
                      key={doc.id}
                      type="button"
                      onClick={() => setSelectedDocId(doc.id)}
                      className={`w-full text-left p-4 space-y-2 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[#F2F7F4] border-l-4 border-l-[#14452F]'
                          : 'bg-white hover:bg-[#FAF9F5]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-start gap-2 min-w-0">
                          <FileText className="h-4 w-4 text-[#14452F] mt-0.5 shrink-0" />
                          <p className="text-xs font-semibold text-[#111C17] truncate">
                            {doc.documentName}
                          </p>
                        </div>
                        <Badge tone={STATUS_TONE[doc.verificationStatus]}>
                          {DOCUMENT_VERIFICATION_LABEL[doc.verificationStatus]}
                        </Badge>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-[#5A6962] gap-2">
                        <span className="truncate">
                          {DOCUMENT_CATEGORY_LABEL[doc.category]}
                        </span>
                        <span className="truncate text-right">
                          {DOCUMENT_PROCESSING_LABEL[doc.processingStatus]}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </Card>

          <div className="lg:col-span-8">
            <OcrExtractionReviewer
              document={selectedDoc}
              onUpdateStatus={updateDocumentStatus}
              onRunOcr={runDocumentOcr}
              onSaveOcrReview={saveDocumentOcrReview}
              onDeleteDocument={async (docId) => {
                await deleteDocument(docId);
                setUploadNotice('Document deleted from GridFS and metadata repository.');
              }}
            />
          </div>
        </div>
      </div>

      {activeCustomer && (
        <DocumentUploadModal
          isOpen={uploadModalOpen}
          customerName={activeCustomer.fullName}
          customerId={activeCustomer.id}
          defaultCategory={uploadCategory}
          onClose={() => setUploadModalOpen(false)}
          onUpload={async (payload) => {
            const doc = await uploadCustomerDocument(payload);
            setActiveCategory('All');
            setSelectedDocId(doc.id);
            const ocrCount = doc.ocrExtractedFields.length;
            setUploadNotice(
              doc.processingStatus === 'ocr_completed'
                ? `"${doc.documentName}" (${doc.originalFilename}) uploaded to GridFS and OCR extracted ${ocrCount} structured field${ocrCount === 1 ? '' : 's'} for officer review.`
                : `"${doc.documentName}" (${doc.originalFilename}) uploaded under ${DOCUMENT_CATEGORY_LABEL[doc.category]} and persisted in MongoDB GridFS.`
            );
          }}
        />
      )}
    </WorkspaceShell>
  );
};
