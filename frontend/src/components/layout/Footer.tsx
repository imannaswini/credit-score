import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { BrandLogo } from '../ui';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-[#0F3424] text-white border-t border-[#0A2519]">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-10 border-b border-white/15">
          <div className="md:col-span-5 space-y-4">
            <BrandLogo variant="light" showTagline />
            <p className="text-sm text-white/75 leading-relaxed max-w-md">
              An explainable credit underwriting workspace engineered for institutional
              transparency. Every risk indicator, document check, and policy outcome is
              traceable for authorized credit officers.
            </p>
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white/8 border border-white/15 text-xs text-white/90">
              <ShieldCheck className="h-4 w-4 text-[#A7D7BE]" aria-hidden="true" />
              Exclusively for authorized bank employees. No external customer portals.
            </div>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-white/60">
              Platform
            </h3>
            <ul className="space-y-2.5 text-sm text-white/85">
              <li>
                <a href="#features" className="hover:text-white transition-colors">
                  Core Capabilities
                </a>
              </li>
              <li>
                <a href="#workflow" className="hover:text-white transition-colors">
                  Underwriting Workflow
                </a>
              </li>
              <li>
                <a href="#about" className="hover:text-white transition-colors">
                  Governance &amp; Explainability
                </a>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-[0.12em] text-white/60">
              Employee Access
            </h3>
            <ul className="space-y-2.5 text-sm text-white/85">
              <li>
                <Link to="/login" className="hover:text-white transition-colors">
                  Employee Sign In
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-white transition-colors">
                  Employee Registration &amp; Digital KYC
                </Link>
              </li>
              <li className="text-xs text-white/60 pt-1 leading-relaxed">
                Employee identity verification and digital KYC are strictly isolated from
                customer loan document reviews.
              </li>
            </ul>
          </div>
        </div>

        <div className="pt-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-white/65">
          <p>&copy; {new Date().getFullYear()} AVENOR Credit Intelligence. Institutional Banking Platform.</p>
          <p>Explainable AI Underwriting &bull; Audit-Ready Governance</p>
        </div>
      </div>
    </footer>
  );
};
