// Avenor Institutional Applicant & KYC Repository Service
// Powers underwriter search, customer lookup, and new applicant registration.
// Strictly respects institutional data isolation and bank-specific branch data.

import { Applicant } from '../types/applicant';

const APPLICANTS_STORAGE_KEY = 'avenor_institutional_applicants_v2';

export const INITIAL_APPLICANTS: Applicant[] = [
  // Meridian Bank
  {
    id: 'AP-MB-7F31',
    fullName: 'Apex Logistics Corp',
    accountNumber: '00291040003891',
    bankId: 'meridian',
    bankName: 'Meridian Bank',
    branchName: 'Financial District Corporate Branch',
    ifscCode: 'MBLR0001204',
    panNumber: 'AAACB1234F',
    aadhaarToken: 'XXXX-XXXX-9482',
    age: 38,
    monthlyIncome: 350000,
    existingMonthlyDebt: 45000,
    creditBureauScore: 785,
    bureauRating: 'Excellent',
    employmentType: 'Business Owner / MSME',
    relationshipYears: 6,
    phone: '+91 98201 44821',
    email: 'treasury@apexlogistics.example',
    city: 'Mumbai',
    isVerified: true,
  },
  {
    id: 'AP-MB-9C24',
    fullName: 'Vikram Malhotra',
    accountNumber: '00291020084712',
    bankId: 'meridian',
    bankName: 'Meridian Bank',
    branchName: 'Nariman Point Retail Branch',
    ifscCode: 'MBLR0001088',
    panNumber: 'BKLPM5541C',
    aadhaarToken: 'XXXX-XXXX-3319',
    age: 34,
    monthlyIncome: 145000,
    existingMonthlyDebt: 22000,
    creditBureauScore: 742,
    bureauRating: 'Good',
    employmentType: 'Salaried Corporate',
    relationshipYears: 4,
    phone: '+91 98190 77123',
    email: 'v.malhotra@techcorp.example',
    city: 'Mumbai',
    isVerified: true,
  },
  {
    id: 'AP-MB-5D04',
    fullName: 'Paramount Polymers Ltd',
    accountNumber: '00291040008819',
    bankId: 'meridian',
    bankName: 'Meridian Bank',
    branchName: 'Industrial Area Mid-Corporate Branch',
    ifscCode: 'MBLR0001402',
    panNumber: 'AABCP9012K',
    aadhaarToken: 'XXXX-XXXX-6104',
    age: 44,
    monthlyIncome: 520000,
    existingMonthlyDebt: 65000,
    creditBureauScore: 760,
    bureauRating: 'Good',
    employmentType: 'Business Owner / MSME',
    relationshipYears: 7,
    phone: '+91 98212 99014',
    email: 'accounts@paramountpolymers.example',
    city: 'Thane',
    isVerified: true,
  },
  {
    id: 'AP-MB-3B88',
    fullName: 'Sneha Kulkarni',
    accountNumber: '00291010049281',
    bankId: 'meridian',
    bankName: 'Meridian Bank',
    branchName: 'BKC Executive Branch',
    ifscCode: 'MBLR0001002',
    panNumber: 'CMKPK4490A',
    aadhaarToken: 'XXXX-XXXX-8820',
    age: 29,
    monthlyIncome: 95000,
    existingMonthlyDebt: 12000,
    creditBureauScore: 715,
    bureauRating: 'Good',
    employmentType: 'Salaried Corporate',
    relationshipYears: 3,
    phone: '+91 97690 12345',
    email: 'sneha.kulkarni@advisory.example',
    city: 'Mumbai',
    isVerified: true,
  },

  // Pinnacle National Bank
  {
    id: 'AP-PNB-8H19',
    fullName: 'Astra Health Devices',
    accountNumber: '50100249811209',
    bankId: 'pinnacle',
    bankName: 'Pinnacle National Bank',
    branchName: 'Connaught Place Commercial Branch',
    ifscCode: 'PNBL0003001',
    panNumber: 'AABCA8832L',
    aadhaarToken: 'XXXX-XXXX-7144',
    age: 41,
    monthlyIncome: 480000,
    existingMonthlyDebt: 50000,
    creditBureauScore: 775,
    bureauRating: 'Good',
    employmentType: 'Business Owner / MSME',
    relationshipYears: 5,
    phone: '+91 98110 55432',
    email: 'finance@astrahealth.example',
    city: 'New Delhi',
    isVerified: true,
  },
  {
    id: 'AP-PNB-1A62',
    fullName: 'Nexus Global Software',
    accountNumber: '50100892019482',
    bankId: 'pinnacle',
    bankName: 'Pinnacle National Bank',
    branchName: 'Cyber City Tech Branch',
    ifscCode: 'PNBL0003108',
    panNumber: 'AACCN4040J',
    aadhaarToken: 'XXXX-XXXX-9912',
    age: 39,
    monthlyIncome: 620000,
    existingMonthlyDebt: 70000,
    creditBureauScore: 792,
    bureauRating: 'Excellent',
    employmentType: 'Business Owner / MSME',
    relationshipYears: 6,
    phone: '+91 98101 22904',
    email: 'operations@nexusglobal.example',
    city: 'Gurugram',
    isVerified: true,
  },
  {
    id: 'AP-PNB-4E90',
    fullName: 'Rajesh Nambiar',
    accountNumber: '50100412893012',
    bankId: 'pinnacle',
    bankName: 'Pinnacle National Bank',
    branchName: 'Nehru Place Prime Branch',
    ifscCode: 'PNBL0003055',
    panNumber: 'DLKPN7731E',
    aadhaarToken: 'XXXX-XXXX-4402',
    age: 37,
    monthlyIncome: 135000,
    existingMonthlyDebt: 28000,
    creditBureauScore: 685,
    bureauRating: 'Fair',
    employmentType: 'Salaried Corporate',
    relationshipYears: 3,
    phone: '+91 98108 44321',
    email: 'r.nambiar@telecom.example',
    city: 'New Delhi',
    isVerified: true,
  },

  // Harbor Trust Bank
  {
    id: 'AP-HTB-6K42',
    fullName: 'Maritime Container Line',
    accountNumber: '11029482019481',
    bankId: 'harbor',
    bankName: 'Harbor Trust Bank',
    branchName: 'Harbor Port Gateway Branch',
    ifscCode: 'HTBL0004001',
    panNumber: 'AABCM6621R',
    aadhaarToken: 'XXXX-XXXX-5511',
    age: 46,
    monthlyIncome: 750000,
    existingMonthlyDebt: 110000,
    creditBureauScore: 755,
    bureauRating: 'Good',
    employmentType: 'Business Owner / MSME',
    relationshipYears: 8,
    phone: '+91 98400 99881',
    email: 'chartering@maritimecontainer.example',
    city: 'Chennai',
    isVerified: true,
  },
  {
    id: 'AP-HTB-2P18',
    fullName: 'Blue Harbor Holdings',
    accountNumber: '11029482017730',
    bankId: 'harbor',
    bankName: 'Harbor Trust Bank',
    branchName: 'Mount Road Private Banking Desk',
    ifscCode: 'HTBL0004020',
    panNumber: 'AABCB9902P',
    aadhaarToken: 'XXXX-XXXX-1120',
    age: 50,
    monthlyIncome: 920000,
    existingMonthlyDebt: 130000,
    creditBureauScore: 810,
    bureauRating: 'Excellent',
    employmentType: 'Business Owner / MSME',
    relationshipYears: 9,
    phone: '+91 98402 77112',
    email: 'portfolio@blueharbor.example',
    city: 'Chennai',
    isVerified: true,
  },

  // Crestline Bank
  {
    id: 'AP-CLB-9W33',
    fullName: 'Evergreen Solar Parks',
    accountNumber: '33091820491029',
    bankId: 'crestline',
    bankName: 'Crestline Bank',
    branchName: 'Green Tech Innovation Hub Branch',
    ifscCode: 'CLBL0005001',
    panNumber: 'AABCE4492M',
    aadhaarToken: 'XXXX-XXXX-8902',
    age: 38,
    monthlyIncome: 410000,
    existingMonthlyDebt: 40000,
    creditBureauScore: 770,
    bureauRating: 'Good',
    employmentType: 'Business Owner / MSME',
    relationshipYears: 4,
    phone: '+91 98800 66124',
    email: 'projects@evergreensolar.example',
    city: 'Bengaluru',
    isVerified: true,
  },
  {
    id: 'AP-CLB-5R77',
    fullName: 'Highland Dairy Farms',
    accountNumber: '33091820498812',
    bankId: 'crestline',
    bankName: 'Crestline Bank',
    branchName: 'Agri-Commercial Regional Centre',
    ifscCode: 'CLBL0005044',
    panNumber: 'AABCH7710T',
    aadhaarToken: 'XXXX-XXXX-4421',
    age: 43,
    monthlyIncome: 185000,
    existingMonthlyDebt: 25000,
    creditBureauScore: 710,
    bureauRating: 'Good',
    employmentType: 'Business Owner / MSME',
    relationshipYears: 5,
    phone: '+91 98804 11290',
    email: 'operations@highlanddairy.example',
    city: 'Mysuru',
    isVerified: true,
  },

  // Summit Trust
  {
    id: 'AP-SRB-1011',
    fullName: 'Quantum Precision Tools',
    accountNumber: '44019204910294',
    bankId: 'summit',
    bankName: 'Summit Trust',
    branchName: 'Kothrud Industrial Finance Branch',
    ifscCode: 'SRBL0006001',
    panNumber: 'AABCQ2201Q',
    aadhaarToken: 'XXXX-XXXX-6619',
    age: 42,
    monthlyIncome: 290000,
    existingMonthlyDebt: 38000,
    creditBureauScore: 698,
    bureauRating: 'Fair',
    employmentType: 'Business Owner / MSME',
    relationshipYears: 4,
    phone: '+91 98220 33901',
    email: 'plant@quantumpowertools.example',
    city: 'Pune',
    isVerified: true,
  },

  // Vanguard Mutual
  {
    id: 'AP-VMB-2022',
    fullName: 'Zephyr Renewable Infra',
    accountNumber: '88019284019283',
    bankId: 'vanguard',
    bankName: 'Vanguard Mutual',
    branchName: 'Community Credit Cooperative Branch',
    ifscCode: 'VMBL0007001',
    panNumber: 'AABCZ3391V',
    aadhaarToken: 'XXXX-XXXX-2244',
    age: 36,
    monthlyIncome: 240000,
    existingMonthlyDebt: 30000,
    creditBureauScore: 720,
    bureauRating: 'Good',
    employmentType: 'Business Owner / MSME',
    relationshipYears: 3,
    phone: '+91 98901 88204',
    email: 'accounts@zephyrinfra.example',
    city: 'Ahmedabad',
    isVerified: true,
  },
];

// Read applicants from local persistence or initialize
function getStoredApplicants(): Applicant[] {
  try {
    const raw = localStorage.getItem(APPLICANTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // fallback
  }
  return INITIAL_APPLICANTS;
}

function saveStoredApplicants(list: Applicant[]): void {
  try {
    localStorage.setItem(APPLICANTS_STORAGE_KEY, JSON.stringify(list));
  } catch {
    // Ignore quota errors
  }
}

/**
 * Searches for applicants matching Name, Account Number, Bank, Branch/IFSC, or PAN.
 * Scoped to the authenticated employee's bank by default for data isolation.
 */
export function searchApplicants(
  query: string,
  bankId?: string,
  allowCrossBankIfQueryProvided = false
): Applicant[] {
  const applicants = getStoredApplicants();
  const cleanQ = query.trim().toLowerCase();

  return applicants.filter((applicant) => {
    // If bank isolation applies and user did not explicitly search for a cross-bank PAN/Account
    if (bankId && !allowCrossBankIfQueryProvided && applicant.bankId !== bankId) {
      return false;
    }

    if (!cleanQ) {
      return bankId ? applicant.bankId === bankId : true;
    }

    const matchesName = applicant.fullName.toLowerCase().includes(cleanQ);
    const matchesAccount = applicant.accountNumber.toLowerCase().includes(cleanQ);
    const matchesBank = applicant.bankName.toLowerCase().includes(cleanQ);
    const matchesBranch = applicant.branchName.toLowerCase().includes(cleanQ);
    const matchesIfsc = applicant.ifscCode.toLowerCase().includes(cleanQ);
    const matchesPan = applicant.panNumber.toLowerCase().includes(cleanQ);
    const matchesRef = applicant.id.toLowerCase().includes(cleanQ);

    return (
      matchesName ||
      matchesAccount ||
      matchesBank ||
      matchesBranch ||
      matchesIfsc ||
      matchesPan ||
      matchesRef
    );
  });
}

/**
 * Fetch a single applicant by Reference ID or PAN
 */
export function getApplicantById(idOrPan: string): Applicant | undefined {
  const applicants = getStoredApplicants();
  const clean = idOrPan.trim().toLowerCase();
  return applicants.find(
    (a) => a.id.toLowerCase() === clean || a.panNumber.toLowerCase() === clean
  );
}

/**
 * Registers a new applicant into the institutional registry
 */
export function registerNewApplicant(
  data: {
    fullName: string;
    accountNumber: string;
    bankId: string;
    bankName: string;
    branchName: string;
    ifscCode: string;
    panNumber: string;
    age: number;
    monthlyIncome: number;
    existingMonthlyDebt: number;
    creditBureauScore: number;
    employmentType: Applicant['employmentType'];
    relationshipYears?: number;
    phone: string;
    email: string;
    city: string;
  }
): Applicant {
  const applicants = getStoredApplicants();
  const bankCode = data.bankId.substring(0, 3).toUpperCase();
  const randomSuffix = Math.floor(1000 + Math.random() * 9000);
  const newId = `AP-${bankCode}-${randomSuffix}`;

  let bureauRating: Applicant['bureauRating'] = 'Good';
  if (data.creditBureauScore >= 750) bureauRating = 'Excellent';
  else if (data.creditBureauScore >= 700) bureauRating = 'Good';
  else if (data.creditBureauScore >= 640) bureauRating = 'Fair';
  else bureauRating = 'Poor';

  const newApplicant: Applicant = {
    id: newId,
    fullName: data.fullName.trim(),
    accountNumber: data.accountNumber.trim(),
    bankId: data.bankId,
    bankName: data.bankName,
    branchName: data.branchName.trim(),
    ifscCode: data.ifscCode.trim().toUpperCase(),
    panNumber: data.panNumber.trim().toUpperCase(),
    aadhaarToken: `XXXX-XXXX-${Math.floor(1000 + Math.random() * 9000)}`,
    age: data.age,
    monthlyIncome: data.monthlyIncome,
    existingMonthlyDebt: data.existingMonthlyDebt,
    creditBureauScore: data.creditBureauScore,
    bureauRating,
    employmentType: data.employmentType,
    relationshipYears: data.relationshipYears || 1,
    phone: data.phone.trim(),
    email: data.email.trim(),
    city: data.city.trim(),
    isVerified: true,
  };

  const updated = [newApplicant, ...applicants];
  saveStoredApplicants(updated);
  return newApplicant;
}

