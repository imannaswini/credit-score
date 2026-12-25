import React from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardCheck,
} from 'lucide-react';
import { Badge, Card } from '../ui';
import { DashboardKpiMetric } from '../../types/dashboard';

interface KpiCardProps {
  metric: DashboardKpiMetric;
}

const KPI_ICON_MAP: Record<DashboardKpiMetric['icon'], React.ReactNode> = {
  assessments: <ClipboardCheck className="h-4.5 w-4.5 text-[#14452F]" />,
  approval: <CheckCircle2 className="h-4.5 w-4.5 text-[#14452F]" />,
  risk: <Activity className="h-4.5 w-4.5 text-[#14452F]" />,
  docs: <AlertTriangle className="h-4.5 w-4.5 text-[#9A5B13]" />,
};

export const KpiCard: React.FC<KpiCardProps> = ({ metric }) => {
  return (
    <Card variant="default" padding="md" className="flex min-h-40 flex-col justify-between gap-4 transition-all duration-150 hover:-translate-y-0.5 hover:shadow-elevated">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold text-ink-500 tracking-tight">
          {metric.label}
        </p>
        <div className="h-9 w-9 rounded-xl bg-forest-50 border border-border-subtle flex items-center justify-center shrink-0">
          {KPI_ICON_MAP[metric.icon]}
        </div>
      </div>

      <div className="flex items-baseline justify-between gap-3">
        <p className="text-2xl sm:text-3xl font-bold font-mono text-ink-950 tracking-tight tabular-nums">
          {metric.value}
        </p>
        <Badge tone={metric.deltaTone}>{metric.delta}</Badge>
      </div>

      <p className="text-[11px] text-ink-500 border-t border-border-subtle pt-2.5">
        {metric.sublabel}
      </p>
    </Card>
  );
};
