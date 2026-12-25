import React, { useState } from 'react';
import {
  BarChart,
  Bar,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Card } from '../ui';
import { AssessmentStatPoint } from '../../types/dashboard';
import { AVENOR_TOKENS } from '../../design-system/tokens';

interface AssessmentStatsChartProps {
  weeklyData: AssessmentStatPoint[];
  monthlyData: AssessmentStatPoint[];
}

export const AssessmentStatsChart: React.FC<AssessmentStatsChartProps> = ({
  weeklyData,
  monthlyData,
}) => {
  const [range, setRange] = useState<'weekly' | 'monthly'>('weekly');
  const data = range === 'weekly' ? weeklyData : monthlyData;

  return (
    <Card variant="default" padding="md" className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#111C17]">
            Assessment Statistics
          </h2>
          <p className="text-xs text-[#5A6962] mt-0.5">
            Completed vs. pending credit evaluations across branch operations
          </p>
        </div>

        <div className="inline-flex rounded-lg bg-[#F4F2EB] border border-[#E2DFD5] p-0.5">
          {(['weekly', 'monthly'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setRange(mode)}
              className={`px-3 py-1 rounded-md text-xs font-medium capitalize transition-colors cursor-pointer ${
                range === mode
                  ? 'bg-white text-[#111C17] shadow-2xs font-semibold'
                  : 'text-[#5A6962] hover:text-[#111C17]'
              }`}
            >
              {mode === 'weekly' ? '7 Days' : '4 Weeks'}
            </button>
          ))}
        </div>
      </div>

      <div className="h-64 w-full" role="img" aria-label="Assessment completion chart">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#ECEAE2" />
            <XAxis
              dataKey="period"
              tick={{ fontSize: 11, fill: '#5A6962' }}
              axisLine={{ stroke: '#E2DFD5' }}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 11, fill: '#5A6962' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: '#FAF9F5' }}
              contentStyle={{
                backgroundColor: '#FFFFFF',
                border: '1px solid #E2DFD5',
                borderRadius: '0.75rem',
                fontSize: '12px',
              }}
            />
            <Bar
              dataKey="completed"
              name="Completed"
              fill={AVENOR_TOKENS.colors.forestPrimary}
              radius={[4, 4, 0, 0]}
              barSize={20}
            />
            <Bar
              dataKey="pending"
              name="Pending Review"
              fill="#C7D7CE"
              radius={[4, 4, 0, 0]}
              barSize={20}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="flex items-center gap-5 pt-1 border-t border-[#ECEAE2] text-xs text-[#5A6962]">
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-xs bg-[#14452F]" />
          Completed Assessments
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-xs bg-[#C7D7CE]" />
          Pending Officer Review
        </span>
      </div>
    </Card>
  );
};
