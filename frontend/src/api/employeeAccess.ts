import type { AccountStatus, VerificationState } from '../types/auth';

export type VerificationCheckStatus =
  | 'pending'
  | 'in_review'
  | 'verified'
  | 'action_required'
  | 'failed';

export interface ActiveEmployeeAccessSubject {
  account_status?: AccountStatus;
  verification_status: VerificationState;
  email_verification_status: VerificationCheckStatus;
}

/** Resolve active sign-in eligibility with compatibility for legacy employee projections. */
export function isEligibleActiveEmployee(
  employee: ActiveEmployeeAccessSubject | null | undefined
): boolean {
  if (!employee) {
    return false;
  }
  const effectiveStatus: AccountStatus =
    employee.account_status ??
    (employee.verification_status === 'rejected'
      ? 'rejected'
      : employee.email_verification_status === 'verified'
      ? 'active'
      : 'pending_email_verification');

  return (
    effectiveStatus === 'active' &&
    employee.email_verification_status === 'verified' &&
    employee.verification_status !== 'rejected'
  );
}
