import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { isEligibleActiveEmployee } from '../src/api/employeeAccess.ts';
import type { ApiEmployeePublic } from '../src/api/authService.ts';

function makeEmployee(overrides: Partial<ApiEmployeePublic> = {}): ApiEmployeePublic {
  return {
    employee_id: 'HTC-4821',
    full_name: 'Nisha Patel',
    bank_id: 'harbor',
    designation: 'Credit Risk Analyst',
    department: 'Retail & MSME Underwriting',
    branch_code: 'CHE-02',
    work_email: 'nisha.patel@harbortrust.example',
    phone: '+91 98400 12345',
    account_status: 'active',
    verification_status: 'pending_review',
    email_verification_status: 'verified',
    identity_verification_status: 'pending',
    liveness_verification_status: 'pending',
    face_match_verification_status: 'pending',
    work_id_verification_status: 'pending',
    created_at: '2026-12-14T00:00:00Z',
    updated_at: '2026-12-14T00:00:00Z',
    ...overrides,
  };
}

test('isEligibleActiveEmployee activates email-verified employees without compliance approval', () => {
  assert.equal(isEligibleActiveEmployee(makeEmployee()), true);
  assert.equal(
    isEligibleActiveEmployee(makeEmployee({ verification_status: 'under_compliance_review' })),
    true
  );
  assert.equal(
    isEligibleActiveEmployee(makeEmployee({ verification_status: 'action_required' })),
    true
  );
});

test('isEligibleActiveEmployee rejects unverified email, disabled, suspended, and rejected accounts', () => {
  assert.equal(
    isEligibleActiveEmployee(
      makeEmployee({
        account_status: 'pending_email_verification',
        email_verification_status: 'pending',
      })
    ),
    false
  );
  assert.equal(isEligibleActiveEmployee(makeEmployee({ email_verification_status: 'pending' })), false);
  assert.equal(isEligibleActiveEmployee(makeEmployee({ account_status: 'disabled' })), false);
  assert.equal(isEligibleActiveEmployee(makeEmployee({ account_status: 'suspended' })), false);
  assert.equal(isEligibleActiveEmployee(makeEmployee({ account_status: 'rejected' })), false);
  assert.equal(isEligibleActiveEmployee(makeEmployee({ verification_status: 'rejected' })), false);
  assert.equal(isEligibleActiveEmployee(null), false);
});

test('isEligibleActiveEmployee supports legacy projections omitting account_status', () => {
  assert.equal(
    isEligibleActiveEmployee(
      makeEmployee({
        account_status: undefined,
        email_verification_status: 'verified',
        verification_status: 'pending_review',
      })
    ),
    true
  );
  assert.equal(
    isEligibleActiveEmployee(
      makeEmployee({
        account_status: undefined,
        email_verification_status: 'pending',
        verification_status: 'pending_review',
      })
    ),
    false
  );
  assert.equal(
    isEligibleActiveEmployee(
      makeEmployee({
        account_status: undefined,
        email_verification_status: 'verified',
        verification_status: 'rejected',
      })
    ),
    false
  );
});

test('Frontend auth pages remove compliance wait gates and demo preview selector', () => {
  const srcRoot = path.resolve(import.meta.dirname, '../src');
  const appSource = fs.readFileSync(path.join(srcRoot, 'App.tsx'), 'utf8');
  const registerSource = fs.readFileSync(
    path.join(srcRoot, 'pages/auth/EmployeeRegisterPage.tsx'),
    'utf8'
  );
  const loginSource = fs.readFileSync(
    path.join(srcRoot, 'pages/auth/EmployeeLoginPage.tsx'),
    'utf8'
  );
  const statusSource = fs.readFileSync(
    path.join(srcRoot, 'pages/auth/VerificationStatusPage.tsx'),
    'utf8'
  );

  assert.match(appSource, /isActiveEmployee/);
  assert.doesNotMatch(appSource, /to="\/verification-status"/);
  assert.match(registerSource, /navigateToLogin/);
  assert.doesNotMatch(registerSource, /verification-status/);
  assert.doesNotMatch(loginSource, /verification-status/);
  assert.doesNotMatch(statusSource, /Status Screen Preview Selector/);
  assert.doesNotMatch(statusSource, /DEMO_VERIFICATION_PROFILES/);
});
