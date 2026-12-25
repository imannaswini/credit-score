export type ApiErrorKind = 'http' | 'network' | 'timeout' | 'parse' | 'aborted';

export interface ApiErrorOptions {
  kind: ApiErrorKind;
  endpoint: string;
  message: string;
  status?: number;
  statusText?: string;
  details?: unknown;
  cause?: unknown;
}

export class ApiClientError extends Error {
  readonly kind: ApiErrorKind;
  readonly endpoint: string;
  readonly status?: number;
  readonly statusText?: string;
  readonly details?: unknown;

  constructor(options: ApiErrorOptions) {
    super(options.message);
    this.name = 'ApiClientError';
    this.kind = options.kind;
    this.endpoint = options.endpoint;
    this.status = options.status;
    this.statusText = options.statusText;
    this.details = options.details;
    if (options.cause !== undefined) {
      this.cause = options.cause;
    }
  }
}

export function isApiClientError(error: unknown): error is ApiClientError {
  return error instanceof ApiClientError;
}

export function isRequestAbortedError(error: unknown): boolean {
  if (isApiClientError(error) && error.kind === 'aborted') {
    return true;
  }
  return error instanceof Error && error.name === 'AbortError';
}

/**
 * Extracts a human-readable error message from FastAPI JSON error payloads
 * (including `{ detail: string }`, Pydantic 422 `{ detail: [...] }`, and `{ message }`).
 */
export function extractFastApiErrorMessage(
  payload: unknown,
  fallback: string
): string {
  if (!payload || typeof payload !== 'object') {
    return typeof payload === 'string' && payload.trim() ? payload.trim() : fallback;
  }

  const record = payload as Record<string, unknown>;

  if (typeof record.message === 'string' && record.message.trim()) {
    return record.message.trim();
  }

  if (typeof record.detail === 'string' && record.detail.trim()) {
    return record.detail.trim();
  }

  if (Array.isArray(record.detail) && record.detail.length > 0) {
    const first = record.detail[0];
    if (typeof first === 'string') return first;
    if (first && typeof first === 'object') {
      const item = first as Record<string, unknown>;
      const loc = Array.isArray(item.loc) ? item.loc.join('.') : '';
      const msg = typeof item.msg === 'string' ? item.msg : 'Validation error';
      return loc ? `${loc}: ${msg}` : msg;
    }
  }

  if (typeof record.error === 'string' && record.error.trim()) {
    return record.error.trim();
  }

  return fallback;
}
