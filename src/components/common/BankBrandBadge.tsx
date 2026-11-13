import React from 'react';
import { Landmark, ShieldCheck } from 'lucide-react';
import { Bank } from '../../types/auth';

interface BankBrandBadgeProps {
  bank?: Bank | null;
  size?: 'sm' | 'md' | 'lg';
  showDomain?: boolean;
  showCategory?: boolean;
  className?: string;
}

export const BankBrandBadge: React.FC<BankBrandBadgeProps> = ({
  bank,
  size = 'md',
  showDomain = true,
  showCategory = false,
  className = '',
}) => {
  if (!bank) {
    return (
      <div className={`flex items-center gap-2.5 text-[#A3A3A3] ${className}`}>
        <div className="w-8 h-8 rounded bg-[#181818] border border-[#262626] flex items-center justify-center text-[#A3A3A3]">
          <Landmark size={16} />
        </div>
        <div className="flex flex-col">
          <span className="text-xs font-semibold text-[#F5F5F5]">Select Partner Bank</span>
          <span className="text-[10px] text-[#737373]">Official accredited institution</span>
        </div>
      </div>
    );
  }

  // Specialized crisp vector marks for registered banks
  const renderBankMark = () => {
    switch (bank.id) {
      case 'meridian':
        return (
          <svg viewBox="0 0 24 24" fill="none" className="w-full h-full p-1 text-[#648CFF]" stroke="currentColor" strokeWidth="2">
            <path d="M3 21h18M3 10h18M5 10v11M9 10v11M15 10v11M19 10v11M12 2L2 7h20L12 2z" />
          </svg>
        );
      case 'hdfc':
        return (
          <div className="w-full h-full flex items-center justify-center p-1">
            <div className="w-4 h-4 bg-[#648CFF] grid grid-cols-2 gap-0.5 p-0.5 rounded-[2px]">
              <div className="bg-[#181818] rounded-[1px]" />
              <div className="bg-[#648CFF] rounded-[1px]" />
              <div className="bg-[#648CFF] rounded-[1px]" />
              <div className="bg-[#181818] rounded-[1px]" />
            </div>
          </div>
        );
      case 'sbi':
        return (
          <div className="w-full h-full flex items-center justify-center">
            <div className="w-5 h-5 rounded-full border-2 border-[#648CFF] relative flex items-center justify-center">
              <div className="w-1.5 h-1.5 bg-[#648CFF] rounded-full" />
              <div className="w-0.5 h-2.5 bg-[#648CFF] absolute bottom-0" />
            </div>
          </div>
        );
      case 'icici':
        return (
          <div className="w-full h-full flex items-center justify-center">
            <div className="w-4 h-4 rounded-full border-2 border-[#D62839] flex items-center justify-center">
              <div className="w-2 h-2 rounded-full bg-[#D62839]" />
            </div>
          </div>
        );
      case 'axis':
        return (
          <div className="w-full h-full flex items-center justify-center">
            <div className="w-0 h-0 border-l-[6px] border-l-transparent border-r-[6px] border-r-transparent border-t-[11px] border-t-[#D62839]" />
          </div>
        );
      case 'kotak':
        return (
          <div className="w-full h-full flex items-center justify-center">
            <div className="text-[#D62839] font-extrabold text-xs">∞</div >
          </div>
        );
      default:
        return <Landmark size={size === 'sm' ? 14 : size === 'lg' ? 20 : 16} className="text-[#648CFF]" />;
    }
  };

  const getContainerSize = () => {
    switch (size) {
      case 'sm':
        return 'w-6 h-6 rounded';
      case 'lg':
        return 'w-10 h-10 rounded-md';
      case 'md':
      default:
        return 'w-8 h-8 rounded-md';
    }
  };

  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      {/* Bank Icon Container */}
      <div
        className={`${getContainerSize()} flex items-center justify-center border border-[#2a2a2a] bg-[#181818] overflow-hidden transition-all duration-200`}
      >
        {renderBankMark()}
      </div>

      {/* Bank Details */}
      <div className="flex flex-col min-w-0">
        <div className="flex items-center gap-1.5">
          <span
            className={`font-semibold text-[#F5F5F5] truncate ${
              size === 'sm' ? 'text-xs' : size === 'lg' ? 'text-base' : 'text-sm'
            }`}
          >
            {bank.name}
          </span>
          <span className="text-[9px] font-bold px-1.5 py-0.2 rounded tracking-wide text-[#A3A3A3] border border-[#2e2e2e] bg-[#202020]">
            {bank.code}
          </span>
        </div>

        <div className="flex items-center gap-2 text-[10px] text-[#A3A3A3] mt-0.5">
          {showDomain && (
            <span className="flex items-center gap-1 font-mono text-[9.5px] text-[#A3A3A3]">
              <ShieldCheck size={11} className="text-[#648CFF]" />
              @{bank.domain}
            </span>
          )}
          {showCategory && (
            <>
              <span className="text-[#404040]">·</span>
              <span className="text-[#737373]">{bank.category}</span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
