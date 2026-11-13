import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  ShieldCheck,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Clock,
  Search,
  FileText,
  ChevronRight,
  RotateCcw,
  AlertCircle,
  X,
} from 'lucide-react';
import { RegistrationRecord, RegistrationStatus } from '../types/auth';
import { REGISTERED_BANKS } from '../data/mockData';
import { useApp } from '../context/AppContext';

export const AdminReviewPage: React.FC = () => {
  const navigate = useNavigate();
  const { registrations, updateRegistrationStatus, currentUser, addToast } = useApp();

  const [selectedStatusFilter, setSelectedStatusFilter] = useState<string>('ALL');
  const [selectedBankFilter, setSelectedBankFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRecordId, setSelectedRecordId] = useState<string>(
    registrations[0]?.id || ''
  );

  // Action Modals: Rejection & Resubmission (both require mandatory reasons!)
  const [actionModalType, setActionModalType] = useState<
    'APPROVE' | 'REJECT' | 'RESUBMISSION' | null
  >(null);
  const [mandatoryReason, setMandatoryReason] = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);

  // Filter registrations
  const filtered = registrations.filter((r) => {
    const matchesStatus =
      selectedStatusFilter === 'ALL' || r.status === selectedStatusFilter;
    const matchesBank =
      selectedBankFilter === 'ALL' || r.bankId === selectedBankFilter;
    const matchesSearch =
      r.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.id.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.workEmail.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.employeeId.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesStatus && matchesBank && matchesSearch;
  });

  const selectedRecord =
    registrations.find((r) => r.id === selectedRecordId) || filtered[0] || null;

  const handleOpenActionModal = (type: 'APPROVE' | 'REJECT' | 'RESUBMISSION') => {
    setActionModalType(type);
    setMandatoryReason('');
    setReasonError(null);
  };

  const handleConfirmAction = () => {
    if (!selectedRecord || !actionModalType) return;

    if (actionModalType === 'REJECT' || actionModalType === 'RESUBMISSION') {
      if (!mandatoryReason.trim() || mandatoryReason.trim().length < 10) {
        setReasonError(
          'A mandatory reason of at least 10 characters is required for regulatory auditability.'
        );
        return;
      }
    }

    if (actionModalType === 'APPROVE') {
      updateRegistrationStatus(
        selectedRecord.id,
        'APPROVED',
        'Credentials and HRMS record verified by Compliance Officer.',
        'Employee approved for workspace access.'
      );
      addToast(
        'success',
        'Application Approved',
        `Employee ${selectedRecord.fullName} (${selectedRecord.id}) has been approved and provisioned.`
      );
    } else if (actionModalType === 'REJECT') {
      updateRegistrationStatus(selectedRecord.id, 'REJECTED', mandatoryReason.trim());
      addToast(
        'error',
        'Application Rejected',
        `Registration ${selectedRecord.id} rejected. Reason logged in compliance audit trail.`
      );
    } else if (actionModalType === 'RESUBMISSION') {
      updateRegistrationStatus(
        selectedRecord.id,
        'RESUBMISSION_REQUIRED',
        mandatoryReason.trim()
      );
      addToast(
        'warning',
        'Resubmission Requested',
        `Request dispatched to ${selectedRecord.workEmail}. Status updated to Resubmission Required.`
      );
    }

    setActionModalType(null);
  };

  const getStatusBadge = (status: RegistrationStatus) => {
    switch (status) {
      case 'APPROVED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-950/40 border border-emerald-500/40 text-emerald-400">
            <CheckCircle2 size={11} className="text-emerald-400" />
            Approved
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-[#D62839]/15 border border-[#D62839]/40 text-[#D62839]">
            <XCircle size={11} className="text-[#D62839]" />
            Rejected
          </span>
        );
      case 'RESUBMISSION_REQUIRED':
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-950/40 border border-amber-500/40 text-amber-300">
            <AlertTriangle size={11} className="text-amber-400" />
            Resubmission
          </span>
        );
      case 'PENDING':
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-[#202020] border border-[#333333] text-[#648CFF]">
            <Clock size={11} className="text-[#648CFF]" />
            Pending Review
          </span>
        );
    }
  };

  const pendingCount = registrations.filter((r) => r.status === 'PENDING').length;

  return (
    <div className="min-h-screen bg-[#101010] text-[#F5F5F5] flex flex-col selection:bg-[#D62839]/30 selection:text-white">
      {/* Top Banner for Admin Context */}
      <div className="border-b border-[#262626] bg-[#181818] px-4 sm:px-6 lg:px-8 py-4">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-md bg-[#202020] border border-[#333333] flex items-center justify-center text-[#D62839]">
              <ShieldCheck size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold font-['Manrope'] text-[#F5F5F5]">
                  Compliance Verification Gateway
                </h1>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#202020] text-[#D62839] border border-[#333333]">
                  ADMIN CONSOLE
                </span>
              </div>
              <p className="text-xs text-[#A3A3A3]">
                Authorized Officer:{' '}
                <strong className="text-[#F5F5F5]">
                  {currentUser?.fullName || 'Sarah Chen'} (Chief Compliance Officer)
                </strong>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="px-3 py-1 rounded-md border border-[#262626] bg-[#101010] text-xs text-[#A3A3A3] flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-[#D62839] animate-pulse" />
              <span>Pending Queue:</span>
              <strong className="text-[#F5F5F5] font-mono">{pendingCount} requests</strong>
            </div>

            <Link
              to="/employee/dashboard"
              className="text-xs text-[#A3A3A3] hover:text-[#F5F5F5] transition-colors flex items-center gap-1"
            >
              <span>View Risk Dashboard</span>
              <ChevronRight size={13} />
            </Link>
          </div>
        </div>
      </div>

      {/* Main Review Workspace Grid */}
      <div className="flex-1 max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Filterable Registrations Queue (5 cols) */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            {/* Search and Filters */}
            <div className="rounded-lg border border-[#262626] bg-[#181818] p-4 space-y-3">
              <div className="relative">
                <Search size={14} className="absolute left-3 top-2.5 text-[#737373]" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Filter by applicant, bank ID or tracking #..."
                  className="w-full pl-9 pr-3 py-2 bg-[#101010] border border-[#262626] rounded-md text-xs text-[#F5F5F5] placeholder-[#737373] focus:outline-none focus:border-[#D62839]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="text-[10px] uppercase font-semibold text-[#737373] block mb-1">
                    Status
                  </label>
                  <select
                    value={selectedStatusFilter}
                    onChange={(e) => setSelectedStatusFilter(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-[#101010] border border-[#262626] rounded-md text-xs text-[#F5F5F5] focus:outline-none focus:border-[#D62839]"
                  >
                    <option value="ALL">All Statuses ({registrations.length})</option>
                    <option value="PENDING">Pending Review</option>
                    <option value="APPROVED">Approved</option>
                    <option value="RESUBMISSION_REQUIRED">Resubmission</option>
                    <option value="REJECTED">Rejected</option>
                  </select>
                </div>

                <div>
                  <label className="text-[10px] uppercase font-semibold text-[#737373] block mb-1">
                    Bank
                  </label>
                  <select
                    value={selectedBankFilter}
                    onChange={(e) => setSelectedBankFilter(e.target.value)}
                    className="w-full px-2.5 py-1.5 bg-[#101010] border border-[#262626] rounded-md text-xs text-[#F5F5F5] focus:outline-none focus:border-[#D62839]"
                  >
                    <option value="ALL">All Banks</option>
                    {REGISTERED_BANKS.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.shortName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Registration Cards Queue List */}
            <div className="space-y-2.5 max-h-[720px] overflow-y-auto pr-1">
              {filtered.length === 0 ? (
                <div className="p-8 text-center rounded-lg border border-[#262626] bg-[#181818] text-xs text-[#737373]">
                  No employee registrations match active filters.
                </div>
              ) : (
                filtered.map((item) => (
                  <div
                    key={item.id}
                    onClick={() => setSelectedRecordId(item.id)}
                    className={`p-3.5 rounded-lg border cursor-pointer transition-all ${
                      selectedRecord?.id === item.id
                        ? 'border-[#D62839] bg-[#202020] shadow-md'
                        : 'border-[#262626] bg-[#181818] hover:bg-[#202020] hover:border-[#383838]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-mono text-[11px] font-semibold text-[#D62839]">
                        {item.id}
                      </span>
                      {getStatusBadge(item.status)}
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-[#F5F5F5] truncate max-w-[170px]">
                        {item.fullName}
                      </span>
                      <span className="text-[10px] text-[#A3A3A3] font-mono">
                        {item.employeeId}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[10.5px] text-[#A3A3A3] mt-2 pt-2 border-t border-[#262626]">
                      <span className="truncate">{item.bankName}</span>
                      <span className="text-[9.5px] text-[#737373]">
                        Attempt {item.verificationAttempts}/3
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right Column: Detailed Verification & Adjudication Workspace (7 cols) */}
          <div className="lg:col-span-7">
            {selectedRecord ? (
              <div className="rounded-lg border border-[#262626] bg-[#181818] p-6 shadow-2xl space-y-6">
                {/* Header & Adjudication Actions */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#262626]">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-lg font-extrabold font-['Manrope'] text-[#F5F5F5]">
                        {selectedRecord.fullName}
                      </h3>
                      {getStatusBadge(selectedRecord.status)}
                    </div>
                    <div className="text-[11px] font-mono text-[#A3A3A3] mt-0.5">
                      Tracking ID: <span className="text-[#D62839]">{selectedRecord.id}</span> ·
                      Attempt count: {selectedRecord.verificationAttempts}/3
                    </div>
                  </div>

                  {/* Administrator Action Bar */}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenActionModal('APPROVE')}
                      className="px-3.5 py-1.5 rounded-md text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-500 shadow-sm transition-all flex items-center gap-1.5"
                    >
                      <CheckCircle2 size={13} />
                      <span>Approve</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenActionModal('RESUBMISSION')}
                      className="px-3.5 py-1.5 rounded-md text-xs font-semibold text-amber-300 border border-amber-500/40 bg-amber-950/40 hover:bg-amber-900/50 shadow-sm transition-all flex items-center gap-1.5"
                    >
                      <RotateCcw size={13} />
                      <span>Request Resubmission</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleOpenActionModal('REJECT')}
                      className="px-3.5 py-1.5 rounded-md text-xs font-semibold text-[#D62839] border border-[#D62839]/40 bg-[#D62839]/10 hover:bg-[#D62839]/20 shadow-sm transition-all flex items-center gap-1.5"
                    >
                      <XCircle size={13} />
                      <span>Reject</span>
                    </button>
                  </div>
                </div>

                {/* Attempt Count Notice */}
                {selectedRecord.verificationAttempts >= 3 && (
                  <div className="p-3 rounded-md border border-amber-500/40 bg-amber-950/20 text-xs text-amber-200 flex items-start gap-2.5">
                    <AlertTriangle size={16} className="text-amber-400 shrink-0 mt-0.5" />
                    <div>
                      <strong>Three-Attempt Limit Reached:</strong> This employee's automated
                      credential verification reached the 3-attempt ceiling. Manual compliance review
                      and administrator sign-off is mandatory before access can be provisioned.
                    </div>
                  </div>
                )}

                {/* Two-Tier Verification Audit Status Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-md border border-[#262626] bg-[#101010]">
                    <span className="text-[9.5px] uppercase font-bold text-[#737373] block">
                      Stage 1 KYC
                    </span>
                    <span className="font-semibold text-emerald-400 flex items-center gap-1 mt-1">
                      <CheckCircle2 size={12} /> Confirmed
                    </span>
                    <span className="text-[10px] text-[#A3A3A3] font-mono mt-0.5 block">
                      •••• {selectedRecord.aadhaarLast4}
                    </span>
                  </div>

                  <div className="p-3 rounded-md border border-[#262626] bg-[#101010]">
                    <span className="text-[9.5px] uppercase font-bold text-[#737373] block">
                      Domain Match
                    </span>
                    <span className="font-semibold text-emerald-400 flex items-center gap-1 mt-1">
                      <CheckCircle2 size={12} /> {selectedRecord.emailDomainStatus}
                    </span>
                    <span className="text-[10px] text-[#A3A3A3] font-mono mt-0.5 block truncate">
                      {selectedRecord.workEmail.split('@')[1]}
                    </span>
                  </div>

                  <div className="p-3 rounded-md border border-[#262626] bg-[#101010]">
                    <span className="text-[9.5px] uppercase font-bold text-[#737373] block">
                      HRMS Record
                    </span>
                    <span
                      className={`font-semibold flex items-center gap-1 mt-1 ${
                        selectedRecord.recordMatchingStatus === 'EXACT_MATCH'
                          ? 'text-emerald-400'
                          : selectedRecord.recordMatchingStatus === 'PARTIAL_MATCH'
                          ? 'text-amber-400'
                          : 'text-[#D62839]'
                      }`}
                    >
                      {selectedRecord.recordMatchingStatus === 'EXACT_MATCH' ? (
                        <CheckCircle2 size={12} />
                      ) : (
                        <AlertCircle size={12} />
                      )}
                      {selectedRecord.recordMatchingStatus.replace('_', ' ')}
                    </span>
                    <span className="text-[10px] text-[#A3A3A3] font-mono mt-0.5 block">
                      {selectedRecord.employeeId}
                    </span>
                  </div>

                  <div className="p-3 rounded-md border border-[#262626] bg-[#101010]">
                    <span className="text-[9.5px] uppercase font-bold text-[#737373] block">
                      OCR Score
                    </span>
                    <span className="font-semibold text-[#648CFF] flex items-center gap-1 mt-1 font-mono">
                      {selectedRecord.ocrExtracted.confidenceScore}%
                    </span>
                    <span className="text-[10px] text-[#737373] mt-0.5 block">Confidence</span>
                  </div>
                </div>

                {/* Uploaded Physical ID Card Inspection & Side-by-Side OCR comparison */}
                <div>
                  <h4 className="text-xs font-bold text-[#A3A3A3] uppercase tracking-wider mb-3 flex items-center gap-2">
                    <FileText size={14} className="text-[#648CFF]" />
                    <span>Uploaded Physical ID Card & OCR Verification</span>
                  </h4>

                  <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
                    {/* ID Card Image Preview */}
                    <div className="md:col-span-5 rounded-md border border-[#262626] bg-[#101010] p-2 overflow-hidden shadow-inner">
                      <div className="relative rounded overflow-hidden aspect-[4/3] bg-[#181818] group">
                        <img
                          src={selectedRecord.idCardPreviewUrl}
                          alt="Physical ID Card"
                          className="w-full h-full object-cover transition-transform group-hover:scale-105 duration-300"
                        />
                        <div className="absolute bottom-2 left-2 right-2 px-2 py-1 bg-black/80 rounded text-[9.5px] font-mono text-[#A3A3A3] truncate">
                          {selectedRecord.idCardFileName}
                        </div>
                      </div>
                    </div>

                    {/* Extracted vs Applicant Comparison Table */}
                    <div className="md:col-span-7 space-y-2 text-xs">
                      <div className="rounded-md border border-[#262626] bg-[#101010] p-3 space-y-2.5">
                        <div className="flex items-center justify-between pb-2 border-b border-[#262626] text-[10px] text-[#737373] font-semibold uppercase">
                          <span>Verification Field</span>
                          <span>OCR Output vs Applicant Input</span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-[#A3A3A3]">Employee Name:</span>
                          <span className="font-semibold text-[#F5F5F5]">
                            {selectedRecord.ocrExtracted.name}
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-[#A3A3A3]">Bank Institution:</span>
                          <span className="font-semibold text-[#F5F5F5]">
                            {selectedRecord.bankName}
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-[#A3A3A3]">Badge ID Serial:</span>
                          <span className="font-mono text-[#648CFF]">
                            {selectedRecord.ocrExtracted.employeeId}
                          </span>
                        </div>

                        <div className="flex items-center justify-between">
                          <span className="text-[#A3A3A3]">Corporate Domain:</span>
                          <span className="font-mono text-emerald-400">
                            @{selectedRecord.workEmail.split('@')[1]}
                          </span>
                        </div>

                        {selectedRecord.ocrExtracted.department && (
                          <div className="flex items-center justify-between">
                            <span className="text-[#A3A3A3]">Department:</span>
                            <span className="text-[#F5F5F5]">
                              {selectedRecord.ocrExtracted.department}
                            </span>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Audit & Compliance Log */}
                <div className="pt-4 border-t border-[#262626] text-xs">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-[10px] uppercase font-bold text-[#737373]">
                      Adjudication Log & Previous Decision
                    </span>
                    <span className="text-[10px] font-mono text-[#525252]">
                      Immutable Compliance Ledger
                    </span>
                  </div>

                  <div className="p-3 rounded-md border border-[#262626] bg-[#101010] space-y-1.5 text-xs text-[#A3A3A3]">
                    <div>
                      <strong className="text-[#737373]">Last Reviewed By:</strong>{' '}
                      <span className="font-medium text-[#F5F5F5]">
                        {selectedRecord.reviewedBy || 'Not yet reviewed'}
                      </span>
                    </div>
                    {selectedRecord.reviewedAt && (
                      <div>
                        <strong className="text-[#737373]">Decision Timestamp:</strong>{' '}
                        <span className="font-mono text-[#A3A3A3]">
                          {selectedRecord.reviewedAt}
                        </span>
                      </div>
                    )}
                    {selectedRecord.rejectionReason && (
                      <div className="text-[#D62839] mt-1">
                        <strong className="text-[#D62839]">Rejection Reason:</strong>{' '}
                        {selectedRecord.rejectionReason}
                      </div>
                    )}
                    {selectedRecord.resubmissionReason && (
                      <div className="text-amber-300 mt-1">
                        <strong className="text-amber-400">Resubmission Request Query:</strong>{' '}
                        {selectedRecord.resubmissionReason}
                      </div>
                    )}
                    {selectedRecord.adminComment && (
                      <div className="text-emerald-400 mt-1">
                        <strong className="text-emerald-400">Officer Comment:</strong>{' '}
                        {selectedRecord.adminComment}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-lg border border-[#262626] bg-[#181818] p-12 text-center text-[#737373]">
                <FileText size={36} className="mx-auto text-[#404040] mb-3" />
                <h4 className="text-sm font-semibold text-[#F5F5F5]">
                  Select a Registration from Queue
                </h4>
                <p className="text-xs text-[#737373] mt-1">
                  Choose an employee record from the left column to review physical credentials,
                  OCR results, and compliance checks.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Action Modal (Approve, Reject, or Request Resubmission) */}
      {actionModalType && selectedRecord && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-in fade-in">
          <div className="relative max-w-lg w-full rounded-lg border border-[#262626] bg-[#181818] p-6 shadow-2xl">
            <button
              onClick={() => setActionModalType(null)}
              className="absolute top-4 right-4 text-[#737373] hover:text-white"
            >
              <X size={16} />
            </button>

            {/* Modal Title */}
            <h3 className="text-base font-extrabold font-['Manrope'] text-[#F5F5F5] mb-1">
              {actionModalType === 'APPROVE' && 'Confirm Employee Credential Approval'}
              {actionModalType === 'REJECT' && 'Decline Employee Registration Request'}
              {actionModalType === 'RESUBMISSION' && 'Request Credential Resubmission'}
            </h3>

            <p className="text-xs text-[#A3A3A3] mb-4 leading-relaxed">
              Target Applicant: <strong className="text-[#F5F5F5]">{selectedRecord.fullName}</strong>{' '}
              ({selectedRecord.id} · {selectedRecord.bankName})
            </p>

            {reasonError && (
              <div className="mb-4 p-3 rounded-md border border-[#D62839]/40 bg-[#D62839]/10 text-xs text-[#F5F5F5] flex items-start gap-2">
                <AlertCircle size={15} className="shrink-0 mt-0.5 text-[#D62839]" />
                <span>{reasonError}</span>
              </div>
            )}

            {/* Mandatory Reason for Rejection / Resubmission */}
            {(actionModalType === 'REJECT' || actionModalType === 'RESUBMISSION') && (
              <div className="mb-4">
                <label className="block text-xs font-semibold text-[#F5F5F5] mb-1.5">
                  Mandatory Compliance Reason <span className="text-[#D62839]">*</span>
                </label>
                <textarea
                  rows={3}
                  value={mandatoryReason}
                  onChange={(e) => {
                    setMandatoryReason(e.target.value);
                    if (reasonError) setReasonError(null);
                  }}
                  placeholder={
                    actionModalType === 'REJECT'
                      ? 'e.g. Employee ID does not match active HRMS bank directory. Domain ownership failed.'
                      : 'e.g. Uploaded badge scan is blurry near hologram and serial code. Please provide clear scan.'
                  }
                  className="w-full px-3 py-2 bg-[#101010] border border-[#262626] rounded-md text-xs text-[#F5F5F5] placeholder-[#737373] focus:outline-none focus:border-[#D62839]"
                />
                <span className="text-[10px] text-[#737373] mt-1 block">
                  This justification is archived in the compliance audit trail and delivered to the applicant.
                </span>
              </div>
            )}

            {actionModalType === 'APPROVE' && (
              <div className="mb-4 p-3.5 rounded-md border border-emerald-500/30 bg-emerald-950/20 text-xs text-emerald-300 leading-relaxed">
                Approval will activate this employee's corporate workspace account, link their bank
                branding, and grant access to the credit risk intelligence dashboard.
              </div>
            )}

            {/* Modal Actions */}
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#262626]">
              <button
                type="button"
                onClick={() => setActionModalType(null)}
                className="px-4 py-2 text-xs text-[#A3A3A3] hover:text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmAction}
                className={`px-5 py-2 rounded-md text-xs font-bold text-white shadow-md transition-all ${
                  actionModalType === 'APPROVE'
                    ? 'bg-emerald-600 hover:bg-emerald-500'
                    : actionModalType === 'REJECT'
                    ? 'bg-[#D62839] hover:bg-[#E5394B]'
                    : 'bg-amber-600 hover:bg-amber-500'
                }`}
              >
                {actionModalType === 'APPROVE' && 'Approve & Provision Account'}
                {actionModalType === 'REJECT' && 'Confirm Rejection'}
                {actionModalType === 'RESUBMISSION' && 'Send Resubmission Notice'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
