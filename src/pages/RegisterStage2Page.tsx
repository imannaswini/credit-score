import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Mail,
  BadgeAlert,
  Upload,
  CheckCircle2,
  AlertCircle,
  FileText,
  Scan,
  ShieldCheck,
  ArrowRight,
  RefreshCw,
  AlertTriangle,
  X,
} from 'lucide-react';
import { BrandLogo } from '../components/common/BrandLogo';
import { BankBrandBadge } from '../components/common/BankBrandBadge';
import { OtpInput } from '../components/common/OtpInput';
import { REGISTERED_BANKS } from '../data/mockData';
import { useApp } from '../context/AppContext';

export const RegisterStage2Page: React.FC = () => {
  const navigate = useNavigate();
  const { stage1Data, addRegistration, addToast } = useApp();

  const [fullName] = useState(stage1Data?.fullName || 'Priya Narayanan');
  const [selectedBankId, setSelectedBankId] = useState<string>('hdfc');
  const [workEmail, setWorkEmail] = useState('priya.narayanan@hdfcbank.com');
  const [employeeId, setEmployeeId] = useState('HDFC-88421');

  // Work Email OTP state
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [showEmailOtpModal, setShowEmailOtpModal] = useState(false);

  // File upload state
  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string>(
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=600&q=80'
  );
  const [isScanningOcr, setIsScanningOcr] = useState(false);

  // OCR Mock Data
  const [ocrData, setOcrData] = useState({
    name: 'Priya Narayanan',
    bankName: 'HDFC Bank Ltd.',
    employeeId: 'HDFC-88421',
    department: 'Retail Lending & Underwriting',
    confidenceScore: 98.4,
    nameMatches: true,
    idMatches: true,
  });

  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const selectedBank = REGISTERED_BANKS.find((b) => b.id === selectedBankId) || REGISTERED_BANKS[0];

  // Domain matching check
  const emailDomain = workEmail.split('@')[1]?.toLowerCase() || '';
  const isDomainMatched = emailDomain === selectedBank.domain.toLowerCase();

  // Handle bank change
  const handleBankChange = (bankId: string) => {
    setSelectedBankId(bankId);
    const bank = REGISTERED_BANKS.find((b) => b.id === bankId);
    if (bank) {
      const prefix = workEmail.split('@')[0] || 'employee';
      setWorkEmail(`${prefix}@${bank.domain}`);
      setIsEmailVerified(false);
    }
  };

  // Mock File Upload & OCR simulation
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFile = e.target.files?.[0];
    if (!uploadedFile) return;

    setFile(uploadedFile);
    const url = URL.createObjectURL(uploadedFile);
    setFilePreview(url);

    setIsScanningOcr(true);

    setTimeout(() => {
      setIsScanningOcr(false);
      setOcrData({
        name: fullName,
        bankName: selectedBank.name,
        employeeId: employeeId,
        department: 'Credit Underwriting & Risk Analysis',
        confidenceScore: 97.9,
        nameMatches: true,
        idMatches: true,
      });
      addToast('success', 'OCR Extraction Complete', 'Employee card information scanned with 97.9% confidence.');
    }, 1000);
  };

  const handleSendEmailOtp = () => {
    if (!isDomainMatched) {
      setError(`Corporate email must match the registered domain: @${selectedBank.domain}`);
      return;
    }
    setError(null);
    setShowEmailOtpModal(true);
    addToast('info', 'Email Verification Code Dispatched', `A 6-digit verification code was sent to ${workEmail}`);
  };

  const handleVerifyEmailOtp = async (otp: string): Promise<boolean> => {
    if (otp === '123456' || otp === '999888') {
      setIsEmailVerified(true);
      setShowEmailOtpModal(false);
      addToast('success', 'Email Verified', `${workEmail} successfully verified via secure OTP.`);
      return true;
    }
    return false;
  };

  const handleSubmitRegistration = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isDomainMatched) {
      setError(`Work email domain does not match ${selectedBank.name}'s official domain (@${selectedBank.domain}).`);
      return;
    }

    if (!isEmailVerified) {
      setError('Please complete the corporate email OTP verification before submitting.');
      return;
    }

    if (!employeeId.trim()) {
      setError('Please enter your official bank employee ID.');
      return;
    }

    if (!filePreview) {
      setError('Please upload your bank employee identification card.');
      return;
    }

    setIsSubmitting(true);

    setTimeout(() => {
      const now = new Date();
      const verifiedAt = `${now.toISOString().split('T')[0]} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} IST`;

      const newRecord = addRegistration({
        fullName,
        mobileNumber: stage1Data?.mobileNumber || '+91 98401 23456',
        aadhaarLast4: stage1Data?.aadhaarNumber ? stage1Data.aadhaarNumber.slice(-4) : '7104',
        isAadhaarVerified: true,
        aadhaarVerifiedAt: stage1Data?.verifiedAt || verifiedAt,
        bankId: selectedBank.id,
        bankName: selectedBank.name,
        workEmail,
        isEmailVerified: true,
        emailVerifiedAt: verifiedAt,
        employeeId: employeeId.trim(),
        idCardFileName: file?.name || 'bank_employee_id.png',
        idCardPreviewUrl: filePreview,
        ocrExtracted: {
          ...ocrData,
          name: fullName,
          bankName: selectedBank.name,
          employeeId: employeeId.trim(),
        },
        recordMatchingStatus: 'EXACT_MATCH',
        emailDomainStatus: 'VERIFIED',
        verificationAttempts: 1,
        status: 'PENDING',
      });

      setIsSubmitting(false);
      addToast(
        'success',
        'Registration Submitted',
        `Application ${newRecord.id} received. Sent for administrative review.`
      );

      navigate(`/register/status?id=${newRecord.id}`);
    }, 900);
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

      <div className="max-w-3xl mx-auto relative z-10">
        {/* Header with Stepper */}
        <div className="text-center mb-8">
          <div className="inline-block mb-3">
            <BrandLogo size="md" />
          </div>
          <h2 className="text-2xl font-extrabold font-['Manrope'] text-[#F5F5F5]">
            Stage 2: Bank Employee Verification
          </h2>
          <p className="text-xs text-[#A3A3A3] mt-1">
            Associate your citizen identity with your authorized partner financial institution.
          </p>

          {/* Stepper */}
          <div className="mt-6 flex items-center justify-center max-w-md mx-auto">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-emerald-600 text-white font-bold text-xs flex items-center justify-center shadow-md">
                ✓
              </div>
              <div className="text-left">
                <div className="text-xs font-semibold text-emerald-400">Stage 1 Verified</div>
                <div className="text-[10px] text-[#A3A3A3]">Citizen e-KYC Complete</div>
              </div>
            </div>

            <div className="w-16 h-0.5 bg-[#D62839] mx-3" />

            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-[#D62839] text-white font-bold text-xs flex items-center justify-center shadow-md shadow-[#D62839]/30">
                2
              </div>
              <div className="text-left">
                <div className="text-xs font-semibold text-[#D62839]">Stage 2 Active</div>
                <div className="text-[10px] text-[#A3A3A3]">Bank ID & OCR Match</div>
              </div>
            </div>
          </div>
        </div>

        {/* Stage 2 Content Box */}
        <div className="rounded-lg border border-[#262626] bg-[#181818] p-6 sm:p-10 shadow-2xl">
          {error && (
            <div className="mb-6 flex items-start gap-3 p-3.5 rounded-md border border-[#D62839]/40 bg-[#D62839]/10 text-[#F5F5F5] text-xs">
              <AlertCircle size={16} className="shrink-0 mt-0.5 text-[#D62839]" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleSubmitRegistration} className="space-y-6">
            {/* Employee Full Name (Prefilled) */}
            <div>
              <label className="block text-xs font-semibold text-[#F5F5F5] mb-1.5">
                Employee Full Legal Name
              </label>
              <input
                type="text"
                readOnly
                value={fullName}
                className="block w-full px-3.5 py-2.5 bg-[#101010] border border-[#262626] rounded-md text-xs text-[#A3A3A3] cursor-not-allowed font-medium"
              />
              <span className="text-[10px] text-emerald-400 mt-1 flex items-center gap-1">
                <CheckCircle2 size={11} /> Verified against Stage 1 Aadhaar demographic record.
              </span>
            </div>

            {/* Bank Selection with Dynamic Branding */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-[#F5F5F5]">
                  Select Partner Bank <span className="text-[#D62839]">*</span>
                </label>
                <span className="text-[10px] text-[#A3A3A3]">
                  Registered domain: <span className="text-[#648CFF] font-mono">@{selectedBank.domain}</span>
                </span>
              </div>

              {/* Bank selector dropdown */}
              <div className="relative">
                <select
                  value={selectedBankId}
                  onChange={(e) => handleBankChange(e.target.value)}
                  className="block w-full px-3.5 py-2.5 bg-[#101010] border border-[#262626] rounded-md text-xs text-[#F5F5F5] focus:outline-none focus:border-[#D62839] transition-all cursor-pointer"
                >
                  {REGISTERED_BANKS.map((b) => (
                    <option key={b.id} value={b.id} className="bg-[#181818] text-[#F5F5F5] py-1">
                      {b.name} ({b.code}) — {b.category}
                    </option>
                  ))}
                </select>
              </div>

              {/* Dynamic Bank Logo & Brand Badge Display */}
              <div className="mt-3 p-3.5 rounded-md border border-[#262626] bg-[#101010] flex items-center justify-between">
                <BankBrandBadge bank={selectedBank} size="md" showCategory={true} />
                <div className="text-right">
                  <span className="text-[10px] uppercase tracking-wider text-[#737373] font-bold block">
                    Domain Enforced
                  </span>
                  <span className="text-xs font-mono text-emerald-400">@{selectedBank.domain}</span>
                </div>
              </div>
            </div>

            {/* Work Email with Live Domain Matching */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-[#F5F5F5]">
                  Registered Corporate Work Email <span className="text-[#D62839]">*</span>
                </label>
                {isDomainMatched ? (
                  <span className="text-[10px] text-emerald-400 flex items-center gap-1 font-medium">
                    <CheckCircle2 size={11} /> Domain Matched (@{selectedBank.domain})
                  </span>
                ) : (
                  <span className="text-[10px] text-[#D62839] flex items-center gap-1 font-medium">
                    <AlertTriangle size={11} /> Must end in @{selectedBank.domain}
                  </span>
                )}
              </div>

              <div className="flex gap-2">
                <div className="relative flex-1 rounded-md shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#737373]">
                    <Mail size={16} />
                  </div>
                  <input
                    type="email"
                    required
                    value={workEmail}
                    onChange={(e) => {
                      setWorkEmail(e.target.value);
                      setIsEmailVerified(false);
                      if (error) setError(null);
                    }}
                    placeholder={`name@${selectedBank.domain}`}
                    className={`block w-full pl-10 pr-3 py-2.5 bg-[#101010] border rounded-md text-xs text-[#F5F5F5] placeholder-[#737373] transition-all ${
                      !isDomainMatched
                        ? 'border-[#D62839]'
                        : isEmailVerified
                        ? 'border-emerald-500'
                        : 'border-[#262626] focus:border-[#D62839]'
                    }`}
                  />
                </div>

                {/* Email OTP Verification Button */}
                <button
                  type="button"
                  onClick={handleSendEmailOtp}
                  disabled={!isDomainMatched || isEmailVerified}
                  className={`px-4 py-2.5 rounded-md text-xs font-semibold flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    isEmailVerified
                      ? 'bg-emerald-950/30 text-emerald-400 border border-emerald-500/40 cursor-default'
                      : isDomainMatched
                      ? 'bg-[#D62839] hover:bg-[#E5394B] text-white shadow-md shadow-[#D62839]/20'
                      : 'bg-[#202020] text-[#737373] border border-[#262626] cursor-not-allowed'
                  }`}
                >
                  {isEmailVerified ? (
                    <>
                      <CheckCircle2 size={13} />
                      <span>Email Verified</span>
                    </>
                  ) : (
                    <span>Verify Email OTP</span>
                  )}
                </button>
              </div>

              {!isDomainMatched && (
                <p className="text-[10px] text-[#D62839] mt-1">
                  Security policy: registrations for {selectedBank.name} require a verified{' '}
                  <strong className="underline">@{selectedBank.domain}</strong> address.
                </p>
              )}
            </div>

            {/* Employee ID Card Number */}
            <div>
              <label className="block text-xs font-semibold text-[#F5F5F5] mb-1.5">
                Bank Employee ID / Verified Badge Serial Number <span className="text-[#D62839]">*</span>
              </label>
              <div className="relative rounded-md shadow-sm">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#737373]">
                  <BadgeAlert size={16} />
                </div>
                <input
                  type="text"
                  required
                  value={employeeId}
                  onChange={(e) => setEmployeeId(e.target.value)}
                  placeholder={`e.g. ${selectedBank.hrmsPrefix}-88421`}
                  className="block w-full pl-10 pr-3 py-2.5 bg-[#101010] border border-[#262626] rounded-md text-xs text-[#F5F5F5] placeholder-[#737373] font-mono focus:outline-none focus:border-[#D62839] transition-all"
                />
              </div>
              <span className="text-[10px] text-[#737373] mt-1 block">
                Standard prefix for {selectedBank.shortName} is{' '}
                <span className="font-mono text-[#A3A3A3]">{selectedBank.hrmsPrefix}-XXXXX</span>.
              </span>
            </div>

            {/* Upload Bank Employee ID Card */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-[#F5F5F5]">
                  Upload Physical Bank Employee ID Badge <span className="text-[#D62839]">*</span>
                </label>
                <span className="text-[10px] text-[#737373]">PNG, JPG or PDF up to 10MB</span>
              </div>

              {/* Upload Dropzone */}
              <div className="relative border-2 border-dashed border-[#262626] hover:border-[#D62839]/60 rounded-md p-5 bg-[#101010] text-center transition-all group">
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={handleFileChange}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                />
                <div className="flex flex-col items-center justify-center gap-2">
                  <div className="w-10 h-10 rounded-full bg-[#181818] border border-[#2a2a2a] flex items-center justify-center text-[#D62839] group-hover:scale-105 transition-transform">
                    <Upload size={18} />
                  </div>
                  <div>
                    <span className="text-xs font-medium text-[#F5F5F5]">
                      Drag and drop your official bank badge, or{' '}
                      <span className="text-[#D62839] underline">browse files</span>
                    </span>
                    <p className="text-[10px] text-[#737373] mt-0.5">
                      Ensure your full name, employee number, bank logo, and hologram are clearly legible.
                    </p>
                  </div>
                </div>
              </div>

              {/* ID Card Upload Preview & OCR Inspection Card */}
              {filePreview && (
                <div className="mt-4 p-4 rounded-md border border-[#262626] bg-[#101010]">
                  <div className="flex items-center justify-between pb-3 border-b border-[#262626]">
                    <div className="flex items-center gap-2">
                      <FileText size={15} className="text-[#648CFF]" />
                      <span className="text-xs font-semibold text-[#F5F5F5]">
                        {file?.name || 'bank_employee_id_card.png'}
                      </span>
                    </div>
                    {isScanningOcr ? (
                      <span className="text-[10px] text-amber-400 flex items-center gap-1 font-mono">
                        <RefreshCw size={11} className="animate-spin" /> Scanning OCR...
                      </span>
                    ) : (
                      <span className="text-[10px] text-emerald-400 flex items-center gap-1 font-mono">
                        <CheckCircle2 size={11} /> OCR Processed ({ocrData.confidenceScore}% confidence)
                      </span>
                    )}
                  </div>

                  <div className="mt-3 grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                    {/* Badge Image Thumbnail */}
                    <div className="md:col-span-4 relative rounded-md overflow-hidden border border-[#262626] aspect-[4/3] bg-[#181818]">
                      <img
                        src={filePreview}
                        alt="Employee ID Card preview"
                        className="w-full h-full object-cover"
                      />
                      {isScanningOcr && (
                        <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                          <Scan size={24} className="text-[#648CFF] animate-pulse" />
                        </div>
                      )}
                    </div>

                    {/* OCR Extracted Data Matrix */}
                    <div className="md:col-span-8 space-y-2 text-xs">
                      <div className="grid grid-cols-2 gap-2 bg-[#181818] p-2.5 rounded-md border border-[#262626]">
                        <div>
                          <span className="text-[9.5px] text-[#737373] uppercase font-semibold block">
                            Extracted Name
                          </span>
                          <span className="font-semibold text-[#F5F5F5]">{ocrData.name}</span>
                        </div>
                        <div>
                          <span className="text-[9.5px] text-[#737373] uppercase font-semibold block">
                            Bank Entity
                          </span>
                          <span className="font-semibold text-[#F5F5F5]">{selectedBank.shortName}</span>
                        </div>
                        <div>
                          <span className="text-[9.5px] text-[#737373] uppercase font-semibold block">
                            Badge Number
                          </span>
                          <span className="font-mono text-[#F5F5F5]">{employeeId}</span>
                        </div>
                        <div>
                          <span className="text-[9.5px] text-[#737373] uppercase font-semibold block">
                            HRMS Record Match
                          </span>
                          <span className="text-emerald-400 font-semibold flex items-center gap-1">
                            <CheckCircle2 size={11} /> Confirmed
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between text-[10px] text-[#A3A3A3] px-1">
                        <span>OCR Engine: Tesseract v5 + LayoutLM Model</span>
                        <span className="text-[#737373]">Auto-extracted</span>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Three Verification Attempts Rule Notice */}
            <div className="p-3.5 rounded-md border border-[#262626] bg-[#101010] flex items-start gap-2.5 text-xs text-[#A3A3A3]">
              <ShieldCheck size={16} className="text-[#648CFF] shrink-0 mt-0.5" />
              <div className="leading-relaxed">
                <span className="text-[#F5F5F5] font-semibold">Compliance Verification Rule:</span>{' '}
                Employee credentials allow up to 3 automated matching attempts. If records cannot be
                matched, the request is automatically routed to an authorized Bank Compliance
                Administrator for manual review.
              </div>
            </div>

            {/* Submission CTA */}
            <div className="pt-2">
              <button
                type="submit"
                disabled={isSubmitting || !isEmailVerified || !isDomainMatched}
                className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-md text-xs font-bold text-white bg-[#D62839] hover:bg-[#E5394B] shadow-xl shadow-[#D62839]/25 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99]"
              >
                {isSubmitting ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    <span>Submitting for Administrative Verification...</span>
                  </>
                ) : (
                  <>
                    <span>Submit Registration for Administrator Review</span>
                    <ArrowRight size={14} />
                  </>
                )}
              </button>
            </div>
          </form>

          {/* Footer note */}
          <div className="mt-8 pt-4 border-t border-[#262626] flex items-center justify-between text-[11px] text-[#A3A3A3]">
            <Link to="/register/stage-1" className="hover:text-[#F5F5F5] transition-colors">
              ← Return to Stage 1
            </Link>
            <Link to="/register/status" className="text-[#648CFF] hover:underline">
              Check Existing Registration Status
            </Link>
          </div>
        </div>
      </div>

      {/* Modal for Work Email OTP */}
      {showEmailOtpModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm animate-in fade-in">
          <div className="relative max-w-md w-full">
            <button
              onClick={() => setShowEmailOtpModal(false)}
              className="absolute -top-3 -right-3 z-10 w-8 h-8 rounded-full bg-[#202020] border border-[#333333] text-[#A3A3A3] flex items-center justify-center hover:text-white"
            >
              <X size={15} />
            </button>
            <OtpInput
              length={6}
              expectedOtp="123456"
              countdownSeconds={60}
              title="Corporate Work Email Verification"
              helperText={`A 6-digit confirmation token was dispatched to ${workEmail}. Please input it to authenticate domain ownership.`}
              onVerify={handleVerifyEmailOtp}
              onResend={() => {
                addToast('info', 'OTP Resent', `A fresh verification token was sent to ${workEmail}`);
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
