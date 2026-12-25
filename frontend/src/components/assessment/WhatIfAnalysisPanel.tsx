import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Sliders } from 'lucide-react';
import { Alert, Badge, Button, Card } from '../ui';
import { CustomerRecord } from '../../types/customer';
import { LoanProduct } from '../../types/loanProduct';
import { evaluateProductPolicy } from '../../data/loanProductsMockData';
import {
  type ApiLoanApprovalPredictionResponse,
  type LoanApprovalMlInputs,
  formatAssessmentApiError,
  predictLoanApproval,
} from '../../api';

interface WhatIfAnalysisPanelProps {
  customer: CustomerRecord;
  product: LoanProduct;
  requestedAmountInr: number;
  requestedTenureMonths: number;
  baseMlInputs: LoanApprovalMlInputs | null;
  baselinePrediction: ApiLoanApprovalPredictionResponse | null;
  onApplyScenario: (amountInr: number, tenureMonths: number) => void;
}

export const WhatIfAnalysisPanel: React.FC<WhatIfAnalysisPanelProps> = ({
  customer,
  product,
  requestedAmountInr,
  requestedTenureMonths,
  baseMlInputs,
  baselinePrediction,
  onApplyScenario,
}) => {
  const [simAmount, setSimAmount] = useState(requestedAmountInr);
  const [simTenure, setSimTenure] = useState(requestedTenureMonths);
  const [extraIncome, setExtraIncome] = useState(0);
  const [scenarioResult, setScenarioResult] =
    useState<ApiLoanApprovalPredictionResponse | null>(null);
  const [scenarioLoading, setScenarioLoading] = useState(false);
  const [scenarioError, setScenarioError] = useState<string | null>(null);

  useEffect(() => {
    setSimAmount(requestedAmountInr);
    setSimTenure(requestedTenureMonths);
    setExtraIncome(0);
    setScenarioResult(null);
    setScenarioError(null);
  }, [requestedAmountInr, requestedTenureMonths, customer.id, product.id]);

  const adjustedCustomer: CustomerRecord = useMemo(
    () =>
      extraIncome > 0
        ? {
            ...customer,
            financials: {
              ...customer.financials,
              monthlyIncomeInr: customer.financials.monthlyIncomeInr + extraIncome,
            },
          }
        : customer,
    [customer, extraIncome]
  );

  const policyScenario = useMemo(
    () => evaluateProductPolicy(product, adjustedCustomer, simAmount, simTenure),
    [product, adjustedCustomer, simAmount, simTenure]
  );

  const handleReset = () => {
    setSimAmount(requestedAmountInr);
    setSimTenure(requestedTenureMonths);
    setExtraIncome(0);
    setScenarioResult(null);
    setScenarioError(null);
  };

  const handleReassessScenario = async () => {
    if (!baseMlInputs || scenarioLoading) return;
    setScenarioLoading(true);
    setScenarioError(null);
    try {
      const scenarioInputs: LoanApprovalMlInputs = {
        ...baseMlInputs,
        loan_amount: simAmount,
        loan_term: Math.min(30, Math.max(1, Math.round(simTenure / 12))),
        income_annum: baseMlInputs.income_annum + extraIncome * 12,
      };
      const result = await predictLoanApproval(scenarioInputs);
      setScenarioResult(result);
    } catch (err) {
      setScenarioError(formatAssessmentApiError(err));
    } finally {
      setScenarioLoading(false);
    }
  };

  return (
    <Card className="p-5 space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-[#ECEAE2]">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#E7F0EB] border border-[#CFE0D7] flex items-center justify-center">
            <Sliders className="h-4.5 w-4.5 text-[#14452F]" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-[#111C17]">
              Loan Affordability
            </h3>
            <p className="text-xs text-[#5A6962]">
              Adjust proposed loan amount, repayment period, or co-applicant monthly income to
              evaluate monthly EMI and bank policy affordability
            </p>
          </div>
        </div>

        <Button
          type="button"
          variant="ghost"
          className="px-3 py-1.5 text-xs"
          onClick={handleReset}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Reset to Current Terms
        </Button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 space-y-5">
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="whatif-amount" className="font-semibold text-[#111C17]">
                Proposed Loan Amount
              </label>
              <span className="font-bold tabular-nums text-[#14452F]">
                ₹{simAmount.toLocaleString('en-IN')}
              </span>
            </div>
            <input
              id="whatif-amount"
              type="range"
              min={product.minAmountInr}
              max={product.maxAmountInr}
              step={50000}
              value={simAmount}
              onChange={(e) => setSimAmount(Number(e.target.value))}
              className="w-full accent-[#14452F] cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-[#7E8C85]">
              <span>₹{product.minAmountInr.toLocaleString('en-IN')}</span>
              <span>₹{product.maxAmountInr.toLocaleString('en-IN')}</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="whatif-tenure" className="font-semibold text-[#111C17]">
                Repayment Tenure
              </label>
              <span className="font-bold tabular-nums text-[#14452F]">
                {simTenure} months
              </span>
            </div>
            <input
              id="whatif-tenure"
              type="range"
              min={product.minTenureMonths}
              max={product.maxTenureMonths}
              step={6}
              value={simTenure}
              onChange={(e) => setSimTenure(Number(e.target.value))}
              className="w-full accent-[#14452F] cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-[#7E8C85]">
              <span>{product.minTenureMonths} mos</span>
              <span>{product.maxTenureMonths} mos</span>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <label htmlFor="whatif-income" className="font-semibold text-[#111C17]">
                Additional Co-Applicant Monthly Income
              </label>
              <span className="font-bold tabular-nums text-[#14452F]">
                +₹{extraIncome.toLocaleString('en-IN')}/mo
              </span>
            </div>
            <input
              id="whatif-income"
              type="range"
              min={0}
              max={250000}
              step={10000}
              value={extraIncome}
              onChange={(e) => setExtraIncome(Number(e.target.value))}
              className="w-full accent-[#14452F] cursor-pointer"
            />
          </div>

          <div className="pt-1 flex flex-wrap justify-end gap-2">
            {baseMlInputs && (
              <Button
                type="button"
                variant="secondary"
                className="px-3 py-1.5 text-xs"
                loading={scenarioLoading}
                onClick={() => void handleReassessScenario()}
              >
                Re-assess Revised Terms
              </Button>
            )}
            <Button
              type="button"
              variant="secondary"
              className="px-3 py-1.5 text-xs"
              onClick={() => onApplyScenario(simAmount, simTenure)}
            >
              Apply Loan Amount &amp; Tenure to Application
            </Button>
          </div>
        </div>

        <div className="lg:col-span-5 rounded-xl bg-[#FAF9F5] border border-[#E2DFD5] p-4 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#111C17]">
              Updated Affordability Summary
            </span>
            <Badge
              tone={
                policyScenario.overallStatus === 'Eligible'
                  ? 'low'
                  : policyScenario.overallStatus === 'Exception Review'
                  ? 'medium'
                  : 'high'
              }
            >
              {policyScenario.overallStatus}
            </Badge>
          </div>

          {scenarioError && <Alert tone="error">{scenarioError}</Alert>}

          <dl className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-[#E2DFD5]">
            <div>
              <dt className="text-[11px] text-[#5A6962]">Estimated Monthly EMI</dt>
              <dd className="font-bold text-[#111C17] tabular-nums">
                ₹{policyScenario.estimatedMonthlyEmiInr.toLocaleString('en-IN')}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-[#5A6962]">Projected Monthly Debt-to-Income Ratio</dt>
              <dd className="font-bold text-[#111C17] tabular-nums">
                {policyScenario.projectedTotalFoirPercent}%
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-[#5A6962]">Current Repayment Assessment</dt>
              <dd className="font-semibold text-[#14452F] tabular-nums">
                {baselinePrediction
                  ? `${baselinePrediction.catboost_approval.predicted_status === 'Approved' ? 'Favorable' : 'Caution'} (${baselinePrediction.catboost_approval.approval_probability.toFixed(3)} on 0–1 historical scale)`
                  : 'Not assessed yet'}
              </dd>
            </div>
            <div>
              <dt className="text-[11px] text-[#5A6962]">Revised Repayment Assessment</dt>
              <dd className="font-semibold text-[#111C17] tabular-nums">
                {scenarioResult
                  ? `${scenarioResult.catboost_approval.predicted_status === 'Approved' ? 'Favorable' : 'Caution'} (${scenarioResult.catboost_approval.approval_probability.toFixed(3)} on 0–1 historical scale)`
                  : 'Select Re-assess'}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </Card>
  );
};
