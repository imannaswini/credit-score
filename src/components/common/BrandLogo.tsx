import React from 'react';
import { Link } from 'react-router-dom';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  withSubtitle?: boolean;
  linkToHome?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  withSubtitle = true,
  linkToHome = true,
}) => {
  const content = (
    <div className="flex items-center gap-2.5 group select-none">
      {/* Cinematic Precision Brand Mark */}
      <div
        className={`relative flex items-center justify-center rounded-md border border-[#2a2a2a] bg-[#181818] transition-all duration-300 group-hover:border-[#D62839]/60 group-hover:bg-[#202020] ${
          size === 'sm'
            ? 'w-7 h-7 p-1'
            : size === 'lg'
            ? 'w-10 h-10 p-1.5'
            : 'w-8 h-8 p-1.5'
        }`}
      >
        <div className="flex items-end justify-center gap-1 h-full w-full">
          {/* Bar 1 - Restrained financial blue */}
          <span
            className={`bg-[#648CFF] rounded-t-[1px] transition-all duration-300 ${
              size === 'sm' ? 'w-1 h-2' : size === 'lg' ? 'w-1.5 h-3.5' : 'w-1 h-2.5'
            }`}
          />
          {/* Bar 2 - Signature Netflix-inspired Crimson Accent */}
          <span
            className={`bg-[#D62839] rounded-t-[1px] transition-all duration-300 group-hover:brightness-110 ${
              size === 'sm' ? 'w-1 h-3.5' : size === 'lg' ? 'w-1.5 h-5.5' : 'w-1 h-4'
            }`}
          />
          {/* Bar 3 - Clean platinum text color */}
          <span
            className={`bg-[#A3A3A3] rounded-t-[1px] transition-all duration-300 ${
              size === 'sm' ? 'w-1 h-2.5' : size === 'lg' ? 'w-1.5 h-4' : 'w-1 h-3'
            }`}
          />
        </div>
      </div>

      <div className="flex flex-col">
        <div className="flex items-baseline gap-1">
          <span
            className={`font-black tracking-wider font-['Manrope'] text-[#F5F5F5] leading-none ${
              size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-xl' : 'text-base'
            }`}
          >
            CREDIT<span className="text-[#D62839]">IQ</span>
          </span>
          <span className="inline-block w-1 h-1 rounded-full bg-[#D62839]" />
        </div>
        {withSubtitle && (
          <span
            className={`uppercase tracking-[0.18em] text-[#A3A3A3] font-medium leading-tight mt-0.5 ${
              size === 'lg' ? 'text-[9px]' : 'text-[7.5px]'
            }`}
          >
            Explainable AI · Credit Scoring
          </span>
        )}
      </div>
    </div>
  );

  if (linkToHome) {
    return (
      <Link to="/" className="inline-block no-underline">
        {content}
      </Link>
    );
  }

  return content;
};
