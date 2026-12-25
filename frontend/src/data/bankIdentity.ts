import type { ApiEmployeePublic } from '../api/authService';
import { isEligibleActiveEmployee } from '../api/employeeAccess';
import type { EmployeeSessionProfile } from '../types/dashboard';

export type CanonicalBankId = 'meridian' | 'pinnacle' | 'crestline' | 'harbor';

export interface AuthoritativeBankIdentity {
  bankId: CanonicalBankId;
  bankName: string;
  shortCode: 'MCB' | 'PNB' | 'CCB' | 'HTC';
  accentLabel: string;
  headquarters: string;
  defaultBranchName: string;
  defaultDepartment: string;
}

export const AUTHORITATIVE_BANK_REGISTRY: Record<
  CanonicalBankId,
  AuthoritativeBankIdentity
> = {
  meridian: {
    bankId: 'meridian',
    bankName: 'Meridian Commercial Bank',
    shortCode: 'MCB',
    accentLabel: 'Corporate & Retail Credit Division',
    headquarters: 'Mumbai',
    defaultBranchName: 'Mumbai Nariman Point',
    defaultDepartment: 'Retail & MSME Credit',
  },
  pinnacle: {
    bankId: 'pinnacle',
    bankName: 'Pinnacle National Bank',
    shortCode: 'PNB',
    accentLabel: 'Institutional Lending & Risk Desk',
    headquarters: 'New Delhi',
    defaultBranchName: 'New Delhi Connaught Place',
    defaultDepartment: 'Central Underwriting Hub',
  },
  crestline: {
    bankId: 'crestline',
    bankName: 'Crestline Corporate Bank',
    shortCode: 'CCB',
    accentLabel: 'Corporate & Treasury Underwriting',
    headquarters: 'Bengaluru',
    defaultBranchName: 'Bengaluru MG Road',
    defaultDepartment: 'Enterprise & Mid-Market Credit',
  },
  harbor: {
    bankId: 'harbor',
    bankName: 'Harbor Trust & Credit',
    shortCode: 'HTC',
    accentLabel: 'Commercial & Retail Credit Desk',
    headquarters: 'Chennai',
    defaultBranchName: 'Chennai Anna Salai',
    defaultDepartment: 'Southern Regional Underwriting',
  },
};

export type BankIdentityResolution =
  | { status: 'unauthenticated'; identity: null; errorMessage: null }
  | { status: 'invalid_bank'; identity: null; errorMessage: string; rawBankId: string }
  | { status: 'resolved'; identity: AuthoritativeBankIdentity; errorMessage: null };

export function normalizeCanonicalBankId(rawBankId: unknown): CanonicalBankId | null {
  if (typeof rawBankId !== 'string') {
    return null;
  }
  const normalized = rawBankId.trim().toLowerCase();
  if (
    normalized === 'meridian' ||
    normalized === 'pinnacle' ||
    normalized === 'crestline' ||
    normalized === 'harbor'
  ) {
    return normalized;
  }
  return null;
}

export function resolveAuthoritativeBankIdentity(
  employee: ApiEmployeePublic | null | undefined
): BankIdentityResolution {
  if (!employee) {
    return {
      status: 'unauthenticated',
      identity: null,
      errorMessage: null,
    };
  }

  const canonicalBankId = normalizeCanonicalBankId(employee.bank_id);
  if (!canonicalBankId) {
    return {
      status: 'invalid_bank',
      identity: null,
      rawBankId: String(employee.bank_id ?? ''),
      errorMessage:
        'Your authenticated employee profile does not belong to a recognized bank institution. Sign out and authenticate with valid institutional credentials.',
    };
  }

  return {
    status: 'resolved',
    identity: AUTHORITATIVE_BANK_REGISTRY[canonicalBankId],
    errorMessage: null,
  };
}

function computeInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'AV';
  return parts
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('');
}

export function buildAuthenticatedEmployeeProfile(
  employee: ApiEmployeePublic,
  identity: AuthoritativeBankIdentity
): EmployeeSessionProfile {
  const branchCode = employee.branch_code?.trim() || `${identity.shortCode}-HQ`;
  const department = employee.department?.trim() || identity.defaultDepartment;
  return {
    employeeId: employee.employee_id,
    fullName: employee.full_name,
    designation: employee.designation,
    department,
    branchName: `${identity.headquarters} Branch`,
    branchCode,
    workEmail: employee.work_email,
    initials: computeInitials(employee.full_name),
    bankId: identity.bankId,
    kycVerified: isEligibleActiveEmployee(employee),
  };
}
