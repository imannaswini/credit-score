import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  MailCheck,
  UserCheck,
} from 'lucide-react';
import { Alert, Button, Input, Select } from '../../components/ui';
import { AuthShell } from '../../components/auth/AuthShell';
import { StepDefinition, StepIndicator } from '../../components/auth/StepIndicator';
import { OtpCodeInput } from '../../components/auth/OtpCodeInput';
import { BANK_INSTITUTIONS, EMPLOYEE_DESIGNATIONS } from '../../data/authMockData';
import {
  ApiEmployeePublic,
  buildRegistrationPayload,
  formatOtpError,
  formatRegistrationError,
  OtpErrorFeedback,
  OtpSendResponse,
  registerEmployee,
  RegistrationErrorFeedback,
  sendEmailOtp,
  verifyEmailOtp,
} from '../../api';
import { EmployeeDetailsForm } from '../../types/auth';

const REGISTRATION_STEPS: StepDefinition[] = [
  { id: 1, label: 'Employee Details', shortLabel: 'Details' },
  { id: 2, label: 'Work Email OTP', shortLabel: 'Email OTP' },
];

export const EmployeeRegisterPage: React.FC = () => {
  const navigate = useNavigate();
  const [step, setStep] = useState<number>(1);
  const [stepErrors, setStepErrors] = useState<Record<string, string>>({});

  // Step 1: Basic Employee Details
  const [details, setDetails] = useState<EmployeeDetailsForm>({
    fullName: '',
    bankId: BANK_INSTITUTIONS[0].id,
    employeeId: '',
    designation: EMPLOYEE_DESIGNATIONS[0],
    department: 'Retail & MSME Underwriting',
    branchCode: '',
    workEmail: '',
    phone: '',
    password: '',
    confirmPassword: '',
  });

  // Step 2: Work Email OTP Verification
  const [otpCode, setOtpCode] = useState('');
  const [resendSeconds, setResendSeconds] = useState(0);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<RegistrationErrorFeedback | null>(null);
  const [registeredEmployee, setRegisteredEmployee] = useState<ApiEmployeePublic | null>(null);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpNotice, setOtpNotice] = useState<OtpSendResponse | null>(null);
  const [otpError, setOtpError] = useState<OtpErrorFeedback | null>(null);
  const [otpVerifiedMessage, setOtpVerifiedMessage] = useState<string | null>(null);
  const submitLockRef = useRef(false);
  const otpSendLockRef = useRef(false);
  const otpVerifyLockRef = useRef(false);

  const selectedBank =
    BANK_INSTITUTIONS.find((b) => b.id === details.bankId) ?? BANK_INSTITUTIONS[0];

  useEffect(() => {
    if (resendSeconds <= 0) return;
    const timer = setTimeout(() => setResendSeconds((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendSeconds]);

  useEffect(() => {
    setRegisteredEmployee(null);
    setSubmitError(null);
    setOtpRequested(false);
    setOtpNotice(null);
    setOtpError(null);
    setOtpVerifiedMessage(null);
    setOtpCode('');
    setResendSeconds(0);
  }, [details.bankId, details.employeeId, details.workEmail]);

  const validateStep1 = () => {
    const errs: Record<string, string> = {};
    if (!details.fullName.trim() || details.fullName.trim().length < 3) {
      errs.fullName = 'Enter full legal name as printed on official records.';
    }
    if (details.employeeId.trim().length < 2) {
      errs.employeeId = 'Employee ID must be at least 2 characters.';
    }
    if (details.branchCode.trim().length < 2) {
      errs.branchCode = 'Branch code must be at least 2 characters.';
    }
    if (!details.workEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(details.workEmail)) {
      errs.workEmail = 'Enter a valid corporate work email address.';
    }
    const phoneDigits = details.phone.replace(/\D/g, '');
    if (!details.phone.trim() || phoneDigits.length < 10 || phoneDigits.length > 15) {
      errs.phone = 'Enter a valid 10 to 15 digit contact number.';
    }
    if (!details.password.trim() || details.password.length < 8) {
      errs.password = 'Password must contain at least 8 non-whitespace characters.';
    }
    if (details.confirmPassword !== details.password) {
      errs.confirmPassword = 'Passwords do not match.';
    }
    setStepErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const navigateToLogin = (employee: ApiEmployeePublic) => {
    navigate('/login', {
      replace: true,
      state: {
        registeredBankId: employee.bank_id,
        registeredEmail: employee.work_email,
        accountActivatedMessage:
          'Corporate work email verified. Your employee account is active—sign in using your registered credentials.',
      },
    });
  };

  const handleRegisterAndContinue = async () => {
    setStepErrors({});
    setSubmitError(null);
    if (!validateStep1()) return;

    if (registeredEmployee) {
      setStep(2);
      return;
    }

    if (submitLockRef.current || isSubmitting) {
      return;
    }

    submitLockRef.current = true;
    setIsSubmitting(true);
    try {
      const payload = buildRegistrationPayload(details);
      const response = await registerEmployee(payload);
      setRegisteredEmployee(response.employee);
      setStep(2);
    } catch (error) {
      setSubmitError(formatRegistrationError(error));
    } finally {
      submitLockRef.current = false;
      setIsSubmitting(false);
    }
  };

  const handleBack = () => {
    setStepErrors({});
    setStep(1);
  };

  const handleSendOtp = async () => {
    if (
      otpSendLockRef.current ||
      isSendingOtp ||
      resendSeconds > 0 ||
      !registeredEmployee ||
      registeredEmployee.email_verification_status === 'verified'
    ) {
      return;
    }

    setOtpError(null);
    setStepErrors({});
    otpSendLockRef.current = true;
    setIsSendingOtp(true);

    try {
      const response = await sendEmailOtp({
        bank_id: registeredEmployee.bank_id,
        work_email: registeredEmployee.work_email,
        employee_id: registeredEmployee.employee_id,
      });
      setOtpRequested(true);
      setOtpNotice(response);
      setResendSeconds(response.cooldown_seconds > 0 ? response.cooldown_seconds : 30);
    } catch (error) {
      const formatted = formatOtpError(error);
      setOtpError(formatted);
      if (formatted.retryAfterSeconds !== undefined && formatted.retryAfterSeconds > 0) {
        setResendSeconds(formatted.retryAfterSeconds);
      }
    } finally {
      otpSendLockRef.current = false;
      setIsSendingOtp(false);
    }
  };

  const handleCompleteRegistration = async (e: React.FormEvent) => {
    e.preventDefault();
    if (otpVerifyLockRef.current || isVerifyingOtp) {
      return;
    }

    if (!registeredEmployee) {
      setOtpError({
        title: 'Registration Required',
        message: 'Complete employee registration in Step 1 before verifying your work email OTP.',
      });
      return;
    }

    if (registeredEmployee.email_verification_status === 'verified') {
      navigateToLogin(registeredEmployee);
      return;
    }

    const cleanedOtp = otpCode.trim();
    if (!/^\d{6}$/.test(cleanedOtp)) {
      setStepErrors({ otp: 'Enter the 6-digit numeric verification code sent to your work email.' });
      return;
    }

    setOtpError(null);
    setStepErrors({});
    otpVerifyLockRef.current = true;
    setIsVerifyingOtp(true);

    try {
      const response = await verifyEmailOtp({
        bank_id: registeredEmployee.bank_id,
        work_email: registeredEmployee.work_email,
        otp_code: cleanedOtp,
        employee_id: registeredEmployee.employee_id,
      });
      setRegisteredEmployee(response.employee);
      setOtpVerifiedMessage(response.message);
      navigateToLogin(response.employee);
    } catch (error) {
      const formatted = formatOtpError(error);
      setOtpError(formatted);
      if (formatted.title === 'Verification Failed') {
        setStepErrors({ otp: formatted.message });
      }
    } finally {
      otpVerifyLockRef.current = false;
      setIsVerifyingOtp(false);
    }
  };

  const fillStep1Sample = () => {
    setStepErrors({});
    setSubmitError(null);
    setDetails({
      fullName: 'Ananya Deshmukh',
      bankId: selectedBank.id,
      employeeId: `${selectedBank.shortCode}-4821`,
      designation: EMPLOYEE_DESIGNATIONS[1],
      department: 'Retail & MSME Underwriting',
      branchCode: 'MUM-014',
      workEmail: `ananya.deshmukh@${selectedBank.emailDomain}`,
      phone: '+91 98201 55410',
      password: 'AvenorBank@2026',
      confirmPassword: 'AvenorBank@2026',
    });
  };

  return (
    <AuthShell
      eyebrow="Employee Account Registration"
      title="Authorized Staff Registration"
      subtitle="Register your bank credentials and verify your corporate work email via OTP to activate workspace access immediately."
      footerLink={{
        text: 'Already have an active AVENOR account?',
        linkLabel: 'Employee Sign In',
        to: '/login',
      }}
    >
      <div className="space-y-6">
        <StepIndicator steps={REGISTRATION_STEPS} currentStep={step} />

        {/* STEP 1: Basic Employee Details */}
        {step === 1 && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-[#111C17]">
                  Step 1: Employee Details
                </h2>
                <p className="text-xs text-[#5A6962]">
                  Provide your institutional assignment, corporate email, and password.
                </p>
              </div>
              <button
                type="button"
                onClick={fillStep1Sample}
                className="text-xs font-semibold text-[#14452F] hover:underline cursor-pointer"
              >
                Fill sample employee
              </button>
            </div>

            {submitError && (
              <Alert tone="error" title={submitError.title}>
                {submitError.message}
              </Alert>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Full Legal Name"
                placeholder="e.g. Ananya Deshmukh"
                value={details.fullName}
                onChange={(e) => setDetails({ ...details, fullName: e.target.value })}
                error={stepErrors.fullName}
                required
              />
              <Select
                label="Bank Institution"
                value={details.bankId}
                onChange={(e) => setDetails({ ...details, bankId: e.target.value })}
                options={BANK_INSTITUTIONS.map((b) => ({
                  value: b.id,
                  label: `${b.name} (${b.shortCode})`,
                }))}
                required
              />
              <Input
                label="Employee ID"
                placeholder={`e.g. ${selectedBank.shortCode}-4821`}
                value={details.employeeId}
                onChange={(e) => setDetails({ ...details, employeeId: e.target.value })}
                error={stepErrors.employeeId}
                required
              />
              <Select
                label="Designation / Role"
                value={details.designation}
                onChange={(e) => setDetails({ ...details, designation: e.target.value })}
                options={EMPLOYEE_DESIGNATIONS.map((role) => ({
                  value: role,
                  label: role,
                }))}
                required
              />
              <Input
                label="Department"
                value={details.department}
                onChange={(e) => setDetails({ ...details, department: e.target.value })}
              />
              <Input
                label="Branch Code"
                placeholder="e.g. MUM-014"
                value={details.branchCode}
                onChange={(e) => setDetails({ ...details, branchCode: e.target.value })}
                error={stepErrors.branchCode}
                required
              />
              <Input
                label="Corporate Work Email"
                type="email"
                placeholder={`name@${selectedBank.emailDomain}`}
                value={details.workEmail}
                onChange={(e) => setDetails({ ...details, workEmail: e.target.value })}
                error={stepErrors.workEmail}
                hint={`Corporate domain: @${selectedBank.emailDomain}`}
                required
              />
              <Input
                label="Work Phone"
                placeholder="+91 98201 55410"
                value={details.phone}
                onChange={(e) => setDetails({ ...details, phone: e.target.value })}
                error={stepErrors.phone}
                required
              />
              <Input
                label="Create Password"
                type="password"
                placeholder="Minimum 8 characters"
                value={details.password}
                onChange={(e) => setDetails({ ...details, password: e.target.value })}
                error={stepErrors.password}
                required
              />
              <Input
                label="Confirm Password"
                type="password"
                placeholder="Re-enter password"
                value={details.confirmPassword}
                onChange={(e) =>
                  setDetails({ ...details, confirmPassword: e.target.value })
                }
                error={stepErrors.confirmPassword}
                required
              />
            </div>

            <div className="flex items-center justify-between pt-4 border-t border-[#ECEAE2]">
              <span className="text-xs text-[#5A6962]">Step 1 of 2</span>
              <Button
                type="button"
                variant="primary"
                onClick={handleRegisterAndContinue}
                disabled={isSubmitting}
                loading={isSubmitting}
              >
                <span>{isSubmitting ? 'Registering...' : 'Register & Continue'}</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {/* STEP 2: Work Email OTP Verification */}
        {step === 2 && (
          <form onSubmit={handleCompleteRegistration} className="space-y-5">
            <div>
              <h2 className="text-lg font-semibold text-[#111C17]">
                Step 2: Work Email OTP Verification
              </h2>
              <p className="text-xs text-[#5A6962]">
                Verify ownership of{' '}
                <span className="font-semibold text-[#111C17]">
                  {registeredEmployee?.work_email ??
                    (details.workEmail || `officer@${selectedBank.emailDomain}`)}
                </span>{' '}
                to activate immediate sign-in access.
              </p>
            </div>

            {otpVerifiedMessage ? (
              <Alert tone="success" title="Work Email Verified — Account Active">
                {otpVerifiedMessage}
              </Alert>
            ) : otpNotice ? (
              <Alert tone="info" title="OTP Request Accepted">
                {otpNotice.message} An accepted request does not guarantee inbox delivery if a mail
                server rejects or delays the message. Check spam or retry once cooldown finishes.
              </Alert>
            ) : (
              <Alert tone="info" title="Employee Account Registered">
                Employee{' '}
                <span className="font-['JetBrains_Mono',monospace] font-semibold">
                  {registeredEmployee?.employee_id}
                </span>{' '}
                is registered. Click &ldquo;Send Work Email OTP&rdquo; below to dispatch your
                6-digit verification code and activate workspace sign-in.
              </Alert>
            )}

            {otpError && (
              <Alert tone="error" title={otpError.title}>
                {otpError.message}
              </Alert>
            )}

            <div className="rounded-xl border border-[#E2DFD5] bg-[#FAF9F5] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#111C17]">
                  <MailCheck className="h-4 w-4 text-[#14452F]" />
                  <span>Enter 6-Digit Work Email Code</span>
                </div>
                <button
                  type="button"
                  disabled={
                    isSendingOtp ||
                    resendSeconds > 0 ||
                    registeredEmployee?.email_verification_status === 'verified'
                  }
                  onClick={handleSendOtp}
                  className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#14452F] text-white hover:bg-[#0E3322] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed transition-colors"
                >
                  {isSendingOtp
                    ? 'Sending OTP...'
                    : otpRequested
                    ? resendSeconds > 0
                      ? `Resend in ${resendSeconds}s`
                      : 'Resend Work Email OTP'
                    : 'Send Work Email OTP'}
                </button>
              </div>

              <OtpCodeInput
                value={otpCode}
                onChange={(val) => {
                  setOtpCode(val);
                  if (stepErrors.otp) setStepErrors({});
                  if (otpError) setOtpError(null);
                }}
                error={stepErrors.otp}
                disabled={
                  registeredEmployee?.email_verification_status === 'verified' || isVerifyingOtp
                }
              />

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                <span className="text-[#5A6962]">
                  {registeredEmployee?.email_verification_status === 'verified'
                    ? 'Corporate email verified. Your account is active for sign-in.'
                    : resendSeconds > 0
                    ? `Resend available in ${resendSeconds}s`
                    : otpRequested
                    ? 'Did not receive the code? You can resend now.'
                    : 'Click "Send Work Email OTP" to receive your verification code.'}
                </span>
                <button
                  type="button"
                  disabled={
                    isSendingOtp ||
                    resendSeconds > 0 ||
                    registeredEmployee?.email_verification_status === 'verified'
                  }
                  onClick={handleSendOtp}
                  className="font-semibold text-[#14452F] disabled:text-[#7E8C85] hover:underline cursor-pointer disabled:cursor-not-allowed"
                >
                  {otpRequested ? 'Resend Work Email OTP' : 'Send Work Email OTP'}
                </button>
              </div>
            </div>

            {/* Registration Summary */}
            <div className="rounded-xl border border-[#E2DFD5] bg-white p-4 space-y-2">
              <p className="text-xs font-semibold text-[#111C17] flex items-center gap-1.5">
                <UserCheck className="h-4 w-4 text-[#14452F]" />
                Account Activation Summary
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-[#5A6962] pt-1">
                <p className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#176944]" />
                  Officer:{' '}
                  <strong className="text-[#111C17]">
                    {registeredEmployee?.full_name ?? (details.fullName || 'Sample Officer')}
                  </strong>
                </p>
                <p className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#176944]" />
                  Email Verification:{' '}
                  <strong className="text-[#111C17]">
                    {registeredEmployee?.email_verification_status ?? 'pending'}
                  </strong>
                </p>
                <p className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#176944]" />
                  Account Access:{' '}
                  <strong className="text-[#111C17]">
                    {registeredEmployee?.account_status ?? 'pending_email_verification'}
                  </strong>
                </p>
                <p className="flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5 text-[#176944]" />
                  Identity KYC:{' '}
                  <strong className="text-[#111C17]">
                    {registeredEmployee?.identity_verification_status ?? 'pending'} (separate from sign-in)
                  </strong>
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-[#ECEAE2]">
              <Button
                type="button"
                variant="secondary"
                onClick={handleBack}
                disabled={isVerifyingOtp || isSendingOtp}
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Previous</span>
              </Button>
              <Button
                type="submit"
                variant="primary"
                loading={isVerifyingOtp}
                disabled={isVerifyingOtp || isSendingOtp}
              >
                <span>
                  {registeredEmployee?.email_verification_status === 'verified'
                    ? 'Proceed to Sign In'
                    : 'Verify Email & Activate'}
                </span>
                <BadgeCheck className="h-4 w-4" />
              </Button>
            </div>
          </form>
        )}
      </div>
    </AuthShell>
  );
};
