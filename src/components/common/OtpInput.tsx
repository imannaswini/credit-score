import React, { useState, useRef, useEffect } from 'react';
import { RefreshCw, CheckCircle2, AlertCircle } from 'lucide-react';

interface OtpInputProps {
  length?: number;
  expectedOtp?: string;
  countdownSeconds?: number;
  onVerify: (otp: string) => Promise<boolean>;
  onResend?: () => void;
  title?: string;
  helperText?: string;
}

export const OtpInput: React.FC<OtpInputProps> = ({
  length = 6,
  expectedOtp = '123456',
  countdownSeconds = 45,
  onVerify,
  onResend,
  title = 'One-Time Verification Passcode',
  helperText,
}) => {
  const [digits, setDigits] = useState<string[]>(Array(length).fill(''));
  const [isVerifying, setIsVerifying] = useState(false);
  const [isSuccess, setIsSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(countdownSeconds);
  const inputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (secondsLeft <= 0) return;
    const interval = setInterval(() => {
      setSecondsLeft((s) => s - 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [secondsLeft]);

  const handleChange = (index: number, val: string) => {
    const char = val.replace(/\D/g, '').slice(-1);
    const newDigits = [...digits];
    newDigits[index] = char;
    setDigits(newDigits);
    setError(null);

    if (char && index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }

    if (newDigits.every((d) => d !== '')) {
      handleAutoSubmit(newDigits.join(''));
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, length);
    if (!pasted) return;

    const newDigits = [...digits];
    for (let i = 0; i < length; i++) {
      newDigits[i] = pasted[i] || '';
    }
    setDigits(newDigits);
    setError(null);

    const nextIndex = Math.min(pasted.length, length - 1);
    inputRefs.current[nextIndex]?.focus();

    if (pasted.length === length) {
      handleAutoSubmit(pasted);
    }
  };

  const handleAutoSubmit = async (code: string) => {
    setIsVerifying(true);
    setError(null);
    try {
      const ok = await onVerify(code);
      if (ok) {
        setIsSuccess(true);
      } else {
        setError('Incorrect verification code. Please try again.');
      }
    } catch (err: any) {
      setError(err?.message || 'Verification failed. Please retry.');
    } finally {
      setIsVerifying(false);
    }
  };

  const handleResendClick = () => {
    setDigits(Array(length).fill(''));
    setSecondsLeft(countdownSeconds);
    setError(null);
    setIsSuccess(false);
    inputRefs.current[0]?.focus();
    if (onResend) onResend();
  };

  return (
    <div className="space-y-4">
      <div>
        <h4 className="text-sm font-bold font-['Manrope'] text-[#0F1C2E]">{title}</h4>
        {helperText && <p className="text-xs text-[#5B6B7F] mt-1">{helperText}</p>}
      </div>

      {error && (
        <div className="flex items-center gap-2 p-2.5 rounded-md border border-[#B45F06]/30 bg-[#FFF4E0] text-[#B45F06] text-xs">
          <AlertCircle size={15} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {isSuccess ? (
        <div className="flex items-center gap-2.5 p-3 rounded-md border border-[#13806B]/30 bg-[#E6F6F2] text-[#13806B] text-xs">
          <CheckCircle2 size={16} className="shrink-0" />
          <span className="font-semibold">Code Verified Successfully</span>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          {digits.map((digit, idx) => (
            <input
              key={idx}
              ref={(el) => {
                inputRefs.current[idx] = el;
              }}
              type="text"
              inputMode="numeric"
              maxLength={1}
              value={digit}
              disabled={isVerifying || isSuccess}
              onChange={(e) => handleChange(idx, e.target.value)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              onPaste={handlePaste}
              className={`w-11 h-12 text-center text-lg font-bold font-mono rounded-lg border transition-all ${
                error
                  ? 'border-[#B45F06] bg-[#FFF4E0]/40 text-[#B45F06]'
                  : isSuccess
                  ? 'border-[#13806B] bg-[#E6F6F2] text-[#13806B]'
                  : 'border-[#E3E8EF] bg-white text-[#0F1C2E] focus:border-[#1F5EFF] focus:ring-2 focus:ring-[#1F5EFF]/20 focus:outline-none'
              } disabled:opacity-50`}
              aria-label={`Digit ${idx + 1}`}
            />
          ))}
        </div>
      )}

      {/* Footer countdown and quick fill demo */}
      <div className="flex items-center justify-between text-xs text-[#5B6B7F]">
        <div>
          {secondsLeft > 0 ? (
            <span>Resend in <strong className="font-mono text-[#0F1C2E]">{secondsLeft}s</strong></span>
          ) : (
            <button
              type="button"
              onClick={handleResendClick}
              className="text-[#1F5EFF] font-semibold hover:underline inline-flex items-center gap-1"
            >
              <RefreshCw size={12} />
              <span>Resend Code</span>
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => {
            const demoArr = expectedOtp.split('');
            setDigits(demoArr);
            handleAutoSubmit(expectedOtp);
          }}
          className="text-[#5B6B7F] hover:text-[#1F5EFF] hover:underline text-[11px]"
        >
          Use Demo OTP ({expectedOtp})
        </button>
      </div>
    </div>
  );
};
