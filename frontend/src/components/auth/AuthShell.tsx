import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { BrandLogo, Card } from '../ui';

interface AuthShellProps {
  title: string;
  subtitle: string;
  eyebrow?: string;
  maxWidthClass?: string;
  children: React.ReactNode;
  footerLink?: {
    text: string;
    linkLabel: string;
    to: string;
  };
}

export const AuthShell: React.FC<AuthShellProps> = ({
  title,
  subtitle,
  eyebrow = 'Authorized Bank Employee Portal',
  maxWidthClass = 'max-w-5xl',
  children,
  footerLink,
}) => {
  return (
    <main className="min-h-[calc(100vh-11rem)] bg-canvas py-10 sm:py-14 px-4 sm:px-6 lg:px-8">
      <div className={`mx-auto ${maxWidthClass} space-y-6`}>
        <div className="flex items-center justify-between">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A6962] hover:text-[#14452F] transition-colors"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to Public Site
          </Link>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-[#5A6962]">
            <Lock className="h-3 w-3 text-[#14452F]" />
            Employee Access Only
          </span>
        </div>

        <div className="mx-auto max-w-3xl space-y-5">
          <aside className="rounded-card bg-forest-900 text-white p-5 sm:p-6 space-y-4 border border-forest-950 shadow-card">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <BrandLogo variant="light" />
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/8 px-3 py-1.5 text-[11px] text-white/80">
                <ShieldCheck className="h-3.5 w-3.5 text-forest-100" /> Verified employee access
              </span>
            </div>
            <div className="space-y-2 border-t border-white/15 pt-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-forest-100">
                {eyebrow}
              </p>
              <h1 className="font-serif text-3xl font-medium leading-snug text-white">
                {title}
              </h1>
              <p className="text-sm text-white/75 leading-relaxed">{subtitle}</p>
            </div>
          </aside>

          <Card variant="elevated" padding="lg" className="shadow-elevated">
            {children}
          </Card>

          {footerLink && (
              <p className="text-center text-xs text-ink-500">
                {footerLink.text}{' '}
                <Link
                  to={footerLink.to}
                  className="font-semibold text-forest-800 hover:underline focus-visible:rounded-sm"
                >
                  {footerLink.linkLabel}
                </Link>
              </p>
          )}
        </div>
      </div>
    </main>
  );
};
