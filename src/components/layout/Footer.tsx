import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldCheck, Lock, Landmark, Sparkles } from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { BRAND } from '../../config/brand';

export const Footer: React.FC = () => {
  return (
    <footer className="w-full border-t border-[#E3E8EF] bg-[#F6F8FB] text-[#5B6B7F] text-xs">
      {/* 4 Feature Highlights */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 border-b border-[#E3E8EF]">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-white border border-[#E3E8EF] flex items-center justify-center text-[#1F5EFF] shadow-xs shrink-0">
              <ShieldCheck size={18} />
            </div>
            <div>
              <h5 className="font-bold text-[#0F1C2E] text-xs">Two-Step Verification</h5>
              <p className="text-[11px] text-[#5B6B7F] mt-1 leading-relaxed">
                Aadhaar e-KYC attestation followed by bank badge extraction and domain validation.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-white border border-[#E3E8EF] flex items-center justify-center text-[#13806B] shadow-xs shrink-0">
              <Lock size={18} />
            </div>
            <div>
              <h5 className="font-bold text-[#0F1C2E] text-xs">Zero-Exposure Security</h5>
              <p className="text-[11px] text-[#5B6B7F] mt-1 leading-relaxed">
                Aadhaar numbers are verified via one-time tokens and never stored in application state.
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-white border border-[#E3E8EF] flex items-center justify-center text-[#B8892D] shadow-xs shrink-0">
              <Sparkles size={18} />
            </div>
            <div>
              <h5 className="font-bold text-[#0F1C2E] text-xs">Explainable AI Core</h5>
              <p className="text-[11px] text-[#5B6B7F] mt-1 leading-relaxed">
                Interpretable credit scoring powered by Generalized Additive Models (EBM).
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-white border border-[#E3E8EF] flex items-center justify-center text-[#0B2A5B] shadow-xs shrink-0">
              <Landmark size={18} />
            </div>
            <div>
              <h5 className="font-bold text-[#0F1C2E] text-xs">Federated Bank Workspaces</h5>
              <p className="text-[11px] text-[#5B6B7F] mt-1 leading-relaxed">
                Bank-branded interface with strict data isolation for each partner institution.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Main Footer Body */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
          <div className="md:col-span-2 flex flex-col gap-3">
            <BrandLogo size="md" />
            <p className="text-[#5B6B7F] text-xs max-w-sm leading-relaxed mt-1">
              {BRAND.description}
            </p>
            <div className="flex items-center gap-2 mt-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium bg-white border border-[#E3E8EF] text-[#5B6B7F]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#13806B]" />
                Institutional Decision-Support Platform
              </span>
            </div>
          </div>

          <div>
            <h6 className="font-bold text-[#0F1C2E] uppercase tracking-wider text-[11px] mb-3">
              Employee Portal
            </h6>
            <ul className="flex flex-col gap-2 text-xs">
              <li>
                <Link to="/login" className="hover:text-[#1F5EFF] transition-colors">
                  Employee Sign-In
                </Link>
              </li>
              <li>
                <Link to="/register" className="hover:text-[#1F5EFF] transition-colors">
                  Two-Step Registration
                </Link>
              </li>
              <li>
                <Link to="/forgot-password" className="hover:text-[#1F5EFF] transition-colors">
                  Credential Passphrase Reset
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h6 className="font-bold text-[#0F1C2E] uppercase tracking-wider text-[11px] mb-3">
              Institutional Notice
            </h6>
            <p className="text-[11px] text-[#5B6B7F] leading-relaxed mb-3">
              Decision-support tool. Final lending decisions rest with authorised bank staff. Model explanations and attribution scores are advisory.
            </p>
            <div className="text-[10px] text-[#8896A6] font-mono">
              {BRAND.name} Platform · Release 2.0 (Light Premium)
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="mt-8 pt-6 border-t border-[#E3E8EF] flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#8896A6]">
          <div>
            {BRAND.copyright} All rights reserved. Decision-support tool. Final lending decisions rest with authorised bank staff.
          </div>
          <div className="flex items-center gap-6">
            <span className="hover:text-[#0F1C2E] cursor-pointer">Security Overview</span>
            <span className="hover:text-[#0F1C2E] cursor-pointer">Privacy Policy</span>
            <span className="hover:text-[#0F1C2E] cursor-pointer">Terms of Service</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
