import type { OtpErrorFeedback, OtpSendResponse } from '../../api/authService';
import type { PasswordResetRequestPayload } from '../../api/authService';

export interface ForgotPasswordValidationError {
  title: string;
  message: string;
}

/** Validate Step 1 password-recovery inputs, enforcing explicit bank selection. */
export function validatePasswordResetRequestInput(input: {
  bankId: string;
  workEmail: string;
  employeeId: string;
}): ForgotPasswordValidationError | null {
  if (!input.bankId.trim()) {
    return {
      title: 'Bank Institution Required',
      message: 'Select the registered bank institution associated with your employee account.',
    };
  }
  if (!input.workEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.workEmail)) {
    return {
      title: 'Invalid Email Address',
      message: 'Enter your registered corporate work email.',
    };
  }
  if (!input.employeeId.trim()) {
    return {
      title: 'Employee ID Required',
      message: 'Enter your bank employee ID.',
    };
  }
  return null;
}

/** Normalize and build the POST /api/auth/forgot-password payload after validation. */
export function buildPasswordResetRequestPayload(input: {
  bankId: string;
  workEmail: string;
  employeeId: string;
}): PasswordResetRequestPayload {
  return {
    bank_id: input.bankId.trim().toLowerCase(),
    work_email: input.workEmail.trim().toLowerCase(),
    employee_id: input.employeeId.trim().toUpperCase(),
  };
}

/** Execute recovery OTP dispatch/resend: clear OTP only on success, preserve it on failure. */
export async function executeRecoveryOtpDispatch(params: {
  bankId: string;
  workEmail: string;
  employeeId: string;
  requestOtp: (payload: PasswordResetRequestPayload) => Promise<OtpSendResponse>;
  formatError: (error: unknown) => OtpErrorFeedback;
  onClearOtp: () => void;
  onDispatchMessage: (message: string) => void;
  onCooldown: (seconds: number) => void;
  onMoveToOtpStep: () => void;
  onFeedback: (feedback: OtpErrorFeedback | null) => void;
  onLoadingChange: (loading: boolean) => void;
}): Promise<boolean> {
  const validationError = validatePasswordResetRequestInput({
    bankId: params.bankId,
    workEmail: params.workEmail,
    employeeId: params.employeeId,
  });
  if (validationError) {
    params.onFeedback(validationError);
    return false;
  }

  params.onFeedback(null);
  params.onLoadingChange(true);
  try {
    const response = await params.requestOtp(
      buildPasswordResetRequestPayload({
        bankId: params.bankId,
        workEmail: params.workEmail,
        employeeId: params.employeeId,
      })
    );
    params.onClearOtp();
    params.onDispatchMessage(response.message);
    params.onCooldown(response.cooldown_seconds || 30);
    params.onMoveToOtpStep();
    return true;
  } catch (error) {
    const parsed = params.formatError(error);
    if (parsed.retryAfterSeconds) {
      params.onCooldown(parsed.retryAfterSeconds);
    }
    params.onFeedback(parsed);
    return false;
  } finally {
    params.onLoadingChange(false);
  }
}
