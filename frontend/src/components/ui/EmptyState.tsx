import React from 'react';
import { Inbox } from 'lucide-react';

interface EmptyStateProps {
  title: string;
  description?: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon,
  action,
  className = '',
}) => (
  <div className={`flex flex-col items-center justify-center rounded-card border border-dashed border-border-default bg-surface px-6 py-10 text-center ${className}`}>
    <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-forest-50 text-forest-800">
      {icon ?? <Inbox className="h-5 w-5" aria-hidden="true" />}
    </div>
    <h3 className="text-sm font-semibold text-ink-950">{title}</h3>
    {description && <p className="mt-1 max-w-sm text-sm leading-relaxed text-ink-500">{description}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
);
