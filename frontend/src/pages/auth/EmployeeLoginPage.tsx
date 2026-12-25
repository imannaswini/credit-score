import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Eye, EyeOff, KeyRound, Mail } from 'lucide-react';
import { Alert, Button, Input, Select } from '../../components/ui';
import { AuthShell } from '../../components/auth/AuthShell';
import { BANK_INSTITUTIONS } from '../../data/authMockData';
import { useAuth } from '../../context/AuthContext';
import { formatLoginError, isEligibleActiveEmployee, LoginErrorFeedback } from '../../api';

interface LoginRouteState {
  from?: string;
  registeredBankId?: string;
  registeredEmail?: string;
  accountActivatedMessage?: string;
}

export const EmployeeLoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const routeState = (location.state as LoginRouteState | null) ?? null;
  const { login } = useAuth();

  const [bankId, setBankId] = useState(
    routeState?.registeredBankId &&
      BANK_INSTITUTIONS.some((b) => b.id === routeState.registeredBankId)
      ? routeState.registeredBankId
      : BANK_INSTITUTIONS[0].id
  );
  const [identifier, setIdentifier] = useState(routeState?.registeredEmail ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errors, setErrors] = useState<{ identifier?: string; password?: string }>({});
  const [formFeedback, setFormFeedback] = useState<LoginErrorFeedback | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [loginSuccess, setLoginSuccess] = useState(false);

  const selectedBank = BANK_INSTITUTIONS.find((b) => b.id === bankId) ?? BANK_INSTITUTIONS[0];
  const redirectTarget =
    routeState?.from && routeState.from.startsWith('/dashboard') ? routeState.from : '/dashboard';

  const validate = () => {
    const nextErrors: { identifier?: string; password?: string } = {};
    if (!identifier.trim()) {
      nextErrors.identifier = 'Enter your corporate work email or employee ID.';
    }
    if (!password) {
      nextErrors.password = 'Enter your password.';
    } else if (password.length < 8) {
      nextErrors.password = 'Password must be at least 8 characters.';
    }
    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;
    setFormFeedback(null);
    if (!validate()) return;

    setIsSubmitting(true);
    try {
      const authenticated = await login({
        bank_id: bankId,
        identifier,
        password,
      });

      if (!isEligibleActiveEmployee(authenticated)) {
        setFormFeedback({
          title: 'Account Activation Required',
          message:
            authenticated.email_verification_status !== 'verified'
              ? 'Verify your institutional work email via OTP before signing in.'
              : 'This employee account is currently inactive or restricted. Contact your bank administrator.',
          isUnverified: authenticated.email_verification_status !== 'verified',
        });
        return;
      }

      setLoginSuccess(true);
      navigate(redirectTarget, { replace: true });
    } catch (error) {
      setFormFeedback(formatLoginError(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFillDemo = () => {
    setErrors({});
    setFormFeedback(null);
    setIdentifier(`ananya.deshmukh@${selectedBank.emailDomain}`);
    setPassword('AvenorBank@2026');
  };

  return (
    <AuthShell
      title="Authorized Employee Sign In"
      subtitle="Access your institution's explainable credit scoring, customer underwriting, and policy workspace."
      footerLink={{
        text: 'New bank employee needing an account?',
        linkLabel: 'Register & Verify Email',
        to: '/register',
      }}
    >
      <form onSubmit={handleSubmit} className="space-y-5" noValidate>
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 border-b border-[#ECEAE2]">
          <div>
            <h2 className="text-lg font-semibold text-[#111C17]">Employee Credentials</h2>
            <p className="text-xs text-[#5A6962] mt-0.5">
              Sign in using your registered bank institution and email-verified employee account.
            </p>
          </div>
          <button
            type="button"
            onClick={handleFillDemo}
            className="text-xs font-semibold text-[#14452F] hover:underline cursor-pointer"
          >
            Fill sample credentials
          </button>
        </div>

        {routeState?.accountActivatedMessage && !formFeedback && !loginSuccess && (
          <Alert tone="success" title="Work Email Verified — Account Active">
            {routeState.accountActivatedMessage}
          </Alert>
        )}

        {formFeedback && (
          <Alert
            tone={formFeedback.isUnverified ? 'warning' : 'error'}
            title={formFeedback.title}
          >
            <p>{formFeedback.message}</p>
            {formFeedback.isUnverified && (
              <Link
                to="/register"
                className="inline-block mt-1.5 font-semibold underline text-[#7A470E]"
              >
                Complete registration &amp; email OTP verification
              </Link>
            )}
          </Alert>
        )}
        {loginSuccess && (
          <Alert tone="success" title="Credentials Verified">
            Redirecting to your institutional workspace...
          </Alert>
        )}

        <Select
          label="Bank Institution"
          value={bankId}
          onChange={(e) => setBankId(e.target.value)}
          options={BANK_INSTITUTIONS.map((b) => ({
            value: b.id,
            label: `${b.name} (${b.shortCode})`,
          }))}
          hint={`Expected domain: @${selectedBank.emailDomain}`}
          required
        />

        <Input
          label="Work Email or Employee ID"
          placeholder={`name@${selectedBank.emailDomain} or ${selectedBank.shortCode}-4821`}
          value={identifier}
          onChange={(e) => {
            setIdentifier(e.target.value);
            if (errors.identifier) setErrors((prev) => ({ ...prev, identifier: undefined }));
          }}
          error={errors.identifier}
          leftIcon={<Mail className="h-4 w-4" />}
          required
        />

        <div className="space-y-1.5">
          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            placeholder="Enter institutional password"
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
            }}
            error={errors.password}
            leftIcon={<KeyRound className="h-4 w-4" />}
            rightElement={
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="text-[#5A6962] hover:text-[#111C17] cursor-pointer p-1"
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
            required
          />
          <div className="flex items-center justify-end pt-1">
            <Link
              to="/forgot-password"
              className="text-xs font-semibold text-[#14452F] hover:underline"
            >
              Forgot password?
            </Link>
          </div>
        </div>

        <Button
          type="submit"
          variant="primary"
          loading={isSubmitting}
          className="w-full py-3"
        >
          <span>Sign In to Workspace</span>
          <ArrowRight className="h-4 w-4" />
        </Button>
      </form>
    </AuthShell>
  );
};
