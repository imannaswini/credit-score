// Avenor Authentication & Banking Types (v2)
// Platform scope: Single user role — verified bank employee.

export type UserRole = 'employee';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  bankId: string;
  bankName: string;
  employeeId: string;
  avatar?: string;
  title?: string;
}

export interface Bank {
  id: string;
  name: string;
  shortName: string;
  code: string;
  domain: string;
  accent: string;
  accentLight?: string;
  logoSvg?: string;
  hrmsPrefix: string;
  headquarters: string;
  category?: string;
  loanProducts?: string[];
}

export interface Stage1Verification {
  fullName: string;
  verificationToken: string;
  verifiedAt: string;
}

export interface BankAssessment {
  id: string;
  bankId: string;
  applicantRef: string;
  applicantName: string;
  loanProduct: string;
  loanAmount: string;
  riskRating: 'Low risk' | 'Moderate' | 'High risk' | 'Low' | 'Medium' | 'High';
  probability: string;
  ebmScore: number;
  riskScore100?: number;
  status: 'Completed' | 'Pending review' | 'Underwriting in progress' | 'Approved' | 'Rejected' | 'Further Review' | 'Further Inspection' | 'Approve' | 'Reject';
  date: string;
  decision?: 'Approved' | 'Rejected' | 'Further Review' | 'Further Inspection' | 'Approve' | 'Reject';
  decisionNotes?: string;
  decisionReason?: string;
  aiRecommendation?: 'Approve' | 'Reject' | 'Further Inspection';
  aiRecommendationReason?: string;
  assessedBy?: {
    employeeId: string;
    fullName: string;
    title: string;
  };
  timestamp?: string;
  accountNumber?: string;
  panNumber?: string;
  branchIfsc?: string;
  interestRate?: number;
  tenureMonths?: number;
  monthlyEmi?: string;
  policyEligible?: boolean;
}
