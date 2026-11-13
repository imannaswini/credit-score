import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Lock, Landmark, CheckCircle } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';

export const Footer: React.FC = () => {
  return (
    <footer className="w-full border-t border-[#262626] bg-[#101010] text-[#A3A3A3] text-xs">
      {/* Top 4 feature highlights */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 border-b border-[#1f1f1f]">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-md bg-[#181818] border border-[#2a2a2a] flex items-center justify-center text-[#D62839] shrink-0">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h5 className="font-semibold text-[#F5F5F5] text-xs">Two-Stage Verification</h5>
              <p className="text-[11px] text-[#A3A3A3] mt-1 leading-relaxed">
                Aadhaar e-KYC mock protocol with automated corporate bank HRMS record matching.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-md bg-[#181818] border border-[#2a2a2a] flex items-center justify-center text-[#648CFF] shrink-0">
              <Lock size={18} />
            </div>
            <div>
              <h5 className="font-semibold text-[#F5F5F5] text-xs">Zero-Exposure Security</h5>
              <p className="text-[11px] text-[#A3A3A3] mt-1 leading-relaxed">
                Aadhaar numbers masked; client-side tokens adhere to strict data-minimization.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-md bg-[#181818] border border-[#2a2a2a] flex items-center justify-center text-emerald-400 shrink-0">
              <CheckCircle size={18} />
            </div>
            <div>
              <h5 className="font-semibold text-[#F5F5F5] text-xs">Explainable AI Core</h5>
              <p className="text-[11px] text-[#A3A3A3] mt-1 leading-relaxed">
                Interpretable credit scoring driven by auditable tree-based models and EBMs.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-md bg-[#181818] border border-[#2a2a2a] flex items-center justify-center text-[#A3A3A3] shrink-0">
              <Landmark size={18} />
            </div>
            <div>
              <h5 className="font-semibold text-[#F5F5F5] text-xs">Inter-Bank Federation</h5>
              <p className="text-[11px] text-[#A3A3A3] mt-1 leading-relaxed">
                Dynamic institutional branding and domain verification across partner banks.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main footer navigation */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 md:grid-cols-5 gap-8">
          <div className="md:col-span-2 flex flex-col gap-3">
            <BrandLogo size="md" />
            <p className="text-[#A3A3A3] text-[11px] max-w-sm leading-relaxed mt-2">
              CREDITIQ is an enterprise-grade credit intelligence platform engineering transparency,
              reproducibility, and explainability into bank underwriting and loan risk decisions.
            </p>
            <div className="flex items-center gap-2 mt-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-medium bg-[#181818] border border-[#2a2a2a] text-[#A3A3A3]">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                UIDAI Mock Verification Environment
              </span>
            </div>
          </div>

          <div>
            <h6 className="font-semibold text-[#F5F5F5] uppercase tracking-wider text-[11px] mb-3">
              Employee Portal
            </h6>
            <ul className="flex flex-col gap-2 text-[11px]">
              <li>
                <Link to="/login" className="hover:text-[#F5F5F5] transition-colors">
                  Common Sign-In
                </Link>
              </li>
              <li>
                <Link to="/register/stage-1" className="hover:text-[#F5F5F5] transition-colors">
                  Stage 1: Identity Verification
                </Link>
              </li>
              <li>
                <Link to="/register/stage-2" className="hover:text-[#F5F5F5] transition-colors">
                  Stage 2: Bank ID & Domain Match
                </Link>
              </li>
              <li>
                <Link to="/register/status" className="hover:text-[#F5F5F5] transition-colors">
                  Registration Status Check
                </Link>
              </li>
              <li>
                <Link to="/forgot-password" className="hover:text-[#F5F5F5] transition-colors">
                  Password Recovery
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h6 className="font-semibold text-[#F5F5F5] uppercase tracking-wider text-[11px] mb-3">
              Governance & Admin
            </h6>
            <ul className="flex flex-col gap-2 text-[11px]">
              <li>
                <Link to="/login" className="hover:text-[#F5F5F5] transition-colors">
                  Administrator Review Gateway
                </Link>
              </li>
              <li>
                <span className="text-[#525252]">Employee Record Audit Log</span>
              </li>
              <li>
                <span className="text-[#525252]">Official Domain Whitelist</span>
              </li>
              <li>
                <span className="text-[#525252]">Three-Attempt Escalation</span>
              </li>
              <li>
                <span className="text-[#525252]">Fair Lending Compliance</span>
              </li>
            </ul>
          </div>

          <div>
            <h6 className="font-semibold text-[#F5F5F5] uppercase tracking-wider text-[11px] mb-3">
              Institutional Standards
            </h6>
            <p className="text-[10px] text-[#A3A3A3] leading-relaxed mb-3">
              Compliant with Digital Personal Data Protection Act. Machine learning inferences
              are decision-support only; final underwriting resides with authorized bank officers.
            </p>
            <div className="text-[10px] text-[#737373] font-mono">
              CREDITIQ Engine v2.4 · IST Standard Time
            </div>
          </div>
        </div>

        {/* Bottom copyright */}
        <div className="mt-8 pt-6 border-t border-[#1f1f1f] flex flex-col sm:flex-row items-center justify-between gap-4 text-[10px] text-[#737373]">
          <div>
            © 2026 CREDITIQ Financial Technologies. All rights reserved.
          </div>
          <div className="flex items-center gap-6">
            <span className="hover:text-[#A3A3A3] cursor-pointer">Security Whitepaper</span>
            <span className="hover:text-[#A3A3A3] cursor-pointer">Data Protection Policy</span>
            <span className="hover:text-[#A3A3A3] cursor-pointer">Terms of Service</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
