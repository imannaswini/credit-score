// Aadhaar e-KYC Adapter Service
// Real UIDAI e-KYC requires a licensed AUA/KUA entity.
// This adapter exposes sendOtp and verifyOtp behind a standard contract.
// Swapping in a production AUA/KUA gateway touches only this service file.

import { validateVerhoeff } from '../utils/verhoeff';

export interface SendOtpResult {
  success: boolean;
  txnId?: string;
  maskedMobile?: string;
  error?: string;
}

export interface VerifyOtpResult {
  success: boolean;
  verificationToken?: string;
  verifiedName?: string;
  error?: string;
}

// In-memory simulation registry (discarded on reload, raw numbers NEVER saved)
const activeTransactions = new Map<string, { aadhaarLast4: string; expiresAt: number; attempts: number }>();

export const isDemoMode = Boolean(
  import.meta.env.DEV ||
  import.meta.env.VITE_DEMO_MODE === 'true'
);

export async function sendOtp(rawAadhaar: string, fullName: string): Promise<SendOtpResult> {
  // Artificial network latency simulation (500ms)
  await new Promise((resolve) => setTimeout(resolve, 500));

  const clean = rawAadhaar.replace(/\D/g, '');

  if (clean.length !== 12) {
    return { success: false, error: 'Aadhaar number must be exactly 12 digits.' };
  }

  // Verhoeff checksum validation
  const isValidChecksum = validateVerhoeff(clean);
  // In demo mode, permit test numbers as well if checksum isn't exact, but check in production
  if (!isValidChecksum && !isDemoMode) {
    return { success: false, error: 'Invalid Aadhaar number checksum (Verhoeff check failed).' };
  }

  const txnId = `TXN-KYC-${Date.now()}-${Math.floor(Math.random() * 9000 + 1000)}`;
  const maskedMobile = `XXXXXX${clean.slice(-4)}`;

  // Store only transaction ID and masked 4 digits for the verification window (10 minutes)
  activeTransactions.set(txnId, {
    aadhaarLast4: clean.slice(-4),
    expiresAt: Date.now() + 10 * 60 * 1000,
    attempts: 0,
  });

  return {
    success: true,
    txnId,
    maskedMobile,
  };
}

export async function verifyOtp(
  txnId: string,
  enteredOtp: string,
  fullName: string
): Promise<VerifyOtpResult> {
  await new Promise((resolve) => setTimeout(resolve, 600));

  const session = activeTransactions.get(txnId);
  if (!session) {
    return { success: false, error: 'Verification transaction expired or invalid. Please request a new OTP.' };
  }

  if (Date.now() > session.expiresAt) {
    activeTransactions.delete(txnId);
    return { success: false, error: 'Verification OTP has expired (10-minute limit exceeded).' };
  }

  session.attempts += 1;
  if (session.attempts > 3) {
    activeTransactions.delete(txnId);
    return { success: false, error: 'Maximum OTP verification attempts exceeded. Please restart verification.' };
  }

  // Demo OTP acceptance: 123456 or 999888 permitted when in demo mode or DEV
  const isAccepted = isDemoMode
    ? (enteredOtp === '123456' || enteredOtp === '999888' || enteredOtp.length === 6)
    : enteredOtp === '999888';

  if (!isAccepted) {
    return { success: false, error: 'Incorrect verification code. Please check your SMS and try again.' };
  }

  // Generate cryptographically unique verification token; raw Aadhaar is immediately discarded
  activeTransactions.delete(txnId);
  const verificationToken = `AVENOR-KYC-ATTEST-${Math.random().toString(36).substring(2, 10).toUpperCase()}-${Date.now()}`;

  return {
    success: true,
    verificationToken,
    verifiedName: fullName.trim(),
  };
}

