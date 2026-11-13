// MOCK: All data in this file is simulated for demonstration purposes.
// See docs/MOCK_AUDIT.md for a full list of mocked behaviors.

import { User, BankAssessment } from '../types/auth';
import { BANKS } from '../config/banks';

export const REGISTERED_BANKS = BANKS;

// MOCK: Demo employee accounts — passwords are for sandbox demonstration only.
// Only employee role exists in Avenor v2.
export const INITIAL_USERS: (User & { passwordHash: string })[] = [
  {
    id: 'user-emp-1',
    email: 'alex.morgan@meridianbank.example',
    fullName: 'Alex Morgan',
    role: 'employee',
    bankId: 'meridian',
    bankName: 'Meridian Bank',
    employeeId: 'MB-04821',
    avatar: 'AM',
    title: 'Senior Credit Risk Analyst',
    passwordHash: 'Passphrase@2026Secure!',
  },
  {
    id: 'user-emp-2',
    email: 'priya.narayanan@pinnacle.example',
    fullName: 'Priya Narayanan',
    role: 'employee',
    bankId: 'pinnacle',
    bankName: 'Pinnacle National Bank',
    employeeId: 'PNB-88421',
    avatar: 'PN',
    title: 'AVP — Commercial Underwriting',
    passwordHash: 'Passphrase@2026Secure!',
  },
  {
    id: 'user-emp-3',
    email: 'david.ross@harbortrust.example',
    fullName: 'David Ross',
    role: 'employee',
    bankId: 'harbor',
    bankName: 'Harbor Trust Bank',
    employeeId: 'HTB-12904',
    avatar: 'DR',
    title: 'Head of Credit Facilities',
    passwordHash: 'Passphrase@2026Secure!',
  },
  {
    id: 'user-emp-4',
    email: 'elena.vance@crestline.example',
    fullName: 'Elena Vance',
    role: 'employee',
    bankId: 'crestline',
    bankName: 'Crestline Bank',
    employeeId: 'CLB-55319',
    avatar: 'EV',
    title: 'Lead Risk Portfolio Officer',
    passwordHash: 'Passphrase@2026Secure!',
  },
];

// Bank-isolated assessment portfolios.
// Strict bank isolation guarantee: assessments for bank X are never visible to bank Y.
export const MOCK_ASSESSMENTS: BankAssessment[] = [
  // Meridian Bank Assessments
  {
    id: 'ASM-MB-101',
    bankId: 'meridian',
    applicantRef: 'AP-MB-7F31',
    applicantName: 'Apex Logistics Corp',
    loanProduct: 'Commercial Mortgages',
    loanAmount: '₹ 4,50,00,000',
    riskRating: 'Low risk',
    probability: '6.4%',
    ebmScore: 846,
    status: 'Completed',
    date: 'Nov 12, 2026',
  },
  {
    id: 'ASM-MB-102',
    bankId: 'meridian',
    applicantRef: 'AP-MB-9C24',
    applicantName: 'Zephyr Renewable Infra',
    loanProduct: 'SME Term Facility',
    loanAmount: '₹ 1,20,00,000',
    riskRating: 'Moderate',
    probability: '28.1%',
    ebmScore: 694,
    status: 'Pending review',
    date: 'Nov 12, 2026',
  },
  {
    id: 'ASM-MB-103',
    bankId: 'meridian',
    applicantRef: 'AP-MB-3B88',
    applicantName: 'Quantum Precision Tools',
    loanProduct: 'Trade Working Capital',
    loanAmount: '₹ 85,00,000',
    riskRating: 'High risk',
    probability: '71.5%',
    ebmScore: 548,
    status: 'Underwriting in progress',
    date: 'Nov 11, 2026',
  },
  {
    id: 'ASM-MB-104',
    bankId: 'meridian',
    applicantRef: 'AP-MB-5D04',
    applicantName: 'Paramount Polymers Ltd',
    loanProduct: 'Commercial Mortgages',
    loanAmount: '₹ 2,75,00,000',
    riskRating: 'Low risk',
    probability: '9.2%',
    ebmScore: 820,
    status: 'Completed',
    date: 'Nov 10, 2026',
  },

  // Pinnacle National Bank Assessments
  {
    id: 'ASM-PNB-201',
    bankId: 'pinnacle',
    applicantRef: 'AP-PNB-8H19',
    applicantName: 'Astra Health Devices',
    loanProduct: 'Corporate Asset Finance',
    loanAmount: '₹ 3,10,00,000',
    riskRating: 'Low risk',
    probability: '7.8%',
    ebmScore: 835,
    status: 'Completed',
    date: 'Nov 12, 2026',
  },
  {
    id: 'ASM-PNB-202',
    bankId: 'pinnacle',
    applicantRef: 'AP-PNB-4E90',
    applicantName: 'Kaveri Agro Tech',
    loanProduct: 'Retail Real Estate',
    loanAmount: '₹ 95,00,000',
    riskRating: 'Moderate',
    probability: '32.4%',
    ebmScore: 681,
    status: 'Pending review',
    date: 'Nov 11, 2026',
  },
  {
    id: 'ASM-PNB-203',
    bankId: 'pinnacle',
    applicantRef: 'AP-PNB-1A62',
    applicantName: 'Nexus Global Software',
    loanProduct: 'Syndicated Term Loans',
    loanAmount: '₹ 6,40,00,000',
    riskRating: 'Low risk',
    probability: '5.1%',
    ebmScore: 872,
    status: 'Completed',
    date: 'Nov 10, 2026',
  },

  // Harbor Trust Bank Assessments
  {
    id: 'ASM-HTB-301',
    bankId: 'harbor',
    applicantRef: 'AP-HTB-6K42',
    applicantName: 'Maritime Container Line',
    loanProduct: 'Bridge & Mezzanine Loans',
    loanAmount: '₹ 8,90,00,000',
    riskRating: 'Moderate',
    probability: '24.6%',
    ebmScore: 712,
    status: 'Completed',
    date: 'Nov 12, 2026',
  },
  {
    id: 'ASM-HTB-302',
    bankId: 'harbor',
    applicantRef: 'AP-HTB-2P18',
    applicantName: 'Blue Harbor Holdings',
    loanProduct: 'Institutional Wealth Credit',
    loanAmount: '₹ 12,00,00,000',
    riskRating: 'Low risk',
    probability: '4.8%',
    ebmScore: 884,
    status: 'Completed',
    date: 'Nov 11, 2026',
  },

  // Crestline Bank Assessments
  {
    id: 'ASM-CLB-401',
    bankId: 'crestline',
    applicantRef: 'AP-CLB-9W33',
    applicantName: 'Evergreen Solar Parks',
    loanProduct: 'Green Infrastructure Loans',
    loanAmount: '₹ 5,20,00,000',
    riskRating: 'Low risk',
    probability: '8.1%',
    ebmScore: 830,
    status: 'Completed',
    date: 'Nov 12, 2026',
  },
  {
    id: 'ASM-CLB-402',
    bankId: 'crestline',
    applicantRef: 'AP-CLB-5R77',
    applicantName: 'Highland Dairy Farms',
    loanProduct: 'Agricultural Credit',
    loanAmount: '₹ 60,00,000',
    riskRating: 'Moderate',
    probability: '34.2%',
    ebmScore: 672,
    status: 'Pending review',
    date: 'Nov 10, 2026',
  },
];

// Bank-Level Data Isolation Query:
// Strict guarantee: queries always filter by bankId. One bank's data can never render for another bank.
export function getAssessmentsForBank(bankId: string): BankAssessment[] {
  if (!bankId) return [];
  return MOCK_ASSESSMENTS.filter((item) => item.bankId === bankId);
}
