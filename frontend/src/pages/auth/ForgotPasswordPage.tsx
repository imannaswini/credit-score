import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, CheckCircle2, KeyRound, Mail, RefreshCw } from 'lucide-react';
import { Alert, Button, Input, Select } from '../../components/ui';
import { AuthShell } from '../../components/auth/AuthShell';
import { OtpCodeInput } from '../../components/auth/OtpCodeInput';
import { BANK_INSTITUTIONS } from '../../data/authMockData';
import {
  confirmPasswordReset,
  formatOtpError,
  OtpErrorFeedback,
  requestPasswordResetOtp,
  verifyPasswordResetOtp,
} from '../../api';
import {
  executeRecoveryOtpDispatch,
  validatePasswordResetRequestInput,
} from './forgotPasswordUtils';

type ResetStep = 'request' | 'otp' | 'new_password' | 'done';

export const ForgotPasswordPage: React.FC = () => {
  const [step, setStep] = useState<ResetStep>('request');
  const [bankId, setBankId] = useState('');
  const [workEmail, setWorkEmail] = useState('');
  const [employeeId, setEmployeeId] = useState('');
  const [otp, setOtp] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [feedback, setFeedback] = useState<OtpErrorFeedback | null>(null);
  const [dispatchMessage, setDispatchMessage] = useState('');
  const [cooldownSeconds, setCooldownSeconds] = useState(0);
  const [isLoading, setIsLoading] = useState(false);

  const selectedBank = BANK_INSTITUTIONS.find((b) => b.id === bankId) ?? null;

  useEffect(() => {
    if (cooldownSeconds <= 0) return;
    const timer = window.setInterval(() => {
      setCooldownSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownSeconds]);

  const dispatchRecoveryOtp = async () => {
    await executeRecoveryOtpDispatch({
      bankId,
      workEmail,
      employeeId,
      requestOtp: (payload) => requestPasswordResetOtp(payload),
      formatError: formatOtpError,
      onClearOtp: () => setOtp(''),
      onDispatchMessage: setDispatchMessage,
      onCooldown: setCooldownSeconds,
      onMoveToOtpStep: () => setStep('otp'),
      onFeedback: setFeedback,
      onLoadingChange: setIsLoading,
    });
  };

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setFeedback(null);
    const validationError = validatePasswordResetRequestInput({
      bankId,
      workEmail,
      employeeId,
    });
    if (validationError) {
      setFeedback(validationError);
      return;
    }
    await dispatchRecoveryOtp();
  };

  const handleOtpSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setFeedback(null);
    if (otp.length !== 6) {
      setFeedback({
        title: 'Incomplete Code',
        message: 'Enter the 6-digit verification code sent to your corporate email.',
      });
      return;
    }

    setIsLoading(true);
    try {
      const verified = await verifyPasswordResetOtp({
        bank_id: bankId,
        work_email: workEmail,
        employee_id: employeeId,
        otp_code: otp,
      });
      setResetToken(verified.reset_token);
      setStep('new_password');
    } catch (error) {
      setFeedback(formatOtpError(error));
    } finally {
      setIsLoading(false);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setFeedback(null);
    if (newPassword.length < 8) {
      setFeedback({
        title: 'Weak Password',
        message: 'New password must be at least 8 characters.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({
        title: 'Password Mismatch',
        message: 'Passwords do not match.',
      });
      return;
    }
    if (!resetToken) {
      setFeedback({
        title: 'Recovery Verification Required',
        message: 'Verify your corporate email OTP before updating your password.',
      });
      setStep('otp');
      return;
    }

    setIsLoading(true);
    try {
      await confirmPasswordReset({
        bank_id: bankId,
        work_email: workEmail,
        employee_id: employeeId,
        reset_token: resetToken,
        new_password: newPassword,
        confirm_password: confirmPassword,
      });
      setResetToken('');
      setOtp('');
      setNewPassword('');
      setConfirmPassword('');
      setStep('done');
    } catch (error) {
      setFeedback(formatOtpError(error));
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthShell
      eyebrow="Credential Recovery"
      title="Reset Employee Password"
      subtitle="Verify your bank institution, corporate work email, and employee identifier before setting a new password."
      footerLink={{
        text: 'Remembered your password?',
        linkLabel: 'Return to Employee Sign In',
        to: '/login',
      }}
    >
      {step === 'request' && (
        <form onSubmit={handleRequestSubmit} className="space-y-5" noValidate>
          <div className="pb-4 border-b border-[#ECEAE2]">
            <h2 className="text-lg font-semibold text-[#111C17]">
              1. Identify Corporate Account
            </h2>
            <p className="text-xs text-[#5A6962] mt-0.5 leading-relaxed">
              Your selected bank institution, corporate work email, and employee ID must all match
              your registration profile. A single-use 6-digit recovery code will be sent via Brevo.
            </p>
          </div>

          {feedback && (
            <Alert tone="error" title={feedback.title}>
              {feedback.message}
            </Alert>
          )}

          <Select
            label="Bank Institution"
            value={bankId}
            onChange={(e) => setBankId(e.target.value)}
            placeholder="Select your bank institution"
            hint="Select the exact bank institution chosen during employee onboarding."
            options={BANK_INSTITUTIONS.map((b) => ({
              value: b.id,
              label: `${b.name} (${b.shortCode})`,
            }))}
            required
          />

          <Input
            label="Corporate Work Email"
            type="email"
            placeholder={
              selectedBank ? `officer@${selectedBank.emailDomain}` : 'officer@yourbank.example'
            }
            value={workEmail}
            onChange={(e) => setWorkEmail(e.target.value)}
            leftIcon={<Mail className="h-4 w-4" />}
            required
          />

          <Input
            label="Employee ID"
            placeholder={selectedBank ? `e.g. ${selectedBank.shortCode}-4821` : 'e.g. HTC-4821'}
            value={employeeId}
            onChange={(e) => setEmployeeId(e.target.value)}
            required
          />

          <Button
            type="submit"
            variant="primary"
            loading={isLoading}
            className="w-full py-3"
          >
            <span>Send Recovery OTP</span>
            <ArrowRight className="h-4 w-4" />
          </Button>
        </form>
      )}

      {step === 'otp' && (
        <form onSubmit={handleOtpSubmit} className="space-y-5">
          <div className="pb-4 border-b border-[#ECEAE2]">
            <h2 className="text-lg font-semibold text-[#111C17]">
              2. Verify Work Email OTP
            </h2>
            <p className="text-xs text-[#5A6962] mt-0.5">
              Target mailbox: <strong className="text-[#111C17]">{workEmail}</strong>
            </p>
          </div>

          {dispatchMessage && <Alert tone="info">{dispatchMessage}</Alert>}

          <p className="text-xs text-[#5A6962] leading-relaxed">
            Requesting a new code invalidates all previously sent codes. Always use the latest email.
          </p>

          {feedback && (
            <Alert tone="error" title={feedback.title}>
              {feedback.message}
            </Alert>
          )}

          <OtpCodeInput value={otp} onChange={setOtp} />

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setFeedback(null);
                  setStep('request');
                }}
              >
                Change Email
              </Button>
              <Button
                type="button"
                variant="ghost"
                disabled={cooldownSeconds > 0 || isLoading}
                onClick={dispatchRecoveryOtp}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>{cooldownSeconds > 0 ? `Resend (${cooldownSeconds}s)` : 'Resend OTP'}</span>
              </Button>
            </div>
            <Button type="submit" variant="primary" loading={isLoading}>
              <span>Verify Code</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </div>
        </form>
      )}

      {step === 'new_password' && (
        <form onSubmit={handlePasswordSubmit} className="space-y-5">
          <div className="pb-4 border-b border-[#ECEAE2]">
            <h2 className="text-lg font-semibold text-[#111C17]">
              3. Set New Institutional Password
            </h2>
            <p className="text-xs text-[#5A6962] mt-0.5">
              Use at least 8 characters with uppercase, lowercase, and numbers.
            </p>
          </div>

          {feedback && (
            <Alert tone="error" title={feedback.title}>
              {feedback.message}
            </Alert>
          )}

          <Input
            label="New Password"
            type="password"
            placeholder="Minimum 8 characters"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            leftIcon={<KeyRound className="h-4 w-4" />}
            required
          />

          <Input
            label="Confirm New Password"
            type="password"
            placeholder="Re-enter password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            leftIcon={<KeyRound className="h-4 w-4" />}
            required
          />

          <Button
            type="submit"
            variant="primary"
            loading={isLoading}
            className="w-full py-3"
          >
            Update Password
          </Button>
        </form>
      )}

      {step === 'done' && (
        <div className="text-center py-4 space-y-4">
          <div className="mx-auto h-12 w-12 rounded-full bg-[#EAF5EF] border border-[#C3E4D2] flex items-center justify-center">
            <CheckCircle2 className="h-6 w-6 text-[#176944]" />
          </div>
          <div className="space-y-1.5">
            <h2 className="text-lg font-semibold text-[#111C17]">
              Password Updated Successfully
            </h2>
            <p className="text-xs text-[#5A6962] max-w-sm mx-auto leading-relaxed">
              Your corporate credential reset is complete for{' '}
              <strong className="text-[#111C17]">{workEmail}</strong>, and prior active sessions
              have been revoked. You may now sign in.
            </p>
          </div>
          <Link to="/login" className="inline-block pt-2">
            <Button variant="primary">
              <span>Proceed to Employee Sign In</span>
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
        </div>
      )}
    </AuthShell>
  );
};
