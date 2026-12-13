import React from 'react';

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  hint?: string;
  error?: string;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
}

export const Input: React.FC<InputProps> = ({
  label,
  hint,
  error,
  leftIcon,
  rightElement,
  id,
  className = '',
  required,
  ...props
}) => {
  const generatedId = React.useId();
  const inputId = id || generatedId;

  return (
    <div className="space-y-1.5 w-full">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-xs font-semibold text-ink-950 tracking-tight"
        >
          {label}
          {required && <span className="text-[#A93226] ml-0.5">*</span>}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span className="absolute left-3.5 text-[#5A6962] pointer-events-none">
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          required={required}
            className={`w-full h-11 rounded-xl bg-surface border text-sm text-ink-950 placeholder:text-ink-400 transition-all duration-150 focus:outline-none focus:ring-2 ${
            leftIcon ? 'pl-10' : 'pl-3.5'
          } ${rightElement ? 'pr-10' : 'pr-3.5'} ${
            error
              ? 'border-risk-high focus:border-risk-high focus:ring-risk-high/20'
              : 'border-border-default hover:border-border-strong focus:border-forest-700 focus:ring-forest-700/15'
          } ${className}`}
          aria-invalid={Boolean(error)}
          {...props}
        />
        {rightElement && <div className="absolute right-3">{rightElement}</div>}
      </div>
      {error ? (
        <p className="text-xs font-medium text-risk-high">{error}</p>
      ) : hint ? (
        <p className="text-xs text-ink-500">{hint}</p>
      ) : null}
    </div>
  );
};
