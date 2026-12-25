import {
  DEFAULT_REQUEST_TIMEOUT_MS,
  QueryParamValue,
  buildApiUrl,
} from './config';
import { ApiClientError, extractFastApiErrorMessage } from './errors';

export type ApiBody =
  | BodyInit
  | Record<string, unknown>
  | unknown[]
  | null
  | undefined;

export interface ApiRequestOptions
  extends Omit<RequestInit, 'body' | 'headers'> {
  query?: Record<string, QueryParamValue>;
  body?: ApiBody;
  headers?: HeadersInit;
  timeoutMs?: number;
  skipAuthRefresh?: boolean;
}

type DefaultHeaderProvider = () => Record<string, string>;
type UnauthorizedRefreshHandler = () => Promise<boolean>;

let defaultHeaderProvider: DefaultHeaderProvider | null = null;
let unauthorizedRefreshHandler: UnauthorizedRefreshHandler | null = null;

/**
 * Allows future modules (e.g. auth) to inject default request headers
 * such as Authorization without altering individual API calls.
 */
export function registerDefaultHeaderProvider(
  provider: DefaultHeaderProvider | null
): void {
  defaultHeaderProvider = provider;
}

/**
 * Registers a single-flight session refresh callback invoked once when an
 * authenticated request returns HTTP 401.
 */
export function registerUnauthorizedRefreshHandler(
  handler: UnauthorizedRefreshHandler | null
): void {
  unauthorizedRefreshHandler = handler;
}

function isRawBodyInit(value: unknown): value is BodyInit {
  return (
    typeof value === 'string' ||
    value instanceof FormData ||
    value instanceof Blob ||
    value instanceof URLSearchParams ||
    value instanceof ArrayBuffer ||
    ArrayBuffer.isView(value) ||
    (typeof ReadableStream !== 'undefined' && value instanceof ReadableStream)
  );
}

function isFormDataBody(value: unknown): value is FormData {
  return typeof FormData !== 'undefined' && value instanceof FormData;
}

function buildRequestHeaders(
  customHeaders: HeadersInit | undefined,
  body: ApiBody,
  isSerializedJson: boolean
): Headers {
  const headers = new Headers({
    Accept: 'application/json',
  });

  if (defaultHeaderProvider) {
    const dynamicHeaders = defaultHeaderProvider();
    for (const [key, val] of Object.entries(dynamicHeaders)) {
      if (val) {
        headers.set(key, val);
      }
    }
  }

  if (customHeaders) {
    const incoming = new Headers(customHeaders);
    incoming.forEach((value, key) => {
      headers.set(key, value);
    });
  }

  // Never force Content-Type on FormData so the browser supplies the multipart boundary.
  if (isFormDataBody(body)) {
    headers.delete('Content-Type');
  } else if (isSerializedJson && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  return headers;
}

async function parseResponsePayload(response: Response): Promise<unknown> {
  if (response.status === 204 || response.status === 205) {
    return undefined;
  }

  const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
  const rawText = await response.text();

  if (!rawText) {
    return undefined;
  }

  if (contentType.includes('application/json') || contentType.includes('+json')) {
    try {
      return JSON.parse(rawText);
    } catch (cause) {
      throw new ApiClientError({
        kind: 'parse',
        endpoint: response.url,
        status: response.status,
        statusText: response.statusText,
        message: 'Received malformed JSON response from backend.',
        cause,
      });
    }
  }

  // Fallback: attempt JSON parse if body looks like JSON, otherwise return text
  const trimmed = rawText.trim();
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return rawText;
    }
  }

  return rawText;
}

export interface BinaryDownloadResult {
  blob: Blob;
  contentType: string;
  filename: string | null;
  contentLength: number | null;
}

function parseContentDispositionFilename(headerValue: string | null): string | null {
  if (!headerValue) {
    return null;
  }
  const utf8Match = /filename\*=UTF-8''([^;]+)/i.exec(headerValue);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      return utf8Match[1].trim();
    }
  }
  const basicMatch = /filename="?([^";]+)"?/i.exec(headerValue);
  return basicMatch?.[1]?.trim() || null;
}

async function executeAuthorizedFetch(
  path: string,
  options: ApiRequestOptions = {}
): Promise<Response> {
  const {
    query,
    body,
    headers: customHeaders,
    timeoutMs = DEFAULT_REQUEST_TIMEOUT_MS,
    signal: callerSignal,
    method = 'GET',
    skipAuthRefresh = false,
    ...restInit
  } = options;

  const url = buildApiUrl(path, query);
  let requestBody: BodyInit | undefined;
  let isSerializedJson = false;

  if (body !== undefined && body !== null) {
    if (isRawBodyInit(body)) {
      requestBody = body;
    } else {
      requestBody = JSON.stringify(body);
      isSerializedJson = true;
    }
  }

  const headers = buildRequestHeaders(customHeaders, body, isSerializedJson);

  const timeoutController = new AbortController();
  let timedOut = false;

  const onCallerAbort = () => {
    timeoutController.abort();
  };

  if (callerSignal) {
    if (callerSignal.aborted) {
      timeoutController.abort();
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true });
    }
  }

  const timeoutHandle =
    timeoutMs > 0
      ? window.setTimeout(() => {
          timedOut = true;
          timeoutController.abort();
        }, timeoutMs)
      : undefined;

  let response: Response;
  try {
    response = await fetch(url, {
      ...restInit,
      method,
      headers,
      body: requestBody,
      signal: timeoutController.signal,
    });
  } catch (cause) {
    if (timedOut) {
      throw new ApiClientError({
        kind: 'timeout',
        endpoint: url,
        message: `Request to ${path} timed out after ${timeoutMs}ms.`,
        cause,
      });
    }

    const callerAborted =
      Boolean(callerSignal?.aborted) ||
      (cause instanceof Error && cause.name === 'AbortError');

    if (callerAborted) {
      throw new ApiClientError({
        kind: 'aborted',
        endpoint: url,
        message: `Request to ${path} was cancelled.`,
        cause,
      });
    }

    throw new ApiClientError({
      kind: 'network',
      endpoint: url,
      message: `Unable to reach AVENOR backend at ${url}. Verify the FastAPI server is running.`,
      cause,
    });
  } finally {
    if (timeoutHandle !== undefined) {
      window.clearTimeout(timeoutHandle);
    }
    if (callerSignal) {
      callerSignal.removeEventListener('abort', onCallerAbort);
    }
  }

  if (
    response.status === 401 &&
    !skipAuthRefresh &&
    unauthorizedRefreshHandler &&
    !path.startsWith('/api/auth/login') &&
    !path.startsWith('/api/auth/refresh') &&
    !path.startsWith('/api/auth/logout') &&
    !path.startsWith('/api/auth/register') &&
    !path.startsWith('/api/auth/otp/') &&
    !path.startsWith('/api/auth/forgot-password') &&
    !path.startsWith('/api/auth/reset-password')
  ) {
    const refreshed = await unauthorizedRefreshHandler();
    if (refreshed) {
      return executeAuthorizedFetch(path, {
        ...options,
        skipAuthRefresh: true,
      });
    }
  }

  return response;
}

export async function apiRequest<TResponse>(
  path: string,
  options: ApiRequestOptions = {}
): Promise<TResponse> {
  const url = buildApiUrl(path, options.query);
  const response = await executeAuthorizedFetch(path, options);
  const payload = await parseResponsePayload(response);

  if (!response.ok) {
    const fallbackMsg = `HTTP ${response.status} ${response.statusText || 'Error'} on ${path}`;
    throw new ApiClientError({
      kind: 'http',
      endpoint: url,
      status: response.status,
      statusText: response.statusText,
      details: payload,
      message: extractFastApiErrorMessage(payload, fallbackMsg),
    });
  }

  return payload as TResponse;
}

export async function apiDownloadBlob(
  path: string,
  options: Omit<ApiRequestOptions, 'method' | 'body'> = {}
): Promise<BinaryDownloadResult> {
  const url = buildApiUrl(path, options.query);
  const customHeaders = new Headers(options.headers);
  if (!customHeaders.has('Accept')) {
    customHeaders.set('Accept', 'application/pdf,image/*,application/octet-stream,*/*');
  }

  const response = await executeAuthorizedFetch(path, {
    ...options,
    method: 'GET',
    headers: customHeaders,
  });

  if (!response.ok) {
    const errorPayload = await parseResponsePayload(response);
    const fallbackMsg = `HTTP ${response.status} ${response.statusText || 'Error'} on ${path}`;
    throw new ApiClientError({
      kind: 'http',
      endpoint: url,
      status: response.status,
      statusText: response.statusText,
      details: errorPayload,
      message: extractFastApiErrorMessage(errorPayload, fallbackMsg),
    });
  }

  const blob = await response.blob();
  const lengthHeader = response.headers.get('content-length');
  const parsedLength = lengthHeader ? Number(lengthHeader) : null;

  return {
    blob,
    contentType:
      response.headers.get('content-type') ||
      blob.type ||
      'application/octet-stream',
    filename: parseContentDispositionFilename(
      response.headers.get('content-disposition')
    ),
    contentLength:
      parsedLength !== null && Number.isFinite(parsedLength) ? parsedLength : blob.size,
  };
}

export function apiGet<TResponse>(
  path: string,
  options?: Omit<ApiRequestOptions, 'method' | 'body'>
): Promise<TResponse> {
  return apiRequest<TResponse>(path, { ...options, method: 'GET' });
}

export function apiPost<TResponse>(
  path: string,
  body?: ApiBody,
  options?: Omit<ApiRequestOptions, 'method' | 'body'>
): Promise<TResponse> {
  return apiRequest<TResponse>(path, { ...options, method: 'POST', body });
}

export function apiPut<TResponse>(
  path: string,
  body?: ApiBody,
  options?: Omit<ApiRequestOptions, 'method' | 'body'>
): Promise<TResponse> {
  return apiRequest<TResponse>(path, { ...options, method: 'PUT', body });
}

export function apiPatch<TResponse>(
  path: string,
  body?: ApiBody,
  options?: Omit<ApiRequestOptions, 'method' | 'body'>
): Promise<TResponse> {
  return apiRequest<TResponse>(path, { ...options, method: 'PATCH', body });
}

export function apiDelete<TResponse>(
  path: string,
  options?: Omit<ApiRequestOptions, 'method'>
): Promise<TResponse> {
  return apiRequest<TResponse>(path, { ...options, method: 'DELETE' });
}

/**
 * Convenience helper for multipart/form-data uploads (e.g. KYC or borrower documents).
 * Passes FormData directly without forcing Content-Type: application/json.
 */
export function apiUpload<TResponse>(
  path: string,
  formData: FormData,
  options?: Omit<ApiRequestOptions, 'method' | 'body'>
): Promise<TResponse> {
  return apiRequest<TResponse>(path, {
    ...options,
    method: 'POST',
    body: formData,
  });
}
