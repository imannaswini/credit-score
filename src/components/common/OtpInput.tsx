import React, { useState, useEffect, useRef } from 'react';
import { Clock, RefreshCw, CheckCircle2, AlertCircle, Shield } from 'lucide-react';

interface OtpInputProps {
  length?: number;
  expectedOtp?: string;
  onVerify: (otp: string) => boolean | Promise<boolean>;
  onResend?: () => void;
  countdownSeconds?: number;
  helperText?: string;
  title?: string;
}

export const OtpInput: React.FC<OtpInputProps> = ({
  length = 6,
  expectedOtp = '123456',
  onVerify,
  onResend,
  countdownSeconds = 45,
  helperText = 'Enter the 6-digit verification code sent to your registered channel.',
  title = 'One-Time Verification Code',
}) => {
  const [digits, setDigits] = useState<string[]>(Array(length).fill(''));
  const [timeLeft, setTimeLeft] = useState(countdownSeconds);
  const [isVerifying, setIsVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSuccess, setIsSuccess] = useState(false);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (timeLeft <= 0) return;
    const interval = setInterval(() => {
      setTimeLeft((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [timeLeft]);

  const handleChange = (index: number, value: string) => {
    // Only accept numeric
    const cleanVal = value.replace(/\D/g, '');
    if (!cleanVal) {
      const newDigits = [...digits];
      newDigits[index] = '';
      setDigits(newDigits);
      return;
    }

    // Support paste of multiple characters
    if (cleanVal.length > 1) {
      const pasted = cleanVal.slice(0, length).split('');
      const newDigits = [...digits];
      pasted.forEach((ch, i) => {
        if (i < length) newDigits[i] = ch;
      });
      setDigits(newDigits);
      const nextFocus = Math.min(pasted.length, length - 1);
      inputRefs.current[nextFocus]?.focus();
      return;
    }

    const newDigits = [...digits];
    newDigits[index] = cleanVal.slice(-1);
    setDigits(newDigits);
    setError(null);

    // Auto advance
    if (index < length - 1 && cleanVal) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const fullCode = digits.join('');
  const isComplete = fullCode.length === length;

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!isComplete || isVerifying || isSuccess) return;

    setIsVerifying(true);
    setError(null);

    try {
      await new Promise((res) => setTimeout(res, 500));
      const valid = await onVerify(fullCode);
      if (valid) {
        setIsSuccess(true);
      } else {
        setError(`Invalid code. Expected demonstration OTP is ${expectedOtp}`);
      }
    } catch {
      setError('Verification service unavailable. Please try again.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResend = () => {
    if (timeLeft > 0) return;
    setTimeLeft(countdownSeconds);
    setDigits(Array(length).fill(''));
    setError(null);
    setIsSuccess(false);
    inputRefs.current[0]?.focus();
    if (onResend) onResend();
  };

  const handleAutoFillDemo = () => {
    const chars = expectedOtp.slice(0, length).split('');
    setDigits(chars);
    setError(null);
  };

  return (
    <div className="w-full flex flex-col gap-4 p-5 rounded-lg border border-[#262626] bg-[#181818] shadow-2xl">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Shield size={16} className="text-[#D62839]" />
          <h4 className="text-xs font-semibold text-[#F5F5F5]">{title}</h4>
        </div>
        {/* Demo Helper Badge */}
        <button
          type="button"
          onClick={handleAutoFillDemo}
          className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#202020] border border-[#333333] text-[#A3A3A3] hover:text-[#F5F5F5] hover:border-[#648CFF]/50 transition-colors"
          title="Click to auto-fill sample OTP"
        >
          Mock OTP: <span className="font-bold text-[#648CFF]">{expectedOtp}</span>
        </button>
      </div>

      <p className="text-[11px] text-[#A3A3A3] leading-relaxed">{helperText}</p>

      {/* Digits Boxes */}
      <div className="flex items-center justify-between gap-2 my-1">
        {digits.map((digit, i) => (
          <input
            key={i}
            ref={(el) => {
              inputRefs.current[i] = el;
            }}
            type="text"
            inputMode="numeric"
            maxLength={1}
            value={digit}
            disabled={isSuccess || isVerifying}
            onChange={(e) => handleChange(i, e.target.value)}
            onKeyDown={(e) => handleKeyDown(i, e)}
            className={`w-11 h-12 text-center text-lg font-bold font-mono rounded-md border bg-[#101010] transition-all outline-none ${
              isSuccess
                ? 'border-emerald-500 text-emerald-400 bg-emerald-950/20'
                : error
                ? 'border-[#D62839] text-[#D62839]'
                : digit
                ? 'border-[#648CFF] text-[#F5F5F5]'
                : 'border-[#262626] text-[#F5F5F5] focus:border-[#D62839]'
            }`}
          />
        ))}
      </div>

      {/* Error or Success feedback */}
      {error && (
        <div className="flex items-center gap-2 text-[11px] text-[#D62839] bg-[#D62839]/10 border border-[#D62839]/30 p-2.5 rounded-md">
          <AlertCircle size={14} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isSuccess && (
        <div className="flex items-center gap-2 text-[11px] text-emerald-400 bg-emerald-950/20 border border-emerald-500/30 p-2.5 rounded-md">
          <CheckCircle2 size={14} className="shrink-0" />
          <span className="font-medium">Verification confirmed successfully.</span>
        </div>
      )}

      {/* Action / Countdown Row */}
      <div className="flex items-center justify-between pt-1 border-t border-[#262626] text-[11px]">
        <div className="flex items-center gap-1.5 text-[#A3A3A3]">
          <Clock size={13} className="text-[#737373]" />
          {timeLeft > 0 ? (
            <span>
              Resend code in <strong className="text-[#F5F5F5] font-mono">{timeLeft}s</strong>
            </span>
          ) : (
            <span className="text-amber-400">Code expired</span>
          )}
        </div>

        <button
          type="button"
          onClick={handleResend}
          disabled={timeLeft > 0 || isVerifying || isSuccess}
          className={`flex items-center gap-1 text-xs font-medium transition-colors ${
            timeLeft > 0 || isVerifying || isSuccess
              ? 'text-[#525252] cursor-not-allowed'
              : 'text-[#648CFF] hover:text-[#7B9EFF]'
          }`}
        >
          <RefreshCw size={12} />
          Resend OTP
        </button>
      </div>

      {/* Verify Button */}
      {!isSuccess && (
        <button
          type="button"
          onClick={() => handleSubmit()}
          disabled={!isComplete || isVerifying}
          className={`w-full py-2.5 rounded-md text-xs font-semibold flex items-center justify-center gap-2 transition-all ${
            isComplete && !isVerifying
              ? 'bg-[#D62839] hover:bg-[#E5394B] text-white shadow-lg shadow-[#D62839]/20'
              : 'bg-[#202020] text-[#737373] cursor-not-allowed border border-[#262626]'
          }`}
        >
          {isVerifying ? (
            <>
              <RefreshCw size={14} className="animate-spin" />
              <span>Verifying Code...</span>
            </>
          ) : (
            <span>Verify & Proceed</span>
          )}
        </button>
      )}
    </div>
  );
};
