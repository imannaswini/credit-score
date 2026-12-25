import { apiGet, apiPost } from './client';
import { ApiClientError, isApiClientError } from './errors';
import type {
  AccountStatus,
  EmployeeDetailsForm,
  LivenessCheckResult,
  VerificationState,
} from '../types/auth';
import {
  isEligibleActiveEmployee,
  type VerificationCheckStatus,
} from './employeeAccess';

export { isEligibleActiveEmployee };
export type { VerificationCheckStatus };

export interface LivenessMetadataPayload {
  mode: 'camera' | 'guided_simulation' | null;
  camera_frame_captured: boolean;
  captured_at: string | null;
  face_centered: boolean;
  blink_verified: boolean;
  head_movement_verified: boolean;
}

export type EmployeeRegistrationPayload = {
  employee_id: string;
  full_name: string;
  bank_id: string;
  designation: string;
  department: string | null;
  branch_code: string;
  work_email: string;
  phone: string;
  password: string;
  confirm_password: string;
  liveness_metadata: LivenessMetadataPayload | null;
};

export interface ApiEmployeePublic {
  employee_id: string;
  full_name: string;
  bank_id: string;
  designation: string;
  department: string | null;
  branch_code: string;
  work_email: string;
  phone: string;
  account_status?: AccountStatus;
  verification_status: VerificationState;
  email_verification_status: VerificationCheckStatus;
  identity_verification_status: VerificationCheckStatus;
  liveness_verification_status: VerificationCheckStatus;
  face_match_verification_status: VerificationCheckStatus;
  work_id_verification_status: VerificationCheckStatus;
  created_at: string;
  updated_at: string;
}

export interface EmployeeRegistrationResponse {
  message: string;
  employee: ApiEmployeePublic;
}

export type OtpSendPayload = {
  bank_id: string;
  work_email: string;
  employee_id: string | null;
};

export interface OtpSendResponse {
  message: string;
  expires_in_seconds: number;
  cooldown_seconds: number;
  provider: string;
}

export type OtpVerifyPayload = {
  bank_id: string;
  work_email: string;
  otp_code: string;
  employee_id: string | null;
};

export interface OtpVerifyResponse {
  message: string;
  employee: ApiEmployeePublic;
}

export interface OtpErrorFeedback {
  title: string;
  message: string;
  retryAfterSeconds?: number;
}

export interface EmployeeLoginPayload {
  bank_id: string;
  identifier: string;
  password: string;
}

export interface AuthTokenResponse {
  access_token: string;
  refresh_token: string;
  token_type: string;
  expires_in_seconds: number;
  refresh_expires_in_seconds: number;
  employee: ApiEmployeePublic;
}

export interface LogoutResponse {
  message: string;
  revoked: boolean;
}

export interface PasswordResetRequestPayload {
  bank_id: string;
  work_email: string;
  employee_id: string;
}

export interface PasswordResetVerifyOtpPayload {
  bank_id: string;
  work_email: string;
  employee_id: string;
  otp_code: string;
}

export interface PasswordResetVerifyOtpResponse {
  message: string;
  reset_token: string;
  expires_in_seconds: number;
}

export interface PasswordResetConfirmPayload {
  bank_id: string;
  work_email: string;
  employee_id: string;
  reset_token: string;
  new_password: string;
  confirm_password: string;
}

export interface PasswordResetConfirmResponse {
  message: string;
}

export interface LoginErrorFeedback {
  title: string;
  message: string;
  isUnverified?: boolean;
  retryAfterSeconds?: number;
}

function toIsoTimestampOrNull(value?: string): string | null {
  if (!value) {
    return null;
  }
  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
}

export function buildRegistrationPayload(
  details: EmployeeDetailsForm,
  liveness?: LivenessCheckResult
): EmployeeRegistrationPayload {
  const trimmedDepartment = details.department.trim();

  return {
    employee_id: details.employeeId.trim(),
    full_name: details.fullName.trim(),
    bank_id: details.bankId.trim().toLowerCase(),
    designation: details.designation.trim(),
    department: trimmedDepartment ? trimmedDepartment : null,
    branch_code: details.branchCode.trim(),
    work_email: details.workEmail.trim().toLowerCase(),
    phone: details.phone.trim(),
    password: details.password,
    confirm_password: details.confirmPassword,
    liveness_metadata:
      liveness && liveness.completed
        ? {
            mode: liveness.mode,
            camera_frame_captured: Boolean(liveness.snapshotDataUrl),
            captured_at: toIsoTimestampOrNull(liveness.capturedAt),
            face_centered: liveness.checksPassed.faceCentered,
            blink_verified: liveness.checksPassed.blinkVerified,
            head_movement_verified: liveness.checksPassed.headMovementVerified,
          }
        : null,
  };
}

export async function registerEmployee(
  payload: EmployeeRegistrationPayload,
  signal?: AbortSignal
): Promise<EmployeeRegistrationResponse> {
  return apiPost<EmployeeRegistrationResponse>('/api/auth/register', payload, {
    signal,
  });
}

export async function sendEmailOtp(
  payload: OtpSendPayload,
  signal?: AbortSignal
): Promise<OtpSendResponse> {
  return apiPost<OtpSendResponse>('/api/auth/otp/send', payload, {
    signal,
  });
}

export async function verifyEmailOtp(
  payload: OtpVerifyPayload,
  signal?: AbortSignal
): Promise<OtpVerifyResponse> {
  return apiPost<OtpVerifyResponse>('/api/auth/otp/verify', payload, {
    signal,
  });
}

export async function loginEmployee(
  payload: EmployeeLoginPayload,
  signal?: AbortSignal
): Promise<AuthTokenResponse> {
  return apiPost<AuthTokenResponse>(
    '/api/auth/login',
    {
      bank_id: payload.bank_id.trim().toLowerCase(),
      identifier: payload.identifier.trim(),
      password: payload.password,
    },
    {
      signal,
      skipAuthRefresh: true,
    }
  );
}

export async function refreshAuthSession(
  refreshToken: string,
  signal?: AbortSignal
): Promise<AuthTokenResponse> {
  return apiPost<AuthTokenResponse>(
    '/api/auth/refresh',
    { refresh_token: refreshToken },
    {
      signal,
      skipAuthRefresh: true,
    }
  );
}

export async function logoutEmployee(
  params: { accessToken?: string | null; refreshToken?: string | null },
  signal?: AbortSignal
): Promise<LogoutResponse> {
  const headers: Record<string, string> = {};
  if (params.accessToken) {
    headers.Authorization = `Bearer ${params.accessToken}`;
  }
  return apiPost<LogoutResponse>(
    '/api/auth/logout',
    params.refreshToken ? { refresh_token: params.refreshToken } : {},
    {
      signal,
      headers,
      skipAuthRefresh: true,
    }
  );
}

export async function getCurrentEmployeeProfile(
  signal?: AbortSignal
): Promise<ApiEmployeePublic> {
  return apiGet<ApiEmployeePublic>('/api/auth/me', { signal });
}

export async function requestPasswordResetOtp(
  payload: PasswordResetRequestPayload,
  signal?: AbortSignal
): Promise<OtpSendResponse> {
  return apiPost<OtpSendResponse>(
    '/api/auth/forgot-password',
    {
      bank_id: payload.bank_id.trim().toLowerCase(),
      work_email: payload.work_email.trim().toLowerCase(),
      employee_id: payload.employee_id.trim().toUpperCase(),
    },
    {
      signal,
      skipAuthRefresh: true,
    }
  );
}

export async function verifyPasswordResetOtp(
  payload: PasswordResetVerifyOtpPayload,
  signal?: AbortSignal
): Promise<PasswordResetVerifyOtpResponse> {
  return apiPost<PasswordResetVerifyOtpResponse>(
    '/api/auth/forgot-password/verify-otp',
    {
      bank_id: payload.bank_id.trim().toLowerCase(),
      work_email: payload.work_email.trim().toLowerCase(),
      employee_id: payload.employee_id.trim().toUpperCase(),
      otp_code: payload.otp_code.trim(),
    },
    {
      signal,
      skipAuthRefresh: true,
    }
  );
}

export async function confirmPasswordReset(
  payload: PasswordResetConfirmPayload,
  signal?: AbortSignal
): Promise<PasswordResetConfirmResponse> {
  return apiPost<PasswordResetConfirmResponse>(
    '/api/auth/reset-password',
    {
      bank_id: payload.bank_id.trim().toLowerCase(),
      work_email: payload.work_email.trim().toLowerCase(),
      employee_id: payload.employee_id.trim().toUpperCase(),
      reset_token: payload.reset_token,
      new_password: payload.new_password,
      confirm_password: payload.confirm_password,
    },
    {
      signal,
      skipAuthRefresh: true,
    }
  );
}

export function formatLoginError(error: unknown): LoginErrorFeedback {
  if (!isApiClientError(error)) {
    return {
      title: 'Sign In Failed',
      message:
        error instanceof Error && error.message
          ? error.message
          : 'An unexpected error occurred while signing in.',
    };
  }

  if (error.kind === 'network' || error.kind === 'timeout') {
    return {
      title: 'Backend Unreachable',
      message: error.message,
    };
  }

  if (error.status === 403) {
    const needsEmail = error.message.toLowerCase().includes('email');
    return {
      title: needsEmail ? 'Work Email Verification Required' : 'Account Inactive or Restricted',
      message: error.message,
      isUnverified: needsEmail,
    };
  }

  if (error.status === 429) {
    const match = error.message.match(/wait\s+(\d+)\s+seconds/i);
    const retryAfterSeconds = match ? Number.parseInt(match[1], 10) : undefined;
    return {
      title: 'Sign-In Temporarily Locked',
      message: error.message,
      retryAfterSeconds:
        retryAfterSeconds !== undefined && !Number.isNaN(retryAfterSeconds)
          ? retryAfterSeconds
          : undefined,
    };
  }

  if (error.status === 422) {
    return {
      title: 'Invalid Credentials Format',
      message: formatValidationDetails(error),
    };
  }

  if (error.status === 503) {
    return {
      title: 'Authentication Service Unavailable',
      message:
        error.message ||
        'Authentication service configuration or database connectivity is currently unavailable.',
    };
  }

  return {
    title: 'Invalid Credentials',
    message: error.message || 'Invalid corporate credentials.',
  };
}

export function formatOtpError(error: unknown): OtpErrorFeedback {
  if (!isApiClientError(error)) {
    return {
      title: 'OTP Request Failed',
      message:
        error instanceof Error && error.message
          ? error.message
          : 'An unexpected error occurred while processing email verification.',
    };
  }

  if (error.kind === 'network' || error.kind === 'timeout') {
    return {
      title: 'Backend Unreachable',
      message: error.message,
    };
  }

  if (error.status === 429) {
    const match = error.message.match(/wait\s+(\d+)\s+seconds/i);
    const retryAfterSeconds = match ? Number.parseInt(match[1], 10) : undefined;
    return {
      title: 'Rate Limit Active',
      message: error.message,
      retryAfterSeconds:
        retryAfterSeconds !== undefined && !Number.isNaN(retryAfterSeconds)
          ? retryAfterSeconds
          : undefined,
    };
  }

  if (error.status === 422) {
    return {
      title: 'Invalid Verification Request',
      message: formatValidationDetails(error),
    };
  }

  if (error.status === 503) {
    return {
      title: 'Email Service Unavailable',
      message:
        error.message ||
        'Email verification service is currently unavailable. Please try again shortly.',
    };
  }

  if (error.status === 400) {
    return {
      title: 'Verification Failed',
      message: error.message || 'Invalid or expired verification code.',
    };
  }

  return {
    title: 'OTP Request Failed',
    message: error.message,
  };
}

export interface RegistrationErrorFeedback {
  title: string;
  message: string;
  conflictField?: 'employee_id' | 'work_email';
}

export function formatRegistrationError(error: unknown): RegistrationErrorFeedback {
  if (!isApiClientError(error)) {
    return {
      title: 'Registration Failed',
      message:
        error instanceof Error && error.message
          ? error.message
          : 'An unexpected error occurred while submitting registration.',
    };
  }

  if (error.kind === 'network' || error.kind === 'timeout') {
    return {
      title: 'Backend Unreachable',
      message: error.message,
    };
  }

  if (error.status === 409) {
    const lower = error.message.toLowerCase();
    const conflictField = lower.includes('work_email')
      ? 'work_email'
      : lower.includes('employee_id')
      ? 'employee_id'
      : undefined;

    return {
      title:
        conflictField === 'work_email'
          ? 'Corporate Email Already Registered'
          : conflictField === 'employee_id'
          ? 'Employee ID Already Registered'
          : 'Duplicate Employee Record',
      message: error.message,
      conflictField,
    };
  }

  if (error.status === 422) {
    return {
      title: 'Validation Error',
      message: formatValidationDetails(error),
    };
  }

  if (error.status === 503) {
    return {
      title: 'Service Temporarily Unavailable',
      message:
        error.message ||
        'The AVENOR database service is currently unavailable. Please retry shortly.',
    };
  }

  return {
    title: 'Registration Failed',
    message: error.message,
  };
}

function formatValidationDetails(error: ApiClientError): string {
  const details = error.details;
  if (details && typeof details === 'object' && 'detail' in details) {
    const rawDetail = (details as { detail?: unknown }).detail;
    if (Array.isArray(rawDetail) && rawDetail.length > 0) {
      const formatted = rawDetail
        .slice(0, 3)
        .map((item) => {
          if (typeof item === 'string') return item;
          if (item && typeof item === 'object') {
            const entry = item as { loc?: unknown[]; msg?: string };
            const field = Array.isArray(entry.loc)
              ? entry.loc.filter((part) => part !== 'body').join('.')
              : '';
            const msg = typeof entry.msg === 'string' ? entry.msg : 'Invalid value';
            return field ? `${field}: ${msg}` : msg;
          }
          return '';
        })
        .filter(Boolean);

      if (formatted.length > 0) {
        return formatted.join(' | ');
      }
    }
  }
  return error.message;
}
