import React from 'react';
import { Landmark } from 'lucide-react';
import { BankConfig, getBankById } from '../../config/banks';

interface BankBrandBadgeProps {
  bank?: Partial<BankConfig> | null;
  size?: 'sm' | 'md' | 'lg';
  showDomain?: boolean;
  showCategory?: boolean;
  className?: string;
  inverse?: boolean;
}

export const BankBrandBadge: React.FC<BankBrandBadgeProps> = ({
  bank,
  size = 'md',
  showDomain = true,
  showCategory = false,
  className = '',
  inverse = false,
}) => {
  if (!bank || !bank.id) {
    return (
      <div className={`flex items-center gap-2.5 text-[#5B6B7F] ${className}`}>
        <div className="w-8 h-8 rounded-md bg-[#F6F8FB] border border-[#E3E8EF] flex items-center justify-center text-[#5B6B7F]">
          <Landmark size={16} />
        </div>
        <div className="flex flex-col">
          <span className="text-xs font-semibold text-[#0F1C2E]">Select Bank</span>
          <span className="text-[10px] text-[#8896A6]">Fictional partner institution</span>
        </div>
      </div>
    );
  }

  const bankData = getBankById(bank.id);
  const accent = bank.accent || bankData.accent || '#1F5EFF';

  const renderMark = () => {
    switch (bank.id) {
      case 'meridian':
        return (
          <svg viewBox="0 0 24 24" fill="none" className="w-full h-full p-1" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 19V7L12 13L20 7V19M12 13V20" />
          </svg>
        );
      case 'pinnacle':
        return (
          <svg viewBox="0 0 24 24" fill="none" className="w-full h-full p-1" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 4L20 20H4L12 4Z" />
            <path d="M12 12V20" />
          </svg>
        );
      case 'harbor':
        return (
          <svg viewBox="0 0 24 24" fill="none" className="w-full h-full p-1" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="8" />
            <path d="M12 8V16M8 12H16" />
          </svg>
        );
      case 'crestline':
        return (
          <svg viewBox="0 0 24 24" fill="none" className="w-full h-full p-1" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M5 17L10 10L14 14L19 8" />
            <circle cx="19" cy="8" r="1.5" fill={accent} />
          </svg>
        );
      case 'summit':
        return (
          <svg viewBox="0 0 24 24" fill="none" className="w-full h-full p-1" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 20L12 6L20 20H4Z" />
          </svg>
        );
      case 'vanguard':
        return (
          <svg viewBox="0 0 24 24" fill="none" className="w-full h-full p-1" stroke={accent} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 8L12 18L18 8" />
            <path d="M9 8H15" />
          </svg>
        );
      default:
        return <Landmark size={size === 'sm' ? 14 : size === 'lg' ? 20 : 16} style={{ color: accent }} />;
    }
  };

  const containerSize =
    size === 'sm' ? 'w-6 h-6 rounded' : size === 'lg' ? 'w-10 h-10 rounded-lg' : 'w-8 h-8 rounded-md';

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <div
        className={`${containerSize} flex items-center justify-center shrink-0 border transition-all ${
          inverse ? 'bg-white/10 border-white/20' : 'bg-[#F6F8FB] border-[#E3E8EF] shadow-xs'
        }`}
        style={{ borderColor: inverse ? undefined : `${accent}30` }}
      >
        {renderMark()}
      </div>

      <div className="flex flex-col min-w-0">
        <div className="flex items-center gap-1.5">
          <span
            className={`font-bold font-['Manrope'] truncate ${
              inverse ? 'text-white' : 'text-[#0F1C2E]'
            } ${size === 'sm' ? 'text-xs' : size === 'lg' ? 'text-sm' : 'text-xs'}`}
          >
            {bank.name || bankData.name}
          </span>
          <span
            className="text-[9px] font-mono px-1.5 py-0.2 rounded font-semibold uppercase tracking-wider"
            style={{
              backgroundColor: `${accent}15`,
              color: accent,
            }}
          >
            {bank.code || bankData.code}
          </span>
        </div>

        {showDomain && (
          <span
            className={`font-mono truncate ${
              inverse ? 'text-white/70' : 'text-[#5B6B7F]'
            } ${size === 'sm' ? 'text-[9.5px]' : 'text-[10px]'}`}
          >
            @{bank.domain || bankData.domain}
          </span>
        )}

        {showCategory && bankData.category && (
          <span
            className={`text-[9.5px] truncate ${
              inverse ? 'text-white/60' : 'text-[#8896A6]'
            }`}
          >
            {bankData.category} · {bankData.headquarters}
          </span>
        )}
      </div>
    </div>
  );
};
