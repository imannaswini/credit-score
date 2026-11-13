export type UserRole = 'employee' | 'admin' | 'superadmin';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  bankId?: string;
  bankName?: string;
  employeeId?: string;
  avatar?: string;
  title?: string;
}

export interface Bank {
  id: string;
  name: string;
  shortName: string;
  code: string;
  domain: string;
  primaryColor: string;
  accentColor: string;
  hrmsPrefix: string;
  headquarters: string;
  category: 'Public Sector' | 'Private Sector' | 'Foreign Bank';
}

export type RegistrationStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'RESUBMISSION_REQUIRED';

export interface RegistrationRecord {
  id: string; // e.g. "CR-REG-2026-8941"
  fullName: string;
  mobileNumber: string;
  aadhaarLast4: string;
  isAadhaarVerified: boolean;
  aadhaarVerifiedAt: string;

  bankId: string;
  bankName: string;
  workEmail: string;
  isEmailVerified: boolean;
  emailVerifiedAt: string;
  employeeId: string;

  idCardFileName: string;
  idCardPreviewUrl: string;
  ocrExtracted: {
    name: string;
    bankName: string;
    employeeId: string;
    department?: string;
    confidenceScore: number;
    nameMatches: boolean;
    idMatches: boolean;
    designation?: string;
  };
  recordMatchingStatus: 'EXACT_MATCH' | 'PARTIAL_MATCH' | 'NOT_FOUND';
  emailDomainStatus: 'VERIFIED' | 'MISMATCH';

  verificationAttempts: number; // up to 3 failed attempts before flagging
  status: RegistrationStatus;
  submittedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  adminComment?: string;
  rejectionReason?: string;
  resubmissionReason?: string;
}

export interface Stage1Data {
  fullName: string;
  mobileNumber: string;
  aadhaarNumber: string; // 12 digits
  isVerified: boolean;
  verifiedAt?: string;
}

