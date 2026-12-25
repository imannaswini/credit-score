export interface BankInstitution {
  id: string;
  name: string;
  shortCode: string;
  emailDomain: string;
  headquarters: string;
}

export type IdentityDocumentType =
  | 'national_id'
  | 'passport'
  | 'drivers_license'
  | 'pan_card';

export type AccountStatus =
  | 'pending_email_verification'
  | 'active'
  | 'suspended'
  | 'disabled'
  | 'rejected';

export type VerificationState =
  | 'pending_review'
  | 'under_compliance_review'
  | 'action_required'
  | 'verified'
  | 'rejected';

export interface UploadedDocumentInfo {
  fileName: string;
  fileSizeBytes: number;
  fileType: string;
  previewUrl?: string;
  uploadedAt: string;
}

export interface EmployeeDetailsForm {
  fullName: string;
  bankId: string;
  employeeId: string;
  designation: string;
  department: string;
  branchCode: string;
  workEmail: string;
  phone: string;
  password: string;
  confirmPassword: string;
}

export interface EmployeeIdentityKyc {
  documentType: IdentityDocumentType;
  documentNumber: string;
  frontDocument: UploadedDocumentInfo | null;
  backDocument: UploadedDocumentInfo | null;
}

export interface LivenessCheckResult {
  completed: boolean;
  capturedAt?: string;
  snapshotDataUrl?: string;
  mode: 'camera' | 'guided_simulation';
  checksPassed: {
    faceCentered: boolean;
    blinkVerified: boolean;
    headMovementVerified: boolean;
  };
}

export interface EmployeeWorkIdInfo {
  workIdCard: UploadedDocumentInfo | null;
  badgeNumber: string;
  issueYear: string;
}

export interface VerificationPillarStatus {
  id: string;
  label: string;
  description: string;
  status: 'completed' | 'in_review' | 'action_needed' | 'failed';
  updatedAt: string;
}
