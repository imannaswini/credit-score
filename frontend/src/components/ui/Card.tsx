import React from 'react';

interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: 'default' | 'subtle' | 'elevated';
  padding?: 'none' | 'sm' | 'md' | 'lg';
  hoverLift?: boolean;
}

const VARIANT_STYLES = {
  default: 'bg-surface border border-border-default shadow-card',
  subtle: 'bg-surface-subtle border border-border-subtle',
  elevated: 'bg-surface border border-border-default shadow-elevated',
};

const PADDING_STYLES = {
  none: '',
  sm: 'p-4',
  md: 'p-6',
  lg: 'p-8',
};

export const Card: React.FC<CardProps> = ({
  variant = 'default',
  padding = 'md',
  hoverLift = false,
  className = '',
  children,
  ...props
}) => {
  return (
    <div
      className={`rounded-card ${VARIANT_STYLES[variant]} ${PADDING_STYLES[padding]} ${hoverLift ? 'transition-all duration-150 hover:-translate-y-0.5 hover:shadow-elevated' : ''} ${className}`}
      {...props}
    >
      {children}
    </div>
  );
};
