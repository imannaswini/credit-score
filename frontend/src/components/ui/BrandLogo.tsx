import React from 'react';

interface BrandLogoProps {
  variant?: 'default' | 'compact' | 'light';
  showTagline?: boolean;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'default',
  showTagline = false,
  className = '',
}) => {
  const isLight = variant === 'light';

  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      <div
        className={`flex items-center justify-center rounded-lg border transition-colors ${
          isLight
            ? 'h-9 w-9 bg-white/10 border-white/20 text-white'
            : 'h-9 w-9 bg-[#14452F] border-[#0F3424] text-white shadow-xs'
        }`}
        aria-hidden="true"
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <path
            d="M12 2.75L4.25 6.25V12.2C4.25 16.95 7.55 21.15 12 22.25C16.45 21.15 19.75 16.95 19.75 12.2V6.25L12 2.75Z"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinejoin="round"
          />
          <path
            d="M8.75 15.25L12 8.25L15.25 15.25"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M9.8 13.25H14.2"
            stroke="currentColor"
            strokeWidth="1.75"
            strokeLinecap="round"
          />
        </svg>
      </div>

      <div className="flex flex-col leading-none">
        <span
          className={`text-[15px] font-bold tracking-[0.14em] uppercase ${
            isLight ? 'text-white' : 'text-[#111C17]'
          }`}
        >
          AVENOR
        </span>
        {(showTagline || variant !== 'compact') && (
          <span
            className={`mt-1 text-[10px] font-medium tracking-[0.06em] uppercase ${
              isLight ? 'text-white/70' : 'text-[#5A6962]'
            }`}
          >
            Explainable Credit Intelligence
          </span>
        )}
      </div>
    </div>
  );
};
