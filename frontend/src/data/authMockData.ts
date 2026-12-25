import { BankInstitution, VerificationPillarStatus, VerificationState } from '../types/auth';

export const BANK_INSTITUTIONS: BankInstitution[] = [
  {
    id: 'meridian',
    name: 'Meridian Commercial Bank',
    shortCode: 'MCB',
    emailDomain: 'meridianbank.example',
    headquarters: 'Mumbai',
  },
  {
    id: 'pinnacle',
    name: 'Pinnacle National Bank',
    shortCode: 'PNB',
    emailDomain: 'pinnaclenational.example',
    headquarters: 'New Delhi',
  },
  {
    id: 'crestline',
    name: 'Crestline Corporate Bank',
    shortCode: 'CCB',
    emailDomain: 'crestlinebank.example',
    headquarters: 'Bengaluru',
  },
  {
    id: 'harbor',
    name: 'Harbor Trust & Credit',
    shortCode: 'HTC',
    emailDomain: 'harbortrust.example',
    headquarters: 'Chennai',
  },
];

export const EMPLOYEE_DESIGNATIONS: string[] = [
  'Credit Risk Analyst',
  'Senior Underwriter',
  'Relationship Manager — Retail & MSME',
  'Credit Committee Approver',
  'Branch Credit Manager',
  'Risk & Compliance Officer',
];

export const IDENTITY_DOC_OPTIONS = [
  { value: 'national_id', label: 'Aadhaar / National Identity Card' },
  { value: 'passport', label: 'Passport' },
  { value: 'drivers_license', label: "Driver's License" },
  { value: 'pan_card', label: 'PAN Card' },
] as const;

export const DEMO_VERIFICATION_PROFILES: Record<
  VerificationState,
  {
    title: string;
    subtitle: string;
    referenceId: string;
    officerName: string;
    bankName: string;
    designation: string;
    workEmail: string;
    reviewerNote: string;
    pillars: VerificationPillarStatus[];
  }
> = {
  pending_review: {
    title: 'Registration Submitted — Awaiting Initial Review',
    subtitle:
      'Your corporate credentials and employee digital KYC packet have been queued for institutional compliance verification.',
    referenceId: 'EMP-KYC-2026-0842',
    officerName: 'Ananya Deshmukh',
    bankName: 'Meridian Commercial Bank',
    designation: 'Senior Underwriter',
    workEmail: 'ananya.deshmukh@meridianbank.example',
    reviewerNote:
      'Estimated verification turnaround is 2–4 business hours during branch operating times.',
    pillars: [
      {
        id: 'details',
        label: 'Employee Directory Details',
        description: 'Employee ID MCB-4821 and branch code MUM-014 submitted.',
        status: 'completed',
        updatedAt: 'Today, 10:14 AM',
      },
      {
        id: 'identity',
        label: 'Identity Document Upload',
        description: 'Government identity front and back documents attached.',
        status: 'in_review',
        updatedAt: 'Today, 10:15 AM',
      },
      {
        id: 'liveness',
        label: 'Face Capture & Liveness Check',
        description: 'Facial liveness frames captured and queued for match.',
        status: 'in_review',
        updatedAt: 'Today, 10:16 AM',
      },
      {
        id: 'work_id',
        label: 'Employee Work ID Verification',
        description: 'Corporate badge awaiting HR directory cross-check.',
        status: 'in_review',
        updatedAt: 'Today, 10:17 AM',
      },
      {
        id: 'email_otp',
        label: 'Work Email OTP Verification',
        description: 'Corporate domain ownership confirmed via OTP.',
        status: 'completed',
        updatedAt: 'Today, 10:18 AM',
      },
    ],
  },
  under_compliance_review: {
    title: 'Under Institutional Compliance Review',
    subtitle:
      'An internal compliance officer is validating your work ID badge against bank HR records.',
    referenceId: 'EMP-KYC-2026-0819',
    officerName: 'Rohan Kulkarni',
    bankName: 'Pinnacle National Bank',
    designation: 'Credit Risk Analyst',
    workEmail: 'rohan.kulkarni@pinnaclenational.example',
    reviewerNote:
      'Corporate email and government ID checks passed. Awaiting final branch manager countersignature.',
    pillars: [
      {
        id: 'details',
        label: 'Employee Directory Details',
        description: 'HR designation and branch assignment matched.',
        status: 'completed',
        updatedAt: 'Yesterday, 04:20 PM',
      },
      {
        id: 'identity',
        label: 'Identity Document Upload',
        description: 'Document clarity and expiry check passed.',
        status: 'completed',
        updatedAt: 'Yesterday, 04:25 PM',
      },
      {
        id: 'liveness',
        label: 'Face Capture & Liveness Check',
        description: 'Biometric liveness confidence verified.',
        status: 'completed',
        updatedAt: 'Yesterday, 04:26 PM',
      },
      {
        id: 'work_id',
        label: 'Employee Work ID Verification',
        description: 'Pending secondary confirmation from branch HR desk.',
        status: 'in_review',
        updatedAt: 'Today, 09:05 AM',
      },
      {
        id: 'email_otp',
        label: 'Work Email OTP Verification',
        description: 'Verified corporate email token.',
        status: 'completed',
        updatedAt: 'Yesterday, 04:28 PM',
      },
    ],
  },
  action_required: {
    title: 'Additional Verification Required',
    subtitle:
      'Your employee Work ID upload could not be read clearly. Please upload an updated badge image to resume activation.',
    referenceId: 'EMP-KYC-2026-0794',
    officerName: 'Meera Krishnan',
    bankName: 'Crestline Corporate Bank',
    designation: 'Branch Credit Manager',
    workEmail: 'meera.krishnan@crestlinebank.example',
    reviewerNote:
      'Reviewer Remark: Employee badge number on the uploaded Work ID card is partially obscured by glare. Re-upload a clear front image.',
    pillars: [
      {
        id: 'details',
        label: 'Employee Directory Details',
        description: 'Directory details confirmed.',
        status: 'completed',
        updatedAt: 'Dec 08, 02:10 PM',
      },
      {
        id: 'identity',
        label: 'Identity Document Upload',
        description: 'Government identity document verified.',
        status: 'completed',
        updatedAt: 'Dec 08, 02:12 PM',
      },
      {
        id: 'liveness',
        label: 'Face Capture & Liveness Check',
        description: 'Liveness check passed.',
        status: 'completed',
        updatedAt: 'Dec 08, 02:14 PM',
      },
      {
        id: 'work_id',
        label: 'Employee Work ID Verification',
        description: 'Glare detected over badge serial number. Re-upload required.',
        status: 'action_needed',
        updatedAt: 'Dec 09, 11:30 AM',
      },
      {
        id: 'email_otp',
        label: 'Work Email OTP Verification',
        description: 'Corporate email OTP verified.',
        status: 'completed',
        updatedAt: 'Dec 08, 02:16 PM',
      },
    ],
  },
  verified: {
    title: 'Employee Credentials Verified & Active',
    subtitle:
      'Your corporate identity, digital KYC, and bank role permissions are active. You may proceed to the underwriting workspace.',
    referenceId: 'EMP-KYC-2026-0711',
    officerName: 'Vikramaditya Nair',
    bankName: 'Meridian Commercial Bank',
    designation: 'Credit Committee Approver',
    workEmail: 'v.nair@meridianbank.example',
    reviewerNote:
      'Full underwriting, customer onboarding, and final credit decision permissions are enabled.',
    pillars: [
      {
        id: 'details',
        label: 'Employee Directory Details',
        description: 'Authorized officer profile active.',
        status: 'completed',
        updatedAt: 'Dec 05, 09:40 AM',
      },
      {
        id: 'identity',
        label: 'Identity Document Upload',
        description: 'Identity verification completed.',
        status: 'completed',
        updatedAt: 'Dec 05, 09:42 AM',
      },
      {
        id: 'liveness',
        label: 'Face Capture & Liveness Check',
        description: 'Facial liveness matched.',
        status: 'completed',
        updatedAt: 'Dec 05, 09:44 AM',
      },
      {
        id: 'work_id',
        label: 'Employee Work ID Verification',
        description: 'Institutional badge MCB-1094 confirmed.',
        status: 'completed',
        updatedAt: 'Dec 05, 10:12 AM',
      },
      {
        id: 'email_otp',
        label: 'Work Email OTP Verification',
        description: 'Work email verified.',
        status: 'completed',
        updatedAt: 'Dec 05, 09:45 AM',
      },
    ],
  },
  rejected: {
    title: 'Verification Request Declined',
    subtitle:
      'Access could not be authorized because the submitted employee ID and institutional email domain could not be corroborated.',
    referenceId: 'EMP-KYC-2026-0658',
    officerName: 'Siddharth Rao',
    bankName: 'Harbor Trust & Credit',
    designation: 'Credit Risk Analyst',
    workEmail: 'siddharth.rao@external-mail.example',
    reviewerNote:
      'Corporate policy requires an active bank-issued email domain and matching HR badge record. Contact your bank IT security desk.',
    pillars: [
      {
        id: 'details',
        label: 'Employee Directory Details',
        description: 'Employee ID not found in branch roster.',
        status: 'failed',
        updatedAt: 'Dec 03, 03:00 PM',
      },
      {
        id: 'identity',
        label: 'Identity Document Upload',
        description: 'Document submitted.',
        status: 'completed',
        updatedAt: 'Dec 03, 03:02 PM',
      },
      {
        id: 'liveness',
        label: 'Face Capture & Liveness Check',
        description: 'Liveness completed.',
        status: 'completed',
        updatedAt: 'Dec 03, 03:04 PM',
      },
      {
        id: 'work_id',
        label: 'Employee Work ID Verification',
        description: 'Badge verification failed HR cross-check.',
        status: 'failed',
        updatedAt: 'Dec 03, 04:15 PM',
      },
      {
        id: 'email_otp',
        label: 'Work Email OTP Verification',
        description: 'Non-institutional domain flagged.',
        status: 'failed',
        updatedAt: 'Dec 03, 04:15 PM',
      },
    ],
  },
};
