// Avenor Institutional Applicant & Customer Profile Types
// Used across underwriter search, verification, and credit facility assessment workflows.

export interface Applicant {
  id: string; // e.g. 'AP-MB-7F31'
  fullName: string;
  accountNumber: string;
  bankId: string;
  bankName: string;
  branchName: string;
  ifscCode: string;
  panNumber: string; // e.g. 'AAACB1234F'
  aadhaarToken?: string;
  age: number;
  monthlyIncome: number; // in INR (₹)
  existingMonthlyDebt: number; // in INR (₹)
  creditBureauScore: number; // 300–900
  bureauRating: 'Excellent' | 'Good' | 'Fair' | 'Poor';
  employmentType: 'Salaried Corporate' | 'Self-Employed Professional' | 'Business Owner / MSME' | 'Civil Services';
  relationshipYears: number;
  phone: string;
  email: string;
  city: string;
  isVerified: boolean;
}

