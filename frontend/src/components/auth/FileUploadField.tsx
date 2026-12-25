import React, { useRef, useState } from 'react';
import { CheckCircle2, FileText, Trash2, UploadCloud } from 'lucide-react';
import { UploadedDocumentInfo } from '../../types/auth';
import { Button } from '../ui';

interface FileUploadFieldProps {
  label: string;
  helperText: string;
  value: UploadedDocumentInfo | null;
  onChange: (file: UploadedDocumentInfo | null) => void;
  error?: string;
  accept?: string;
  sampleLabel?: string;
  onLoadSample?: () => UploadedDocumentInfo;
  required?: boolean;
}

const MAX_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

export const FileUploadField: React.FC<FileUploadFieldProps> = ({
  label,
  helperText,
  value,
  onChange,
  error,
  accept = 'image/png,image/jpeg,application/pdf',
  sampleLabel = 'Use sample preview',
  onLoadSample,
  required,
}) => {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [localError, setLocalError] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);

  const processFile = (file: File) => {
    setLocalError('');
    if (!ALLOWED_TYPES.includes(file.type)) {
      setLocalError('Unsupported format. Please upload PNG, JPG, WEBP, or PDF.');
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      setLocalError('File exceeds 5 MB limit. Please choose a smaller document.');
      return;
    }

    const previewUrl = file.type.startsWith('image/')
      ? URL.createObjectURL(file)
      : undefined;

    onChange({
      fileName: file.name,
      fileSizeBytes: file.size,
      fileType: file.type,
      previewUrl,
      uploadedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    });
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const displayError = error || localError;

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <label className="text-xs font-semibold text-[#111C17]">
          {label}
          {required && <span className="text-[#A93226] ml-0.5">*</span>}
        </label>
        {!value && onLoadSample && (
          <button
            type="button"
            onClick={() => {
              setLocalError('');
              onChange(onLoadSample());
            }}
            className="text-[11px] font-semibold text-[#14452F] hover:underline cursor-pointer"
          >
            {sampleLabel}
          </button>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) processFile(file);
          e.target.value = '';
        }}
      />

      {!value ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`rounded-xl border border-dashed p-5 text-center transition-colors cursor-pointer ${
            displayError
              ? 'border-[#A93226] bg-[#FBECEB]/40'
              : isDragging
              ? 'border-[#14452F] bg-[#E7F0EB]/60'
              : 'border-[#CCC8BB] bg-[#FAF9F5] hover:border-[#14452F] hover:bg-[#F2F7F4]/60'
          }`}
        >
          <div className="mx-auto h-10 w-10 rounded-xl bg-white border border-[#E2DFD5] flex items-center justify-center mb-2.5">
            <UploadCloud className="h-5 w-5 text-[#14452F]" />
          </div>
          <p className="text-xs font-semibold text-[#111C17]">
            Click to upload or drag &amp; drop
          </p>
          <p className="mt-1 text-[11px] text-[#5A6962]">{helperText}</p>
        </div>
      ) : (
        <div className="rounded-xl border border-[#C9DDD2] bg-[#F2F7F4] p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {value.previewUrl ? (
              <img
                src={value.previewUrl}
                alt={value.fileName}
                className="h-12 w-16 rounded-lg object-cover border border-[#E2DFD5] bg-white shrink-0"
              />
            ) : (
              <div className="h-12 w-12 rounded-lg bg-white border border-[#E2DFD5] flex items-center justify-center shrink-0">
                <FileText className="h-5 w-5 text-[#14452F]" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#111C17] truncate">
                {value.fileName}
              </p>
              <p className="text-[11px] text-[#176944] flex items-center gap-1 mt-0.5">
                <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                Attached ({Math.max(1, Math.round(value.fileSizeBytes / 1024))} KB) &bull;{' '}
                {value.uploadedAt}
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => onChange(null)}
            aria-label={`Remove ${label}`}
            leftIcon={<Trash2 className="h-3.5 w-3.5 text-[#A93226]" />}
          >
            Remove
          </Button>
        </div>
      )}

      {displayError && <p className="text-xs font-medium text-[#A93226]">{displayError}</p>}
    </div>
  );
};
