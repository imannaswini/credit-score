import React from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  ReferenceLine,
  Cell,
  ResponsiveContainer,
  Tooltip,
} from 'recharts';
import { CheckCircle2, FileCheck2, ShieldCheck } from 'lucide-react';
import { Badge, Card } from '../ui';
import { HERO_SHAP_SAMPLE } from '../../data/landingData';
import { AVENOR_TOKENS } from '../../design-system/tokens';

export const HeroExplainabilityPreview: React.FC = () => {
  return (
    <Card variant="elevated" padding="none" className="overflow-hidden">
      {/* Top Bar */}
      <div className="px-5 py-4 bg-[#F4F2EB] border-b border-[#E2DFD5] flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="h-2 w-2 rounded-full bg-[#14452F]" aria-hidden="true" />
          <span className="text-xs font-semibold text-[#111C17] tracking-tight">
            Illustrative Assessment Preview
          </span>
        </div>
        <span className="font-['JetBrains_Mono',monospace] text-[11px] text-[#5A6962]">
          CASE #AV-2026-0418
        </span>
      </div>

      {/* Summary KPI Row */}
      <div className="p-5 sm:p-6 space-y-5 bg-white">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-[#ECEAE2]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#5A6962]">
              Retail Home Loan &bull; Sample Profile
            </p>
            <h3 className="mt-1 text-lg font-semibold text-[#111C17]">
              Explainable Risk Snapshot
            </h3>
          </div>
          <Badge tone="success" dot>
            Low Risk Tier
          </Badge>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3">
            <p className="text-[11px] font-medium text-[#5A6962]">Risk Band</p>
            <p className="mt-1 text-xl font-bold text-[#14452F] tabular-nums">12.4%</p>
            <p className="text-[11px] text-[#5A6962]">Predicted PD</p>
          </div>
          <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3">
            <p className="text-[11px] font-medium text-[#5A6962]">Policy Check</p>
            <p className="mt-1 text-sm font-semibold text-[#176944] flex items-center gap-1">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              Eligible
            </p>
            <p className="mt-0.5 text-[11px] text-[#5A6962]">All rules met</p>
          </div>
          <div className="rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] p-3">
            <p className="text-[11px] font-medium text-[#5A6962]">Documents</p>
            <p className="mt-1 text-sm font-semibold text-[#111C17] flex items-center gap-1">
              <FileCheck2 className="h-4 w-4 text-[#14452F] shrink-0" />
              4 / 4
            </p>
            <p className="mt-0.5 text-[11px] text-[#5A6962]">OCR verified</p>
          </div>
        </div>

        {/* SHAP Feature Contribution Chart */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-semibold text-[#111C17]">
              Key SHAP Feature Attributions
            </p>
            <div className="flex items-center gap-3 text-[11px] text-[#5A6962]">
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-[#14452F]" />
                Reduces risk
              </span>
              <span className="inline-flex items-center gap-1">
                <span className="h-2 w-2 rounded-xs bg-[#9A5B13]" />
                Adds risk
              </span>
            </div>
          </div>

          <div className="h-48 w-full rounded-xl bg-[#FAF9F5] border border-[#ECEAE2] px-2 pt-3 pb-1">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={HERO_SHAP_SAMPLE}
                layout="vertical"
                margin={{ top: 2, right: 20, left: 10, bottom: 2 }}
              >
                <XAxis
                  type="number"
                  domain={[-0.4, 0.2]}
                  tick={{ fontSize: 10, fill: '#5A6962' }}
                  axisLine={{ stroke: '#E2DFD5' }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="feature"
                  width={136}
                  tick={{ fontSize: 11, fill: '#111C17' }}
                  axisLine={false}
                  tickLine={false}
                />
                <ReferenceLine x={0} stroke="#CCC8BB" strokeDasharray="3 3" />
                <Tooltip
                  cursor={{ fill: '#ECEAE2', opacity: 0.4 }}
                  contentStyle={{
                    backgroundColor: '#FFFFFF',
                    border: '1px solid #E2DFD5',
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                    color: '#111C17',
                  }}
                  formatter={(value: number) => [
                    `${value > 0 ? '+' : ''}${value.toFixed(2)} log-odds`,
                    'SHAP Impact',
                  ]}
                />
                <Bar dataKey="impact" radius={[3, 3, 3, 3]} barSize={14}>
                  {HERO_SHAP_SAMPLE.map((entry) => (
                    <Cell
                      key={entry.feature}
                      fill={
                        entry.direction === 'favorable'
                          ? AVENOR_TOKENS.colors.forestPrimary
                          : AVENOR_TOKENS.colors.status.review
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Officer Governance Strip */}
        <div className="rounded-xl bg-[#F2F7F4] border border-[#D4E4DB] px-3.5 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-[#14452F] font-medium">
            <ShieldCheck className="h-4 w-4 shrink-0" />
            <span>Final sanction remains strictly with the assigned credit officer.</span>
          </div>
        </div>
      </div>
    </Card>
  );
};
