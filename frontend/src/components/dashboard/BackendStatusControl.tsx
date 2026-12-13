import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  Database,
  RefreshCw,
  Server,
  Terminal,
  XCircle,
} from 'lucide-react';
import {
  BackendSystemHealthSummary,
  checkAllBackendHealth,
} from '../../api/healthService';
import { Badge, Button } from '../ui';

const START_BACKEND_COMMAND = '.\\start-backend.ps1';

export const BackendStatusControl: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [isChecking, setIsChecking] = useState(false);
  const [copied, setCopied] = useState(false);
  const [summary, setSummary] = useState<BackendSystemHealthSummary | null>(null);

  const runHealthCheck = useCallback(async () => {
    setIsChecking(true);
    try {
      const result = await checkAllBackendHealth();
      setSummary(result);
    } finally {
      setIsChecking(false);
    }
  }, []);

  useEffect(() => {
    void runHealthCheck();
  }, [runHealthCheck]);

  const mlOnline = Boolean(summary?.defaultModels.ok);
  const approvalOnline = Boolean(summary?.loanApproval.ok);
  const dbConnected = Boolean(summary?.database.data?.connected);
  const apiReachable = mlOnline || approvalOnline || Boolean(summary?.database.data);

  const pillLabel = isChecking && !summary
    ? 'Checking Backend...'
    : apiReachable && dbConnected
    ? 'Backend & DB Online'
    : apiReachable
    ? 'Backend Online'
    : 'Backend Offline';

  const pillDotColor = isChecking && !summary
    ? 'bg-[#9A5B13]'
    : apiReachable && dbConnected
    ? 'bg-[#176944]'
    : apiReachable
    ? 'bg-[#14452F]'
    : 'bg-[#A93226]';

  const handleCopyCommand = async () => {
    try {
      await navigator.clipboard.writeText(START_BACKEND_COMMAND);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-2 rounded-full bg-surface border border-border-default hover:border-border-strong px-3 py-1.5 text-xs font-semibold text-ink-700 transition-all duration-150 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-forest-600"
        aria-label="Backend and ML connection status"
      >
        <span className={`h-2 w-2 rounded-full ring-2 ring-white ${pillDotColor}`} />
        <span className="hidden md:inline">{pillLabel}</span>
        <Server className="h-3.5 w-3.5 text-[#5A6962] md:hidden" />
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-2xl bg-white border border-[#E2DFD5] shadow-[0_10px_30px_rgba(17,28,23,0.12)] z-40 overflow-hidden">
          <div className="px-4 py-3 bg-[#F4F2EB] border-b border-[#E2DFD5] flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Server className="h-4 w-4 text-[#14452F]" />
              <span className="text-xs font-semibold text-[#111C17]">
                Backend &amp; ML Service Status
              </span>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void runHealthCheck()}
              isLoading={isChecking}
              leftIcon={!isChecking ? <RefreshCw className="h-3 w-3" /> : undefined}
            >
              Reconnect
            </Button>
          </div>

          <div className="p-4 space-y-3 text-xs">
            {/* US Default ML Engine */}
            <div className="rounded-xl border border-[#ECEAE2] bg-[#FAF9F5] p-3 flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <p className="font-semibold text-[#111C17]">
                  FastAPI ML Engine (/api/health)
                </p>
                <p className="text-[11px] text-[#5A6962]">
                  {mlOnline && summary?.defaultModels.data
                    ? `${summary.defaultModels.data.feature_count} features • CatBoost & EBM ready`
                    : summary?.defaultModels.error?.message || 'Service unreachable'}
                </p>
              </div>
              {mlOnline ? (
                <Badge tone="success">
                  <CheckCircle2 className="h-3 w-3" />
                  Online
                </Badge>
              ) : (
                <Badge tone="danger">
                  <XCircle className="h-3 w-3" />
                  Offline
                </Badge>
              )}
            </div>

            {/* Indian Loan Approval Benchmark */}
            <div className="rounded-xl border border-[#ECEAE2] bg-[#FAF9F5] p-3 flex items-start justify-between gap-2">
              <div className="space-y-0.5">
                <p className="font-semibold text-[#111C17]">
                  Loan Approval API (/api/loan-approval/health)
                </p>
                <p className="text-[11px] text-[#5A6962]">
                  {approvalOnline && summary?.loanApproval.data
                    ? `${summary.loanApproval.data.feature_count} features • Experimental benchmark`
                    : summary?.loanApproval.error?.message || 'Service unreachable'}
                </p>
              </div>
              {approvalOnline ? (
                <Badge tone="success">
                  <CheckCircle2 className="h-3 w-3" />
                  Online
                </Badge>
              ) : (
                <Badge tone="danger">
                  <XCircle className="h-3 w-3" />
                  Offline
                </Badge>
              )}
            </div>

            {/* MongoDB Atlas */}
            <div className="rounded-xl border border-[#ECEAE2] bg-[#FAF9F5] p-3 flex items-start justify-between gap-2">
              <div className="space-y-0.5 min-w-0">
                <p className="font-semibold text-[#111C17] flex items-center gap-1.5">
                  <Database className="h-3.5 w-3.5 text-[#14452F]" />
                  MongoDB Atlas (avenor_db)
                </p>
                <p className="text-[11px] text-[#5A6962] break-words">
                  {dbConnected && summary?.database.data
                    ? `Ping ${summary.database.data.ping_ms ?? 'OK'} ms`
                    : summary?.database.data?.message ||
                      (typeof summary?.database.error?.details === 'object' &&
                      summary.database.error.details !== null &&
                      'message' in summary.database.error.details
                        ? String(
                            (summary.database.error.details as Record<string, unknown>)
                              .message
                          )
                        : summary?.database.error?.message) ||
                      'Disconnected'}
                </p>
              </div>
              <Badge tone={dbConnected ? 'success' : 'warning'}>
                {dbConnected ? 'Connected' : 'Unavailable'}
              </Badge>
            </div>

            {/* Local Backend Start Helper */}
            <div className="rounded-xl border border-[#E2DFD5] bg-[#111C17] text-white p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-[#A7D7BE] flex items-center gap-1.5">
                  <Terminal className="h-3.5 w-3.5" />
                  Start Backend Locally (Port 8000)
                </span>
                <button
                  type="button"
                  onClick={() => void handleCopyCommand()}
                  className="inline-flex items-center gap-1 text-[11px] text-white/80 hover:text-white cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-[#A7D7BE]" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <code className="block font-['JetBrains_Mono',monospace] text-[11px] text-white/90">
                {START_BACKEND_COMMAND}
              </code>
              <p className="text-[10px] text-white/65">
                Vite proxies <code className="text-white/90">/api/*</code> to{' '}
                <code className="text-white/90">http://127.0.0.1:8000</code>.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
