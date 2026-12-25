import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Plus, ShieldCheck } from 'lucide-react';
import { Alert, Badge, Button, Card } from '../../components/ui';
import { WorkspaceShell } from '../../components/dashboard/WorkspaceShell';
import { KpiCard } from '../../components/dashboard/KpiCard';
import { AssessmentStatsChart } from '../../components/dashboard/AssessmentStatsChart';
import { RiskDistributionChart } from '../../components/dashboard/RiskDistributionChart';
import { LoanStatusOverview } from '../../components/dashboard/LoanStatusOverview';
import { NotificationsPanel } from '../../components/dashboard/NotificationsPanel';
import { useWorkspace } from '../../context/WorkspaceContext';

export const EmployeeDashboardPage: React.FC = () => {
  const { dataset, notifications, markAllNotificationsRead, dashboardLoading, dashboardError, reloadDashboard } = useWorkspace();

  if (!dataset) {
    return (
      <WorkspaceShell
        dataset={null}
        notifications={notifications}
        onMarkAllRead={markAllNotificationsRead}
        pageTitle="Underwriting Overview"
      >
        {dashboardLoading ? <p role="status" className="text-sm text-[#5A6962]">Loading persisted bank dashboard…</p> : dashboardError ? <Alert tone="error" title="Dashboard data unavailable">{dashboardError} <button type="button" className="underline font-semibold ml-2" onClick={() => void reloadDashboard()}>Retry</button></Alert> : <p className="text-sm text-[#5A6962]">No persisted dashboard records are available.</p>}
      </WorkspaceShell>
    );
  }

  return (
    <WorkspaceShell
      dataset={dataset}
      notifications={notifications}
      onMarkAllRead={markAllNotificationsRead}
      pageTitle="Underwriting Overview"
      pageSubtitle={`${dataset.bankName} — ${dataset.employee.branchName} (${dataset.employee.branchCode})`}
    >
      <div className="max-w-7xl mx-auto space-y-6">
        {dashboardError && <Alert tone="error" title="Dashboard data unavailable">{dashboardError} <button type="button" className="underline font-semibold ml-2" onClick={() => void reloadDashboard()}>Retry</button></Alert>}
        {dashboardLoading && <p className="text-sm text-[#5A6962]" role="status">Refreshing persisted bank dashboard…</p>}
        {/* Officer Profile & Bank Context Strip */}
        <Card
          variant="default"
          padding="md"
          className="flex flex-col md:flex-row md:items-center justify-between gap-4"
        >
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="forest" dot>
                {dataset.bankName}
              </Badge>
              <Badge tone="success">
                <ShieldCheck className="h-3 w-3" />
                Employee KYC Verified
              </Badge>
            </div>
            <h2 className="font-['Newsreader',Georgia,serif] text-2xl font-medium text-[#111C17]">
              Welcome back, {dataset.employee.fullName}
            </h2>
            <p className="text-xs text-[#5A6962]">
              {dataset.employee.designation} &bull; {dataset.employee.department} &bull; ID{' '}
              <span className="font-['JetBrains_Mono',monospace] text-[#111C17]">
                {dataset.employee.employeeId}
              </span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Link to="/dashboard/customers">
              <Button variant="outline" size="md">
                Register Customer
              </Button>
            </Link>
            <Link to="/dashboard/assessments">
              <Button
                variant="primary"
                size="md"
                leftIcon={<Plus className="h-4 w-4" />}
                rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
              >
                New Credit Assessment
              </Button>
            </Link>
          </div>
        </Card>

        {/* KPI Grid */}
        <section aria-label="Key performance indicators">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {dataset.kpis.map((metric) => (
              <KpiCard key={metric.id} metric={metric} />
            ))}
          </div>
        </section>

        {/* Charts Row: Assessment Statistics + Risk Distribution */}
        <section
          aria-label="Assessment and risk analytics"
          className="grid grid-cols-1 lg:grid-cols-12 gap-6"
        >
          <div className="lg:col-span-8">
            <AssessmentStatsChart
              weeklyData={dataset.weeklyStats}
              monthlyData={dataset.monthlyStats}
            />
          </div>
          <div className="lg:col-span-4">
            <RiskDistributionChart items={dataset.riskDistribution} />
          </div>
        </section>

        {/* Bottom Row: Loan Status Overview + Notifications */}
        <section
          aria-label="Loan status overview and notifications"
          className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start"
        >
          <div className="xl:col-span-8">
            <LoanStatusOverview records={dataset.recentLoans} />
          </div>
          <div className="xl:col-span-4">
            <NotificationsPanel
              notifications={notifications}
              onMarkAllRead={markAllNotificationsRead}
            />
          </div>
        </section>
      </div>
    </WorkspaceShell>
  );
};
