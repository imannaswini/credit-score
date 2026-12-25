import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FileText,
  Play,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { Alert, Badge, Button, Card, Input, RadialGauge, Select } from '../../components/ui';
import { WorkspaceShell } from '../../components/dashboard/WorkspaceShell';
import { ShapContributionChart } from '../../components/assessment/ShapContributionChart';
import { LlmExplanationCard } from '../../components/assessment/LlmExplanationCard';
import { WhatIfAnalysisPanel } from '../../components/assessment/WhatIfAnalysisPanel';
import { ConsolidatedReportView } from '../../components/assessment/ConsolidatedReportView';
import { useWorkspace } from '../../context/WorkspaceContext';
import {
  LOAN_PRODUCTS_DATA,
  evaluateProductPolicy,
} from '../../data/loanProductsMockData';
import {
  buildInitialMlDraftFromCustomer,
  formatAssessmentApiError,
  predictLoanApproval,
  type ApiLoanApprovalPredictionResponse,
  type EducationLevel,
  type PartialLoanApprovalMlDraft,
  type SelfEmployedFlag,
  validateAndBuildMlInputs,
} from '../../api';
import {
  DOCUMENT_CATEGORY_LABEL,
  DOCUMENT_PROCESSING_LABEL,
  DOCUMENT_VERIFICATION_LABEL,
} from '../../types/document';
import type { StoredAssessmentCase } from '../../types/assessment';

type AssessmentTab = 'profile_docs' | 'risk_shap' | 'narrative_whatif' | 'report';

export const CreditAssessmentPage: React.FC = () => {
  const {
    bankId,
    dataset,
    notifications,
    markAllNotificationsRead,
    customers,
    customersLoading,
    customersError,
    documents,
    documentsLoading,
    loadCustomerDocuments,
    assessments,
    saveAssessmentCase,
  } = useWorkspace();

  const bankProducts = useMemo(
    () => LOAN_PRODUCTS_DATA.filter((p) => p.bankId === bankId),
    [bankId]
  );

  const [customerId, setCustomerId] = useState(customers[0]?.id ?? '');
  const [productId, setProductId] = useState(bankProducts[0]?.id ?? '');
  const [requestedAmount, setRequestedAmount] = useState('2500000');
  const [requestedTenure, setRequestedTenure] = useState('60');
  const [activeTab, setActiveTab] = useState<AssessmentTab>('risk_shap');
  const [statusMessage, setStatusMessage] = useState('');

  const [assessmentDraft, setAssessmentDraft] = useState<PartialLoanApprovalMlDraft>({
    no_of_dependents: '',
    education: '',
    self_employed: '',
    income_annum: '',
    loan_amount: '',
    loan_term: '5',
    cibil_score: '',
    residential_assets_value: '',
    commercial_assets_value: '',
    luxury_assets_value: '',
    bank_asset_value: '',
  });
  const [assessmentResult, setAssessmentResult] =
    useState<ApiLoanApprovalPredictionResponse | null>(null);
  const [assessmentLoading, setAssessmentLoading] = useState(false);
  const [assessmentError, setAssessmentError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [persistedCase, setPersistedCase] = useState<StoredAssessmentCase | null>(
    null
  );

  useEffect(() => {
    if (!customers.some((c) => c.id === customerId)) {
      setCustomerId(customers[0]?.id ?? '');
    }
  }, [customers, customerId]);

  useEffect(() => {
    if (!bankProducts.some((p) => p.id === productId)) {
      setProductId(bankProducts[0]?.id ?? '');
    }
  }, [bankProducts, productId]);

  const activeCustomer =
    customers.find((c) => c.id === customerId) ?? customers[0] ?? null;
  const activeProduct =
    bankProducts.find((p) => p.id === productId) ?? bankProducts[0] ?? null;

  useEffect(() => {
    if (!activeCustomer) return;
    const defaultAmt =
      activeCustomer.syntheticProfile?.requestedLoanAmountInr ?? 2500000;
    const defaultTenure =
      activeCustomer.syntheticProfile?.loanTenureMonths ?? 60;
    setRequestedAmount(String(Math.round(defaultAmt)));
    setRequestedTenure(String(defaultTenure));
    setAssessmentDraft(
      buildInitialMlDraftFromCustomer(
        activeCustomer,
        Math.round(defaultAmt),
        defaultTenure
      )
    );
    setAssessmentResult(null);
    setAssessmentError(null);
    setPersistedCase(null);
    setSaveError(null);
    void loadCustomerDocuments(activeCustomer.id);
  }, [activeCustomer?.id, loadCustomerDocuments]);

  useEffect(() => {
    const amt = Math.max(1000, Number(requestedAmount) || 0);
    const termYears = Math.min(
      30,
      Math.max(1, Math.round((Number(requestedTenure) || 12) / 12))
    );
    setAssessmentDraft((prev) => ({
      ...prev,
      loan_amount: amt > 0 ? String(Math.round(amt)) : prev.loan_amount,
      loan_term: String(termYears),
    }));
  }, [requestedAmount, requestedTenure]);

  const customerDocuments = useMemo(
    () => documents.filter((d) => d.customerId === activeCustomer?.id),
    [documents, activeCustomer]
  );

  const customerPersistedAssessments = useMemo(
    () => assessments.filter((a) => a.customerId === activeCustomer?.id),
    [assessments, activeCustomer]
  );

  const amtNum = Math.max(50000, Number(requestedAmount) || 500000);
  const tenureNum = Math.max(6, Number(requestedTenure) || 36);

  const policyResult = useMemo(() => {
    if (!activeCustomer || !activeProduct) return null;
    return evaluateProductPolicy(activeProduct, activeCustomer, amtNum, tenureNum);
  }, [activeCustomer, activeProduct, amtNum, tenureNum]);

  const validatedInputs = useMemo(
    () => validateAndBuildMlInputs(assessmentDraft),
    [assessmentDraft]
  );

  if (!dataset) {
    return (
      <WorkspaceShell
        dataset={null}
        notifications={notifications}
        onMarkAllRead={markAllNotificationsRead}
        pageTitle="Credit Assessment"
      >
        {null}
      </WorkspaceShell>
    );
  }

  const handleAssessRisk = async () => {
    if (assessmentLoading) return;
    setAssessmentError(null);
    if (!validatedInputs.valid) {
      setAssessmentError(validatedInputs.error);
      return;
    }
    setAssessmentLoading(true);
    try {
      const response = await predictLoanApproval(validatedInputs.inputs);
      setAssessmentResult(response);
      const primaryOutcome =
        response.catboost_approval.predicted_status === 'Approved'
          ? 'Favorable Suitability'
          : 'Requires Caution';
      setStatusMessage(
        `Repayment suitability assessment completed: ${primaryOutcome}. Review the results, affordability checks, and supporting documents below.`
      );
    } catch (err) {
      setAssessmentError(formatAssessmentApiError(err));
    } finally {
      setAssessmentLoading(false);
    }
  };

  const handleApplyScenario = (amountInr: number, tenureMonths: number) => {
    setRequestedAmount(String(amountInr));
    setRequestedTenure(String(tenureMonths));
    setAssessmentResult(null);
    setStatusMessage(
      `Applied revised loan terms: ₹${amountInr.toLocaleString('en-IN')} over ${tenureMonths} months.`
    );
  };

  const handleSaveAndForward = async () => {
    if (!activeCustomer || !activeProduct || !policyResult || isSaving) return;
    setSaveError(null);
    if (!validatedInputs.valid) {
      setSaveError(validatedInputs.error);
      return;
    }
    setIsSaving(true);
    try {
      const saved = await saveAssessmentCase({
        customerId: activeCustomer.id,
        productId: activeProduct.id,
        productName: activeProduct.name,
        requestedAmountInr: amtNum,
        requestedTenureMonths: tenureNum,
        mlInputs: validatedInputs.inputs,
        policyOverallStatus: policyResult.overallStatus,
        policyProjectedFoirPercent: policyResult.projectedTotalFoirPercent,
        policyEstimatedEmiInr: policyResult.estimatedMonthlyEmiInr,
        decisionRemarks:
          'Credit assessment completed and saved for final lending decision review.',
      });
      setPersistedCase(saved);
    } catch (err) {
      setSaveError(formatAssessmentApiError(err));
    } finally {
      setIsSaving(false);
    }
  };

  const currentFoir =
    activeCustomer &&
    activeCustomer.financials.monthlyIncomeInr > 0 &&
    activeCustomer.financials.existingMonthlyDebtInr !== null
      ? (activeCustomer.financials.existingMonthlyDebtInr /
          activeCustomer.financials.monthlyIncomeInr) *
        100
      : null;

  return (
    <WorkspaceShell
      dataset={dataset}
      notifications={notifications}
      onMarkAllRead={markAllNotificationsRead}
      pageTitle="Credit Assessment"
      pageSubtitle={`${dataset.bankName} — Applicant financial review, repayment assessment, and loan affordability`}
    >
      <div className="max-w-7xl mx-auto space-y-6">
        <Alert tone="warning" title="Important Assessment Information">
          Assessment Notice: This assessment uses historical loan application information to
          provide an additional indication of repayment suitability. It is not a confirmed
          prediction of loan default or a final lending decision. Review the applicant&apos;s
          financial information and supporting documents before making a decision.
        </Alert>

        {customersError && <Alert tone="error">{customersError}</Alert>}
        {statusMessage && <Alert tone="success">{statusMessage}</Alert>}

        {customersLoading && customers.length === 0 ? (
          <Card className="p-6 text-center text-xs text-[#5A6962]">
            Loading bank customer records...
          </Card>
        ) : !activeCustomer || !activeProduct || !policyResult ? (
          <Card className="p-6 text-center text-xs text-[#5A6962]">
            No bank customers or loan products are currently available for assessment.
          </Card>
        ) : (
          <>
            {/* Customer, Loan Product & Applicant Financial Information */}
            <Card className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <Select
                  label="Applicant"
                  value={activeCustomer.id}
                  onChange={(e) => {
                    setCustomerId(e.target.value);
                    setStatusMessage('');
                  }}
                  options={customers.map((c) => ({
                    value: c.id,
                    label: `${c.fullName} (${c.id})`,
                  }))}
                />
                <Select
                  label="Loan Product"
                  value={activeProduct.id}
                  onChange={(e) => {
                    setProductId(e.target.value);
                    setStatusMessage('');
                  }}
                  options={bankProducts.map((p) => ({
                    value: p.id,
                    label: `${p.name} (${p.category})`,
                  }))}
                />
                <Input
                  label="Requested Amount (₹)"
                  type="number"
                  value={requestedAmount}
                  onChange={(e) => setRequestedAmount(e.target.value)}
                />
                <Input
                  label="Requested Tenure (Months)"
                  type="number"
                  value={requestedTenure}
                  onChange={(e) => setRequestedTenure(e.target.value)}
                />
              </div>

              {/* Section 2: Financial Information */}
              <div className="pt-3 border-t border-[#ECEAE2] space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-semibold text-[#111C17]">
                      Applicant Financial Information
                    </p>
                    <p className="text-[11px] text-[#5A6962]">
                      Pre-filled only from verified details on{' '}
                      <strong>{activeCustomer.fullName}</strong>&apos;s customer record. Any
                      field marked &quot;Not provided&quot; should be entered from verified
                      borrower documents.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant="primary"
                    className="px-3 py-1.5 text-xs"
                    loading={assessmentLoading}
                    onClick={() => void handleAssessRisk()}
                  >
                    <Play className="h-3.5 w-3.5" />
                    Assess Repayment Risk
                  </Button>
                </div>

                {assessmentError && <Alert tone="error">{assessmentError}</Alert>}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <Input
                    label="Number of Dependents *"
                    type="number"
                    placeholder="Not provided"
                    value={assessmentDraft.no_of_dependents}
                    onChange={(e) =>
                      setAssessmentDraft((p) => ({
                        ...p,
                        no_of_dependents: e.target.value,
                      }))
                    }
                  />
                  <Select
                    label="Education *"
                    value={assessmentDraft.education}
                    onChange={(e) =>
                      setAssessmentDraft((p) => ({
                        ...p,
                        education: e.target.value as EducationLevel | '',
                      }))
                    }
                    options={[
                      { value: '', label: 'Not provided — select...' },
                      { value: 'Graduate', label: 'Graduate' },
                      { value: 'Not Graduate', label: 'Not Graduate' },
                    ]}
                  />
                  <Select
                    label="Employment Status *"
                    value={assessmentDraft.self_employed}
                    onChange={(e) =>
                      setAssessmentDraft((p) => ({
                        ...p,
                        self_employed: e.target.value as SelfEmployedFlag | '',
                      }))
                    }
                    options={[
                      { value: '', label: 'Not provided — select...' },
                      { value: 'No', label: 'Salaried' },
                      { value: 'Yes', label: 'Self-Employed' },
                    ]}
                  />
                  <Input
                    label="Annual Income (₹) *"
                    type="number"
                    placeholder="Not provided"
                    value={assessmentDraft.income_annum}
                    onChange={(e) =>
                      setAssessmentDraft((p) => ({ ...p, income_annum: e.target.value }))
                    }
                  />
                  <Input
                    label="Residential Property Value (₹) *"
                    type="number"
                    placeholder="Not provided"
                    value={assessmentDraft.residential_assets_value}
                    onChange={(e) =>
                      setAssessmentDraft((p) => ({
                        ...p,
                        residential_assets_value: e.target.value,
                      }))
                    }
                  />
                  <Input
                    label="Commercial Property Value (₹) *"
                    type="number"
                    placeholder="Not provided"
                    value={assessmentDraft.commercial_assets_value}
                    onChange={(e) =>
                      setAssessmentDraft((p) => ({
                        ...p,
                        commercial_assets_value: e.target.value,
                      }))
                    }
                  />
                  <Input
                    label="Other Asset Value (₹) *"
                    type="number"
                    placeholder="Not provided"
                    value={assessmentDraft.luxury_assets_value}
                    onChange={(e) =>
                      setAssessmentDraft((p) => ({
                        ...p,
                        luxury_assets_value: e.target.value,
                      }))
                    }
                  />
                  <Input
                    label="Available Bank Savings (₹) *"
                    type="number"
                    placeholder="Not provided"
                    value={assessmentDraft.bank_asset_value}
                    onChange={(e) =>
                      setAssessmentDraft((p) => ({
                        ...p,
                        bank_asset_value: e.target.value,
                      }))
                    }
                  />
                </div>
              </div>

              {/* Sub-navigation tabs */}
              <div className="flex flex-wrap gap-1.5 pt-3 border-t border-[#ECEAE2]">
                {[
                  {
                    id: 'profile_docs' as const,
                    label: '1. Applicant Information & Documents',
                    icon: FileCheck2,
                  },
                  {
                    id: 'risk_shap' as const,
                    label: '2. Risk Assessment',
                    icon: Brain,
                  },
                  {
                    id: 'narrative_whatif' as const,
                    label: '3. Loan Affordability',
                    icon: Sliders,
                  },
                  {
                    id: 'report' as const,
                    label: '4. Assessment Summary',
                    icon: FileText,
                  },
                ].map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeTab === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#14452F] text-white font-semibold'
                          : 'bg-[#FAF9F5] text-[#36453E] border border-[#E2DFD5] hover:border-[#CCC8BB]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </Card>

            {/* TAB 1: Applicant Information & Documents */}
            {activeTab === 'profile_docs' && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <Card className="lg:col-span-6 p-5 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-[#ECEAE2]">
                    <h2 className="text-base font-semibold text-[#111C17]">
                      Applicant Financial Profile
                    </h2>
                    <Badge tone="neutral">{activeCustomer.segment}</Badge>
                  </div>

                  <div className="grid grid-cols-2 gap-3 text-xs">
                    <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3">
                      <span className="text-[11px] text-[#5A6962] block">
                        Monthly Net Income
                      </span>
                      <span className="mt-1 text-base font-bold text-[#111C17] tabular-nums block">
                        ₹{activeCustomer.financials.monthlyIncomeInr.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3">
                      <span className="text-[11px] text-[#5A6962] block">
                        Existing Obligations
                      </span>
                      <span className="mt-1 text-base font-bold text-[#111C17] tabular-nums block">
                        {activeCustomer.financials.existingMonthlyDebtInr !== null
                          ? `₹${activeCustomer.financials.existingMonthlyDebtInr.toLocaleString('en-IN')}`
                          : 'Not provided'}
                      </span>
                    </div>
                    <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3">
                      <span className="text-[11px] text-[#5A6962] block">
                        Current / Projected Monthly Debt-to-Income Ratio
                      </span>
                      <span className="mt-1 text-base font-bold text-[#14452F] tabular-nums block">
                        {currentFoir !== null ? `${currentFoir.toFixed(1)}%` : 'Not provided'} &rarr;{' '}
                        {policyResult.projectedTotalFoirPercent}%
                      </span>
                    </div>
                    <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3">
                      <span className="text-[11px] text-[#5A6962] block">
                        Credit Score
                      </span>
                      <span className="mt-1 text-base font-bold text-[#111C17] tabular-nums block">
                        {activeCustomer.creditHistory.bureauScore} (
                        {activeCustomer.creditHistory.scoreBand})
                      </span>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#F4F2EB] border border-[#E2DFD5] p-3.5 flex items-center justify-between text-xs">
                    <span className="font-medium text-[#36453E]">
                      Loan Affordability ({activeProduct.policyVersion})
                    </span>
                    <Badge
                      tone={
                        policyResult.overallStatus === 'Eligible'
                          ? 'low'
                          : policyResult.overallStatus === 'Exception Review'
                          ? 'medium'
                          : 'high'
                      }
                    >
                      {policyResult.overallStatus}
                    </Badge>
                  </div>
                </Card>

                <Card className="lg:col-span-6 p-5 space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-[#ECEAE2]">
                    <div>
                      <h2 className="text-base font-semibold text-[#111C17]">
                        Supporting Documents
                      </h2>
                      <p className="text-[11px] text-[#5A6962]">
                        Uploaded borrower documents for {activeCustomer.fullName}
                      </p>
                    </div>
                    <Link to="/dashboard/documents">
                      <Button variant="secondary" className="px-3 py-1.5 text-xs">
                        Manage Docs
                      </Button>
                    </Link>
                  </div>

                  {documentsLoading ? (
                    <p className="text-xs text-[#5A6962]">Loading documents...</p>
                  ) : customerDocuments.length === 0 ? (
                    <div className="rounded-xl bg-[#FDF4E7] border border-[#F3DCBA] p-4 text-xs text-[#7A470E]">
                      No borrower documents uploaded yet for this applicant. Visit Document
                      Management to upload identity, income, and bank statement records.
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {customerDocuments.map((doc) => (
                        <div
                          key={doc.id}
                          className="rounded-xl border border-[#ECEAE2] bg-[#FAF9F5] p-3 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-[#111C17] truncate">
                              {doc.documentName}
                            </p>
                            <p className="text-[11px] text-[#5A6962]">
                              {DOCUMENT_CATEGORY_LABEL[doc.category]} &bull;{' '}
                              {DOCUMENT_PROCESSING_LABEL[doc.processingStatus]}
                            </p>
                          </div>
                          <Badge
                            tone={
                              doc.verificationStatus === 'verified'
                                ? 'low'
                                : doc.verificationStatus === 'rejected'
                                ? 'high'
                                : 'medium'
                            }
                          >
                            {DOCUMENT_VERIFICATION_LABEL[doc.verificationStatus]}
                          </Badge>
                        </div>
                      ))}
                    </div>
                  )}
                </Card>
              </div>
            )}

            {/* TAB 2: Assessment Results & Factors */}
            {activeTab === 'risk_shap' && (
              <div className="space-y-6">
                <div>
                  <h2 className="text-sm font-semibold text-[#111C17] mb-3">
                    Assessment Results
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
                    <Card className="p-5 flex items-center gap-4 bg-forest-50">
                      <RadialGauge
                        value={activeCustomer.creditHistory.bureauScore}
                        label="Credit Score"
                      />
                      <div className="min-w-0 space-y-2">
                        <p className="text-xs font-semibold text-[#14452F] flex items-center gap-1.5">
                          <ClipboardCheck className="h-4 w-4" />
                          Credit Score
                        </p>
                        <p className="text-xs text-ink-500">
                          {activeCustomer.creditHistory.scoreBand}
                        </p>
                        <Badge tone="medium">
                          {assessmentResult ? 'Assessment Completed' : 'Not Assessed Yet'}
                        </Badge>
                      </div>
                    </Card>

                    <Card className="p-5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[#5A6962]">
                          Repayment Assessment
                        </p>
                        <Badge tone="medium">Indicative</Badge>
                      </div>
                      <p className="text-xl font-bold text-[#111C17]">
                        {assessmentResult
                          ? assessmentResult.catboost_approval.predicted_status === 'Approved'
                            ? 'Favorable Suitability'
                            : 'Requires Caution'
                          : '—'}
                      </p>
                      <p className="text-[11px] text-[#5A6962]">
                        {assessmentResult
                          ? `Actual historical output: ${assessmentResult.catboost_approval.approval_probability.toFixed(3)} (uncalibrated 0–1 score — not a default forecast or repayment guarantee)`
                          : 'Select Assess Repayment Risk above'}
                      </p>
                    </Card>

                    <Card className="p-5 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[#5A6962]">
                          Additional Risk Review
                        </p>
                        <Badge tone="medium">Secondary</Badge>
                      </div>
                      <p className="text-xl font-bold text-[#111C17]">
                        {assessmentResult
                          ? assessmentResult.ebm_approval.predicted_status === 'Approved'
                            ? 'Favorable'
                            : 'Caution'
                          : '—'}
                      </p>
                      <p className="text-[11px] text-[#5A6962]">
                        {assessmentResult
                          ? `Actual secondary output: ${assessmentResult.ebm_approval.approval_probability.toFixed(3)} (uncalibrated 0–1 historical comparison)`
                          : 'Select Assess Repayment Risk above'}
                      </p>
                    </Card>

                    <Card className="p-5 space-y-1.5">
                      <p className="text-xs font-semibold text-[#5A6962]">
                        Loan Affordability
                      </p>
                      <p className="text-lg font-bold text-[#111C17] flex items-center gap-1.5">
                        {policyResult.overallStatus === 'Eligible' ? (
                          <CheckCircle2 className="h-4.5 w-4.5 text-[#176944]" />
                        ) : (
                          <AlertTriangle className="h-4.5 w-4.5 text-[#9A5B13]" />
                        )}
                        {policyResult.overallStatus}
                      </p>
                      <p className="text-[11px] text-[#5A6962] tabular-nums">
                        Est. EMI ₹{policyResult.estimatedMonthlyEmiInr.toLocaleString('en-IN')}{' '}
                        &bull; {policyResult.indicativeInterestRate}% p.a.
                      </p>
                    </Card>
                  </div>
                </div>

                <ShapContributionChart
                  mlInputs={validatedInputs.valid ? validatedInputs.inputs : null}
                  hasAssessmentResult={assessmentResult !== null}
                />
              </div>
            )}

            {/* TAB 3: Financial Influences & Loan Affordability */}
            {activeTab === 'narrative_whatif' && (
              <div className="space-y-6">
                <LlmExplanationCard
                  customer={activeCustomer}
                  policyResult={policyResult}
                />
                <WhatIfAnalysisPanel
                  customer={activeCustomer}
                  product={activeProduct}
                  requestedAmountInr={amtNum}
                  requestedTenureMonths={tenureNum}
                  baseMlInputs={validatedInputs.valid ? validatedInputs.inputs : null}
                  baselinePrediction={assessmentResult}
                  onApplyScenario={handleApplyScenario}
                />
              </div>
            )}

            {/* TAB 4: Assessment Summary & Persistence */}
            {activeTab === 'report' && (
              <ConsolidatedReportView
                bankName={dataset.bankName}
                officerName={dataset.employee.fullName}
                officerId={dataset.employee.employeeId}
                customer={activeCustomer}
                product={activeProduct}
                requestedAmountInr={amtNum}
                requestedTenureMonths={tenureNum}
                documents={customerDocuments}
                mlInputs={validatedInputs.valid ? validatedInputs.inputs : null}
                mlPrediction={assessmentResult}
                policyResult={policyResult}
                persistedCase={persistedCase}
                isSaving={isSaving}
                saveError={saveError}
                onSaveAndForward={handleSaveAndForward}
              />
            )}

            {/* Persisted Assessments History for Selected Applicant */}
            {customerPersistedAssessments.length > 0 && (
              <Card className="p-5 space-y-3">
                <h3 className="text-sm font-semibold text-[#111C17]">
                  Saved Assessments for {activeCustomer.fullName} (
                  {customerPersistedAssessments.length})
                </h3>
                <div className="divide-y divide-[#ECEAE2] text-xs">
                  {customerPersistedAssessments.map((item) => (
                    <div
                      key={item.caseId}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                    >
                      <div>
                        <span className="font-['JetBrains_Mono',monospace] font-semibold text-[#14452F]">
                          {item.caseId}
                        </span>{' '}
                        &bull; {item.productName} &bull; ₹
                        {item.requestedAmountInr.toLocaleString('en-IN')}
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="tabular-nums text-[#5A6962]">
                          Historical Output {item.catboostApprovalProbability.toFixed(3)} &bull; Secondary{' '}
                          {item.ebmApprovalProbability.toFixed(3)} (0–1 scale)
                        </span>
                        <Badge tone="neutral">{item.decisionStatus}</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            <div className="flex justify-end">
              {activeTab !== 'report' && (
                <Button
                  type="button"
                  variant="primary"
                  onClick={() => setActiveTab('report')}
                >
                  <Sparkles className="h-4 w-4" />
                  Save Assessment &amp; Generate Report
                </Button>
              )}
            </div>
          </>
        )}
      </div>
    </WorkspaceShell>
  );
};
