import React from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Brain,
  Check,
  FileCheck2,
  History,
  Lock,
  Scale,
  ShieldCheck,
  Sliders,
} from 'lucide-react';
import { Badge, Button, Card, SectionHeader } from '../components/ui';
import { HeroExplainabilityPreview } from '../components/landing/HeroExplainabilityPreview';
import { LANDING_FEATURES, UNDERWRITING_WORKFLOW } from '../data/landingData';
import { FeaturePillar } from '../types/common';

const FEATURE_ICON_MAP: Record<FeaturePillar['iconName'], React.ReactNode> = {
  brain: <Brain className="h-5 w-5 text-[#14452F]" />,
  history: <History className="h-5 w-5 text-[#14452F]" />,
  fileCheck: <FileCheck2 className="h-5 w-5 text-[#14452F]" />,
  scale: <Scale className="h-5 w-5 text-[#14452F]" />,
  sliders: <Sliders className="h-5 w-5 text-[#14452F]" />,
  shield: <ShieldCheck className="h-5 w-5 text-[#14452F]" />,
};

export const LandingPage: React.FC = () => {
  return (
    <main className="bg-canvas">
      {/* 1. Hero Section */}
      <section className="relative overflow-hidden border-b border-border-default bg-[radial-gradient(ellipse_at_82%_36%,rgba(28,92,63,0.08),transparent_38%)]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 lg:py-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-center">
            <div className="lg:col-span-6 space-y-7">
              <div className="flex flex-wrap items-center gap-3">
                <Badge tone="forest" dot>INSTITUTIONAL CREDIT INTELLIGENCE</Badge>
                <span className="text-xs font-medium text-ink-500">For verified bank teams</span>
              </div>

              <div className="space-y-4">
                <h1 className="font-serif text-4xl sm:text-5xl lg:text-[60px] font-medium tracking-tight text-ink-950 leading-[1.04]">
                  Credit decisions with clarity at every step.
                </h1>
                <p className="text-base sm:text-lg text-ink-500 leading-relaxed max-w-xl">
                  AVENOR equips authorized bank employees with explainable risk scoring,
                  SHAP feature attributions, policy eligibility checks, and structured
                  customer document reviews in one controlled workspace.
                </p>
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3.5">
                <Link to="/register">
                  <Button
                    variant="primary"
                    size="lg"
                    fullWidth
                    rightIcon={<ArrowRight className="h-4 w-4" />}
                  >
                    Employee Sign Up
                  </Button>
                </Link>
                <Link to="/login">
                  <Button variant="outline" size="lg" fullWidth>
                    Employee Sign In
                  </Button>
                </Link>
              </div>

              {/* Institutional Trust Strip */}
              <div className="pt-4 border-t border-[#E2DFD5] grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-forest-800">
                    Employee-Exclusive
                  </p>
                  <p className="mt-1 text-xs text-ink-500 leading-relaxed">
                    No customer accounts or external self-service logins.
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-forest-800">
                    Auditable Explainability
                  </p>
                  <p className="mt-1 text-xs text-ink-500 leading-relaxed">
                    SHAP attributions, policy rules, and what-if testing.
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-[0.08em] text-forest-800">
                    Separated KYC
                  </p>
                  <p className="mt-1 text-xs text-ink-500 leading-relaxed">
                    Staff verification isolated from borrower document checks.
                  </p>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <HeroExplainabilityPreview />
            </div>
          </div>
        </div>
      </section>

      {/* 2. Features Section */}
      <section id="features" className="py-16 sm:py-24 border-b border-[#E2DFD5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <SectionHeader
            eyebrow="Platform Capabilities"
            title="Every stage of credit evaluation, grounded in evidence."
            description="Designed around the daily workflow of relationship managers, credit analysts, and sanctioning officers — without black-box shortcuts."
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {LANDING_FEATURES.map((feature) => (
              <Card
                key={feature.id}
                variant="default"
                padding="md"
                className="flex flex-col justify-between transition-colors hover:border-[#CCC8BB]"
              >
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="h-10 w-10 rounded-xl bg-[#E7F0EB] border border-[#CFE0D7] flex items-center justify-center">
                      {FEATURE_ICON_MAP[feature.iconName]}
                    </div>
                    <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#5A6962]">
                      {feature.eyebrow}
                    </span>
                  </div>

                  <div className="space-y-2">
                    <h3 className="text-lg font-semibold text-[#111C17] tracking-tight">
                      {feature.title}
                    </h3>
                    <p className="text-sm text-[#5A6962] leading-relaxed">
                      {feature.description}
                    </p>
                  </div>
                </div>

                <ul className="mt-6 pt-4 border-t border-[#ECEAE2] space-y-2">
                  {feature.highlights.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2 text-xs font-medium text-[#36453E]"
                    >
                      <Check className="h-3.5 w-3.5 text-[#14452F] mt-0.5 shrink-0" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Underwriting Workflow Section */}
      <section id="workflow" className="py-16 sm:py-24 bg-[#F4F2EB] border-b border-[#E2DFD5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12">
          <SectionHeader
            eyebrow="Operational Architecture"
            title="Clear accountability from officer onboarding to final sanction."
            description="Every customer profile, document review, and credit evaluation is executed internally by verified bank personnel."
          />

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
            {UNDERWRITING_WORKFLOW.map((stage) => (
              <Card key={stage.step} variant="default" padding="md" className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="font-['JetBrains_Mono',monospace] text-xs font-semibold px-2.5 py-1 rounded-md bg-[#E7F0EB] text-[#14452F]">
                    STEP {stage.step}
                  </span>
                  <span className="text-[11px] font-medium text-[#5A6962]">
                    {stage.owner}
                  </span>
                </div>
                <h3 className="text-base font-semibold text-[#111C17]">{stage.title}</h3>
                <p className="text-sm text-[#5A6962] leading-relaxed">
                  {stage.description}
                </p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* 4. About Section */}
      <section id="about" className="py-16 sm:py-24 border-b border-[#E2DFD5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
            <div className="lg:col-span-6 space-y-5">
              <SectionHeader
                eyebrow="About AVENOR"
                title="Built for institutional governance, not black-box automation."
                description="Credit underwriting demands clarity. AVENOR bridges machine learning accuracy with bank-grade policy controls so credit teams can defend every approval, condition, or decline."
              />
              <p className="text-sm text-[#5A6962] leading-relaxed">
                Unlike consumer-facing loan portals, AVENOR operates strictly inside your
                institution. Bank employees verify their own corporate credentials via
                dedicated digital KYC before onboarding customer files, inspecting OCR-extracted
                documents, running SHAP explainability and what-if analyses, and recording final
                sanction decisions.
              </p>
            </div>

            <div className="lg:col-span-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Card variant="subtle" padding="md" className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#14452F]">
                  Strict Role Separation
                </p>
                <h3 className="text-base font-semibold text-[#111C17]">
                  Employee KYC &ne; Borrower KYC
                </h3>
                <p className="text-xs text-[#5A6962] leading-relaxed">
                  Staff identity verification, liveness checks, and work ID validation stay
                  completely separate from applicant loan documentation.
                </p>
              </Card>

              <Card variant="subtle" padding="md" className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#14452F]">
                  Policy + AI Alignment
                </p>
                <h3 className="text-base font-semibold text-[#111C17]">
                  Deterministic Guardrails
                </h3>
                <p className="text-xs text-[#5A6962] leading-relaxed">
                  Loan product eligibility rules run transparently alongside ML risk outputs
                  and narrative explanations.
                </p>
              </Card>

              <Card variant="subtle" padding="md" className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#14452F]">
                  Decision Traceability
                </p>
                <h3 className="text-base font-semibold text-[#111C17]">
                  Audit-Ready Remarks
                </h3>
                <p className="text-xs text-[#5A6962] leading-relaxed">
                  Every approval, decline, or document request captures officer attribution,
                  SHAP drivers, and notification status.
                </p>
              </Card>

              <Card variant="subtle" padding="md" className="space-y-2">
                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#14452F]">
                  Zero Customer Logins
                </p>
                <h3 className="text-base font-semibold text-[#111C17]">
                  Internal Banking Console
                </h3>
                <p className="text-xs text-[#5A6962] leading-relaxed">
                  Customers never access AVENOR directly; all assessments and updates are
                  managed by authorized employees.
                </p>
              </Card>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Employee Portal Entry CTA */}
      <section className="py-16 sm:py-20">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <Card
            variant="elevated"
            padding="lg"
            className="bg-white flex flex-col lg:flex-row lg:items-center justify-between gap-8"
          >
            <div className="space-y-2.5 max-w-2xl">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.1em] text-[#14452F]">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                Authorized Personnel Access
              </div>
              <h2 className="font-['Newsreader',Georgia,serif] text-2xl sm:text-3xl font-medium text-[#111C17]">
                Ready to enter your institution&apos;s underwriting workspace?
              </h2>
              <p className="text-sm text-[#5A6962] leading-relaxed">
                Sign in with your verified bank credentials or complete employee registration
                and digital KYC onboarding.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 shrink-0">
              <Link to="/login">
                <Button variant="outline" size="lg" fullWidth>
                  Employee Sign In
                </Button>
              </Link>
              <Link to="/register">
                <Button
                  variant="primary"
                  size="lg"
                  fullWidth
                  rightIcon={<ArrowRight className="h-4 w-4" />}
                >
                  Employee Sign Up
                </Button>
              </Link>
            </div>
          </Card>
        </div>
      </section>
    </main>
  );
};
