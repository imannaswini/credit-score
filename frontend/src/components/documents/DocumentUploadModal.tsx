import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, FileText, ShieldCheck, UploadCloud, X } from 'lucide-react';
import { Alert, Button, Input, Select } from '../ui';
import {
  BACKEND_DOCUMENT_CATEGORIES,
  DocumentCategory,
} from '../../types/document';
import { formatDocumentApiError } from '../../api';

interface DocumentUploadModalProps {
  isOpen: boolean;
  customerName: string;
  customerId: string;
  defaultCategory?: DocumentCategory;
  onClose: () => void;
  onUpload: (payload: {
    customerId: string;
    category: DocumentCategory;
    documentName: string;
    file: File;
  }) => Promise<void>;
}

const CATEGORY_OPTIONS: Array<{ value: DocumentCategory; label: string }> =
  BACKEND_DOCUMENT_CATEGORIES.map((item) => ({
    value: item.category,
    label: item.label,
  }));

const ALLOWED_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.webp'];
const ALLOWED_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
];
const MAX_FILE_BYTES = 10 * 1024 * 1024;

export const DocumentUploadModal: React.FC<DocumentUploadModalProps> = ({
  isOpen,
  customerName,
  customerId,
  defaultCategory = 'income_proof',
  onClose,
  onUpload,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [category, setCategory] = useState<DocumentCategory>(defaultCategory);
  const [documentName, setDocumentName] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [error, setError] = useState('');
  const [isUploading, setIsUploading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setCategory(defaultCategory);
      setDocumentName('');
      setSelectedFile(null);
      setError('');
      setIsUploading(false);
    }
  }, [isOpen, defaultCategory]);

  if (!isOpen) return null;

  const handleFilePick = (file: File) => {
    setError('');
    const lowerName = file.name.toLowerCase();
    const hasAllowedExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    const hasAllowedMime = !file.type || ALLOWED_MIME_TYPES.includes(file.type.toLowerCase());

    if (!hasAllowedExt || !hasAllowedMime) {
      setError('Unsupported file format. Upload a real PDF, PNG, JPG, JPEG, or WEBP file.');
      return;
    }
    if (file.size <= 0) {
      setError('Selected file is empty.');
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError('File exceeds 10 MB limit.');
      return;
    }
    setSelectedFile(file);
    if (!documentName.trim()) {
      setDocumentName(file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' '));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isUploading) return;

    const cleanedTitle = documentName.trim();
    if (cleanedTitle.length < 2) {
      setError('Enter a descriptive document title (at least 2 characters).');
      return;
    }
    if (!selectedFile) {
      setError('Select a real borrower document file to upload.');
      return;
    }

    setError('');
    setIsUploading(true);
    try {
      await onUpload({
        customerId,
        category,
        documentName: cleanedTitle,
        file: selectedFile,
      });
      setDocumentName('');
      setSelectedFile(null);
      onClose();
    } catch (err) {
      setError(formatDocumentApiError(err));
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
      onMouseDown={(e) => e.target === e.currentTarget && !isUploading && onClose()}
    >
      <div className="bg-white border border-[#E2DFD5] rounded-2xl shadow-xl max-w-lg w-full overflow-hidden">
        <div className="px-6 py-4 bg-[#FAF9F5] border-b border-[#E2DFD5] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-[#111C17]">
              Upload Borrower Document
            </h2>
            <p className="text-[11px] text-[#5A6962]">
              {customerName} ({customerId})
            </p>
          </div>
          <button
            type="button"
            disabled={isUploading}
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#5A6962] hover:text-[#111C17] hover:bg-[#ECEAE2] cursor-pointer disabled:opacity-50"
            aria-label="Close upload modal"
          >
            <X className="h-4.5 w-4.5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <Alert tone="info">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
              Uploaded files are validated and persisted securely in bank-isolated MongoDB GridFS storage.
            </span>
          </Alert>

          {error && <Alert tone="error">{error}</Alert>}

          <Select
            label="Document Category"
            value={category}
            onChange={(e) => setCategory(e.target.value as DocumentCategory)}
            options={CATEGORY_OPTIONS}
            required
          />

          <Input
            label="Document Name"
            placeholder="e.g. Audited FY25 ITR & Computation"
            value={documentName}
            onChange={(e) => setDocumentName(e.target.value)}
            required
          />

          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-[#111C17]">
              Borrower File <span className="text-[#A93226]">*</span>
            </span>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) handleFilePick(file);
                e.target.value = '';
              }}
            />

            {!selectedFile ? (
              <div
                onClick={() => fileInputRef.current?.click()}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    fileInputRef.current?.click();
                  }
                }}
                className="rounded-xl border border-dashed border-[#CCC8BB] bg-[#FAF9F5] hover:border-[#14452F] hover:bg-[#F2F7F4]/60 p-5 text-center cursor-pointer transition-colors"
              >
                <UploadCloud className="h-6 w-6 text-[#14452F] mx-auto mb-2" />
                <p className="text-xs font-semibold text-[#111C17]">
                  Select PDF or scanned document image
                </p>
                <p className="text-[11px] text-[#5A6962] mt-0.5">
                  PDF, PNG, JPG, JPEG, WEBP &bull; Max 10 MB
                </p>
              </div>
            ) : (
              <div className="rounded-xl border border-[#C9DDD2] bg-[#F2F7F4] p-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileText className="h-5 w-5 text-[#14452F] shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-[#111C17] truncate">
                      {selectedFile.name}
                    </p>
                    <p className="text-[11px] text-[#176944] flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3" />
                      {Math.max(1, Math.round(selectedFile.size / 1024)).toLocaleString('en-IN')} KB ready to upload
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => setSelectedFile(null)}
                  className="text-xs font-semibold text-[#A93226] hover:underline cursor-pointer disabled:opacity-50"
                >
                  Clear
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-[#ECEAE2]">
            <Button
              type="button"
              variant="secondary"
              disabled={isUploading}
              onClick={onClose}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={isUploading}>
              Upload to Repository
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
