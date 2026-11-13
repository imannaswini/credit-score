import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
} from 'lucide-react';
import { BrandLogo } from '../components/common/BrandLogo';
import { OtpInput } from '../components/common/OtpInput';
import { useApp } from '../context/AppContext';

type Step = 'EMAIL' | 'OTP' | 'NEW_PASSWORD' | 'SUCCESS';

const COMMONLY_COMPROMISED = [
  'password1234',
  '123456789012',
  'qwertyuiopas',
  'admin1234567',
  'welcome12345',
  'banking12345',
  'creditiq1234',
  'administrator',
  'passphrase123',
];

export const ForgotPasswordPage: React.FC = () => {
  const navigate = useNavigate();
  const { addToast } = useApp();

  const [step, setStep] = useState<Step>('EMAIL');
  const [workEmail, setWorkEmail] = useState('alex.morgan@meridianbank.com');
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

  // Password strength calculation
  const getStrength = () => {
    if (!newPassword) return 0;
    let score = 0;
    if (newPassword.length >= 12) score += 25;
    if (newPassword.length >= 16) score += 25;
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
      setError('Please enter a valid corporate work email address.');
      return;
    }

    setIsSubmitting(true);
    setTimeout(() => {
      setIsSubmitting(false);
      setStep('OTP');
      addToast(
        'info',
        'Recovery Token Sent',
        `A 6-digit password reset authorization code was transmitted to ${workEmail}.`
      );
    }, 600);
  };

  const handleVerifyOtp = async (otp: string): Promise<boolean> => {
    if (otp === '123456' || otp === '999888') {
      addToast('success', 'Token Verified', 'Single-use reset authorization token granted.');
      setTimeout(() => {
        setStep('NEW_PASSWORD');
      }, 500);
      return true;
    }
    return false;
  };

  const handleResetPassword = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isMinLength) {
      setError('Password must contain at least 12 characters.');
      return;
    }

    if (isCommon) {
      setError('This password appears in known compromised credential lists. Please choose a unique passphrase.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match. Please verify both fields.');
      return;
    }

    setIsSubmitting(true);
    setTimeout(() => {
      setIsSubmitting(false);
      setStep('SUCCESS');
      addToast('success', 'Password Reset Complete', 'Your credential has been updated successfully.');
    }, 700);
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

      <div className="max-w-md mx-auto relative z-10">
        {/* Header */}
        <div className="text-center mb-8">
          <div className="inline-block mb-3">
            <BrandLogo size="md" />
          </div>
          <h2 className="text-2xl font-extrabold font-['Manrope'] text-[#F5F5F5]">
            Account Credential Recovery
          </h2>
          <p className="text-xs text-[#A3A3A3] mt-1">
            Time-limited, single-use credential recovery for verified banking accounts.
          </p>
        </div>

        {/* Content Box */}
        <div className="rounded-lg border border-[#262626] bg-[#181818] p-6 sm:p-8 shadow-2xl">
          {error && (
            <div className="mb-5 flex items-start gap-2.5 p-3 rounded-md border border-[#D62839]/40 bg-[#D62839]/10 text-[#F5F5F5] text-xs">
              <AlertCircle size={15} className="shrink-0 mt-0.5 text-[#D62839]" />
              <span>{error}</span>
            </div>
          )}

          {/* Step 1: Email Form */}
          {step === 'EMAIL' && (
            <form onSubmit={handleSendEmailOtp} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#F5F5F5] mb-1.5">
                  Registered Corporate Work Email
                </label>
                <div className="relative rounded-md shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#737373]">
                    <Mail size={16} />
                  </div>
                  <input
                    type="email"
                    required
                    value={workEmail}
                    onChange={(e) => setWorkEmail(e.target.value)}
                    placeholder="name@bank.com"
                    className="block w-full pl-10 pr-3 py-2.5 bg-[#101010] border border-[#262626] rounded-md text-xs text-[#F5F5F5] placeholder-[#737373] focus:outline-none focus:border-[#D62839]"
                  />
                </div>
                <span className="text-[10px] text-[#737373] mt-1 block">
                  A single-use 6-digit recovery code will be dispatched to verify ownership.
                </span>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-xs font-bold text-white bg-[#D62839] hover:bg-[#E5394B] shadow-md shadow-[#D62839]/20 transition-all active:scale-[0.99]"
                >
                  {isSubmitting ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Sending Recovery Code...</span>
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
              <div className="p-3 rounded-md border border-[#262626] bg-[#101010] text-xs">
                <span className="text-[10px] uppercase font-bold text-[#737373] block">
                  Destination Email
                </span>
                <span className="font-mono text-[#F5F5F5]">{workEmail}</span>
              </div>

              <OtpInput
                length={6}
                expectedOtp="123456"
                countdownSeconds={60}
                title="Recovery Authorization Code"
                helperText="Enter the 6-digit passcode delivered to your work email inbox."
                onVerify={handleVerifyOtp}
                onResend={() => {
                  addToast('info', 'Code Resent', `A fresh code was transmitted to ${workEmail}`);
                }}
              />
            </div>
          )}

          {/* Step 3: Passphrase-Friendly New Password */}
          {step === 'NEW_PASSWORD' && (
            <form onSubmit={handleResetPassword} className="space-y-4">
              <div className="p-3 rounded-md border border-[#262626] bg-[#101010] text-xs text-[#A3A3A3] flex items-start gap-2">
                <ShieldCheck size={16} className="text-[#648CFF] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[#F5F5F5] block">Enterprise Passphrase Guidelines:</strong>
                  <span>
                    Minimum 12 characters. Full support for memorable multi-word passphrases (e.g.{' '}
                    <em>"harbor blue velvet autumn 2026"</em>). Known breached words are blocked.
                  </span>
                </div>
              </div>

              {/* New Password */}
              <div>
                <label className="block text-xs font-semibold text-[#F5F5F5] mb-1.5">
                  New Passphrase / Password
                </label>
                <div className="relative rounded-md shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#737373]">
                    <Lock size={16} />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter 12+ char passphrase"
                    className="block w-full pl-10 pr-10 py-2.5 bg-[#101010] border border-[#262626] rounded-md text-xs text-[#F5F5F5] placeholder-[#737373] focus:outline-none focus:border-[#D62839]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute inset-y-0 right-0 pr-3 flex items-center text-[#737373] hover:text-[#F5F5F5]"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>

                {/* Strength Meter */}
                <div className="mt-2 space-y-1">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="text-[#737373]">Strength:</span>
                    <span
                      className={`font-semibold ${
                        strength < 40
                          ? 'text-[#D62839]'
                          : strength < 75
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }`}
                    >
                      {strength < 40 ? 'Weak' : strength < 75 ? 'Moderate' : 'Robust Passphrase'}
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-[#101010] rounded-full overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        strength < 40
                          ? 'bg-[#D62839]'
                          : strength < 75
                          ? 'bg-amber-500'
                          : 'bg-emerald-500'
                      }`}
                      style={{ width: `${strength}%` }}
                    />
                  </div>
                </div>

                {/* Requirement Checkpoints */}
                <div className="mt-2.5 space-y-1 text-[10.5px]">
                  <div
                    className={`flex items-center gap-1.5 ${
                      isMinLength ? 'text-emerald-400' : 'text-[#737373]'
                    }`}
                  >
                    <CheckCircle2 size={12} />
                    <span>At least 12 characters long ({newPassword.length}/12)</span>
                  </div>
                  <div
                    className={`flex items-center gap-1.5 ${
                      !isCommon ? 'text-emerald-400' : 'text-[#D62839]'
                    }`}
                  >
                    <CheckCircle2 size={12} />
                    <span>Not a commonly breached dictionary password</span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[#A3A3A3]">
                    <CheckCircle2 size={12} className={hasSpacesOrWords ? 'text-[#648CFF]' : 'text-[#525252]'} />
                    <span>Spaces and multi-word phrases allowed</span>
                  </div>
                </div>
              </div>

              {/* Confirm Password */}
              <div>
                <label className="block text-xs font-semibold text-[#F5F5F5] mb-1.5">
                  Confirm Passphrase
                </label>
                <div className="relative rounded-md shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#737373]">
                    <KeyRound size={16} />
                  </div>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter identical passphrase"
                    className="block w-full pl-10 pr-3 py-2.5 bg-[#101010] border border-[#262626] rounded-md text-xs text-[#F5F5F5] placeholder-[#737373] focus:outline-none focus:border-[#D62839]"
                  />
                </div>
              </div>

              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting || !isMinLength || isCommon || !passwordsMatch}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-xs font-bold text-white bg-[#D62839] hover:bg-[#E5394B] shadow-md shadow-[#D62839]/20 transition-all disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.99]"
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
              <div className="w-12 h-12 rounded-full bg-emerald-950/40 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/20">
                <CheckCircle2 size={24} />
              </div>
              <h3 className="text-lg font-extrabold font-['Manrope'] text-[#F5F5F5]">
                Passphrase Reset Confirmed
              </h3>
              <p className="text-xs text-[#A3A3A3] leading-relaxed max-w-xs mx-auto">
                Your banking account security credentials have been updated in the corporate
                directory. You may now sign in using your new passphrase.
              </p>

              <div className="pt-2">
                <Link
                  to="/login"
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-md text-xs font-bold text-white bg-[#D62839] hover:bg-[#E5394B] shadow-md shadow-[#D62839]/20 transition-all"
                >
                  <span>Sign In with New Password</span>
                  <ArrowRight size={14} />
                </Link>
              </div>
            </div>
          )}

          {/* Footer note */}
          <div className="mt-6 pt-4 border-t border-[#262626] text-center text-xs text-[#A3A3A3]">
            <Link to="/login" className="hover:text-[#F5F5F5] transition-colors">
              ← Return to Common Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
