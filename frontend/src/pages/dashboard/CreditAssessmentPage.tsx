import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Brain,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FileText,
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
import { LOAN_PRODUCTS_DATA } from '../../data/loanProductsMockData';
import { buildSimulatedAssessment } from '../../data/assessmentSimulator';
import { StatusTone } from '../../types/common';
import { RiskTierLabel } from '../../types/dashboard';

type AssessmentTab = 'profile_docs' | 'risk_shap' | 'narrative_whatif' | 'report';

const RISK_TONE: Record<RiskTierLabel, StatusTone> = {
  'Low Risk': 'success',
  'Moderate Risk': 'forest',
  'Elevated Risk': 'warning',
  'High Risk': 'danger',
};

export const CreditAssessmentPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    bankId,
    setBankId,
    dataset,
    notifications,
    markAllNotificationsRead,
    customers,
    documents,
    saveAssessmentCase,
  } = useWorkspace();

  const bankProducts = useMemo(
    () => LOAN_PRODUCTS_DATA.filter((p) => p.bankId === bankId),
    [bankId]
  );

  const [customerId, setCustomerId] = useState(customers[0]?.id ?? '');
  const [productId, setProductId] = useState(bankProducts[0]?.id ?? '');
  const [requestedAmount, setRequestedAmount] = useState('4200000');
  const [requestedTenure, setRequestedTenure] = useState('60');
  const [activeTab, setActiveTab] = useState<AssessmentTab>('risk_shap');
  const [statusMessage, setStatusMessage] = useState('');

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

  const customerDocuments = useMemo(
    () => documents.filter((d) => d.customerId === activeCustomer?.id),
    [documents, activeCustomer]
  );

  const assessment = useMemo(() => {
    if (!activeCustomer || !activeProduct) return null;
    const amt = Math.max(50000, Number(requestedAmount) || 500000);
    const ten = Math.max(6, Number(requestedTenure) || 36);
    return buildSimulatedAssessment({
      customer: activeCustomer,
      product: activeProduct,
      requestedAmountInr: amt,
      requestedTenureMonths: ten,
    });
  }, [activeCustomer, activeProduct, requestedAmount, requestedTenure]);

  if (!activeCustomer || !activeProduct || !assessment) {
    return null;
  }

  const currentFoir =
    activeCustomer.financials.monthlyIncomeInr > 0
      ? (activeCustomer.financials.existingMonthlyDebtInr /
          activeCustomer.financials.monthlyIncomeInr) *
        100
      : 0;

  const handleApplyScenario = (amountInr: number, tenureMonths: number) => {
    setRequestedAmount(String(amountInr));
    setRequestedTenure(String(tenureMonths));
    setStatusMessage(
      `Applied What-If parameters: ₹${amountInr.toLocaleString('en-IN')} over ${tenureMonths} months.`
    );
  };

  const handleForwardToDecision = () => {
    saveAssessmentCase(assessment);
    navigate('/dashboard/decisions', {
      state: { highlightCaseId: assessment.caseId },
    });
  };

  return (
    <WorkspaceShell
      dataset={dataset}
      activeBankId={bankId}
      onChangeBank={setBankId}
      notifications={notifications}
      onMarkAllRead={markAllNotificationsRead}
      pageTitle="Credit Assessment"
      pageSubtitle={`${dataset.bankName} — Explainable risk scoring, SHAP attributions, narrative, and what-if workbench`}
    >
      <div className="max-w-7xl mx-auto space-y-6">
        <Alert tone="info" title="Frontend UI Preview Mode">
          Scores, SHAP impacts, and underwriting narratives shown below are simulated
          placeholder previews for UI review — no live ML API calls are made at this stage.
        </Alert>

        {statusMessage && <Alert tone="success">{statusMessage}</Alert>}

        {/* Selection Bar */}
        <Card variant="default" padding="md" className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <Select
              label="Customer"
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

          {/* Sub-navigation tabs */}
          <div className="flex flex-wrap gap-1.5 pt-3 border-t border-[#ECEAE2]">
            {[
              {
                id: 'profile_docs' as const,
                label: '1. Financial Profile & Documents',
                icon: FileCheck2,
              },
              {
                id: 'risk_shap' as const,
                label: '2. Risk Prediction & SHAP Charts',
                icon: Brain,
              },
              {
                id: 'narrative_whatif' as const,
                label: '3. LLM Explanation & What-If',
                icon: Sliders,
              },
              {
                id: 'report' as const,
                label: '4. Consolidated Report',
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

        {/* TAB 1: Customer Financial Profile & Document Review */}
        {activeTab === 'profile_docs' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <Card variant="default" padding="md" className="lg:col-span-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#ECEAE2]">
                <h2 className="text-base font-semibold text-[#111C17]">
                  Customer Financial Profile
                </h2>
                <Badge tone="forest">{activeCustomer.segment}</Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3">
                  <span className="text-[11px] text-[#5A6962] block">Monthly Net Income</span>
                  <span className="mt-1 text-base font-bold text-[#111C17] tabular-nums block">
                    ₹{activeCustomer.financials.monthlyIncomeInr.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3">
                  <span className="text-[11px] text-[#5A6962] block">Existing Obligations</span>
                  <span className="mt-1 text-base font-bold text-[#111C17] tabular-nums block">
                    ₹{activeCustomer.financials.existingMonthlyDebtInr.toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3">
                  <span className="text-[11px] text-[#5A6962] block">
                    Current / Projected FOIR
                  </span>
                  <span className="mt-1 text-base font-bold text-[#14452F] tabular-nums block">
                    {currentFoir.toFixed(1)}% &rarr;{' '}
                    {assessment.policyResult.projectedTotalFoirPercent}%
                  </span>
                </div>
                <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3">
                  <span className="text-[11px] text-[#5A6962] block">CIBIL Bureau Score</span>
                  <span className="mt-1 text-base font-bold text-[#111C17] tabular-nums block">
                    {activeCustomer.creditHistory.bureauScore} (
                    {activeCustomer.creditHistory.scoreBand})
                  </span>
                </div>
              </div>

              <div className="rounded-xl bg-[#F4F2EB] border border-[#E2DFD5] p-3.5 flex items-center justify-between text-xs">
                <span className="font-medium text-[#36453E]">
                  Policy Eligibility ({activeProduct.policyVersion})
                </span>
                <Badge
                  tone={
                    assessment.policyResult.overallStatus === 'Eligible'
                      ? 'success'
                      : assessment.policyResult.overallStatus === 'Exception Review'
                      ? 'warning'
                      : 'danger'
                  }
                >
                  {assessment.policyResult.overallStatus}
                </Badge>
              </div>
            </Card>

            <Card variant="default" padding="md" className="lg:col-span-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[#ECEAE2]">
                <div>
                  <h2 className="text-base font-semibold text-[#111C17]">
                    Borrower Document Review
                  </h2>
                  <p className="text-[11px] text-[#5A6962]">
                    Uploaded files &amp; OCR readiness for {activeCustomer.fullName}
                  </p>
                </div>
                <Link to="/dashboard/documents">
                  <Button variant="outline" size="sm">
                    Manage Docs
                  </Button>
                </Link>
              </div>

              {customerDocuments.length === 0 ? (
                <div className="rounded-xl bg-[#FDF4E7] border border-[#F3DCBA] p-4 text-xs text-[#7A470E]">
                  No borrower documents uploaded yet for this customer. Visit Document
                  Management to upload KYC, income, and bank statements.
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
                          {doc.category} &bull; OCR {doc.ocrConfidencePercent}%
                        </p>
                      </div>
                      <Badge
                        tone={
                          doc.verificationStatus === 'Verified'
                            ? 'success'
                            : doc.verificationStatus === 'Discrepancy Flagged'
                            ? 'danger'
                            : 'warning'
                        }
                      >
                        {doc.verificationStatus}
                      </Badge>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )}

        {/* TAB 2: Credit Risk Prediction & SHAP Visualizations */}
        {activeTab === 'risk_shap' && (
          <div className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
              <Card variant="default" padding="md" className="flex items-center gap-4 bg-forest-50">
                <RadialGauge value={activeCustomer.creditHistory.bureauScore} label="CIBIL bureau score" />
                <div className="min-w-0 space-y-2">
                <p className="text-xs font-semibold text-[#14452F] flex items-center gap-1.5">
                  <ClipboardCheck className="h-4 w-4" />
                  CIBIL Bureau Score
                </p>
                <p className="text-xs text-ink-500">
                  {activeCustomer.creditHistory.scoreBand} bureau record
                </p>
                <Badge tone={RISK_TONE[assessment.riskTier]} dot>
                  {assessment.predictedPdPercent}% predicted PD · {assessment.riskTier}
                </Badge>
                </div>
              </Card>

              <Card variant="default" padding="md" className="space-y-1.5">
                <p className="text-xs font-semibold text-[#5A6962]">
                  CatBoost Risk Preview
                </p>
                <p className="text-2xl font-bold font-mono text-[#111C17] tabular-nums">
                  {assessment.catboostPdPercent}%
                </p>
                <p className="text-[11px] text-[#5A6962]">Non-linear gradient boosted</p>
              </Card>

              <Card variant="default" padding="md" className="space-y-1.5">
                <p className="text-xs font-semibold text-[#5A6962]">
                  EBM Glassbox Preview
                </p>
                <p className="text-2xl font-bold font-mono text-[#111C17] tabular-nums">
                  {assessment.ebmPdPercent}%
                </p>
                <p className="text-[11px] text-[#5A6962]">Additive interpretable terms</p>
              </Card>

              <Card variant="default" padding="md" className="space-y-1.5">
                <p className="text-xs font-semibold text-[#5A6962]">
                  Policy &amp; Pricing Check
                </p>
                <p className="text-lg font-bold text-[#111C17] flex items-center gap-1.5">
                  {assessment.policyResult.overallStatus === 'Eligible' ? (
                    <CheckCircle2 className="h-4.5 w-4.5 text-[#176944]" />
                  ) : (
                    <AlertTriangle className="h-4.5 w-4.5 text-[#9A5B13]" />
                  )}
                  {assessment.policyResult.overallStatus}
                </p>
                <p className="text-[11px] text-[#5A6962] tabular-nums">
                  EMI ₹{assessment.policyResult.estimatedMonthlyEmiInr.toLocaleString('en-IN')}{' '}
                  &bull; {assessment.policyResult.indicativeInterestRate}% p.a.
                </p>
              </Card>
            </div>

            <ShapContributionChart
              contributions={assessment.shapContributions}
              baseLogOdds={assessment.baseLogOdds}
            />
          </div>
        )}

        {/* TAB 3: LLM Explanation & What-If Analysis */}
        {activeTab === 'narrative_whatif' && (
          <div className="space-y-6">
            <LlmExplanationCard assessment={assessment} />
            <WhatIfAnalysisPanel
              customer={activeCustomer}
              product={activeProduct}
              baseline={assessment}
              onApplyScenario={handleApplyScenario}
            />
          </div>
        )}

        {/* TAB 4: Consolidated Assessment Report */}
        {activeTab === 'report' && (
          <ConsolidatedReportView
            bankName={dataset.bankName}
            officerName={dataset.employee.fullName}
            officerId={dataset.employee.employeeId}
            customer={activeCustomer}
            documents={customerDocuments}
            assessment={assessment}
            onForwardToDecision={handleForwardToDecision}
          />
        )}

        {/* Quick Footer Switcher */}
        <div className="flex justify-end">
          {activeTab !== 'report' && (
            <Button
              type="button"
              variant="primary"
              onClick={() => setActiveTab('report')}
              leftIcon={<Sparkles className="h-4 w-4" />}
            >
              View Consolidated Assessment Report
            </Button>
          )}
        </div>
      </div>
    </WorkspaceShell>
  );
};
