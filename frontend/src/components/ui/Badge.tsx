import React from 'react';
import { StatusTone } from '../../types/common';

interface BadgeProps {
  tone?: StatusTone | 'low' | 'medium' | 'high';
  dot?: boolean;
  children: React.ReactNode;
  className?: string;
}

type BadgeTone = StatusTone | 'low' | 'medium' | 'high';

const TONE_STYLES: Record<BadgeTone, string> = {
  low: 'bg-risk-low-bg text-risk-low border-risk-low-bg',
  medium: 'bg-risk-medium-bg text-risk-medium border-risk-medium-bg',
  high: 'bg-risk-high-bg text-risk-high border-risk-high-bg',
  neutral: 'bg-surface-subtle text-ink-700 border-border-default',
  forest: 'bg-forest-100 text-forest-800 border-forest-100',
  success: 'bg-risk-low-bg text-risk-low border-risk-low-bg',
  warning: 'bg-risk-medium-bg text-risk-medium border-risk-medium-bg',
  danger: 'bg-risk-high-bg text-risk-high border-risk-high-bg',
};

const DOT_STYLES: Record<BadgeTone, string> = {
  low: 'bg-risk-low',
  medium: 'bg-risk-medium',
  high: 'bg-risk-high',
  neutral: 'bg-[#5A6962]',
  forest: 'bg-[#14452F]',
  success: 'bg-[#176944]',
  warning: 'bg-[#9A5B13]',
  danger: 'bg-[#A93226]',
};

export const Badge: React.FC<BadgeProps> = ({
  tone = 'neutral',
  dot = false,
  children,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border tracking-tight ${TONE_STYLES[tone]} ${className}`}
    >
      {dot && <span className={`h-1.5 w-1.5 rounded-full ${DOT_STYLES[tone]}`} aria-hidden="true" />}
      {children}
    </span>
  );
};
