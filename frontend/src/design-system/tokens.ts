/**
 * AVENOR Design System Tokens
 *
 * Institutional fintech palette centered on warm off-white surfaces,
 * deep forest-green accents, restrained borders, and high-contrast ink.
 */

export const AVENOR_TOKENS = {
  colors: {
    canvas: '#FAF9F5',
    surface: '#FFFFFF',
    surfaceSubtle: '#F4F2EB',
    forestPrimary: '#14452F',
    forestHover: '#0F3424',
    forestDeep: '#0A2519',
    forestSoft: '#E7F0EB',
    forestTint: '#F2F7F4',
    inkPrimary: '#111C17',
    inkSecondary: '#36453E',
    inkMuted: '#5A6962',
    inkSubtle: '#7E8C85',
    borderSubtle: '#ECEAE2',
    borderDefault: '#E2DFD5',
    borderStrong: '#CCC8BB',
    status: {
      approved: '#176944',
      approvedBg: '#EAF5EF',
      review: '#9A5B13',
      reviewBg: '#FDF4E7',
      declined: '#A93226',
      declinedBg: '#FBECEB',
    },
  },
  radii: {
    sm: '0.5rem',
    md: '0.75rem',
    lg: '1rem',
    xl: '1.25rem',
  },
} as const;

export type DesignTokens = typeof AVENOR_TOKENS;
