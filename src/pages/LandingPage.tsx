import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ShieldCheck,
  ArrowRight,
  UserCheck,
  LogIn,
  CheckCircle2,
  Lock,
  Cpu,
  Landmark,
  Search,
  ChevronRight,
  BarChart3,
  Scale,
  Sparkles,
  Layers,
  Activity,
  Sliders,
  TrendingUp,
  FileCheck2,
} from 'lucide-react';
import { BrandLogo } from '../components/common/BrandLogo';
import { BankBrandBadge } from '../components/common/BankBrandBadge';
import { REGISTERED_BANKS } from '../data/mockData';

export const LandingPage: React.FC = () => {
  const [activeModelTab, setActiveModelTab] = useState<'ebm' | 'shap' | 'whatif'>('ebm');

  return (
    <div className="min-h-screen bg-[#101010] text-[#F5F5F5] flex flex-col selection:bg-[#D62839]/30 selection:text-white">
      {/* Cinematic Hero Section */}
      <section className="relative min-h-[660px] lg:min-h-[720px] flex items-center justify-center overflow-hidden border-b border-[#262626] px-4 sm:px-6 lg:px-8 py-20">
        {/* Cinematic Backdrop with dramatic architectural perspective */}
        <div
          className="absolute inset-0 z-0 bg-cover bg-center pointer-events-none opacity-20 filter contrast-125 brightness-50"
          style={{
            backgroundImage:
              "url('https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=2400&q=85')",
          }}
        />

        {/* Cinematic dark vignettes and gradient scrims - Netflix style edge falls */}
        <div className="absolute inset-0 z-0 bg-gradient-to-r from-[#101010] via-[#101010]/95 to-[#101010]/70 pointer-events-none" />
        <div className="absolute inset-0 z-0 bg-gradient-to-t from-[#101010] via-transparent to-[#101010]/80 pointer-events-none" />
        <div className="absolute inset-0 z-0 bg-[radial-gradient(ellipse_at_center,_transparent_40%,_#101010_100%)] pointer-events-none" />

        {/* Subtle engineering grid */}
        <div
          className="absolute inset-0 z-0 pointer-events-none opacity-[0.03]"
          style={{
            backgroundImage:
              'linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)',
            backgroundSize: '40px 40px',
          }}
        />

        {/* Main Hero Container */}
        <div className="relative z-10 max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left Column: Core Value Proposition */}
          <div className="lg:col-span-7 flex flex-col items-start text-left">
            {/* Live Telemetry Pill */}
            <div className="inline-flex items-center gap-2.5 px-3 py-1.5 rounded-full border border-[#2e2e2e] bg-[#181818]/90 text-[#A3A3A3] text-[11px] font-medium tracking-wide mb-6 shadow-sm">
              <span className="w-2 h-2 rounded-full bg-[#D62839] animate-pulse" />
              <span className="text-[#F5F5F5] font-semibold">CREDITIQ INTELLIGENCE</span>
              <span className="text-[#404040]">|</span>
              <span>Explainable AI for Credit Scoring</span>
              <span className="text-[#404040]">|</span>
              <span className="text-[#648CFF]">v2.4 Enterprise</span>
            </div>

            {/* Exact Required Headline */}
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black font-['Manrope'] tracking-tight text-[#F5F5F5] leading-[1.08] mb-6">
              Smarter Credit Decisions.{' '}
              <span className="text-[#D62839]">Greater Transparency.</span>
            </h1>

            {/* Exact Required Supporting Text */}
            <p className="text-base sm:text-lg text-[#A3A3A3] max-w-xl font-normal leading-relaxed mb-8">
              CREDITIQ helps banking professionals understand credit-risk assessments through
              interpretable machine learning architectures, deterministic employee federation, and
              auditable regulatory risk scores.
            </p>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-4 w-full sm:w-auto">
              <Link
                to="/login"
                className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-md text-sm font-bold text-white bg-[#D62839] hover:bg-[#E5394B] shadow-xl shadow-[#D62839]/30 transition-all duration-200 group active:scale-[0.98]"
              >
                <LogIn size={16} />
                <span>Sign In to Platform</span>
                <ArrowRight
                  size={15}
                  className="transition-transform group-hover:translate-x-1"
                />
              </Link>

              <Link
                to="/register/stage-1"
                className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-md text-sm font-medium text-[#F5F5F5] border border-[#333333] bg-[#181818] hover:bg-[#202020] hover:border-[#444444] transition-all shadow-sm active:scale-[0.98]"
              >
                <UserCheck size={16} className="text-[#648CFF]" />
                <span>Employee Registration</span>
              </Link>

              <Link
                to="/register/status"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-3.5 text-xs font-medium text-[#A3A3A3] hover:text-[#F5F5F5] transition-colors"
              >
                <Search size={14} />
                <span>Track Application</span>
              </Link>
            </div>

            {/* Trust highlights */}
            <div className="mt-10 pt-6 border-t border-[#262626] flex flex-wrap items-center gap-6 text-[11px] text-[#A3A3A3]">
              <div className="flex items-center gap-2">
                <ShieldCheck size={15} className="text-emerald-400" />
                <span>Two-Stage KYC Verification</span>
              </div>
              <div className="flex items-center gap-2">
                <Landmark size={15} className="text-[#648CFF]" />
                <span>6 Certified Partner Banks</span>
              </div>
              <div className="flex items-center gap-2">
                <Scale size={15} className="text-[#D62839]" />
                <span>Equal Credit Opportunity Audited</span>
              </div>
            </div>
          </div>

          {/* Right Column: Live Cinematic Intelligence Panel */}
          <div className="lg:col-span-5 w-full">
            <div className="relative rounded-lg border border-[#2a2a2a] bg-[#181818] shadow-2xl p-6 transition-all hover:border-[#383838]">
              {/* Card Header */}
              <div className="flex items-center justify-between pb-4 border-b border-[#262626]">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded bg-[#202020] border border-[#333333] flex items-center justify-center text-[#D62839]">
                    <Activity size={16} />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-[#F5F5F5] tracking-wide">
                      INTELLIGENT RISK TELEMETRY
                    </h4>
                    <span className="text-[10px] text-[#737373] font-mono">
                      STREAM · CLUSTER-MUMBAI-01
                    </span>
                  </div>
                </div>
                <span className="text-[10px] font-bold text-emerald-400 bg-emerald-950/40 border border-emerald-500/30 px-2 py-0.5 rounded">
                  FEDERATED
                </span>
              </div>

              {/* Sample Live Credit Risk Assessment Stream */}
              <div className="py-4 space-y-3">
                <div className="p-3 rounded bg-[#101010] border border-[#262626] flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-2 h-2 rounded-full bg-emerald-400" />
                    <div>
                      <div className="text-xs font-semibold text-[#F5F5F5]">AP-7F31A · Home Loan</div>
                      <div className="text-[10px] text-[#737373]">EBM Score: 842 · DTI Ratio 24%</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-bold text-emerald-400">LOW RISK (8.4%)</span>
                    <div className="text-[9.5px] text-[#737373]">Approved by Policy</div>
                  </div>
                </div>

                <div className="p-3 rounded bg-[#101010] border border-[#262626] flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-2 h-2 rounded-full bg-amber-400" />
                    <div>
                      <div className="text-xs font-semibold text-[#F5F5F5]">AP-9C24D · Personal Loan</div>
                      <div className="text-[10px] text-[#737373]">EBM Score: 688 · Bureau 712</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-bold text-amber-400">MODERATE (31.7%)</span>
                    <div className="text-[9.5px] text-[#737373]">Underwriter Review</div>
                  </div>
                </div>

                <div className="p-3 rounded bg-[#101010] border border-[#262626] flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-2 h-2 rounded-full bg-[#D62839]" />
                    <div>
                      <div className="text-xs font-semibold text-[#F5F5F5]">AP-3B88E · Auto Loan</div>
                      <div className="text-[10px] text-[#737373]">EBM Score: 541 · Delinquency 2x</div>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-[11px] font-bold text-[#D62839]">HIGH RISK (76.2%)</span>
                    <div className="text-[9.5px] text-[#737373]">Counterfactual Generated</div>
                  </div>
                </div>
              </div>

              {/* Sample Bank Badge in Hero preview */}
              <div className="pt-4 border-t border-[#262626] flex items-center justify-between">
                <span className="text-[10px] text-[#737373] uppercase tracking-wider font-semibold">
                  Accredited Partner:
                </span>
                <BankBrandBadge bank={REGISTERED_BANKS[0]} size="sm" showCategory={false} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Netflix-Inspired Horizontal Content Rail: Explainable AI Engine Capabilities */}
      <section id="governance" className="py-16 px-4 sm:px-6 lg:px-8 border-b border-[#262626] bg-[#101010]">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-end justify-between mb-8">
            <div>
              <div className="flex items-center gap-2 text-[#D62839] text-[10px] font-bold tracking-widest uppercase mb-1">
                <span className="w-2 h-2 rounded-full bg-[#D62839]" />
                EXPLAINABILITY ARCHITECTURE
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold font-['Manrope'] text-[#F5F5F5]">
                Interpretable Intelligence for Regulated Banking
              </h2>
            </div>
            <p className="text-xs text-[#A3A3A3] max-w-sm hidden md:block leading-relaxed">
              Black-box predictions are unacceptable in commercial banking. CREDITIQ provides exact
              feature contributions and actionable counterfactual recourse.
            </p>
          </div>

          {/* Horizontal Feature Cards Rail */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-6 rounded-lg border border-[#262626] bg-[#181818] hover:border-[#D62839]/60 hover:bg-[#202020] transition-all duration-200 group">
              <div className="w-10 h-10 rounded bg-[#202020] border border-[#333333] flex items-center justify-center text-[#D62839] mb-5 group-hover:bg-[#D62839] group-hover:text-white transition-colors">
                <Cpu size={20} />
              </div>
              <h3 className="text-base font-bold text-[#F5F5F5] mb-2 font-['Manrope']">
                Explainable Boosting Machines (EBM)
              </h3>
              <p className="text-xs text-[#A3A3A3] leading-relaxed mb-4">
                Generalized additive models with pairwise interaction terms that produce exact,
                mathematical feature weights for every individual applicant score.
              </p>
              <div className="text-[11px] font-semibold text-[#D62839] flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                <span>Deterministic Interpretability</span>
                <ChevronRight size={14} />
              </div>
            </div>

            <div className="p-6 rounded-lg border border-[#262626] bg-[#181818] hover:border-[#648CFF]/60 hover:bg-[#202020] transition-all duration-200 group">
              <div className="w-10 h-10 rounded bg-[#202020] border border-[#333333] flex items-center justify-center text-[#648CFF] mb-5 group-hover:bg-[#648CFF] group-hover:text-white transition-colors">
                <Sliders size={20} />
              </div>
              <h3 className="text-base font-bold text-[#F5F5F5] mb-2 font-['Manrope']">
                Counterfactual What-If Simulator
              </h3>
              <p className="text-xs text-[#A3A3A3] leading-relaxed mb-4">
                Empowers credit underwriters to surface minimal actionable adjustments an applicant can
                make to transition from high-risk rejection to approved underwriting status.
              </p>
              <div className="text-[11px] font-semibold text-[#648CFF] flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                <span>Actionable Recourse</span>
                <ChevronRight size={14} />
              </div>
            </div>

            <div className="p-6 rounded-lg border border-[#262626] bg-[#181818] hover:border-emerald-500/60 hover:bg-[#202020] transition-all duration-200 group">
              <div className="w-10 h-10 rounded bg-[#202020] border border-[#333333] flex items-center justify-center text-emerald-400 mb-5 group-hover:bg-emerald-600 group-hover:text-white transition-colors">
                <Scale size={20} />
              </div>
              <h3 className="text-base font-bold text-[#F5F5F5] mb-2 font-['Manrope']">
                Fairness & Demographic Parity Auditing
              </h3>
              <p className="text-xs text-[#A3A3A3] leading-relaxed mb-4">
                Continuous disparity monitoring across demographic subgroups to ensure full compliance
                with Equal Credit Opportunity and fair-lending mandates.
              </p>
              <div className="text-[11px] font-semibold text-emerald-400 flex items-center gap-1 group-hover:translate-x-1 transition-transform">
                <span>Algorithmic Fairness</span>
                <ChevronRight size={14} />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Netflix-Inspired Horizontal Content Rail: Partner Banks */}
      <section id="registered-banks" className="py-16 px-4 sm:px-6 lg:px-8 border-b border-[#262626] bg-[#181818]">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col md:flex-row md:items-end justify-between mb-8">
            <div>
              <div className="flex items-center gap-2 text-[#648CFF] text-[10px] font-bold tracking-widest uppercase mb-1">
                <span className="w-2 h-2 rounded-full bg-[#648CFF]" />
                INSTITUTIONAL ECOSYSTEM
              </div>
              <h2 className="text-2xl sm:text-3xl font-extrabold font-['Manrope'] text-[#F5F5F5]">
                Federated Across India's Premier Banking Institutions
              </h2>
            </div>
            <p className="text-xs text-[#A3A3A3] max-w-sm mt-2 md:mt-0 leading-relaxed">
              CREDITIQ verifies employee credentials strictly against official banking domains and
              institutional HRMS records.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {REGISTERED_BANKS.map((bank) => (
              <div
                key={bank.id}
                className="p-4 rounded-lg border border-[#2a2a2a] bg-[#202020] hover:bg-[#262626] hover:border-[#383838] transition-all duration-200 group"
              >
                <div className="flex items-center justify-between mb-3">
                  <BankBrandBadge bank={bank} size="md" showDomain={false} />
                  <span className="text-[10px] font-mono text-[#A3A3A3] bg-[#181818] px-2 py-0.5 rounded border border-[#2e2e2e]">
                    {bank.category}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] pt-3 border-t border-[#2a2a2a] text-[#A3A3A3]">
                  <span className="font-mono text-[#648CFF]">@{bank.domain}</span>
                  <span className="text-[10px] text-[#737373]">{bank.headquarters}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Two-Stage Banking Employee Verification Showcase */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 border-b border-[#262626] bg-[#101010]">
        <div className="max-w-5xl mx-auto">
          <div className="text-center max-w-xl mx-auto mb-14">
            <span className="text-[#D62839] text-[10px] font-bold tracking-widest uppercase">
              ZERO-TRUST ONBOARDING
            </span>
            <h2 className="text-2xl sm:text-3xl font-extrabold font-['Manrope'] text-[#F5F5F5] mt-1">
              Two-Stage Banking Employee Verification
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
            {/* Stage 1 Box */}
            <div className="p-7 rounded-lg border border-[#262626] bg-[#181818] relative">
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-bold text-[#D62839] tracking-wider uppercase">
                  STAGE 01
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#202020] border border-[#333333] text-[#A3A3A3]">
                  Citizen Identity
                </span>
              </div>
              <h4 className="text-lg font-bold text-[#F5F5F5] mb-2 font-['Manrope']">
                Aadhaar e-KYC Verification
              </h4>
              <p className="text-xs text-[#A3A3A3] leading-relaxed mb-5">
                Validates the employee's legal identity via masked Aadhaar number and time-limited
                one-time password (OTP) sent to the UIDAI-linked mobile phone.
              </p>
              <ul className="space-y-2.5 text-xs text-[#A3A3A3]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={15} className="text-emerald-400" />
                  <span>Masked 12-digit format with client-side zero-storage</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={15} className="text-emerald-400" />
                  <span>Interactive OTP countdown & resend throttle</span>
                </li>
              </ul>
              <div className="mt-6 pt-4 border-t border-[#262626]">
                <Link
                  to="/register/stage-1"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#D62839] hover:text-[#E5394B] transition-colors"
                >
                  <span>Launch Stage 1 Verification</span>
                  <ChevronRight size={14} />
                </Link>
              </div>
            </div>

            {/* Stage 2 Box */}
            <div className="p-7 rounded-lg border border-[#262626] bg-[#181818] relative">
              <div className="flex items-center justify-between mb-4">
                <span className="text-xs font-bold text-[#648CFF] tracking-wider uppercase">
                  STAGE 02
                </span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#202020] border border-[#333333] text-[#A3A3A3]">
                  Institutional Affiliation
                </span>
              </div>
              <h4 className="text-lg font-bold text-[#F5F5F5] mb-2 font-['Manrope']">
                Bank Affiliation & ID OCR
              </h4>
              <p className="text-xs text-[#A3A3A3] leading-relaxed mb-5">
                Enforces official bank domain matching (@hdfcbank.com, @sbi.co.in), work email OTP,
                and simulated OCR validation on the uploaded physical employee ID badge.
              </p>
              <ul className="space-y-2.5 text-xs text-[#A3A3A3]">
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={15} className="text-[#648CFF]" />
                  <span>Dynamic bank logo & registered domain matching</span>
                </li>
                <li className="flex items-center gap-2">
                  <CheckCircle2 size={15} className="text-[#648CFF]" />
                  <span>Automated 3-attempt escalation to Compliance Officer</span>
                </li>
              </ul>
              <div className="mt-6 pt-4 border-t border-[#262626]">
                <Link
                  to="/register/status"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#648CFF] hover:text-[#7B9EFF] transition-colors"
                >
                  <span>Check Current Request Status</span>
                  <ChevronRight size={14} />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Netflix-Style Cinematic Call to Action Banner */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-[#101010]">
        <div className="max-w-4xl mx-auto rounded-lg border border-[#2a2a2a] bg-[#181818] p-8 sm:p-12 text-center shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 left-0 right-0 h-1 bg-[#D62839]" />
          <h2 className="text-2xl sm:text-3xl font-extrabold font-['Manrope'] text-[#F5F5F5] mb-3">
            Ready to Experience Transparent Credit Risk Underwriting?
          </h2>
          <p className="text-xs sm:text-sm text-[#A3A3A3] max-w-xl mx-auto mb-8 leading-relaxed">
            Connect with your designated bank credentials or register your verified banking employee
            identity through our secure, multi-tier onboarding gateway.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link
              to="/login"
              className="px-7 py-3 rounded-md text-xs font-bold text-white bg-[#D62839] hover:bg-[#E5394B] shadow-xl shadow-[#D62839]/30 transition-all duration-200"
            >
              Sign In with Corporate Account
            </Link>
            <Link
              to="/register/stage-1"
              className="px-6 py-3 rounded-md text-xs font-semibold text-[#F5F5F5] border border-[#333333] bg-[#202020] hover:bg-[#282828] transition-all"
            >
              Initiate Employee Registration
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
};
