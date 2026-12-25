import React from 'react';

interface RadialGaugeProps {
  value: number;
  min?: number;
  max?: number;
  label: string;
  className?: string;
}

export const RadialGauge: React.FC<RadialGaugeProps> = ({
  value,
  min = 300,
  max = 900,
  label,
  className = '',
}) => {
  const boundedValue = Math.min(max, Math.max(min, value));
  const progress = (boundedValue - min) / (max - min);
  const circumference = 2 * Math.PI * 38;
  return (
    <div
      className={`relative inline-flex h-24 w-24 items-center justify-center ${className}`}
      role="meter"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={boundedValue}
    >
      <svg className="absolute inset-0 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
        <circle cx="50" cy="50" r="38" fill="none" stroke="var(--color-forest-100)" strokeWidth="8" />
        <circle
          cx="50"
          cy="50"
          r="38"
          fill="none"
          stroke="var(--color-forest-700)"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={`${circumference * progress} ${circumference}`}
        />
      </svg>
      <span className="font-mono text-lg font-bold tabular-nums text-ink-950">{Math.round(value)}</span>
    </div>
  );
};
