import React from 'react';
import { Link } from 'react-router-dom';
import { BRAND } from '../../config/brand';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  withSubtitle?: boolean;
  linkToHome?: boolean;
  inverse?: boolean; // When rendered over deep navy or dark hero
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  withSubtitle = true,
  linkToHome = true,
  inverse = false,
}) => {
  const content = (
    <div className="flex items-center gap-2.5 group select-none">
      {/* Precision Brand Mark */}
      <div
        className={`relative flex items-center justify-center rounded-lg border transition-all duration-200 ${
          inverse
            ? 'border-white/20 bg-white/10 group-hover:bg-white/15'
            : 'border-[#E3E8EF] bg-white group-hover:border-[#1F5EFF]/40 shadow-sm'
        } ${
          size === 'sm'
            ? 'w-7 h-7 p-1'
            : size === 'lg'
            ? 'w-10 h-10 p-1.5'
            : 'w-8 h-8 p-1.5'
        }`}
      >
        <div className="flex items-end justify-center gap-1 h-full w-full">
          {/* Bar 1 — Blue */}
          <span
            className={`rounded-t-[1px] transition-all duration-300 ${
              inverse ? 'bg-white/80' : 'bg-[#648CFF]'
            } ${size === 'sm' ? 'w-1 h-2' : size === 'lg' ? 'w-1.5 h-3.5' : 'w-1 h-2.5'}`}
          />
          {/* Bar 2 — Primary Accent (Blue) */}
          <span
            className={`rounded-t-[1px] transition-all duration-300 ${
              inverse ? 'bg-white' : 'bg-[#1F5EFF]'
            } ${size === 'sm' ? 'w-1 h-3.5' : size === 'lg' ? 'w-1.5 h-5.5' : 'w-1 h-4'}`}
          />
          {/* Bar 3 — Teal */}
          <span
            className={`rounded-t-[1px] transition-all duration-300 ${
              inverse ? 'bg-[#2BB89A]' : 'bg-[#13806B]'
            } ${size === 'sm' ? 'w-1 h-2.5' : size === 'lg' ? 'w-1.5 h-4' : 'w-1 h-3'}`}
          />
        </div>
      </div>

      <div className="flex flex-col">
        <div className="flex items-baseline gap-1">
          <span
            className={`font-black tracking-wider font-['Manrope'] leading-none ${
              inverse ? 'text-white' : 'text-[#0F1C2E]'
            } ${size === 'sm' ? 'text-sm' : size === 'lg' ? 'text-xl' : 'text-base'}`}
          >
            AVEN<span className={inverse ? 'text-blue-300' : 'text-[#1F5EFF]'}>OR</span>
          </span>
          <span className="inline-block w-1.5 h-1.5 rounded-full bg-[#B8892D]" />
        </div>
        {withSubtitle && (
          <span
            className={`uppercase tracking-[0.16em] font-medium leading-tight mt-0.5 ${
              inverse ? 'text-white/70' : 'text-[#5B6B7F]'
            } ${size === 'lg' ? 'text-[9px]' : 'text-[7.5px]'}`}
          >
            {BRAND.tagline}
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
