import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence, useReducedMotion } from 'framer-motion';
import {
  ArrowRight,
  UserCheck,
  LogIn,
  BarChart3,
  Sliders,
  Scale,
  FileCheck2,
  CheckCircle2,
  Layers,
  Shield,
  Building2,
  Sparkles,
} from 'lucide-react';
import { BankBrandBadge } from '../components/common/BankBrandBadge';
import { BANKS } from '../config/banks';
import { BRAND } from '../config/brand';
import { MOTION_EASE } from '../motion/tokens';

const HERO_IMAGES = [
  { full: '/images/hero-1.jpg', mobile: '/images/hero-1-mobile.jpg', alt: 'Bright modern bank headquarters glass facade' },
  { full: '/images/hero-2.jpg', mobile: '/images/hero-2-mobile.jpg', alt: 'Financial district daylight architectural perspective' },
  { full: '/images/hero-3.jpg', mobile: '/images/hero-3-mobile.jpg', alt: 'Clean commercial banking tower geometry' },
];

export const LandingPage: React.FC = () => {
  const [heroIndex, setHeroIndex] = useState(0);
  const shouldReduceMotion = useReducedMotion();

  // 8-second crossfade interval between light bank hero images
  useEffect(() => {
    const timer = setInterval(() => {
      setHeroIndex((prev) => (prev + 1) % HERO_IMAGES.length);
    }, 8000);
    return () => clearInterval(timer);
  }, []);

  return (
    <div className="min-h-screen bg-white text-[#0F1C2E] flex flex-col">
      {/* Full-viewport Light Hero Section with Ken Burns and Crossfade */}
      <section className="relative min-h-[640px] lg:min-h-[760px] flex items-center justify-center overflow-hidden border-b border-[#E3E8EF] px-4 sm:px-6 lg:px-8 py-20">
        {/* Animated Background Slider with slow Ken Burns */}
        <div className="absolute inset-0 z-0 overflow-hidden pointer-events-none">
          <AnimatePresence initial={false}>
            <motion.div
              key={heroIndex}
              initial={{ opacity: 0, scale: shouldReduceMotion ? 1 : 1 }}
              animate={{ opacity: 1, scale: shouldReduceMotion ? 1 : 1.05 }}
              exit={{ opacity: 0 }}
              transition={{
                opacity: { duration: 1.2, ease: 'easeInOut' },
                scale: { duration: 10, ease: 'linear' },
              }}
              className="absolute inset-0 w-full h-full"
            >
              <picture>
                <source media="(max-width: 640px)" srcSet={HERO_IMAGES[heroIndex].mobile} />
                <img
                  src={HERO_IMAGES[heroIndex].full}
                  alt={HERO_IMAGES[heroIndex].alt}
                  className="w-full h-full object-cover"
                  style={{ filter: 'saturate(0.9) brightness(0.95)' }}
                />
              </picture>
            </motion.div>
          </AnimatePresence>

          {/* White-to-transparent gradient overlay on the left for crisp typography contrast */}
          <div
            className="absolute inset-0 pointer-events-none"
            style={{
              background:
                'linear-gradient(90deg, rgba(255,255,255,0.97) 0%, rgba(255,255,255,0.92) 42%, rgba(255,255,255,0.65) 70%, rgba(255,255,255,0.2) 100%)',
            }}
          />
        </div>

        {/* Main Hero Container */}
        <div className="relative z-10 max-w-7xl mx-auto w-full grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          {/* Left Column: Staggered Hero Value Proposition */}
          <motion.div
            initial={shouldReduceMotion ? false : 'hidden'}
            animate="show"
            variants={{
              hidden: { opacity: 0 },
              show: {
                opacity: 1,
                transition: { staggerChildren: 0.08 },
              },
            }}
            className="lg:col-span-7 space-y-6"
          >
            {/* Platform Tagline Pill */}
            <motion.div
              variants={{
                hidden: { opacity: 0, y: 10 },
                show: { opacity: 1, y: 0 },
              }}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#EBF1FF] border border-[#1F5EFF]/20 text-[#1F5EFF] text-xs font-semibold"
            >
              <Sparkles size={14} className="text-[#1F5EFF]" />
              <span>Explainable AI for Credit Scoring</span>
            </motion.div>

            {/* Main Headline (Manrope 800, 56-72px responsive) */}
            <motion.h1
              variants={{
                hidden: { opacity: 0, y: 12 },
                show: { opacity: 1, y: 0 },
              }}
              className="text-4xl sm:text-5xl lg:text-6xl font-extrabold font-['Manrope'] text-[#0F1C2E] tracking-tight leading-[1.08]"
            >
              Transparent credit risk,{' '}
              <span className="text-[#1F5EFF]">grounded in explanations.</span>
            </motion.h1>

            {/* Sub-headline */}
            <motion.p
              variants={{
                hidden: { opacity: 0, y: 12 },
                show: { opacity: 1, y: 0 },
              }}
              className="text-base sm:text-lg text-[#5B6B7F] max-w-xl leading-relaxed"
            >
              {BRAND.description} Supporting authorized loan officers with interpretable machine
              learning, counterfactual simulations, and demographic fairness analysis.
            </motion.p>

            {/* Primary Action Buttons */}
            <motion.div
              variants={{
                hidden: { opacity: 0, y: 12 },
                show: { opacity: 1, y: 0 },
              }}
              className="pt-2 flex flex-wrap items-center gap-3.5"
            >
              <Link
                to="/register"
                className="inline-flex items-center gap-2 px-6 py-3 rounded-lg text-sm font-bold text-white bg-[#1F5EFF] hover:bg-[#1749CC] shadow-md shadow-[#1F5EFF]/25 transition-all duration-200 active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-[#1F5EFF]"
              >
                <UserCheck size={16} />
                <span>Employee Registration</span>
                <ArrowRight size={14} />
              </Link>

              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold text-[#0F1C2E] bg-white border border-[#E3E8EF] hover:border-[#CBD5E1] hover:bg-[#F6F8FB] shadow-xs transition-all duration-200 focus:outline-none focus:ring-2 focus:ring-[#1F5EFF]"
              >
                <LogIn size={15} className="text-[#1F5EFF]" />
                <span>Sign In to Bank Workspace</span>
              </Link>
            </motion.div>

            {/* Institutional Notice */}
            <motion.div
              variants={{
                hidden: { opacity: 0 },
                show: { opacity: 1 },
              }}
              className="pt-3 text-xs text-[#8896A6]"
            >
              <span>Decision-support tool. Final lending decisions rest with authorised bank staff.</span>
            </motion.div>
          </motion.div>

          {/* Right Column: Interactive Card Preview of Explainable AI Score */}
          <div className="lg:col-span-5 hidden lg:block">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: MOTION_EASE }}
              className="rounded-xl border border-[#E3E8EF] bg-white p-6 shadow-card space-y-5"
            >
              <div className="flex items-center justify-between pb-3 border-b border-[#E3E8EF]">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#EBF1FF] flex items-center justify-center text-[#1F5EFF]">
                    <BarChart3 size={16} />
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[#8896A6] block">
                      Underwriting Preview
                    </span>
                    <h3 className="text-sm font-bold text-[#0F1C2E]">Explainable Risk Assessment</h3>
                  </div>
                </div>
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-[#E6F6F2] text-[#13806B]">
                  Low Risk · 842 EBM
                </span>
              </div>

              {/* Feature Attribution Contributors */}
              <div className="space-y-2.5">
                <span className="text-[10px] uppercase font-bold text-[#8896A6] block">
                  Top Deterministic Score Drivers
                </span>

                <div className="space-y-2 text-xs">
                  <div className="p-2.5 rounded-lg bg-[#F6F8FB] border border-[#E3E8EF] flex items-center justify-between">
                    <div>
                      <strong className="text-[#0F1C2E] block font-semibold">Debt Service Ratio (18.4%)</strong>
                      <span className="text-[10px] text-[#5B6B7F]">Healthy cashflow buffer</span>
                    </div>
                    <span className="font-mono font-bold text-[#13806B]">+48 pts</span>
                  </div>

                  <div className="p-2.5 rounded-lg bg-[#F6F8FB] border border-[#E3E8EF] flex items-center justify-between">
                    <div>
                      <strong className="text-[#0F1C2E] block font-semibold">Bureau Track Record (8 yrs)</strong>
                      <span className="text-[10px] text-[#5B6B7F]">Zero past delinquency events</span>
                    </div>
                    <span className="font-mono font-bold text-[#13806B]">+32 pts</span>
                  </div>

                  <div className="p-2.5 rounded-lg bg-[#F6F8FB] border border-[#E3E8EF] flex items-center justify-between">
                    <div>
                      <strong className="text-[#0F1C2E] block font-semibold">Working Capital Ratio</strong>
                      <span className="text-[10px] text-[#5B6B7F]">Moderate seasonal fluctuation</span>
                    </div>
                    <span className="font-mono font-bold text-[#B45F06]">-12 pts</span>
                  </div>
                </div>
              </div>

              <div className="pt-2 border-t border-[#E3E8EF] flex items-center justify-between text-xs text-[#5B6B7F]">
                <span>Interpretable Boosting Machine (EBM)</span>
                <span className="font-semibold text-[#1F5EFF]">Auditable Scorecard</span>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Federated Partner Banks Horizontal Row */}
      <section className="w-full border-b border-[#E3E8EF] bg-[#F6F8FB] py-6 px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="shrink-0">
            <span className="text-[11px] uppercase font-bold tracking-wider text-[#8896A6] block">
              Federated Partner Institutions
            </span>
            <span className="text-xs text-[#5B6B7F]">Fictional accredited banking network</span>
          </div>

          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            {BANKS.slice(0, 5).map((bank) => (
              <div
                key={bank.id}
                className="flex items-center gap-2 p-2 rounded-lg bg-white border border-[#E3E8EF] shadow-xs"
              >
                <BankBrandBadge bank={bank} size="sm" showDomain={true} />
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 3-Step Core Workflow: Assess -> Explain -> Review */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-white border-b border-[#E3E8EF]">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#1F5EFF]">
              Workflow Architecture
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold font-['Manrope'] text-[#0F1C2E] tracking-tight">
              Three steps to transparent commercial lending.
            </h2>
            <p className="text-sm text-[#5B6B7F]">
              Designed around institutional banking workflows to deliver full auditability at every stage.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
            {/* Step 1 */}
            <div className="p-6 rounded-xl border border-[#E3E8EF] bg-white shadow-card space-y-4 hover:-translate-y-1 transition-all duration-200">
              <div className="w-10 h-10 rounded-lg bg-[#EBF1FF] flex items-center justify-center text-[#1F5EFF] font-bold text-sm">
                01
              </div>
              <h3 className="text-lg font-bold text-[#0F1C2E]">Assess Applicant</h3>
              <p className="text-xs text-[#5B6B7F] leading-relaxed">
                Ingest corporate financials, tax records, and bureau histories with automatic schema
                validation and data integrity audits.
              </p>
            </div>

            {/* Step 2 */}
            <div className="p-6 rounded-xl border border-[#E3E8EF] bg-white shadow-card space-y-4 hover:-translate-y-1 transition-all duration-200">
              <div className="w-10 h-10 rounded-lg bg-[#E6F6F2] flex items-center justify-center text-[#13806B] font-bold text-sm">
                02
              </div>
              <h3 className="text-lg font-bold text-[#0F1C2E]">Explain Scoring Decisions</h3>
              <p className="text-xs text-[#5B6B7F] leading-relaxed">
                Generate exact feature contributions using Generalized Additive Models (GAM / EBM). Every
                score point is attributed directly to verified input features.
              </p>
            </div>

            {/* Step 3 */}
            <div className="p-6 rounded-xl border border-[#E3E8EF] bg-white shadow-card space-y-4 hover:-translate-y-1 transition-all duration-200">
              <div className="w-10 h-10 rounded-lg bg-[#FDF7E9] flex items-center justify-center text-[#B8892D] font-bold text-sm">
                03
              </div>
              <h3 className="text-lg font-bold text-[#0F1C2E]">Review & Counterfactual Recourse</h3>
              <p className="text-xs text-[#5B6B7F] leading-relaxed">
                Empower credit underwriters with counterfactual "what-if" simulations and demographic
                parity surveillance before rendering lending approvals.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Matrix with Honest Status Tags */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 bg-[#F6F8FB]">
        <div className="max-w-7xl mx-auto space-y-12">
          <div className="max-w-2xl space-y-2">
            <span className="text-xs font-bold uppercase tracking-wider text-[#1F5EFF]">
              Intelligence Modules
            </span>
            <h2 className="text-3xl sm:text-4xl font-extrabold font-['Manrope'] text-[#0F1C2E] tracking-tight">
              Platform Capabilities & Governance
            </h2>
            <p className="text-sm text-[#5B6B7F]">
              Accredited feature attributions and counterfactual models built for enterprise credit risk.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="p-6 rounded-xl border border-[#E3E8EF] bg-white shadow-card space-y-3">
              <div className="flex items-center justify-between">
                <BarChart3 size={20} className="text-[#1F5EFF]" />
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#E6F6F2] text-[#13806B]">
                  ACTIVE
                </span>
              </div>
              <h4 className="text-sm font-bold text-[#0F1C2E]">Explainable Boosting (EBM)</h4>
              <p className="text-xs text-[#5B6B7F] leading-relaxed">
                Deterministic mathematical scorecards showing exact marginal impacts for each underwriting parameter.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-[#E3E8EF] bg-white shadow-card space-y-3">
              <div className="flex items-center justify-between">
                <Sliders size={20} className="text-[#13806B]" />
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#E6F6F2] text-[#13806B]">
                  ACTIVE
                </span>
              </div>
              <h4 className="text-sm font-bold text-[#0F1C2E]">What-If Counterfactuals</h4>
              <p className="text-xs text-[#5B6B7F] leading-relaxed">
                Actionable applicant recourse pathways indicating exact minimum changes required for approval.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-[#E3E8EF] bg-white shadow-card space-y-3">
              <div className="flex items-center justify-between">
                <Scale size={20} className="text-[#B8892D]" />
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#E6F6F2] text-[#13806B]">
                  ACTIVE
                </span>
              </div>
              <h4 className="text-sm font-bold text-[#0F1C2E]">Demographic Fairness</h4>
              <p className="text-xs text-[#5B6B7F] leading-relaxed">
                Continuous surveillance for disparate impact and demographic parity across geographic sectors.
              </p>
            </div>

            <div className="p-6 rounded-xl border border-[#E3E8EF] bg-white shadow-card space-y-3">
              <div className="flex items-center justify-between">
                <Building2 size={20} className="text-[#0B2A5B]" />
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#EBF1FF] text-[#1F5EFF]">
                  ISOLATED
                </span>
              </div>
              <h4 className="text-sm font-bold text-[#0F1C2E]">Bank-Level Isolation</h4>
              <p className="text-xs text-[#5B6B7F] leading-relaxed">
                Strict partition guarantees ensuring applicant portfolios and risk policies never cross institutional boundaries.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
};
