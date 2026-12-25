import { apiGet } from './client';
import { ApiClientError, isApiClientError } from './errors';

export interface DefaultModelsHealthResponse {
  status: string;
  version: string;
  models_loaded: {
    catboost: boolean;
    ebm: boolean;
    numerical_imputer?: boolean;
    categorical_imputer?: boolean;
    [key: string]: boolean | undefined;
  };
  feature_count: number;
  features: string[];
  environment?: string;
  error?: string;
}

export interface DatabaseHealthResponse {
  status: 'healthy' | 'disconnected' | 'unconfigured' | 'degraded' | string;
  connected: boolean;
  database: string;
  driver: string;
  ping_ms?: number;
  ok?: number;
  error?: string;
  message: string;
}

export interface ExperimentalNotice {
  experimental_status: string;
  intended_use: string;
  dominant_rule_warning: string;
  fairness_limitations: Record<string, unknown>;
}

export interface LoanApprovalHealthResponse {
  status: string;
  task_type: 'historical_loan_approval_classification';
  is_default_prediction: false;
  models_loaded: {
    catboost_approval: boolean;
    ebm_approval: boolean;
    numerical_imputer: boolean;
    categorical_imputer: boolean;
    [key: string]: boolean;
  };
  feature_count: number;
  features: string[];
  experimental_notice: ExperimentalNotice;
}

export interface HealthProbeOutcome<T> {
  ok: boolean;
  data: T | null;
  error: ApiClientError | null;
}

export interface BackendSystemHealthSummary {
  defaultModels: HealthProbeOutcome<DefaultModelsHealthResponse>;
  database: HealthProbeOutcome<DatabaseHealthResponse>;
  loanApproval: HealthProbeOutcome<LoanApprovalHealthResponse>;
}

/**
 * Checks US Mortgage Default ML readiness (`GET /api/health`).
 */
export function getMlHealth(
  signal?: AbortSignal
): Promise<DefaultModelsHealthResponse> {
  return apiGet<DefaultModelsHealthResponse>('/api/health', { signal });
}

/**
 * Checks MongoDB Atlas connectivity and ping latency (`GET /api/database/health`).
 */
export function getDatabaseHealth(
  signal?: AbortSignal
): Promise<DatabaseHealthResponse> {
  return apiGet<DatabaseHealthResponse>('/api/database/health', { signal });
}

/**
 * Checks Indian Historical Loan Approval benchmark ML readiness (`GET /api/loan-approval/health`).
 */
export function getLoanApprovalHealth(
  signal?: AbortSignal
): Promise<LoanApprovalHealthResponse> {
  return apiGet<LoanApprovalHealthResponse>('/api/loan-approval/health', { signal });
}

function toOutcome<T>(
  settled: PromiseSettledResult<T>,
  endpoint: string
): HealthProbeOutcome<T> {
  if (settled.status === 'fulfilled') {
    return { ok: true, data: settled.value, error: null };
  }
  const err = isApiClientError(settled.reason)
    ? settled.reason
    : new ApiClientError({
        kind: 'network',
        endpoint,
        message:
          settled.reason instanceof Error
            ? settled.reason.message
            : 'Health check failed.',
        cause: settled.reason,
      });

  return { ok: false, data: null, error: err };
}

/**
 * Probes all three backend health endpoints in parallel without failing if one subsystem is offline.
 */
export async function checkAllBackendHealth(
  signal?: AbortSignal
): Promise<BackendSystemHealthSummary> {
  const [defaultRes, dbRes, approvalRes] = await Promise.allSettled([
    getMlHealth(signal),
    getDatabaseHealth(signal),
    getLoanApprovalHealth(signal),
  ]);

  return {
    defaultModels: toOutcome(defaultRes, '/api/health'),
    database: toOutcome(dbRes, '/api/database/health'),
    loanApproval: toOutcome(approvalRes, '/api/loan-approval/health'),
  };
}
