import { FeaturePillar, ShapDriverSample, WorkflowStage } from '../types/common';

export const LANDING_FEATURES: FeaturePillar[] = [
  {
    id: 'explainable-scoring',
    eyebrow: 'Transparent ML Risk',
    title: 'SHAP & Glassbox Credit Explainability',
    description:
      'Replace opaque risk scores with itemised feature contributions, directional risk drivers, and structured narratives suitable for credit committee review.',
    highlights: [
      'Local SHAP feature attribution charts',
      'Plain-language risk summary for underwriters',
      'Interactive what-if sensitivity checks',
    ],
    iconName: 'brain',
  },
  {
    id: 'customer-profiles',
    eyebrow: 'Employee-Operated CRM',
    title: 'Centralized Customer & Credit Records',
    description:
      'Bank officers register applicants, maintain verified financial profiles, and inspect historical credit and assessment timelines from one workspace.',
    highlights: [
      'Unified income, obligation & bureau snapshot',
      'Full longitudinal assessment history',
      'Zero external customer self-service exposure',
    ],
    iconName: 'history',
  },
  {
    id: 'document-ocr',
    eyebrow: 'Document Verification',
    title: 'Structured OCR Extraction & Review',
    description:
      'Upload KYC, income, and collateral files by category, verify extracted fields against declared data, and flag missing documentation immediately.',
    highlights: [
      'Category-based document checklists',
      'Side-by-side OCR extraction review',
      'Clear missing-document alerts',
    ],
    iconName: 'fileCheck',
  },
  {
    id: 'policy-engine',
    eyebrow: 'Policy Alignment',
    title: 'Loan Product & Eligibility Governance',
    description:
      'Evaluate every applicant against institution-specific loan product rules, tenure bounds, income thresholds, and policy eligibility criteria.',
    highlights: [
      'Product-level eligibility thresholds',
      'Explicit rule pass / exception indicators',
      'Consistent policy enforcement across branches',
    ],
    iconName: 'scale',
  },
  {
    id: 'what-if-analysis',
    eyebrow: 'Scenario Modeling',
    title: 'Real-Time What-If Underwriting Checks',
    description:
      'Test how adjustments to requested loan amount, tenure, or obligation ratios shift risk sensitivity before finalizing a credit recommendation.',
    highlights: [
      'Tenure and loan-amount sensitivity testing',
      'Consolidated underwriting assessment report',
      'Supports defensible counter-offer structuring',
    ],
    iconName: 'sliders',
  },
  {
    id: 'final-decision',
    eyebrow: 'Audit-Ready Sign-Off',
    title: 'Controlled Decisions & Employee KYC Isolation',
    description:
      'Authorize approvals, rejections, or document requests with mandatory officer remarks while keeping employee verification strictly separate from customer files.',
    highlights: [
      'Structured approve / reject / hold actions',
      'Notification tracking & immutable remarks',
      'Dedicated employee KYC and liveness onboarding',
    ],
    iconName: 'shield',
  },
];

export const UNDERWRITING_WORKFLOW: WorkflowStage[] = [
  {
    step: '01',
    title: 'Employee Authentication & KYC',
    owner: 'Bank Officer Onboarding',
    description:
      'Authorized bank staff verify work credentials, identity documents, live facial check, and corporate email OTP before accessing institutional workspaces.',
  },
  {
    step: '02',
    title: 'Customer & Document Intake',
    owner: 'Credit Officer Action',
    description:
      'Employees register borrower profiles, capture financial obligations, upload categorized documents, and validate OCR-extracted figures.',
  },
  {
    step: '03',
    title: 'Policy & Explainable AI Review',
    owner: 'AVENOR Decision Support',
    description:
      'Product eligibility rules run alongside risk predictions, SHAP contribution charts, narrative explanations, and what-if parameter checks.',
  },
  {
    step: '04',
    title: 'Final Decision & Audit Record',
    owner: 'Sanctioning Authority',
    description:
      'Officers issue a documented approval, rejection, or additional-document request with clear remarks and recorded notification status.',
  },
];

export const HERO_SHAP_SAMPLE: ShapDriverSample[] = [
  {
    feature: 'Bureau Score (778)',
    impact: -0.34,
    direction: 'favorable',
    formattedValue: '-0.34 risk',
  },
  {
    feature: 'FOIR / DTI (28%)',
    impact: -0.22,
    direction: 'favorable',
    formattedValue: '-0.22 risk',
  },
  {
    feature: 'Employment Tenure (6.5 yrs)',
    impact: -0.15,
    direction: 'favorable',
    formattedValue: '-0.15 risk',
  },
  {
    feature: 'Requested Tenure (180 mo)',
    impact: 0.08,
    direction: 'risk',
    formattedValue: '+0.08 risk',
  },
  {
    feature: 'Recent Inquiry Velocity (2)',
    impact: 0.11,
    direction: 'risk',
    formattedValue: '+0.11 risk',
  },
];
