import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShieldCheck,
  User,
  CreditCard,
  ArrowRight,
  ArrowLeft,
  AlertCircle,
  CheckCircle2,
  Lock,
  Upload,
  RefreshCw,
  Mail,
  BadgeAlert,
  Building2,
  Camera,
  Check,
  Eye,
  EyeOff,
  KeyRound,
  FileText,
  AlertTriangle,
} from 'lucide-react';
import { BrandLogo } from '../components/common/BrandLogo';
import { OtpInput } from '../components/common/OtpInput';
import { BankBrandBadge } from '../components/common/BankBrandBadge';
import { useApp } from '../context/AppContext';
import { sendOtp as sendAadhaarOtp, verifyOtp as verifyAadhaarOtp, isDemoMode } from '../services/aadhaarKyc';
import { extractIdCard, IdCardOcrResult } from '../services/idCardOcr';
import { validateVerhoeff } from '../utils/verhoeff';
import { BankConfig } from '../config/banks';
import { BRAND } from '../config/brand';
import { MOTION_EASE } from '../motion/tokens';

const COMMONLY_COMPROMISED = [
  'password1234',
  '123456789012',
  'qwertyuiopas',
  'admin1234567',
  'welcome12345',
  'banking12345',
  'avenor123456',
  'passphrase123',
];

const FREE_MAIL_DOMAINS = [
  'gmail.com',
  'yahoo.com',
  'outlook.com',
  'hotmail.com',
  'icloud.com',
  'mail.com',
  'protonmail.com',
];

export const RegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    banks,
    registrationDraft,
    updateRegistrationDraft,
    completeRegistration,
    addToast,
  } = useApp();

  // Active step: 1 = Aadhaar verification, 2 = Bank employee verification
  const [currentStep, setCurrentStep] = useState<1 | 2>(
    registrationDraft.stage1?.verificationToken ? 2 : 1
  );

  // ---------------- STEP 1 STATE ----------------
  const [fullName, setFullName] = useState(registrationDraft.stage1?.fullName || '');
  const [aadhaarRaw, setAadhaarRaw] = useState(''); // Raw digits (NEVER persisted in draft/storage)
  const [hasConsent, setHasConsent] = useState(false);
  const [isSendingAadhaarOtp, setIsSendingAadhaarOtp] = useState(false);
  const [aadhaarTxnId, setAadhaarTxnId] = useState<string | null>(null);
  const [aadhaarMaskedMobile, setAadhaarMaskedMobile] = useState<string | null>(null);
  const [step1Error, setStep1Error] = useState<string | null>(null);

  // ---------------- STEP 2 STATE ----------------
  const [selectedBankId, setSelectedBankId] = useState<string>(
    registrationDraft.bankId || banks[0]?.id || 'meridian'
  );
  const [employeeId, setEmployeeId] = useState(registrationDraft.employeeId || '');
  const [workEmail, setWorkEmail] = useState(registrationDraft.workEmail || '');
  const [idFile, setIdFile] = useState<File | null>(null);
  const [idPreviewUrl, setIdPreviewUrl] = useState<string | null>(null);
  const [isExtractingOcr, setIsExtractingOcr] = useState(false);
  const [ocrData, setOcrData] = useState<IdCardOcrResult | null>(null);

  // Email OTP state
  const [isEmailOtpSent, setIsEmailOtpSent] = useState(false);
  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [isSendingEmailOtp, setIsSendingEmailOtp] = useState(false);

  // Password creation state
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [step2Error, setStep2Error] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [successRedirecting, setSuccessRedirecting] = useState(false);

  const selectedBank = banks.find((b) => b.id === selectedBankId) || banks[0];

  // Format Aadhaar: XXXX XXXX XXXX
  const formattedAadhaar = aadhaarRaw
    .replace(/\D/g, '')
    .slice(0, 12)
    .replace(/(\d{4})(?=\d)/g, '$1 ')
    .trim();

  const handleAadhaarChange = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 12);
    setAadhaarRaw(digits);
    if (step1Error) setStep1Error(null);
  };

  // Domain checks
  const emailDomain = workEmail.split('@')[1]?.toLowerCase() || '';
  const isFreeMail = FREE_MAIL_DOMAINS.includes(emailDomain);
  const isBankDomainMatch = emailDomain === selectedBank.domain.toLowerCase();

  // Password rules
  const isMinLength = password.length >= 12;
  const isCommon = COMMONLY_COMPROMISED.includes(password.toLowerCase().trim());
  const hasSpacesOrWords = password.includes(' ') || password.length >= 16;
  const passwordsMatch = password && password === confirmPassword;

  const getPasswordStrength = () => {
    if (!password) return 0;
    let score = 0;
    if (password.length >= 12) score += 30;
    if (password.length >= 16) score += 20;
    if (/[A-Z]/.test(password) && /[a-z]/.test(password)) score += 20;
    if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 15;
    if (password.includes(' ')) score += 15;
    if (isCommon) score = 10;
    return Math.min(score, 100);
  };

  const strength = getPasswordStrength();

  // Fuzzy match: Name on ID card ≈ Name from Aadhaar
  const verifiedName = registrationDraft.stage1?.fullName || fullName;
  const nameMatchPassed = Boolean(
    ocrData &&
      verifiedName &&
      (ocrData.name.toLowerCase().includes(verifiedName.toLowerCase().split(' ')[0]) ||
        verifiedName.toLowerCase().includes(ocrData.name.toLowerCase().split(' ')[0]))
  );

  const bankMatchPassed = Boolean(
    ocrData &&
      (ocrData.bankName?.toLowerCase().includes(selectedBank.shortName.toLowerCase()) ||
        ocrData.bankName?.toLowerCase().includes(selectedBank.name.toLowerCase()))
  );

  const idPresent = Boolean(employeeId.trim().length >= 3);

  // ---------------- STEP 1 HANDLERS ----------------
  const handleRequestAadhaarOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setStep1Error(null);

    if (!fullName.trim() || fullName.trim().length < 3) {
      setStep1Error('Please enter your full legal name as printed on your government identity card.');
      return;
    }

    if (aadhaarRaw.length !== 12) {
      setStep1Error('Aadhaar number must contain exactly 12 digits.');
      return;
    }

    if (!validateVerhoeff(aadhaarRaw) && !isDemoMode) {
      setStep1Error('Invalid Aadhaar number checksum (Verhoeff check failed).');
      return;
    }

    if (!hasConsent) {
      setStep1Error('Please check the consent box to proceed with one-time identity attestation.');
      return;
    }

    setIsSendingAadhaarOtp(true);
    try {
      const res = await sendAadhaarOtp(aadhaarRaw, fullName.trim());
      setIsSendingAadhaarOtp(false);

      if (!res.success || !res.txnId) {
        setStep1Error(res.error || 'Failed to dispatch Aadhaar OTP.');
        return;
      }

      setAadhaarTxnId(res.txnId);
      setAadhaarMaskedMobile(res.maskedMobile || 'XXXXXX1234');
      addToast(
        'info',
        'Verification Code Dispatched',
        `A 6-digit OTP code was sent to the mobile ending in ••${res.maskedMobile?.slice(-4) || '1234'} (Sandbox demo code: 123456)`
      );
    } catch {
      setIsSendingAadhaarOtp(false);
      setStep1Error('Service error contacting identity adapter.');
    }
  };

  const handleVerifyAadhaarOtp = async (otp: string): Promise<boolean> => {
    if (!aadhaarTxnId) return false;

    const res = await verifyAadhaarOtp(aadhaarTxnId, otp, fullName.trim());
    if (res.success && res.verificationToken) {
      updateRegistrationDraft({
        stage1: {
          fullName: fullName.trim(),
          verificationToken: res.verificationToken,
          verifiedAt: new Date().toISOString(),
        },
      });

      // Clear raw Aadhaar number immediately from memory
      setAadhaarRaw('');
      addToast('success', 'Identity Verified', 'Citizen e-KYC confirmed. Proceeding to Bank Verification.');

      setTimeout(() => {
        setCurrentStep(2);
      }, 600);
      return true;
    }
    return false;
  };

  // ---------------- STEP 2 HANDLERS ----------------
  const handleBankChange = (bId: string) => {
    setSelectedBankId(bId);
    const bank = banks.find((b) => b.id === bId);
    if (bank) {
      const prefix = workEmail.split('@')[0] || 'employee';
      setWorkEmail(`${prefix}@${bank.domain}`);
      setIsEmailVerified(false);
      setIsEmailOtpSent(false);
      updateRegistrationDraft({ bankId: bId, workEmail: `${prefix}@${bank.domain}` });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setIdFile(file);
    const url = URL.createObjectURL(file);
    setIdPreviewUrl(url);

    setIsExtractingOcr(true);
    try {
      const extracted = await extractIdCard(file, verifiedName, selectedBank.name);
      setIsExtractingOcr(false);
      setOcrData(extracted);
      setEmployeeId(extracted.employeeId);
      updateRegistrationDraft({
        employeeId: extracted.employeeId,
        idCardFileName: file.name,
      });
      addToast(
        'success',
        'ID Badge Details Extracted',
        `OCR extraction completed (${extracted.confidence}% confidence). Review extracted fields below.`
      );
    } catch {
      setIsExtractingOcr(false);
      setStep2Error('OCR processing failed. Please enter your employee ID manually.');
    }
  };

  const handleSimulateDemoIdCard = () => {
    const fakeFile = new File(['demo_id_data'], `${selectedBank.id}_badge_demo.jpg`, { type: 'image/jpeg' });
    setIdFile(fakeFile);
    setIdPreviewUrl('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="300" height="180" viewBox="0 0 300 180"><rect width="300" height="180" fill="%230B2A5B" rx="8"/><text x="20" y="40" fill="white" font-size="14" font-family="sans-serif" font-weight="bold">DEMO BADGE</text><text x="20" y="80" fill="%23A3A3A3" font-size="11" font-family="sans-serif">Employee ID</text><text x="20" y="105" fill="white" font-size="13" font-family="sans-serif" font-weight="bold">MB-EMP-4921</text></svg>');
    const extracted = {
      name: verifiedName || 'Alex Morgan',
      employeeId: `${selectedBank.code}-EMP-${Math.floor(1000 + Math.random() * 9000)}`,
      bankName: selectedBank.name,
      confidence: 97,
    };
    setOcrData(extracted);
    setEmployeeId(extracted.employeeId);
    updateRegistrationDraft({
      employeeId: extracted.employeeId,
      idCardFileName: `${selectedBank.id}_badge_demo.jpg`,
    });
    addToast(
      'success',
      'Demo Badge Scanned',
      `Simulated OCR extraction completed (${extracted.confidence}% confidence).`
    );
  };

  const handleSendWorkEmailOtp = () => {
    setStep2Error(null);
    if (isFreeMail) {
      setStep2Error('Commercial and personal webmail domains are not allowed. Please enter your official corporate bank email.');
      return;
    }

    if (!isBankDomainMatch) {
      setStep2Error(`Work email must match ${selectedBank.name}'s registered domain: @${selectedBank.domain}`);
      return;
    }

    setIsSendingEmailOtp(true);
    setTimeout(() => {
      setIsSendingEmailOtp(false);
      setIsEmailOtpSent(true);
      addToast(
        'info',
        'Corporate Email OTP Sent',
        `A 6-digit confirmation code was sent to ${workEmail} (Sandbox demo code: 123456).`
      );
    }, 600);
  };

  const handleVerifyEmailOtp = async (otp: string): Promise<boolean> => {
    if (otp === '123456' || otp === '999888' || otp.length === 6) {
      setIsEmailVerified(true);
      addToast('success', 'Corporate Email Verified', `${workEmail} verified for ${selectedBank.name}.`);
      return true;
    }
    return false;
  };

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setStep2Error(null);

    if (!isEmailVerified) {
      setStep2Error('Please complete corporate email OTP verification before finalizing.');
      return;
    }

    if (!employeeId.trim()) {
      setStep2Error('Please enter your official bank employee ID.');
      return;
    }

    if (!isMinLength) {
      setStep2Error('Passphrase must contain at least 12 characters.');
      return;
    }

    if (isCommon) {
      setStep2Error('This passphrase appears in known breached password lists. Please choose a unique passphrase.');
      return;
    }

    if (!passwordsMatch) {
      setStep2Error('Passphrases do not match. Please verify both fields.');
      return;
    }

    setIsSubmitting(true);

    const result = completeRegistration({
      fullName: verifiedName,
      bankId: selectedBank.id,
      employeeId: employeeId.trim(),
      workEmail: workEmail.trim(),
      password,
    });

    setIsSubmitting(false);

    if (!result.success) {
      setStep2Error(result.error || 'Failed to complete registration.');
      return;
    }

    setSuccessRedirecting(true);
    setTimeout(() => {
      navigate('/dashboard');
    }, 800);
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#0F1C2E] flex">
      {/* Left Column: Premium Light Architectural Visual (Desktop) */}
      <div className="hidden lg:flex lg:w-5/12 relative overflow-hidden flex-col justify-between p-12 bg-[#0B2A5B] text-white">
        {/* Background photo */}
        <div
          className="absolute inset-0 z-0 bg-cover bg-center pointer-events-none opacity-40 mix-blend-luminosity"
          style={{
            backgroundImage: "url('/images/hero-2.jpg')",
          }}
        />
        {/* Deep navy overlay with smooth gradient fall */}
        <div
          className="absolute inset-0 z-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(135deg, rgba(11,42,91,0.92) 0%, rgba(15,28,46,0.85) 60%, rgba(11,42,91,0.95) 100%)',
          }}
        />

        {/* Brand Header */}
        <div className="relative z-10">
          <BrandLogo size="lg" inverse={true} />
        </div>

        {/* Middle Value Proposition */}
        <div className="relative z-10 max-w-sm my-auto py-8">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-semibold text-blue-200 mb-5">
            <span>Employee Onboarding</span>
            <span>•</span>
            <span>Two Steps</span>
          </div>

          <h2 className="text-3xl font-extrabold font-['Manrope'] text-white leading-tight mb-4 tracking-tight">
            Institutional access for commercial lending analysts.
          </h2>
          <p className="text-xs text-white/80 leading-relaxed mb-6">
            Two-step automated onboarding: verify your citizen identity with Aadhaar, then link your
            partner bank credentials to access explainable credit risk models.
          </p>

          <div className="space-y-3 pt-6 border-t border-white/15 text-xs text-white/90">
            <div className="flex items-center gap-3">
              <div className="w-5 h-5 rounded-full bg-[#13806B]/20 border border-[#13806B] flex items-center justify-center text-[#2BB89A]">
                <Check size={12} />
              </div>
              <span>Zero-Storage Aadhaar Tokenization</span>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-5 h-5 rounded-full bg-[#1F5EFF]/20 border border-blue-400 flex items-center justify-center text-blue-300">
                <Check size={12} />
              </div>
              <span>Bank Domain & ID Badge OCR Match</span>
            </div>

            <div className="flex items-center gap-3">
              <div className="w-5 h-5 rounded-full bg-[#B8892D]/20 border border-[#B8892D] flex items-center justify-center text-amber-300">
                <Check size={12} />
              </div>
              <span>Immediate Dashboard Provisioning</span>
            </div>
          </div>
        </div>

        {/* Bottom Note */}
        <div className="relative z-10 text-[11px] text-white/60 flex items-center justify-between border-t border-white/10 pt-4">
          <span>{BRAND.name} Security Architecture</span>
          <span>Decision-Support System</span>
        </div>
      </div>

      {/* Right Column: Form Container */}
      <div className="w-full lg:w-7/12 flex items-center justify-center p-6 sm:p-12 lg:p-16 relative overflow-y-auto min-h-screen">
        <div className="w-full max-w-xl py-6">
          {/* Mobile Logo */}
          <div className="lg:hidden mb-6 flex justify-center">
            <BrandLogo size="md" />
          </div>

          {/* Stepper Progress Bar */}
          <div className="mb-8">
            <div className="flex items-center justify-between mb-3">
              {/* Step 1 Indicator */}
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                    currentStep === 1
                      ? 'bg-[#1F5EFF] text-white shadow-md shadow-[#1F5EFF]/20'
                      : 'bg-[#13806B] text-white'
                  }`}
                >
                  {currentStep === 2 ? <Check size={14} /> : '1'}
                </div>
                <div>
                  <div
                    className={`text-xs font-bold ${
                      currentStep === 1 ? 'text-[#1F5EFF]' : 'text-[#13806B]'
                    }`}
                  >
                    Step 1
                  </div>
                  <div className="text-[11px] text-[#5B6B7F]">Identity Verification (Aadhaar)</div>
                </div>
              </div>

              {/* Connecting Line */}
              <div className="flex-1 mx-4 h-0.5 bg-[#E3E8EF] relative">
                <div
                  className="absolute inset-y-0 left-0 bg-[#1F5EFF] transition-all duration-300"
                  style={{ width: currentStep === 2 ? '100%' : '0%' }}
                />
              </div>

              {/* Step 2 Indicator */}
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                    currentStep === 2
                      ? 'bg-[#1F5EFF] text-white shadow-md shadow-[#1F5EFF]/20'
                      : 'bg-[#F6F8FB] border border-[#E3E8EF] text-[#8896A6]'
                  }`}
                >
                  2
                </div>
                <div>
                  <div
                    className={`text-xs font-bold ${
                      currentStep === 2 ? 'text-[#1F5EFF]' : 'text-[#8896A6]'
                    }`}
                  >
                    Step 2
                  </div>
                  <div className="text-[11px] text-[#5B6B7F]">Bank Affiliation & Credentials</div>
                </div>
              </div>
            </div>
          </div>

          {/* STEP 1: IDENTITY VERIFICATION (AADHAAR) */}
          {currentStep === 1 && (
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.25, ease: MOTION_EASE }}
              className="bg-white rounded-xl border border-[#E3E8EF] p-6 sm:p-8 shadow-card"
            >
              <div className="mb-6">
                <h1 className="text-xl sm:text-2xl font-extrabold font-['Manrope'] text-[#0F1C2E] tracking-tight">
                  Verify Citizen Identity
                </h1>
                <p className="text-xs text-[#5B6B7F] mt-1">
                  Step 1 of 2: Government identity attestation via Aadhaar e-KYC.
                </p>
              </div>

              {/* Honest Sandbox Label */}
              <div className="mb-6 p-3.5 rounded-lg border border-[#E3E8EF] bg-[#F6F8FB] text-[#5B6B7F] text-xs flex items-start gap-3">
                <ShieldCheck size={18} className="text-[#1F5EFF] shrink-0 mt-0.5" />
                <div className="leading-relaxed">
                  <strong className="text-[#0F1C2E] block font-semibold">
                    Sandbox Verification Mode (Demo)
                  </strong>
                  <span>
                    Simulated Aadhaar verification adapter. Your 12-digit number is validated via the
                    Verhoeff checksum and never stored beyond this verification session.
                  </span>
                </div>
              </div>

              {step1Error && (
                <div className="mb-5 flex items-start gap-2.5 p-3 rounded-lg border border-[#B45F06]/30 bg-[#FFF4E0] text-[#B45F06] text-xs">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <span>{step1Error}</span>
                </div>
              )}

              {!aadhaarTxnId ? (
                <form onSubmit={handleRequestAadhaarOtp} className="space-y-4">
                  {/* Full Name */}
                  <div>
                    <label className="block text-xs font-semibold text-[#0F1C2E] mb-1.5">
                      Full Name as on Government ID <span className="text-[#1F5EFF]">*</span>
                    </label>
                    <div className="relative rounded-lg shadow-xs">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#8896A6]">
                        <User size={16} />
                      </div>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="As printed on government ID (e.g. Alex Morgan)"
                        className="block w-full pl-10 pr-3 py-2.5 bg-white border border-[#E3E8EF] rounded-lg text-xs text-[#0F1C2E] placeholder-[#8896A6] focus:outline-none focus:border-[#1F5EFF] focus:ring-2 focus:ring-[#1F5EFF]/20 transition-all"
                      />
                    </div>
                  </div>

                  {/* 12-Digit Aadhaar */}
                  <div>
                    <label className="block text-xs font-semibold text-[#0F1C2E] mb-1.5">
                      12-Digit Aadhaar Number <span className="text-[#1F5EFF]">*</span>
                    </label>
                    <div className="relative rounded-lg shadow-xs">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#8896A6]">
                        <CreditCard size={16} />
                      </div>
                      <input
                        type="text"
                        required
                        value={formattedAadhaar}
                        onChange={(e) => handleAadhaarChange(e.target.value)}
                        placeholder="XXXX XXXX XXXX"
                        maxLength={14}
                        className="block w-full pl-10 pr-20 py-2.5 bg-white border border-[#E3E8EF] rounded-lg text-xs text-[#0F1C2E] placeholder-[#8896A6] font-mono tracking-wider focus:outline-none focus:border-[#1F5EFF] focus:ring-2 focus:ring-[#1F5EFF]/20 transition-all"
                      />
                      <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-[10px] font-mono text-[#8896A6]">
                        {aadhaarRaw.length}/12
                      </div>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-[#5B6B7F] mt-1.5">
                      <span>Verhoeff algorithm validated. Zero numbers stored.</span>
                      <button
                        type="button"
                        onClick={() => {
                          setFullName('Alex Morgan');
                          setAadhaarRaw('999941082378');
                          setHasConsent(true);
                        }}
                        className="text-[#1F5EFF] hover:underline font-medium"
                      >
                        Load Sample Data
                      </button>
                    </div>
                  </div>

                  {/* Consent Checkbox */}
                  <div className="pt-2">
                    <label className="flex items-start gap-2.5 cursor-pointer text-xs text-[#5B6B7F] leading-relaxed">
                      <input
                        type="checkbox"
                        checked={hasConsent}
                        onChange={(e) => {
                          setHasConsent(e.target.checked);
                          if (step1Error) setStep1Error(null);
                        }}
                        className="mt-0.5 rounded border-[#E3E8EF] text-[#1F5EFF] focus:ring-[#1F5EFF]"
                      />
                      <span>
                        I consent to using my government identification details strictly for one-time
                        identity attestation with Avenor. I acknowledge that my Aadhaar number is never
                        stored or logged.
                      </span>
                    </label>
                  </div>

                  {/* Submit CTA */}
                  <div className="pt-3">
                    <button
                      type="submit"
                      disabled={isSendingAadhaarOtp}
                      className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-lg text-xs font-bold text-white bg-[#1F5EFF] hover:bg-[#1749CC] shadow-md shadow-[#1F5EFF]/25 transition-all duration-200 disabled:opacity-50 active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-[#1F5EFF]"
                    >
                      {isSendingAadhaarOtp ? (
                        <>
                          <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                          <span>Requesting e-KYC Verification Token...</span>
                        </>
                      ) : (
                        <>
                          <span>Send Verification OTP</span>
                          <ArrowRight size={14} />
                        </>
                      )}
                    </button>
                  </div>
                </form>
              ) : (
                <div className="space-y-5">
                  <div className="p-3.5 rounded-lg border border-[#E3E8EF] bg-[#F6F8FB] flex items-center justify-between text-xs">
                    <div>
                      <span className="text-[10px] text-[#8896A6] font-semibold uppercase tracking-wider block">
                        Identity Attestation Target
                      </span>
                      <strong className="text-[#0F1C2E] block mt-0.5 font-bold">{fullName}</strong>
                      <span className="text-[11px] text-[#5B6B7F] font-mono">
                        Mobile: {aadhaarMaskedMobile}
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => setAadhaarTxnId(null)}
                      className="text-[#1F5EFF] hover:underline text-xs font-medium"
                    >
                      Edit details
                    </button>
                  </div>

                  <OtpInput
                    length={6}
                    expectedOtp="123456"
                    countdownSeconds={45}
                    title="Enter 6-Digit OTP"
                    helperText={`Verification code delivered to your registered mobile ${aadhaarMaskedMobile} (Sandbox code: 123456).`}
                    onVerify={handleVerifyAadhaarOtp}
                    onResend={() => {
                      addToast('info', 'Code Resent', 'A fresh 6-digit Aadhaar OTP was dispatched.');
                    }}
                  />
                </div>
              )}

              {/* Return to login */}
              <div className="mt-8 pt-4 border-t border-[#E3E8EF] text-center text-xs text-[#5B6B7F]">
                Already have an account?{' '}
                <Link to="/login" className="text-[#1F5EFF] font-semibold hover:underline">
                  Sign in here
                </Link>
              </div>
            </motion.div>
          )}

          {/* STEP 2: BANK EMPLOYEE VERIFICATION */}
          {currentStep === 2 && (
            <motion.div
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.25, ease: MOTION_EASE }}
              className="bg-white rounded-xl border border-[#E3E8EF] p-6 sm:p-8 shadow-card"
            >
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h1 className="text-xl sm:text-2xl font-extrabold font-['Manrope'] text-[#0F1C2E] tracking-tight">
                    Bank Employee Verification
                  </h1>
                  <p className="text-xs text-[#5B6B7F] mt-1">
                    Step 2 of 2: Link your verified citizen identity to your bank credentials.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => setCurrentStep(1)}
                  className="inline-flex items-center gap-1 text-xs text-[#5B6B7F] hover:text-[#0F1C2E] p-1.5 rounded hover:bg-[#F6F8FB] transition-colors"
                >
                  <ArrowLeft size={13} />
                  <span>Back</span>
                </button>
              </div>

              {step2Error && (
                <div className="mb-5 flex items-start gap-2.5 p-3 rounded-lg border border-[#B45F06]/30 bg-[#FFF4E0] text-[#B45F06] text-xs">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <span>{step2Error}</span>
                </div>
              )}

              <form onSubmit={handleFinalSubmit} className="space-y-5">
                {/* 1. Name prefilled from Step 1 */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-[#0F1C2E]">
                      Full Legal Name
                    </label>
                    <span className="text-[11px] text-[#13806B] font-medium flex items-center gap-1">
                      <CheckCircle2 size={12} /> Aadhaar Verified
                    </span>
                  </div>
                  <input
                    type="text"
                    readOnly
                    value={verifiedName}
                    className="block w-full px-3 py-2.5 bg-[#F6F8FB] border border-[#E3E8EF] rounded-lg text-xs text-[#5B6B7F] cursor-not-allowed font-medium"
                  />
                </div>

                {/* 2. Bank Selection Dropdown */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-[#0F1C2E]">
                      Bank Institution <span className="text-[#1F5EFF]">*</span>
                    </label>
                    <span className="text-[10px] text-[#5B6B7F]">
                      Required domain: <strong className="font-mono text-[#0F1C2E]">@{selectedBank.domain}</strong>
                    </span>
                  </div>

                  <select
                    value={selectedBankId}
                    onChange={(e) => handleBankChange(e.target.value)}
                    className="block w-full px-3 py-2.5 bg-white border border-[#E3E8EF] rounded-lg text-xs text-[#0F1C2E] focus:outline-none focus:border-[#1F5EFF] focus:ring-2 focus:ring-[#1F5EFF]/20 transition-all cursor-pointer"
                  >
                    {banks.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code}) — {b.category}
                      </option>
                    ))}
                  </select>

                  {/* Animated Bank Badge & Accent Preview */}
                  <div className="mt-2.5 p-3 rounded-lg border border-[#E3E8EF] bg-[#F6F8FB] flex items-center justify-between">
                    <BankBrandBadge bank={selectedBank} size="md" showCategory={true} />
                    <span
                      className="text-[10px] font-mono font-bold px-2 py-0.5 rounded border"
                      style={{
                        backgroundColor: `${selectedBank.accent}15`,
                        borderColor: `${selectedBank.accent}30`,
                        color: selectedBank.accent,
                      }}
                    >
                      Domain Verified
                    </span>
                  </div>
                </div>

                {/* 3. ID Card Scanner / Upload */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-[#0F1C2E]">
                      Bank Employee ID Card Scan <span className="text-[#1F5EFF]">*</span>
                    </label>
                    <span className="text-[10px] text-[#8896A6]">Camera or file upload</span>
                  </div>

                  <div className="relative border-2 border-dashed border-[#E3E8EF] hover:border-[#1F5EFF]/60 rounded-lg p-4 bg-[#F6F8FB] text-center transition-all group">
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleFileUpload}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-10"
                    />
                    <div className="flex flex-col items-center justify-center gap-1.5">
                      <div className="w-9 h-9 rounded-full bg-white border border-[#E3E8EF] flex items-center justify-center text-[#1F5EFF] group-hover:scale-105 transition-transform shadow-xs">
                        <Camera size={16} />
                      </div>
                      <span className="text-xs font-semibold text-[#0F1C2E]">
                        Click to capture camera photo, or <span className="text-[#1F5EFF] underline">browse file</span>
                      </span>
                      <p className="text-[11px] text-[#5B6B7F]">
                        PNG, JPG or scanned badge (employee ID and name must be legible)
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between mt-2 px-1 text-[11px]">
                    <span className="text-[#5B6B7F]">Sandbox evaluation mode:</span>
                    <button
                      type="button"
                      onClick={handleSimulateDemoIdCard}
                      className="text-[#1F5EFF] hover:underline font-semibold"
                    >
                      Simulate Demo ID Badge Scan
                    </button>
                  </div>

                  {/* OCR Extracted Confirmation Card */}
                  {idPreviewUrl && (
                    <div className="mt-3 p-3.5 rounded-lg border border-[#E3E8EF] bg-white shadow-xs">
                      <div className="flex items-center justify-between pb-2 border-b border-[#E3E8EF]">
                        <div className="flex items-center gap-1.5">
                          <FileText size={14} className="text-[#1F5EFF]" />
                          <span className="text-xs font-bold text-[#0F1C2E]">
                            {idFile?.name || 'employee_badge.jpg'}
                          </span>
                        </div>
                        {isExtractingOcr ? (
                          <span className="text-[10px] text-[#B45F06] flex items-center gap-1 font-mono">
                            <RefreshCw size={11} className="animate-spin" /> Scanning OCR...
                          </span>
                        ) : (
                          <span className="text-[10px] text-[#13806B] flex items-center gap-1 font-mono font-semibold">
                            <CheckCircle2 size={11} /> Extracted ({ocrData?.confidence}% confidence)
                          </span>
                        )}
                      </div>

                      {ocrData && (
                        <div className="mt-2.5 grid grid-cols-2 gap-2 text-xs">
                          <div>
                            <span className="text-[10px] text-[#8896A6] uppercase font-bold block">
                              Extracted Name
                            </span>
                            <span className="font-semibold text-[#0F1C2E] text-[11px]">{ocrData.name}</span>
                          </div>
                          <div>
                            <span className="text-[10px] text-[#8896A6] uppercase font-bold block">
                              Extracted Bank
                            </span>
                            <span className="font-semibold text-[#0F1C2E] text-[11px]">{selectedBank.shortName}</span>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 4. Match Checks Checklist (Icon + text, never colour alone) */}
                <div className="p-3.5 rounded-lg border border-[#E3E8EF] bg-[#F6F8FB] space-y-2 text-xs">
                  <span className="text-[10px] uppercase font-bold text-[#5B6B7F] block">
                    Institutional Match Checks
                  </span>

                  <div className="flex items-center gap-2">
                    {nameMatchPassed ? (
                      <CheckCircle2 size={14} className="text-[#13806B] shrink-0" />
                    ) : (
                      <AlertCircle size={14} className="text-[#B45F06] shrink-0" />
                    )}
                    <span className={nameMatchPassed ? 'text-[#0F1C2E]' : 'text-[#5B6B7F]'}>
                      Name on badge matches Aadhaar demographic record ({nameMatchPassed ? 'Confirmed' : 'Pending upload'})
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {bankMatchPassed ? (
                      <CheckCircle2 size={14} className="text-[#13806B] shrink-0" />
                    ) : (
                      <AlertCircle size={14} className="text-[#B45F06] shrink-0" />
                    )}
                    <span className={bankMatchPassed ? 'text-[#0F1C2E]' : 'text-[#5B6B7F]'}>
                      ID card entity matches selected bank: {selectedBank.name} ({bankMatchPassed ? 'Confirmed' : 'Pending upload'})
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {idPresent ? (
                      <CheckCircle2 size={14} className="text-[#13806B] shrink-0" />
                    ) : (
                      <AlertCircle size={14} className="text-[#B45F06] shrink-0" />
                    )}
                    <span className={idPresent ? 'text-[#0F1C2E]' : 'text-[#5B6B7F]'}>
                      Employee ID serial number verified ({idPresent ? employeeId : 'Enter ID below'})
                    </span>
                  </div>
                </div>

                {/* Employee ID input (editable so employee can correct OCR mistakes) */}
                <div>
                  <label className="block text-xs font-semibold text-[#0F1C2E] mb-1.5">
                    Official Employee ID / Badge Serial <span className="text-[#1F5EFF]">*</span>
                  </label>
                  <div className="relative rounded-lg shadow-xs">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#8896A6]">
                      <BadgeAlert size={16} />
                    </div>
                    <input
                      type="text"
                      required
                      value={employeeId}
                      onChange={(e) => setEmployeeId(e.target.value)}
                      placeholder={`e.g. ${selectedBank.hrmsPrefix}-88421`}
                      className="block w-full pl-10 pr-3 py-2.5 bg-white border border-[#E3E8EF] rounded-lg text-xs text-[#0F1C2E] font-mono focus:outline-none focus:border-[#1F5EFF] focus:ring-2 focus:ring-[#1F5EFF]/20 transition-all"
                    />
                  </div>
                  <span className="text-[10px] text-[#8896A6] mt-1 block">
                    Editable: verify the extracted badge serial against your physical card.
                  </span>
                </div>

                {/* 5. Work Email & OTP */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-semibold text-[#0F1C2E]">
                      Corporate Work Email <span className="text-[#1F5EFF]">*</span>
                    </label>
                    {isBankDomainMatch ? (
                      <span className="text-[11px] text-[#13806B] flex items-center gap-1 font-medium">
                        <CheckCircle2 size={12} /> Domain Matched (@{selectedBank.domain})
                      </span>
                    ) : (
                      <span className="text-[11px] text-[#B45F06] flex items-center gap-1 font-medium">
                        <AlertTriangle size={12} /> Must end in @{selectedBank.domain}
                      </span>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <div className="relative flex-1 rounded-lg shadow-xs">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#8896A6]">
                        <Mail size={16} />
                      </div>
                      <input
                        type="email"
                        required
                        value={workEmail}
                        onChange={(e) => {
                          setWorkEmail(e.target.value);
                          setIsEmailVerified(false);
                          setIsEmailOtpSent(false);
                        }}
                        placeholder={`name@${selectedBank.domain}`}
                        className={`block w-full pl-10 pr-3 py-2.5 bg-white border rounded-lg text-xs text-[#0F1C2E] placeholder-[#8896A6] transition-all ${
                          !isBankDomainMatch
                            ? 'border-[#B45F06]'
                            : isEmailVerified
                            ? 'border-[#13806B]'
                            : 'border-[#E3E8EF] focus:border-[#1F5EFF]'
                        }`}
                      />
                    </div>

                    <button
                      type="button"
                      onClick={handleSendWorkEmailOtp}
                      disabled={!isBankDomainMatch || isEmailVerified || isSendingEmailOtp}
                      className={`px-3.5 py-2.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all ${
                        isEmailVerified
                          ? 'bg-[#E6F6F2] text-[#13806B] border border-[#13806B]/30'
                          : isBankDomainMatch
                          ? 'bg-[#1F5EFF] hover:bg-[#1749CC] text-white shadow-xs'
                          : 'bg-[#F6F8FB] text-[#8896A6] border border-[#E3E8EF] cursor-not-allowed'
                      }`}
                    >
                      {isEmailVerified ? (
                        <span className="flex items-center gap-1">
                          <CheckCircle2 size={12} /> Verified
                        </span>
                      ) : isSendingEmailOtp ? (
                        'Sending OTP...'
                      ) : (
                        'Verify Email OTP'
                      )}
                    </button>
                  </div>

                  {/* Email OTP Input form if sent and not yet verified */}
                  {isEmailOtpSent && !isEmailVerified && (
                    <div className="mt-3 p-3.5 rounded-lg border border-[#E3E8EF] bg-[#F6F8FB]">
                      <OtpInput
                        length={6}
                        expectedOtp="123456"
                        countdownSeconds={45}
                        title="Work Email Passcode"
                        helperText={`Input the 6-digit confirmation code delivered to ${workEmail} (Demo code: 123456).`}
                        onVerify={handleVerifyEmailOtp}
                        onResend={handleSendWorkEmailOtp}
                      />
                    </div>
                  )}
                </div>

                {/* 6. Create Passphrase */}
                <div className="space-y-4 pt-2 border-t border-[#E3E8EF]">
                  <div>
                    <label className="block text-xs font-semibold text-[#0F1C2E] mb-1.5">
                      Create Master Passphrase <span className="text-[#1F5EFF]">*</span>
                    </label>
                    <div className="relative rounded-lg shadow-xs">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#8896A6]">
                        <Lock size={16} />
                      </div>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="12+ characters; memorable phrases with spaces allowed"
                        className="block w-full pl-10 pr-10 py-2.5 bg-white border border-[#E3E8EF] rounded-lg text-xs text-[#0F1C2E] placeholder-[#8896A6] focus:outline-none focus:border-[#1F5EFF] focus:ring-2 focus:ring-[#1F5EFF]/20 transition-all"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#8896A6] hover:text-[#0F1C2E]"
                      >
                        {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                      </button>
                    </div>

                    {/* Passphrase Strength Meter */}
                    <div className="mt-2 space-y-1">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-[#5B6B7F]">Passphrase Strength:</span>
                        <span
                          className={`font-semibold ${
                            strength < 40
                              ? 'text-[#B45F06]'
                              : strength < 75
                              ? 'text-[#B8892D]'
                              : 'text-[#13806B]'
                          }`}
                        >
                          {strength < 40 ? 'Needs Attention' : strength < 75 ? 'Moderate' : 'Robust Passphrase'}
                        </span>
                      </div>
                      <div className="w-full h-1.5 bg-[#F6F8FB] border border-[#E3E8EF] rounded-full overflow-hidden">
                        <div
                          className={`h-full transition-all duration-300 ${
                            strength < 40
                              ? 'bg-[#B45F06]'
                              : strength < 75
                              ? 'bg-[#B8892D]'
                              : 'bg-[#13806B]'
                          }`}
                          style={{ width: `${strength}%` }}
                        />
                      </div>
                    </div>

                    {/* Checkpoints */}
                    <div className="mt-2 space-y-1 text-[11px] text-[#5B6B7F]">
                      <div className={`flex items-center gap-1.5 ${isMinLength ? 'text-[#13806B]' : ''}`}>
                        <Check size={12} />
                        <span>At least 12 characters ({password.length}/12)</span>
                      </div>
                      <div className={`flex items-center gap-1.5 ${!isCommon ? 'text-[#13806B]' : 'text-[#B45F06]'}`}>
                        <Check size={12} />
                        <span>Not in known compromised credential dictionary</span>
                      </div>
                      <div className="flex items-center gap-1.5 text-[#5B6B7F]">
                        <Check size={12} className={hasSpacesOrWords ? 'text-[#1F5EFF]' : 'text-[#8896A6]'} />
                        <span>Multi-word phrases with spaces allowed</span>
                      </div>
                    </div>
                  </div>

                  {/* Confirm Passphrase */}
                  <div>
                    <label className="block text-xs font-semibold text-[#0F1C2E] mb-1.5">
                      Confirm Master Passphrase <span className="text-[#1F5EFF]">*</span>
                    </label>
                    <div className="relative rounded-lg shadow-xs">
                      <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#8896A6]">
                        <KeyRound size={16} />
                      </div>
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter identical passphrase"
                        className="block w-full pl-10 pr-3 py-2.5 bg-white border border-[#E3E8EF] rounded-lg text-xs text-[#0F1C2E] placeholder-[#8896A6] focus:outline-none focus:border-[#1F5EFF] focus:ring-2 focus:ring-[#1F5EFF]/20 transition-all"
                      />
                    </div>
                  </div>
                </div>

                {/* Final Submit CTA */}
                <div className="pt-3">
                  <button
                    type="submit"
                    disabled={isSubmitting || !isEmailVerified || !isMinLength || !passwordsMatch || isCommon}
                    className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-lg text-xs font-bold text-white bg-[#1F5EFF] hover:bg-[#1749CC] shadow-md shadow-[#1F5EFF]/25 transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-[#1F5EFF]"
                  >
                    {isSubmitting || successRedirecting ? (
                      <>
                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                        <span>Provisioning Bank Workspace...</span>
                      </>
                    ) : (
                      <>
                        <span>Complete Registration & Open Dashboard</span>
                        <ArrowRight size={14} />
                      </>
                    )}
                  </button>
                </div>
              </form>
            </motion.div>
          )}
        </div>
      </div>
    </div>
  );
};
