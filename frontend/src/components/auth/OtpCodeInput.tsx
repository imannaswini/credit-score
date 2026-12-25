import React, { useRef } from 'react';

interface OtpCodeInputProps {
  value: string;
  onChange: (value: string) => void;
  length?: number;
  error?: string;
  disabled?: boolean;
}

export const OtpCodeInput: React.FC<OtpCodeInputProps> = ({
  value,
  onChange,
  length = 6,
  error,
  disabled = false,
}) => {
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length }, (_, idx) => value[idx] || '');

  const updateDigitAt = (index: number, char: string) => {
    const clean = char.replace(/\D/g, '');
    if (!clean) {
      const next = digits.slice();
      next[index] = '';
      onChange(next.join(''));
      return;
    }

    const next = digits.slice();
    if (clean.length > 1) {
      for (let i = 0; i < length - index && i < clean.length; i += 1) {
        next[index + i] = clean[i];
      }
      onChange(next.join(''));
      const targetFocus = Math.min(index + clean.length, length - 1);
      inputRefs.current[targetFocus]?.focus();
      return;
    }

    next[index] = clean;
    onChange(next.join(''));
    if (index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < length - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 sm:gap-2.5" role="group" aria-label="6-digit OTP code">
        {digits.map((digit, index) => (
          <input
            key={index}
            ref={(el) => {
              inputRefs.current[index] = el;
            }}
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={length}
            disabled={disabled}
            value={digit}
            onChange={(e) => updateDigitAt(index, e.target.value)}
            onKeyDown={(e) => handleKeyDown(index, e)}
            aria-label={`OTP digit ${index + 1}`}
            className={`w-10 h-12 sm:w-12 sm:h-12 rounded-xl border bg-white text-center font-['JetBrains_Mono',monospace] text-lg font-semibold text-[#111C17] transition-colors focus:outline-none focus:ring-2 ${
              error
                ? 'border-[#A93226] focus:border-[#A93226] focus:ring-[#A93226]/20'
                : 'border-[#E2DFD5] focus:border-[#14452F] focus:ring-[#14452F]/20'
            }`}
          />
        ))}
      </div>
      {error && <p className="text-xs font-medium text-[#A93226]">{error}</p>}
    </div>
  );
};
