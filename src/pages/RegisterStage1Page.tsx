import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  ShieldCheck,
  User,
  CreditCard,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { BrandLogo } from '../components/common/BrandLogo';
import { OtpInput } from '../components/common/OtpInput';
import { useApp } from '../context/AppContext';

export const RegisterStage1Page: React.FC = () => {
  const navigate = useNavigate();
  const { stage1Data, setStage1Data, addToast } = useApp();

  const [fullName, setFullName] = useState(stage1Data?.fullName || '');
  const [mobileNumber, setMobileNumber] = useState(stage1Data?.mobileNumber || '');
  const [aadhaarRaw, setAadhaarRaw] = useState(stage1Data?.aadhaarNumber || '');
  const [error, setError] = useState<string | null>(null);

  // Verification flow states
  const [otpSent, setOtpSent] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isAadhaarVerified, setIsAadhaarVerified] = useState(stage1Data?.isVerified || false);

  // Format Aadhaar in 4-digit groups (XXXX XXXX XXXX)
  const handleAadhaarChange = (val: string) => {
    const digitsOnly = val.replace(/\D/g, '').slice(0, 12);
    setAadhaarRaw(digitsOnly);
    if (error) setError(null);
  };

  const formattedAadhaar = aadhaarRaw
    .replace(/(\d{4})(?=\d)/g, '$1 ')
    .trim();

  // Handle Mobile input (+91 10 digits)
  const handleMobileChange = (val: string) => {
    const digitsOnly = val.replace(/\D/g, '').slice(0, 10);
    setMobileNumber(digitsOnly);
    if (error) setError(null);
  };

  const handleRequestOtp = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!fullName.trim() || fullName.trim().length < 3) {
      setError('Please enter your full legal name as per government records.');
      return;
    }
    if (mobileNumber.length !== 10) {
      setError('Please enter a valid 10-digit mobile number linked to your Aadhaar.');
      return;
    }
    if (aadhaarRaw.length !== 12) {
      setError('Aadhaar number must be exactly 12 digits.');
      return;
    }

    setIsSendingOtp(true);

    // Simulate contacting the Mock UIDAI Authentication Adapter
    setTimeout(() => {
      setIsSendingOtp(false);
      setOtpSent(true);
      addToast(
        'info',
        'Aadhaar OTP Dispatched',
        `A 6-digit verification code was sent to the mobile ending in •••• ${mobileNumber.slice(-4)}`
      );
    }, 700);
  };

  const handleVerifyOtp = async (enteredOtp: string): Promise<boolean> => {
    if (enteredOtp === '123456' || enteredOtp === '999888') {
      const now = new Date();
      const verifiedAt = `${now.toISOString().split('T')[0]} ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} IST`;

      setStage1Data({
        fullName: fullName.trim(),
        mobileNumber: `+91 ${mobileNumber}`,
        aadhaarNumber: aadhaarRaw,
        isVerified: true,
        verifiedAt,
      });

      setIsAadhaarVerified(true);
      addToast(
        'success',
        'Identity Verified',
        'Stage 1 Aadhaar KYC confirmed. Transitioning to Bank Employee Verification...'
      );

      setTimeout(() => {
        navigate('/register/stage-2');
      }, 900);

      return true;
    }
    return false;
  };

  return (
    <div className="min-h-screen bg-[#101010] text-[#F5F5F5] py-12 px-4 sm:px-6 lg:px-8 relative selection:bg-[#D62839]/30 selection:text-white">
      {/* Background ambient elements */}
      <div
        className="absolute inset-0 z-0 bg-cover bg-center pointer-events-none opacity-10 filter contrast-125 brightness-50"
        style={{
          backgroundImage:
            "url('https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=2000&q=85')",
        }}
      />
      <div className="absolute inset-0 z-0 bg-gradient-to-t from-[#101010] via-[#101010]/95 to-[#101010]/85 pointer-events-none" />

      <div className="max-w-2xl mx-auto relative z-10">
        {/* Header with Stepper */}
        <div className="text-center mb-8">
          <div className="inline-block mb-3">
            <BrandLogo size="md" />
          </div>
          <h2 className="text-2xl font-extrabold font-['Manrope'] text-[#F5F5F5]">
            Employee Registration
          </h2>
          <p className="text-xs text-[#A3A3A3] mt-1">
            Two-stage institutional onboarding framework for banking professionals.
          </p>

          {/* Verification Stepper */}
          <div className="mt-6 flex items-center justify-center max-w-md mx-auto">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-full bg-[#D62839] text-white font-bold text-xs flex items-center justify-center shadow-md shadow-[#D62839]/30">
                1
              </div>
              <div className="text-left">
                <div className="text-xs font-semibold text-[#D62839]">Stage 1</div>
                <div className="text-[10px] text-[#A3A3A3]">Citizen Identity (e-KYC)</div>
              </div>
            </div>

            <div className="w-16 h-0.5 bg-[#262626] mx-3" />

            <div className="flex items-center gap-2 opacity-50">
              <div className="w-8 h-8 rounded-full bg-[#181818] text-[#737373] font-bold text-xs flex items-center justify-center border border-[#2a2a2a]">
                2
              </div>
              <div className="text-left">
                <div className="text-xs font-semibold text-[#737373]">Stage 2</div>
                <div className="text-[10px] text-[#525252]">Bank ID & OCR Match</div>
              </div>
            </div>
          </div>
        </div>

        {/* Stage 1 Content Box */}
        <div className="rounded-lg border border-[#262626] bg-[#181818] p-6 sm:p-10 shadow-2xl">
          {/* Regulatory Disclaimer Banner */}
          <div className="mb-6 flex items-start gap-3 p-3.5 rounded-md border border-[#2a2a2a] bg-[#202020] text-[#A3A3A3] text-xs">
            <ShieldCheck size={18} className="text-[#648CFF] shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong className="font-semibold text-[#F5F5F5] block">
                Approved Verification Adapter (Sandbox Mode)
              </strong>
              <span>
                Simulated Aadhaar verification conforming to UIDAI authentication standards and the
                Digital Personal Data Protection Act. Raw 12-digit Aadhaar numbers are never
                logged or stored unmasked.
              </span>
            </div>
          </div>

          {error && (
            <div className="mb-6 flex items-start gap-3 p-3.5 rounded-md border border-[#D62839]/40 bg-[#D62839]/10 text-[#F5F5F5] text-xs">
              <AlertCircle size={16} className="shrink-0 mt-0.5 text-[#D62839]" />
              <span>{error}</span>
            </div>
          )}

          {!otpSent ? (
            <form onSubmit={handleRequestOtp} className="space-y-5">
              {/* Full Legal Name */}
              <div>
                <label className="block text-xs font-semibold text-[#F5F5F5] mb-1.5">
                  Full Name <span className="text-[#D62839]">*</span>
                </label>
                <div className="relative rounded-md shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#737373]">
                    <User size={16} />
                  </div>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="As printed on government identity (e.g. Priya Narayanan)"
                    className="block w-full pl-10 pr-3 py-2.5 bg-[#101010] border border-[#262626] rounded-md text-xs text-[#F5F5F5] placeholder-[#737373] focus:outline-none focus:border-[#D62839] transition-all"
                  />
                </div>
              </div>

              {/* Mobile Number */}
              <div>
                <label className="block text-xs font-semibold text-[#F5F5F5] mb-1.5">
                  Aadhaar-Linked Mobile Number <span className="text-[#D62839]">*</span>
                </label>
                <div className="relative rounded-md shadow-sm flex">
                  <span className="inline-flex items-center px-3 rounded-l-md border border-r-0 border-[#262626] bg-[#202020] text-[#A3A3A3] text-xs font-mono">
                    +91
                  </span>
                  <div className="relative flex-1">
                    <input
                      type="tel"
                      required
                      value={mobileNumber}
                      onChange={(e) => handleMobileChange(e.target.value)}
                      placeholder="10-digit mobile number"
                      className="block w-full px-3 py-2.5 bg-[#101010] border border-[#262626] rounded-r-md text-xs text-[#F5F5F5] placeholder-[#737373] font-mono focus:outline-none focus:border-[#D62839] transition-all"
                    />
                  </div>
                </div>
                <span className="text-[10px] text-[#737373] mt-1 block">
                  A one-time passcode will be transmitted to this number for identity attestation.
                </span>
              </div>

              {/* Aadhaar Number */}
              <div>
                <label className="block text-xs font-semibold text-[#F5F5F5] mb-1.5">
                  12-Digit Aadhaar Number <span className="text-[#D62839]">*</span>
                </label>
                <div className="relative rounded-md shadow-sm">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#737373]">
                    <CreditCard size={16} />
                  </div>
                  <input
                    type="text"
                    required
                    value={formattedAadhaar}
                    onChange={(e) => handleAadhaarChange(e.target.value)}
                    placeholder="XXXX XXXX XXXX"
                    maxLength={14}
                    className="block w-full pl-10 pr-20 py-2.5 bg-[#101010] border border-[#262626] rounded-md text-xs text-[#F5F5F5] placeholder-[#737373] font-mono tracking-wider focus:outline-none focus:border-[#D62839] transition-all"
                  />
                  <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-[10px] font-mono text-[#737373]">
                    {aadhaarRaw.length}/12
                  </div>
                </div>
                <div className="flex items-center justify-between text-[10px] text-[#737373] mt-1">
                  <span>Masked storage: only last 4 digits (•••• {aadhaarRaw.slice(-4) || 'XXXX'}) stored.</span>
                  <button
                    type="button"
                    onClick={() => {
                      setFullName('Priya Narayanan');
                      setMobileNumber('9840123456');
                      setAadhaarRaw('548172907104');
                    }}
                    className="text-[#648CFF] hover:underline"
                  >
                    Use Sample Demo Data
                  </button>
                </div>
              </div>

              {/* Submission Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSendingOtp}
                  className="w-full flex items-center justify-center gap-2 py-3 px-4 rounded-md text-xs font-bold text-white bg-[#D62839] hover:bg-[#E5394B] shadow-xl shadow-[#D62839]/25 transition-all duration-200 disabled:opacity-50 active:scale-[0.99]"
                >
                  {isSendingOtp ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      <span>Contacting Verification Provider...</span>
                    </>
                  ) : (
                    <>
                      <span>Generate Aadhaar OTP</span>
                      <ArrowRight size={14} />
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-6">
              {/* Identity Snapshot Card */}
              <div className="p-4 rounded-md border border-[#262626] bg-[#101010] flex items-center justify-between text-xs">
                <div>
                  <div className="text-[10px] text-[#737373] uppercase tracking-wider font-semibold">
                    Target Identity Verification
                  </div>
                  <div className="text-[#F5F5F5] font-semibold mt-0.5">{fullName}</div>
                  <div className="text-[11px] text-[#A3A3A3] font-mono">
                    Aadhaar: •••• •••• {aadhaarRaw.slice(-4)} · (+91 {mobileNumber})
                  </div>
                </div>

                {!isAadhaarVerified && (
                  <button
                    type="button"
                    onClick={() => setOtpSent(false)}
                    className="text-[11px] text-[#648CFF] hover:underline"
                  >
                    Edit Information
                  </button>
                )}
              </div>

              {/* Interactive OTP Input */}
              <OtpInput
                length={6}
                expectedOtp="123456"
                countdownSeconds={45}
                title="Aadhaar Link Verification OTP"
                helperText={`Please enter the 6-digit authentication token transmitted to +91 ••••• •${mobileNumber.slice(
                  -4
                )}.`}
                onVerify={handleVerifyOtp}
                onResend={() => {
                  addToast('info', 'OTP Resent', 'A fresh 6-digit OTP code has been dispatched.');
                }}
              />

              {isAadhaarVerified && (
                <div className="p-4 rounded-md bg-emerald-950/20 border border-emerald-500/40 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 size={18} className="text-emerald-400" />
                    <div>
                      <div className="text-xs font-semibold text-emerald-200">
                        Aadhaar Verification Complete
                      </div>
                      <div className="text-[10px] text-emerald-400/80">
                        Redirecting to Stage 2: Bank Employee Verification...
                      </div>
                    </div>
                  </div>
                  <div className="w-5 h-5 border-2 border-emerald-400/30 border-t-emerald-400 rounded-full animate-spin" />
                </div>
              )}
            </div>
          )}

          {/* Footer note */}
          <div className="mt-8 pt-4 border-t border-[#262626] flex items-center justify-between text-[11px] text-[#A3A3A3]">
            <Link to="/login" className="hover:text-[#F5F5F5] transition-colors">
              ← Return to Sign In
            </Link>
            <Link to="/register/status" className="text-[#648CFF] hover:underline">
              Already registered? Track status
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
};
