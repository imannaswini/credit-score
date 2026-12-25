import React from 'react';

interface SectionHeaderProps {
  eyebrow: string;
  title: string;
  description?: string;
  align?: 'left' | 'center';
  className?: string;
}

export const SectionHeader: React.FC<SectionHeaderProps> = ({
  eyebrow,
  title,
  description,
  align = 'left',
  className = '',
}) => {
  const alignClass = align === 'center' ? 'text-center mx-auto max-w-2xl' : 'max-w-2xl';

  return (
    <div className={`space-y-3 ${alignClass} ${className}`}>
      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#14452F]">
        {eyebrow}
      </p>
      <h2 className="font-['Newsreader',Georgia,serif] text-3xl sm:text-4xl font-medium tracking-tight text-[#111C17] leading-[1.15]">
        {title}
      </h2>
      {description && (
        <p className="text-base text-[#5A6962] leading-relaxed">{description}</p>
      )}
    </div>
  );
};
