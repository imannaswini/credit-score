import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Card } from '../ui';
import { ShapFeatureImpact } from '../../types/assessment';
import { AVENOR_TOKENS } from '../../design-system/tokens';

interface ShapContributionChartProps {
  contributions: ShapFeatureImpact[];
  baseLogOdds: number;
}

export const ShapContributionChart: React.FC<ShapContributionChartProps> = ({
  contributions,
  baseLogOdds,
}) => {
  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      {/* Left: SHAP Directional Attribution Chart */}
      <Card variant="default" padding="md" className="xl:col-span-7 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-[#ECEAE2]">
          <div>
            <h3 className="text-base font-semibold text-[#111C17]">
              SHAP Local Feature Attributions
            </h3>
            <p className="text-xs text-[#5A6962]">
              Directional log-odds push relative to baseline ({baseLogOdds.toFixed(2)})
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] text-[#5A6962]">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-risk-low" />
              Reduces Risk
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-xs bg-risk-high" />
              Increases Risk
            </span>
          </div>
        </div>

        <div className="h-72 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={contributions}
              layout="vertical"
              margin={{ top: 6, right: 24, left: 16, bottom: 6 }}
            >
              <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#ECEAE2" />
              <XAxis
                type="number"
                domain={[-0.6, 0.6]}
                tick={{ fontSize: 11, fill: '#5A6962' }}
                axisLine={{ stroke: '#E2DFD5' }}
                tickLine={false}
              />
              <YAxis
                type="category"
                dataKey="feature"
                width={158}
                tick={{ fontSize: 11, fill: '#111C17' }}
                axisLine={false}
                tickLine={false}
              />
              <ReferenceLine x={0} stroke="#CCC8BB" strokeWidth={1.5} />
              <Tooltip
                cursor={{ fill: '#FAF9F5' }}
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #E2DFD5',
                  borderRadius: '0.75rem',
                  fontSize: '12px',
                }}
                formatter={(value: number) => [
                  `${value > 0 ? '+' : ''}${value.toFixed(3)} log-odds`,
                  'SHAP Impact',
                ]}
              />
              <Bar dataKey="shapImpact" radius={[4, 4, 4, 4]} barSize={18}>
                {contributions.map((entry) => (
                  <Cell
                    key={entry.feature}
                    fill={
                      entry.direction === 'favorable'
                        ? AVENOR_TOKENS.colors.forestPrimary
                        : AVENOR_TOKENS.colors.status.declined
                    }
                  />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      {/* Right: Feature Contribution Share Chart / Breakdown */}
      <Card variant="default" padding="md" className="xl:col-span-5 space-y-4">
        <div className="pb-3 border-b border-[#ECEAE2]">
          <h3 className="text-base font-semibold text-[#111C17]">
            Feature Contribution Breakdown
          </h3>
          <p className="text-xs text-[#5A6962]">
            Relative magnitude (%) and observed applicant feature values
          </p>
        </div>

        <div className="space-y-3">
          {contributions.map((item) => (
            <div key={item.feature} className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <span className="font-semibold text-[#111C17]">{item.feature}</span>
                  <span className="text-[11px] text-[#5A6962] block">
                    {item.observedValue}
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge tone={item.direction === 'favorable' ? 'success' : 'danger'}>
                    {item.shapImpact > 0 ? '+' : ''}
                    {item.shapImpact.toFixed(2)}
                  </Badge>
                  <span className="font-['JetBrains_Mono',monospace] text-[11px] font-semibold text-[#111C17] w-9 text-right tabular-nums">
                    {item.contributionPercent}%
                  </span>
                </div>
              </div>
              <div className="h-2 w-full rounded-full bg-border-subtle overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    item.direction === 'favorable' ? 'bg-risk-low' : 'bg-risk-high'
                  }`}
                  style={{ width: `${Math.min(100, item.contributionPercent)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
};
