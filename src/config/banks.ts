// Avenor Partner Bank Registry — single source of truth for bank federation
// All institutions are purely fictional with generated vector marks and .example domains.
// Accents are strictly restrained to the blue / teal / gold institutional family (NO RED).

export interface BankConfig {
  id: string;
  name: string;
  shortName: string;
  code: string;
  domain: string;
  logoSvg: string; // Clean SVG path/mark
  accent: string;  // Bank theme accent (Blue / Teal / Gold)
  accentLight: string;
  category: 'Commercial Bank' | 'Federal Bank' | 'Trust Institution' | 'Credit Union';
  headquarters: string;
  hrmsPrefix: string;
  loanProducts: string[];
}

export const BANKS: BankConfig[] = [
  {
    id: 'meridian',
    name: 'Meridian Bank',
    shortName: 'Meridian',
    code: 'MB',
    domain: 'meridianbank.example',
    logoSvg: `<svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" rx="6" fill="#1F5EFF" fill-opacity="0.12"/><path d="M8 22V10L16 17L24 10V22M16 17V24" stroke="#1F5EFF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    accent: '#1F5EFF',
    accentLight: '#EBF1FF',
    category: 'Commercial Bank',
    headquarters: 'North Financial District',
    hrmsPrefix: 'MB',
    loanProducts: ['Commercial Mortgages', 'SME Term Facility', 'Trade Working Capital'],
  },
  {
    id: 'pinnacle',
    name: 'Pinnacle National Bank',
    shortName: 'Pinnacle',
    code: 'PNB',
    domain: 'pinnacle.example',
    logoSvg: `<svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" rx="6" fill="#13806B" fill-opacity="0.12"/><path d="M16 6L25 24H7L16 6Z" stroke="#13806B" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M16 14V24" stroke="#13806B" stroke-width="2" stroke-linecap="round"/></svg>`,
    accent: '#13806B',
    accentLight: '#E6F6F2',
    category: 'Commercial Bank',
    headquarters: 'Metropolitan Financial Hub',
    hrmsPrefix: 'PNB',
    loanProducts: ['Retail Real Estate', 'Corporate Asset Finance', 'Syndicated Term Loans'],
  },
  {
    id: 'harbor',
    name: 'Harbor Trust Bank',
    shortName: 'Harbor',
    code: 'HTB',
    domain: 'harbortrust.example',
    logoSvg: `<svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" rx="6" fill="#0B2A5B" fill-opacity="0.12"/><circle cx="16" cy="16" r="10" stroke="#0B2A5B" stroke-width="2.5"/><path d="M16 10V22M10 16H22" stroke="#0B2A5B" stroke-width="2" stroke-linecap="round"/></svg>`,
    accent: '#0B2A5B',
    accentLight: '#EBF0F8',
    category: 'Trust Institution',
    headquarters: 'Maritime Trade Quarter',
    hrmsPrefix: 'HTB',
    loanProducts: ['Institutional Wealth Credit', 'Bridge & Mezzanine Loans', 'Sovereign Facilities'],
  },
  {
    id: 'crestline',
    name: 'Crestline Bank',
    shortName: 'Crestline',
    code: 'CLB',
    domain: 'crestline.example',
    logoSvg: `<svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" rx="6" fill="#B8892D" fill-opacity="0.12"/><path d="M8 20L14 12L19 17L24 10" stroke="#B8892D" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="24" cy="10" r="2" fill="#B8892D"/></svg>`,
    accent: '#B8892D',
    accentLight: '#FDF7E9',
    category: 'Commercial Bank',
    headquarters: 'Crestline Tower Plaza',
    hrmsPrefix: 'CLB',
    loanProducts: ['Prime Retail Mortgages', 'Green Infrastructure Loans', 'Agricultural Credit'],
  },
  {
    id: 'summit',
    name: 'Summit Reserve Bank',
    shortName: 'Summit',
    code: 'SRB',
    domain: 'summitreserve.example',
    logoSvg: `<svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" rx="6" fill="#2A69AC" fill-opacity="0.12"/><path d="M7 23L16 9L25 23H7Z" stroke="#2A69AC" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
    accent: '#2A69AC',
    accentLight: '#EEF5FC',
    category: 'Federal Bank',
    headquarters: 'Central Reserve Enclave',
    hrmsPrefix: 'SRB',
    loanProducts: ['Treasury Credit Lines', 'Commercial Project Debt', 'Equipment Leasing'],
  },
  {
    id: 'vanguard',
    name: 'Vanguard Mutual Bank',
    shortName: 'Vanguard',
    code: 'VMB',
    domain: 'vanguardmutual.example',
    logoSvg: `<svg viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg"><rect width="32" height="32" rx="6" fill="#0D7A73" fill-opacity="0.12"/><path d="M9 11L16 23L23 11" stroke="#0D7A73" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 11H20" stroke="#0D7A73" stroke-width="2" stroke-linecap="round"/></svg>`,
    accent: '#0D7A73',
    accentLight: '#E8F6F5',
    category: 'Credit Union',
    headquarters: 'Civic Centre Concourse',
    hrmsPrefix: 'VMB',
    loanProducts: ['Member Housing Equity', 'Cooperative Business Term', 'Education Line of Credit'],
  },
];

export const getBankById = (id?: string): BankConfig => {
  return BANKS.find((b) => b.id === id) || BANKS[0];
};

export const getBankByDomain = (domain?: string): BankConfig | undefined => {
  if (!domain) return undefined;
  return BANKS.find((b) => b.domain.toLowerCase() === domain.toLowerCase());
};

