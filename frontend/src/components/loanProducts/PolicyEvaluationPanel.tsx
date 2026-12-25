import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Scale,
  XCircle,
} from 'lucide-react';
import { Badge, Button, Card, Input, Select } from '../ui';
import { CustomerRecord } from '../../types/customer';
import { LoanProduct, PolicyRuleCheck } from '../../types/loanProduct';
import { evaluateProductPolicy } from '../../data/loanProductsMockData';
import { StatusTone } from '../../types/common';

interface PolicyEvaluationPanelProps {
  product: LoanProduct;
  customers: CustomerRecord[];
}

const OVERALL_TONE: Record<'Eligible' | 'Exception Review' | 'Ineligible', StatusTone> = {
  Eligible: 'success',
  'Exception Review': 'warning',
  Ineligible: 'danger',
};

const RULE_ICON: Record<PolicyRuleCheck['status'], React.ReactNode> = {
  passed: <CheckCircle2 className="h-4 w-4 text-[#176944] shrink-0" />,
  warning: <AlertTriangle className="h-4 w-4 text-[#9A5B13] shrink-0" />,
  failed: <XCircle className="h-4 w-4 text-[#A93226] shrink-0" />,
};

export const PolicyEvaluationPanel: React.FC<PolicyEvaluationPanelProps> = ({
  product,
  customers,
}) => {
  const [customerId, setCustomerId] = useState(customers[0]?.id ?? '');
  const [amountInput, setAmountInput] = useState(
    String(Math.min(product.maxAmountInr, Math.max(product.minAmountInr, 2500000)))
  );
  const [tenureInput, setTenureInput] = useState(
    String(Math.min(product.maxTenureMonths, Math.max(product.minTenureMonths, 60)))
  );

  useEffect(() => {
    if (!customers.some((c) => c.id === customerId)) {
      setCustomerId(customers[0]?.id ?? '');
    }
  }, [customers, customerId]);

  useEffect(() => {
    setAmountInput(
      String(Math.min(product.maxAmountInr, Math.max(product.minAmountInr, 2500000)))
    );
    setTenureInput(
      String(Math.min(product.maxTenureMonths, Math.max(product.minTenureMonths, 60)))
    );
  }, [product]);

  const activeCustomer = customers.find((c) => c.id === customerId) ?? customers[0];

  const evaluation = useMemo(() => {
    if (!activeCustomer) return null;
    const amt = Math.max(0, Number(amountInput) || 0);
    const ten = Math.max(1, Number(tenureInput) || 1);
    return evaluateProductPolicy(product, activeCustomer, amt, ten);
  }, [product, activeCustomer, amountInput, tenureInput]);

  if (!activeCustomer || !evaluation) {
    return null;
  }

  return (
    <Card variant="default" padding="md" className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#ECEAE2]">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-[#E7F0EB] border border-[#CFE0D7] flex items-center justify-center">
            <Scale className="h-4.5 w-4.5 text-[#14452F]" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-[#111C17]">
              Policy Eligibility Evaluation
            </h3>
            <p className="text-xs text-[#5A6962]">
              Deterministic bank rule engine check (independent from ML credit scoring)
            </p>
          </div>
        </div>

        <Badge tone={OVERALL_TONE[evaluation.overallStatus]} dot>
          Policy Status: {evaluation.overallStatus}
        </Badge>
      </div>

      {/* Inputs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Select
          label="Select Customer Profile"
          value={activeCustomer.id}
          onChange={(e) => setCustomerId(e.target.value)}
          options={customers.map((c) => ({
            value: c.id,
            label: `${c.fullName} (CIBIL ${c.creditHistory.bureauScore})`,
          }))}
        />
        <Input
          label="Proposed Loan Amount (₹)"
          type="number"
          value={amountInput}
          onChange={(e) => setAmountInput(e.target.value)}
        />
        <Input
          label="Requested Tenure (Months)"
          type="number"
          value={tenureInput}
          onChange={(e) => setTenureInput(e.target.value)}
        />
      </div>

      {/* Pricing & Affordability Output */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl bg-[#F2F7F4] border border-[#CFE0D7] p-3.5">
          <p className="text-[11px] font-medium text-[#14452F]">Indicative Interest Rate</p>
          <p className="mt-1 text-xl font-bold text-[#14452F] tabular-nums">
            {evaluation.indicativeInterestRate}% p.a.
          </p>
          <p className="text-[11px] text-[#5A6962]">{evaluation.rateTierLabel}</p>
        </div>
        <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3.5">
          <p className="text-[11px] text-[#5A6962]">Estimated Monthly EMI</p>
          <p className="mt-1 text-xl font-bold text-[#111C17] tabular-nums">
            ₹{evaluation.estimatedMonthlyEmiInr.toLocaleString('en-IN')}
          </p>
          <p className="text-[11px] text-[#5A6962]">For {tenureInput} months</p>
        </div>
        <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3.5">
          <p className="text-[11px] text-[#5A6962]">Projected Total FOIR</p>
          <p className="mt-1 text-xl font-bold text-[#111C17] tabular-nums">
            {evaluation.projectedTotalFoirPercent}%
          </p>
          <p className="text-[11px] text-[#5A6962]">
            Policy ceiling: {product.eligibilityRules.maxTotalFoirPercent}%
          </p>
        </div>
      </div>

      {/* Rule-by-rule breakdown */}
      <div className="overflow-x-auto rounded-xl border border-[#E2DFD5]">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="bg-[#FAF9F5] border-b border-[#ECEAE2] text-[11px] font-semibold uppercase tracking-[0.06em] text-[#5A6962]">
              <th className="py-2.5 px-4">Policy Criterion</th>
              <th className="py-2.5 px-4">Requirement</th>
              <th className="py-2.5 px-4">Customer Value</th>
              <th className="py-2.5 px-4 text-right">Indicator</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ECEAE2]">
            {evaluation.ruleChecks.map((rule) => (
              <tr key={rule.id}>
                <td className="py-3 px-4 font-semibold text-[#111C17]">
                  {rule.ruleName}
                </td>
                <td className="py-3 px-4 text-[#5A6962]">{rule.requirement}</td>
                <td className="py-3 px-4 text-[#111C17] font-medium">
                  {rule.observedValue}
                </td>
                <td className="py-3 px-4 text-right">
                  <span className="inline-flex items-center justify-end gap-1.5 font-semibold capitalize">
                    {RULE_ICON[rule.status]}
                    <span
                      className={
                        rule.status === 'passed'
                          ? 'text-[#176944]'
                          : rule.status === 'warning'
                          ? 'text-[#9A5B13]'
                          : 'text-[#A93226]'
                      }
                    >
                      {rule.status}
                    </span>
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="flex justify-end pt-1">
        <Link to="/dashboard/assessments">
          <Button variant="primary" rightIcon={<ArrowRight className="h-4 w-4" />}>
            Proceed to Credit Assessment
          </Button>
        </Link>
      </div>
    </Card>
  );
};
