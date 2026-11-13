// Avenor Light Premium Design Tokens — single source of truth for all colors
// Light institutional fintech palette: Crisp white, slate borders, trust blue, deep navy, teal, gold, and amber.
// STRICTLY NO RED/PINK/ROSE ANYWHERE.

export const COLORS = {
  bg: {
    page: '#FFFFFF',
    section: '#F6F8FB',
    card: '#FFFFFF',
    subtle: '#F1F4F9',
  },
  border: {
    subtle: '#E3E8EF',
    focus: '#1F5EFF',
    hover: '#CBD5E1',
  },
  text: {
    primary: '#0F1C2E',
    secondary: '#5B6B7F',
    muted: '#8896A6',
    inverse: '#FFFFFF',
  },
  brand: {
    primary: '#1F5EFF',
    primaryHover: '#1749CC',
    primarySubtle: '#EBF1FF',
    navy: '#0B2A5B',
    navySubtle: '#EBF0F8',
  },
  accent: {
    gold: '#B8892D',
    goldSubtle: '#FDF7E9',
    teal: '#13806B',
    tealSubtle: '#E6F6F2',
    amber: '#B45F06',
    amberSubtle: '#FFF4E0',
  },
  shadow: {
    card: '0 1px 2px rgba(15, 28, 46, 0.06), 0 8px 24px rgba(15, 28, 46, 0.06)',
    subtle: '0 1px 3px rgba(15, 28, 46, 0.05)',
    elevated: '0 10px 30px rgba(15, 28, 46, 0.08), 0 1px 3px rgba(15, 28, 46, 0.04)',
  },
  chart: {
    blue: '#1F5EFF',
    teal: '#13806B',
    gold: '#B8892D',
    slate: '#7A8699',
  },
} as const;
