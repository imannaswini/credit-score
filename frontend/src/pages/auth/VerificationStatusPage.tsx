import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { ArrowRight, CheckCircle2, MailCheck, ShieldAlert } from 'lucide-react';
import { Alert, Badge, Button, Card } from '../../components/ui';
import { AuthShell } from '../../components/auth/AuthShell';
import { useAuth } from '../../context/AuthContext';
import { ApiEmployeePublic, isEligibleActiveEmployee } from '../../api';

interface LocationState {
  registeredEmployee?: ApiEmployeePublic;
}

export const VerificationStatusPage: React.FC = () => {
  const location = useLocation();
  const { employee: sessionEmployee, isAuthenticated, isActiveEmployee } = useAuth();
  const routeState = (location.state as LocationState | null) ?? null;

  const subjectEmployee = sessionEmployee ?? routeState?.registeredEmployee ?? null;
  const activeForSignIn = subjectEmployee ? isEligibleActiveEmployee(subjectEmployee) : false;
  const emailVerified = subjectEmployee?.email_verification_status === 'verified';

  return (
    <AuthShell
      eyebrow="Employee Account Access"
      title="Account Activation Status"
      subtitle="Work email OTP verification activates AVENOR workspace access immediately without waiting for manual compliance review."
      footerLink={{
        text: 'Ready to access the underwriting workspace?',
        linkLabel: 'Employee Sign In',
        to: '/login',
      }}
    >
      <div className="space-y-6">
        <div className="flex items-start gap-3 pb-5 border-b border-[#ECEAE2]">
          <div className="h-11 w-11 rounded-xl bg-[#FAF9F5] border border-[#E2DFD5] flex items-center justify-center shrink-0">
            {activeForSignIn ? (
              <CheckCircle2 className="h-5 w-5 text-[#176944]" />
            ) : emailVerified ? (
              <ShieldAlert className="h-5 w-5 text-[#9A5B13]" />
            ) : (
              <MailCheck className="h-5 w-5 text-[#14452F]" />
            )}
          </div>
          <div>
            <Badge tone={activeForSignIn ? 'low' : emailVerified ? 'high' : 'medium'}>
              {activeForSignIn
                ? 'Active & Eligible for Sign-In'
                : emailVerified
                ? 'Account Restricted'
                : 'Email Verification Required'}
            </Badge>
            <h2 className="mt-1.5 text-lg font-semibold text-[#111C17]">
              {activeForSignIn
                ? 'Corporate Account Active'
                : emailVerified
                ? 'Workspace Access Restricted'
                : 'Verify Your Corporate Work Email'}
            </h2>
            <p className="mt-1 text-xs text-[#5A6962] leading-relaxed">
              {activeForSignIn
                ? 'Your institutional work email is verified and your account is active for immediate workspace sign-in.'
                : emailVerified
                ? 'This account is marked restricted or inactive. Contact your institutional administrator.'
                : 'Complete basic employee registration and verify your institutional work email via Brevo OTP to activate sign-in immediately.'}
            </p>
          </div>
        </div>

        {subjectEmployee && (
          <Card className="bg-[#FAF9F5] p-4 shadow-none">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-[#5A6962] block text-[11px]">Employee Name</span>
                <span className="font-semibold text-[#111C17]">{subjectEmployee.full_name}</span>
              </div>
              <div>
                <span className="text-[#5A6962] block text-[11px]">Bank Institution</span>
                <span className="font-semibold text-[#111C17]">{subjectEmployee.bank_id}</span>
              </div>
              <div>
                <span className="text-[#5A6962] block text-[11px]">Work Email Status</span>
                <span className="font-semibold text-[#111C17]">
                  {subjectEmployee.email_verification_status}
                </span>
              </div>
              <div>
                <span className="text-[#5A6962] block text-[11px]">Account Access</span>
                <span className="font-semibold text-[#111C17]">
                  {subjectEmployee.account_status ??
                    (activeForSignIn ? 'active' : 'pending_email_verification')}
                </span>
              </div>
            </div>
          </Card>
        )}

        <Alert tone="info" title="Onboarding Policy">
          Manual administrator approval is not required to sign in. Once work email OTP
          verification succeeds, employees can sign in immediately. Optional KYC checks remain
          tracked separately without blocking workspace access.
        </Alert>

        <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-[#ECEAE2]">
          <Link to="/register">
            <Button variant="secondary">Register / Verify Work Email</Button>
          </Link>

          {isAuthenticated && isActiveEmployee ? (
            <Link to="/dashboard">
              <Button variant="primary">
                <span>Enter Employee Workspace</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          ) : (
            <Link to="/login">
              <Button variant="primary">
                <span>Sign In to Workspace</span>
                <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          )}
        </div>
      </div>
    </AuthShell>
  );
};
