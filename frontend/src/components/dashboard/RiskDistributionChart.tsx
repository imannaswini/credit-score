import React from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { Card } from '../ui';
import { RiskDistributionItem } from '../../types/dashboard';

interface RiskDistributionChartProps {
  items: RiskDistributionItem[];
}

export const RiskDistributionChart: React.FC<RiskDistributionChartProps> = ({
  items,
}) => {
  const totalCases = items.reduce((acc, item) => acc + item.count, 0);

  return (
    <Card variant="default" padding="md" className="space-y-5 flex flex-col justify-between">
      <div>
        <h2 className="text-base font-semibold text-[#111C17]">
          Risk Distribution
        </h2>
        <p className="text-xs text-[#5A6962] mt-0.5">
          Portfolio share across calibrated credit-risk tiers
        </p>
      </div>

      <div className="relative h-52 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={items}
              dataKey="count"
              nameKey="tier"
              innerRadius={56}
              outerRadius={82}
              paddingAngle={2}
              stroke="#FFFFFF"
              strokeWidth={2}
            >
              {items.map((entry) => (
                <Cell key={entry.tier} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              contentStyle={{
                backgroundColor: '#FFFFFF',
                border: '1px solid #E2DFD5',
                borderRadius: '0.75rem',
                fontSize: '12px',
              }}
              formatter={(value: number, name: string) => [`${value} cases`, name]}
            />
          </PieChart>
        </ResponsiveContainer>

        {/* Center Donut Label */}
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold text-[#111C17] tabular-nums">
            {totalCases}
          </span>
          <span className="text-[11px] font-medium text-[#5A6962]">Total Cases</span>
        </div>
      </div>

      <div className="space-y-2 pt-2 border-t border-[#ECEAE2]">
        {items.map((item) => (
          <div
            key={item.tier}
            className="flex items-center justify-between text-xs"
          >
            <span className="inline-flex items-center gap-2 text-[#36453E] font-medium">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ backgroundColor: item.color }}
              />
              {item.tier}
            </span>
            <span className="tabular-nums text-[#5A6962]">
              <strong className="text-[#111C17] font-semibold">{item.count}</strong> (
              {item.percentage.toFixed(1)}%)
            </span>
          </div>
        ))}
      </div>
    </Card>
  );
};
