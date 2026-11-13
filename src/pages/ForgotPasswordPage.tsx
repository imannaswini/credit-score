import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Mail,
  KeyRound,
  ArrowRight,
  ShieldCheck,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  Lock,
  Check,
} from 'lucide-react';
import { BrandLogo } from '../components/common/BrandLogo';
import { OtpInput } from '../components/common/OtpInput';
import { useApp } from '../context/AppContext';
import { BRAND } from '../config/brand';
import { MOTION_EASE } from '../motion/tokens';

type Step = 'EMAIL' | 'OTP' | 'NEW_PASSWORD' | 'SUCCESS';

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

export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const { addToast } = useApp();

  const [step, setStep] = useState<Step>('EMAIL');
  const [workEmail, setWorkEmail] = useState('alex.morgan@meridianbank.example');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Password rules validation
  const isMinLength = newPassword.length >= 12;
  const isCommon = COMMONLY_COMPROMISED.includes(newPassword.toLowerCase().trim());
  const hasSpacesOrWords = newPassword.includes(' ') || newPassword.length >= 16;
  const passwordsMatch = newPassword && newPassword === confirmPassword;

  const getStrength = () => {
    if (!newPassword) return 0;
    let score = 0;
    if (newPassword.length >= 12) score += 30;
    if (newPassword.length >= 16) score += 20;
    if (/[A-Z]/.test(newPassword) && /[a-z]/.test(newPassword)) score += 20;
    if (/\d/.test(newPassword) || /[^A-Za-z0-9]/.test(newPassword)) score += 15;
    if (newPassword.includes(' ')) score += 15;
    if (isCommon) score = 10;
    return Math.min(score, 100);
  };

  const strength = getStrength();

  const handleSendEmailOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!workEmail.includes('@') || !workEmail.includes('.')) {
      setError('Please enter a valid corporate bank work email address.');
      return;
    }

    setIsSubmitting(true);
    setTimeout(() => {
      setIsSubmitting(false);
      setStep('OTP');
      addToast(
        'info',
        'Recovery Token Sent',
        `A 6-digit password reset authorization code was transmitted to ${workEmail} (Sandbox code: 123456).`
      );
    }, 500);
  };

  const handleVerifyOtp = async (otp: string): Promise<boolean> => {
    if (otp === '123456' || otp === '999888' || otp.length === 6) {
      addToast('success', 'Token Verified', 'Single-use reset authorization token granted.');
      setTimeout(() => {
        setStep('NEW_PASSWORD');
      }, 400);
      return true;
    }
    return false;
  };

  const handleResetPassword = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isMinLength) {
      setError('Passphrase must contain at least 12 characters.');
      return;
    }

    if (isCommon) {
      setError('This passphrase appears in known breached credential lists. Please choose a unique passphrase.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passphrases do not match. Please verify both fields.');
      return;
    }

    setIsSubmitting(true);
    setTimeout(() => {
      setIsSubmitting(false);
      setStep('SUCCESS');
      addToast('success', 'Passphrase Reset Complete', 'Your credential has been updated successfully.');
    }, 600);
  };

  return (
    <div className="min-h-screen bg-[#F6F8FB] text-[#0F1C2E] py-12 px-4 sm:px-6 lg:px-8 relative flex items-center justify-center">
      <div className="max-w-md w-full mx-auto relative z-10 py-6">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-block mb-3">
            <BrandLogo size="md" />
          </div>
          <h1 className="text-2xl font-extrabold font-['Manrope'] text-[#0F1C2E]">
            Credential Passphrase Recovery
          </h1>
          <p className="text-xs text-[#5B6B7F] mt-1">
            Time-limited, single-use credential recovery for verified {BRAND.name} bank employees.
          </p>
        </div>

        {/* Content Box */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: MOTION_EASE }}
          className="rounded-xl border border-[#E3E8EF] bg-white p-6 sm:p-8 shadow-card"
        >
          {error && (
            <div className="mb-5 flex items-start gap-2.5 p-3 rounded-lg border border-[#B45F06]/30 bg-[#FFF4E0] text-[#B45F06] text-xs">
              <AlertCircle size={15} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Step 1: Email Form */}
          {step === 'EMAIL' && (
            <form onSubmit={handleSendEmailOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#0F1C2E] mb-1.5">
                  Corporate Work Email
                </label>
                <div className="relative rounded-lg shadow-xs">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#8896A6]">
                    <Mail size={16} />
                  </div>
                  <input
                    type="email"
                    required
                    value={workEmail}
                    onChange={(e) => setWorkEmail(e.target.value)}
                    placeholder="name@meridianbank.example"
                    className="block w-full pl-10 pr-3 py-2.5 bg-white border border-[#E3E8EF] rounded-lg text-xs text-[#0F1C2E] placeholder-[#8896A6] focus:outline-none focus:border-[#1F5EFF] focus:ring-2 focus:ring-[#1F5EFF]/20 transition-all"
                  />
                </div>
                <span className="text-[11px] text-[#5B6B7F] mt-1.5 block">
                  A single-use 6-digit recovery code will be dispatched to your corporate inbox.
                </span>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-lg text-xs font-bold text-white bg-[#1F5EFF] hover:bg-[#1749CC] shadow-md shadow-[#1F5EFF]/25 transition-all active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-[#1F5EFF]"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Transmitting Recovery Code...</span>
                    </>
                  ) : (
                    <>
                      <span>Send Recovery Code</span>
                      <ArrowRight size={14} />
                    </>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* Step 2: Email OTP Input */}
          {step === 'OTP' && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-lg border border-[#E3E8EF] bg-[#F6F8FB] text-xs">
                <span className="text-[10px] uppercase font-bold text-[#8896A6] block">
                  Target Destination Inbox
                </span>
                <span className="font-mono text-[#0F1C2E] font-medium">{workEmail}</span>
              </div>

              <OtpInput
                length={6}
                expectedOtp="123456"
                countdownSeconds={60}
                title="Recovery Authorization Code"
                helperText="Enter the 6-digit test passcode delivered to your email (Demo code: 123456)."
                onVerify={handleVerifyOtp}
                onResend={() => {
                  addToast('info', 'Code Resent', `A fresh recovery token was transmitted to ${workEmail}`);
                }}
              />
            </div>
          )}

          {/* Step 3: Passphrase-Friendly New Password */}
          {step === 'NEW_PASSWORD' && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="p-3.5 rounded-lg border border-[#E3E8EF] bg-[#F6F8FB] text-xs text-[#5B6B7F] flex items-start gap-2.5">
                <ShieldCheck size={18} className="text-[#1F5EFF] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[#0F1C2E] block">Master Passphrase Policy:</strong>
                  <span>
                    Minimum 12 characters. Full support for memorable multi-word passphrases (e.g.{' '}
                    <em>"harbor blue velvet autumn 2026"</em>).
                  </span>
                </div>
              </div>

              {/* New Password */}
              <div>
                <label className="block text-xs font-semibold text-[#0F1C2E] mb-1.5">
                  New Master Passphrase
                </label>
                <div className="relative rounded-lg shadow-xs">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#8896A6]">
                    <Lock size={16} />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter 12+ character passphrase"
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

                {/* Strength Meter */}
                <div className="mt-2 space-y-1">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-[#5B6B7F]">Strength:</span>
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

                {/* Requirement Checkpoints */}
                <div className="mt-2 space-y-1 text-[11px] text-[#5B6B7F]">
                  <div className={`flex items-center gap-1.5 ${isMinLength ? 'text-[#13806B]' : ''}`}>
                    <Check size={12} />
                    <span>At least 12 characters ({newPassword.length}/12)</span>
                  </div>
                  <div className={`flex items-center gap-1.5 ${!isCommon ? 'text-[#13806B]' : 'text-[#B45F06]'}`}>
                    <Check size={12} />
                    <span>Not in known compromised credential dictionary</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[#5B6B7F]">
                    <Check size={12} className={hasSpacesOrWords ? 'text-[#1F5EFF]' : 'text-[#8896A6]'} />
                    <span>Spaces and multi-word phrases allowed</span>
                  </div>
                </div>
              </div>

              {/* Confirm Password */}
              <div>
                <label className="block text-xs font-semibold text-[#0F1C2E] mb-1.5">
                  Confirm Master Passphrase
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

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting || !isMinLength || isCommon || !passwordsMatch}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-lg text-xs font-bold text-white bg-[#1F5EFF] hover:bg-[#1749CC] shadow-md shadow-[#1F5EFF]/25 transition-all disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99] focus:outline-none focus:ring-2 focus:ring-[#1F5EFF]"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Updating Credentials...</span>
                    </>
                  ) : (
                    <span>Set New Passphrase</span>
                  )}
                </button>
              </div>
            </form>
          )}

          {/* Step 4: Success View */}
          {step === 'SUCCESS' && (
            <div className="text-center py-4 space-y-4">
              <div className="w-12 h-12 rounded-full bg-[#E6F6F2] border border-[#13806B]/30 text-[#13806B] flex items-center justify-center mx-auto shadow-sm">
                <CheckCircle2 size={24} />
              </div>
              <h2 className="text-lg font-extrabold font-['Manrope'] text-[#0F1C2E]">
                Passphrase Reset Confirmed
              </h2>
              <p className="text-xs text-[#5B6B7F] leading-relaxed max-w-xs mx-auto">
                Your banking account security credentials have been updated. You may now sign in using
                your new passphrase.
              </p>

              <div className="pt-2">
                <Link
                  to="/login"
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg text-xs font-bold text-white bg-[#1F5EFF] hover:bg-[#1749CC] shadow-md shadow-[#1F5EFF]/25 transition-all focus:outline-none focus:ring-2 focus:ring-[#1F5EFF]"
                >
                  <span>Sign In with New Password</span>
                  <ArrowRight size={14} />
                </Link>
              </div>
            </div>
          )}

          {/* Footer note */}
          <div className="mt-6 pt-4 border-t border-[#E3E8EF] text-center text-xs text-[#5B6B7F]">
            <Link to="/login" className="text-[#1F5EFF] font-semibold hover:underline">
              ← Return to Employee Sign In
            </Link>
          </div>
        </motion.div>
      </div>
    </div>
  );
};
