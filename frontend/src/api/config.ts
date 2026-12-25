/**
 * Centralized API configuration for the AVENOR frontend.
 *
 * In Vite development (`npm run dev`), when `VITE_API_BASE_URL` is unset,
 * requests default to same-origin relative paths (`/api/...`) so Vite's
 * `/api` proxy forwards them seamlessly to `http://127.0.0.1:8000`.
 * When `VITE_API_BASE_URL` is configured (or outside Vite dev), requests
 * target that explicit backend origin.
 */

export const DEFAULT_BACKEND_ORIGIN = 'http://127.0.0.1:8000';
export const DEFAULT_REQUEST_TIMEOUT_MS = 15_000;

function resolveApiBaseUrl(): string {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, '');
  }
  return import.meta.env.DEV ? '' : DEFAULT_BACKEND_ORIGIN;
}

export const API_BASE_URL = resolveApiBaseUrl();

export type QueryParamValue = string | number | boolean | null | undefined;

export function buildApiUrl(
  path: string,
  query?: Record<string, QueryParamValue>
): string {
  const normalizedPath = path.startsWith('http://') || path.startsWith('https://')
    ? path
    : `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;

  if (!query) {
    return normalizedPath;
  }

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && value !== '') {
      params.append(key, String(value));
    }
  }

  const queryString = params.toString();
  if (!queryString) {
    return normalizedPath;
  }

  return `${normalizedPath}${normalizedPath.includes('?') ? '&' : '?'}${queryString}`;
}
