import React, { useState, useEffect } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Upload,
} from 'lucide-react';
import { BrandLogo } from '../components/common/BrandLogo';
import { BankBrandBadge } from '../components/common/BankBrandBadge';
import { RegistrationRecord, RegistrationStatus } from '../types/auth';
import { useApp } from '../context/AppContext';

export const RegistrationStatusPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const { registrations, resubmitCard, addToast } = useApp();

  const queryId = searchParams.get('id') || '';
  const [searchQuery, setSearchQuery] = useState(queryId);
  const [activeRecord, setActiveRecord] = useState<RegistrationRecord | null>(null);

  // Resubmission modal state
  const [showResubmitModal, setShowResubmitModal] = useState(false);
  const [newFile, setNewFile] = useState<File | null>(null);
  const [newPreviewUrl, setNewPreviewUrl] = useState<string>(
    'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?auto=format&fit=crop&w=600&q=80'
  );
  const [isResubmitting, setIsResubmitting] = useState(false);

  // Auto-load record on search or url param
  useEffect(() => {
    if (queryId) {
      const found = registrations.find(
        (r) =>
          r.id.toLowerCase() === queryId.toLowerCase() ||
          r.workEmail.toLowerCase() === queryId.toLowerCase()
      );
      if (found) {
        setActiveRecord(found);
        setSearchQuery(found.id);
      }
    } else if (registrations.length > 0) {
      setActiveRecord(registrations[0]);
      setSearchQuery(registrations[0].id);
    }
  }, [queryId, registrations]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = searchQuery.trim().toLowerCase();
    const found = registrations.find(
      (r) =>
        r.id.toLowerCase() === clean ||
        r.workEmail.toLowerCase() === clean ||
        r.employeeId.toLowerCase() === clean
    );

    if (found) {
      setActiveRecord(found);
      addToast('info', 'Record Retrieved', `Displaying status for ${found.fullName} (${found.id})`);
    } else {
      addToast('error', 'Record Not Found', `No registration matches identifier "${searchQuery}".`);
    }
  };

  const handleResubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRecord) return;

    setIsResubmitting(true);
    setTimeout(() => {
      resubmitCard(
        activeRecord.id,
        newFile?.name || 'resubmitted_bank_id_clear.jpg',
        newPreviewUrl
      );
      setIsResubmitting(false);
      setShowResubmitModal(false);
      addToast(
        'success',
        'Credentials Resubmitted',
        'Your updated identification has been submitted for secondary administrative evaluation.'
      );
    }, 900);
  };

  const getStatusBadge = (status: RegistrationStatus) => {
    switch (status) {
      case 'APPROVED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-950/40 border border-emerald-500/40 text-emerald-400">
            <CheckCircle2 size={13} className="text-emerald-400" />
            Approved & Provisioned
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#D62839]/15 border border-[#D62839]/40 text-[#D62839]">
            <XCircle size={13} className="text-[#D62839]" />
            Registration Declined
          </span>
        );
      case 'RESUBMISSION_REQUIRED':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-950/40 border border-amber-500/40 text-amber-300">
            <AlertTriangle size={13} className="text-amber-400" />
            Resubmission Required
          </span>
        );
      case 'PENDING':
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#202020] border border-[#333333] text-[#648CFF]">
            <Clock size={13} className="text-[#648CFF]" />
            Compliance Review In Progress
          </span>
        );
    }
  };

  return (
    <div className="min-h-screen bg-[#101010] text-[#F5F5F5] py-12 px-4 sm:px-6 lg:px-8 relative selection:bg-[#D62839]/30 selection:text-white">
      {/* Background ambient */}
      <div
        className="absolute inset-0 z-0 bg-cover bg-center pointer-events-none opacity-10 filter contrast-125 brightness-50"
        style={{
          backgroundImage:
            "url('https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=2000&q=85')",
        }}
      />
      <div className="absolute inset-0 z-0 bg-gradient-to-t from-[#101010] via-[#101010]/95 to-[#101010]/85 pointer-events-none" />

      <div className="max-w-4xl mx-auto relative z-10">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-block mb-3">
            <BrandLogo size="md" />
          </div>
          <h2 className="text-2xl font-extrabold font-['Manrope'] text-[#F5F5F5]">
            Registration Status & Tracking
          </h2>
          <p className="text-xs text-[#A3A3A3] mt-1">
            Real-time audit status for banking employee credentials and compliance reviews.
          </p>
        </div>

        {/* Search Bar & Quick Switcher */}
        <div className="mb-8 rounded-lg border border-[#262626] bg-[#181818] p-5 shadow-xl">
          <form onSubmit={handleSearch} className="flex gap-2">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#737373]">
                <Search size={16} />
              </div>
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Enter Application Tracking ID (e.g. CR-REG-2026-8941) or Work Email..."
                className="block w-full pl-10 pr-3 py-2.5 bg-[#101010] border border-[#262626] rounded-md text-xs text-[#F5F5F5] placeholder-[#737373] font-mono focus:outline-none focus:border-[#D62839]"
              />
            </div>
            <button
              type="submit"
              className="px-5 py-2.5 rounded-md text-xs font-bold text-white bg-[#D62839] hover:bg-[#E5394B] shadow-md shadow-[#D62839]/20 transition-all active:scale-[0.99]"
            >
              Track Status
            </button>
          </form>

          {/* Quick Case Switcher for Reviewing all Statuses */}
          <div className="mt-4 pt-3 border-t border-[#262626] flex flex-wrap items-center gap-2">
            <span className="text-[10px] uppercase font-semibold text-[#737373] mr-1">
              Sample Case Records:
            </span>
            {registrations.slice(0, 4).map((rec) => (
              <button
                key={rec.id}
                type="button"
                onClick={() => {
                  setActiveRecord(rec);
                  setSearchQuery(rec.id);
                }}
                className={`text-[10.5px] px-2.5 py-1 rounded-md border font-mono transition-all flex items-center gap-1.5 ${
                  activeRecord?.id === rec.id
                    ? 'border-[#D62839] bg-[#D62839]/15 text-[#F5F5F5]'
                    : 'border-[#262626] bg-[#101010] text-[#A3A3A3] hover:text-[#F5F5F5]'
                }`}
              >
                <span>{rec.id}</span>
                <span className="text-[9px] uppercase font-bold px-1 rounded bg-[#202020] text-[#737373]">
                  {rec.status.replace('_', ' ')}
                </span>
              </button>
            ))}
          </div>
        </div>

        {activeRecord ? (
          <div className="space-y-6">
            {/* Main Application Summary Card */}
            <div className="rounded-lg border border-[#262626] bg-[#181818] p-6 sm:p-8 shadow-2xl">
              {/* Top Row: Ref ID, Status, Timestamp */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-[#262626]">
                <div>
                  <div className="flex items-center gap-2 text-[10px] text-[#737373] font-mono uppercase tracking-wider mb-1">
                    <span>APPLICATION TRACKING ID</span>
                    <span className="text-[#333333]">·</span>
                    <span>SUBMITTED {activeRecord.submittedAt}</span>
                  </div>
                  <h3 className="text-xl font-extrabold font-['Manrope'] text-[#F5F5F5] flex items-center gap-2">
                    <span className="font-mono text-[#D62839]">{activeRecord.id}</span>
                  </h3>
                </div>

                <div>{getStatusBadge(activeRecord.status)}</div>
              </div>

              {/* Employee & Bank Info Grid */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-6 border-b border-[#262626]">
                {/* Employee Profile */}
                <div className="space-y-3">
                  <span className="text-[10px] uppercase tracking-wider font-bold text-[#737373]">
                    Applicant Information
                  </span>
                  <div className="p-4 rounded-md border border-[#262626] bg-[#101010] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[#A3A3A3]">Full Legal Name</span>
                      <span className="text-xs font-semibold text-[#F5F5F5]">
                        {activeRecord.fullName}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[#A3A3A3]">Aadhaar (Masked)</span>
                      <span className="text-xs font-mono text-[#F5F5F5]">
                        •••• •••• {activeRecord.aadhaarLast4}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[#A3A3A3]">Mobile Attestation</span>
                      <span className="text-xs font-mono text-[#F5F5F5]">
                        {activeRecord.mobileNumber}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[#A3A3A3]">Employee ID</span>
                      <span className="text-xs font-mono text-[#648CFF]">
                        {activeRecord.employeeId}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Bank Federation Profile */}
                <div className="space-y-3">
                  <span className="text-[10px] uppercase tracking-wider font-bold text-[#737373]">
                    Associated Bank Institution
                  </span>
                  <div className="p-4 rounded-md border border-[#262626] bg-[#101010] space-y-3">
                    <BankBrandBadge
                      bank={{
                        id: activeRecord.bankId,
                        name: activeRecord.bankName,
                        shortName: activeRecord.bankName.split(' ')[0],
                        code: activeRecord.employeeId.split('-')[0] || 'BANK',
                        domain: activeRecord.workEmail.split('@')[1] || 'bank.com',
                        primaryColor: '#3b82f6',
                        accentColor: '#1e40af',
                        hrmsPrefix: 'MB',
                        headquarters: 'India Financial HQ',
                        category: 'Private Sector',
                      }}
                      size="md"
                    />

                    <div className="pt-2 border-t border-[#262626] flex items-center justify-between text-xs">
                      <span className="text-[#A3A3A3]">Official Work Email</span>
                      <span className="font-mono text-[#F5F5F5]">{activeRecord.workEmail}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Four-Stage Verification Progress Timeline */}
              <div className="py-6 border-b border-[#262626]">
                <h4 className="text-xs font-bold text-[#A3A3A3] uppercase tracking-wider mb-6">
                  Verification Lifecycle Timeline
                </h4>

                <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                  {/* Step 1 */}
                  <div className="p-3.5 rounded-md border border-emerald-500/30 bg-emerald-950/20">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-bold text-emerald-400">01 · IDENTITY</span>
                      <CheckCircle2 size={15} className="text-emerald-400" />
                    </div>
                    <div className="text-xs font-semibold text-[#F5F5F5]">Aadhaar e-KYC</div>
                    <div className="text-[10px] text-[#A3A3A3] mt-1">
                      OTP Verified ({activeRecord.aadhaarVerifiedAt.split(' ')[0]})
                    </div>
                  </div>

                  {/* Step 2 */}
                  <div className="p-3.5 rounded-md border border-emerald-500/30 bg-emerald-950/20">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-bold text-emerald-400">02 · DOMAIN</span>
                      <CheckCircle2 size={15} className="text-emerald-400" />
                    </div>
                    <div className="text-xs font-semibold text-[#F5F5F5]">Work Email OTP</div>
                    <div className="text-[10px] text-[#A3A3A3] mt-1">
                      Domain Matched & Confirmed
                    </div>
                  </div>

                  {/* Step 3 */}
                  <div className="p-3.5 rounded-md border border-emerald-500/30 bg-emerald-950/20">
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-[10px] font-bold text-emerald-400">03 · HRMS OCR</span>
                      <CheckCircle2 size={15} className="text-emerald-400" />
                    </div>
                    <div className="text-xs font-semibold text-[#F5F5F5]">ID Badge OCR</div>
                    <div className="text-[10px] text-[#A3A3A3] mt-1">
                      {activeRecord.ocrExtracted.confidenceScore}% Confidence Match
                    </div>
                  </div>

                  {/* Step 4: Admin Review */}
                  <div
                    className={`p-3.5 rounded-md border ${
                      activeRecord.status === 'APPROVED'
                        ? 'border-emerald-500/30 bg-emerald-950/20'
                        : activeRecord.status === 'REJECTED'
                        ? 'border-[#D62839]/40 bg-[#D62839]/10'
                        : activeRecord.status === 'RESUBMISSION_REQUIRED'
                        ? 'border-amber-500/40 bg-amber-950/20'
                        : 'border-[#262626] bg-[#101010]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span
                        className={`text-[10px] font-bold ${
                          activeRecord.status === 'APPROVED'
                            ? 'text-emerald-400'
                            : activeRecord.status === 'REJECTED'
                            ? 'text-[#D62839]'
                            : activeRecord.status === 'RESUBMISSION_REQUIRED'
                            ? 'text-amber-400'
                            : 'text-[#648CFF]'
                        }`}
                      >
                        04 · COMPLIANCE
                      </span>
                      {activeRecord.status === 'APPROVED' ? (
                        <CheckCircle2 size={15} className="text-emerald-400" />
                      ) : activeRecord.status === 'REJECTED' ? (
                        <XCircle size={15} className="text-[#D62839]" />
                      ) : activeRecord.status === 'RESUBMISSION_REQUIRED' ? (
                        <AlertTriangle size={15} className="text-amber-400" />
                      ) : (
                        <Clock size={15} className="text-[#648CFF]" />
                      )}
                    </div>
                    <div className="text-xs font-semibold text-[#F5F5F5]">Compliance Review</div>
                    <div className="text-[10px] text-[#A3A3A3] mt-1">
                      {activeRecord.status === 'APPROVED'
                        ? 'Approved & Activated'
                        : activeRecord.status === 'REJECTED'
                        ? 'Declined by Officer'
                        : activeRecord.status === 'RESUBMISSION_REQUIRED'
                        ? 'Resubmission Required'
                        : 'Under Officer Review'}
                    </div>
                  </div>
                </div>
              </div>

              {/* Administrator Comments / Action Callout */}
              <div className="pt-6">
                {activeRecord.status === 'RESUBMISSION_REQUIRED' && (
                  <div className="p-4 rounded-md border border-amber-500/40 bg-amber-950/20 text-amber-200">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <AlertTriangle size={18} className="text-amber-400 shrink-0 mt-0.5" />
                        <div>
                          <strong className="text-xs font-semibold text-amber-100 block">
                            Administrator Action Required: Resubmission Requested
                          </strong>
                          <p className="text-xs text-amber-300 mt-1 leading-relaxed">
                            "{activeRecord.resubmissionReason}"
                          </p>
                          <span className="text-[10px] text-amber-400/80 block mt-1 font-mono">
                            Reviewer: {activeRecord.reviewedBy || 'Compliance Admin'} ·{' '}
                            {activeRecord.reviewedAt}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setShowResubmitModal(true)}
                        className="px-4 py-2 rounded-md text-xs font-bold text-black bg-amber-400 hover:bg-amber-300 transition-all whitespace-nowrap shrink-0"
                      >
                        Resubmit ID Card Now
                      </button>
                    </div>
                  </div>
                )}

                {activeRecord.status === 'REJECTED' && (
                  <div className="p-4 rounded-md border border-[#D62839]/40 bg-[#D62839]/10 text-[#F5F5F5]">
                    <div className="flex items-start gap-3">
                      <XCircle size={18} className="text-[#D62839] shrink-0 mt-0.5" />
                      <div>
                        <strong className="text-xs font-semibold text-[#D62839] block">
                          Registration Application Declined
                        </strong>
                        <p className="text-xs text-[#A3A3A3] mt-1 leading-relaxed">
                          Reason: "{activeRecord.rejectionReason}"
                        </p>
                        <span className="text-[10px] text-[#737373] block mt-1 font-mono">
                          Decision recorded by {activeRecord.reviewedBy} at {activeRecord.reviewedAt}
                        </span>
                      </div>
                    </div>
                  </div>
                )}

                {activeRecord.status === 'APPROVED' && (
                  <div className="p-4 rounded-md border border-emerald-500/40 bg-emerald-950/20 text-emerald-200">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <CheckCircle2 size={18} className="text-emerald-400 shrink-0 mt-0.5" />
                        <div>
                          <strong className="text-xs font-semibold text-emerald-100 block">
                            Employee Credentials Verified & Approved
                          </strong>
                          <p className="text-xs text-emerald-300 mt-1 leading-relaxed">
                            {activeRecord.adminComment ||
                              'Identity and banking credentials verified. You may now sign in using your corporate credentials.'}
                          </p>
                          <span className="text-[10px] text-emerald-400/80 block mt-1 font-mono">
                            Provisioned by {activeRecord.reviewedBy} at {activeRecord.reviewedAt}
                          </span>
                        </div>
                      </div>

                      <Link
                        to="/login"
                        className="px-4 py-2 rounded-md text-xs font-bold text-white bg-[#D62839] hover:bg-[#E5394B] shadow-md shadow-[#D62839]/25 transition-all whitespace-nowrap shrink-0"
                      >
                        Proceed to Sign In
                      </Link>
                    </div>
                  </div>
                )}

                {activeRecord.status === 'PENDING' && (
                  <div className="p-4 rounded-md border border-[#262626] bg-[#101010] text-[#A3A3A3] flex items-start gap-3">
                    <Clock size={18} className="text-[#648CFF] shrink-0 mt-0.5" />
                    <div>
                      <strong className="text-xs font-semibold text-[#F5F5F5] block">
                        Awaiting Administrative Compliance Review
                      </strong>
                      <p className="text-xs text-[#A3A3A3] mt-1 leading-relaxed">
                        Your submission has cleared automated Stage 1 (Aadhaar) and Stage 2 (OCR &
                        Domain) matching. An authorized Bank Compliance Officer is reviewing the badge
                        scan against the institutional HRMS roster.
                      </p>
                      <span className="text-[10px] text-[#737373] block mt-1 font-mono">
                        Attempt 1 of 3 · Standard review SLA: 2–4 business hours
                      </span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-[#262626] bg-[#181818] p-12 text-center text-[#737373]">
            <Search size={32} className="mx-auto text-[#404040] mb-3" />
            <h4 className="text-sm font-semibold text-[#F5F5F5]">No Application Found</h4>
            <p className="text-xs text-[#737373] mt-1 max-w-sm mx-auto">
              Please enter a valid Application Tracking Reference ID (e.g. CR-REG-2026-8941) or
              registered work email.
            </p>
          </div>
        )}

        {/* Footer actions */}
        <div className="mt-8 flex items-center justify-between text-xs text-[#A3A3A3]">
          <Link to="/" className="hover:text-[#F5F5F5] transition-colors">
            ← Return to Home
          </Link>
          <Link to="/login" className="text-[#648CFF] hover:underline">
            Already verified? Common Sign In
          </Link>
        </div>
      </div>

      {/* Resubmission Modal */}
      {showResubmitModal && activeRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-in fade-in">
          <div className="relative max-w-lg w-full rounded-lg border border-[#262626] bg-[#181818] p-6 shadow-2xl">
            <h3 className="text-base font-extrabold font-['Manrope'] text-[#F5F5F5] mb-1">
              Resubmit Bank Employee ID Card
            </h3>
            <p className="text-xs text-[#A3A3A3] mb-4 leading-relaxed">
              Upload a high-resolution, unblurred photograph or scan of your employee ID badge to
              resolve the administrator's review query:
            </p>

            <div className="p-3 rounded-md border border-amber-500/30 bg-amber-950/20 text-xs text-amber-200 mb-4">
              <strong>Query:</strong> {activeRecord.resubmissionReason}
            </div>

            <form onSubmit={handleResubmit} className="space-y-4">
              <div className="border-2 border-dashed border-[#262626] hover:border-[#D62839]/60 rounded-md p-5 bg-[#101010] text-center relative cursor-pointer">
                <input
                  type="file"
                  accept="image/*"
                  required
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      setNewFile(f);
                      setNewPreviewUrl(URL.createObjectURL(f));
                    }
                  }}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
                <Upload size={22} className="mx-auto text-[#D62839] mb-2" />
                <span className="text-xs text-[#F5F5F5] font-medium block">
                  {newFile ? newFile.name : 'Click to select replacement ID card image'}
                </span>
                <span className="text-[10px] text-[#737373]">Max size 10MB</span>
              </div>

              {newPreviewUrl && (
                <div className="p-2 rounded-md border border-[#262626] bg-[#101010] max-h-36 overflow-hidden flex items-center justify-center">
                  <img
                    src={newPreviewUrl}
                    alt="Replacement Preview"
                    className="max-h-32 object-contain rounded"
                  />
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#262626]">
                <button
                  type="button"
                  onClick={() => setShowResubmitModal(false)}
                  className="px-4 py-2 text-xs text-[#A3A3A3] hover:text-[#F5F5F5]"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isResubmitting}
                  className="px-5 py-2 rounded-md text-xs font-bold text-white bg-[#D62839] hover:bg-[#E5394B] shadow-md shadow-[#D62839]/20 transition-all flex items-center gap-1.5"
                >
                  {isResubmitting ? (
                    <>
                      <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Resubmitting...</span>
                    </>
                  ) : (
                    <span>Submit Replacement Card</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
