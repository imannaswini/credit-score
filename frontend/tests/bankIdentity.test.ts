import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import type { ApiEmployeePublic } from '../src/api/authService';
import {
  AUTHORITATIVE_BANK_REGISTRY,
  buildAuthenticatedEmployeeProfile,
  normalizeCanonicalBankId,
  resolveAuthoritativeBankIdentity,
  type CanonicalBankId,
} from '../src/data/bankIdentity';
import { BANK_DASHBOARD_DATA } from '../src/data/dashboardMockData';
import { LOAN_PRODUCTS_DATA } from '../src/data/loanProductsMockData';

function makeEmployee(overrides: Partial<ApiEmployeePublic>): ApiEmployeePublic {
  return {
    employee_id: 'EMP-0001',
    full_name: 'Test Officer',
    bank_id: 'meridian',
    designation: 'Senior Underwriter',
    department: 'Credit Risk',
    branch_code: 'HQ-001',
    work_email: 'officer@bank.example',
    phone: '+91-9800000001',
    account_status: 'active',
    verification_status: 'pending_review',
    email_verification_status: 'verified',
    identity_verification_status: 'pending',
    liveness_verification_status: 'pending',
    face_match_verification_status: 'pending',
    work_id_verification_status: 'pending',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
    ...overrides,
  };
}

const EXPECTED_BANKS: Array<{
  bankId: CanonicalBankId;
  bankName: string;
  shortCode: 'MCB' | 'PNB' | 'CCB' | 'HTC';
  employeeId: string;
  branchCode: string;
  headquarters: string;
}> = [
  {
    bankId: 'meridian',
    bankName: 'Meridian Commercial Bank',
    shortCode: 'MCB',
    employeeId: 'MCB-4821',
    branchCode: 'MUM-014',
    headquarters: 'Mumbai',
  },
  {
    bankId: 'pinnacle',
    bankName: 'Pinnacle National Bank',
    shortCode: 'PNB',
    employeeId: 'PNB-2190',
    branchCode: 'DEL-003',
    headquarters: 'New Delhi',
  },
  {
    bankId: 'crestline',
    bankName: 'Crestline Corporate Bank',
    shortCode: 'CCB',
    employeeId: 'CCB-3108',
    branchCode: 'BLR-009',
    headquarters: 'Bengaluru',
  },
  {
    bankId: 'harbor',
    bankName: 'Harbor Trust & Credit',
    shortCode: 'HTC',
    employeeId: 'HTC-2134',
    branchCode: 'CHN-007',
    headquarters: 'Chennai',
  },
];

test('resolves all four canonical bank identities, branch context, dashboard data, and loan products', () => {
  for (const spec of EXPECTED_BANKS) {
    const employee = makeEmployee({
      employee_id: spec.employeeId,
      full_name: `${spec.shortCode} Authenticated Officer`,
      bank_id: ` ${spec.bankId.toUpperCase()} `,
      branch_code: spec.branchCode,
      work_email: `officer@${spec.bankId}.example`,
    });

    const resolution = resolveAuthoritativeBankIdentity(employee);
    assert.equal(resolution.status, 'resolved');
    assert.ok(resolution.identity);
    assert.equal(resolution.identity.bankId, spec.bankId);
    assert.equal(resolution.identity.bankName, spec.bankName);
    assert.equal(resolution.identity.shortCode, spec.shortCode);
    assert.equal(resolution.identity.headquarters, spec.headquarters);

    const profile = buildAuthenticatedEmployeeProfile(employee, resolution.identity);
    assert.equal(profile.bankId, spec.bankId);
    assert.equal(profile.employeeId, spec.employeeId);
    assert.equal(profile.branchCode, spec.branchCode);
    assert.equal(profile.branchName, `${spec.headquarters} Branch`);

    const mockDataset = BANK_DASHBOARD_DATA[spec.bankId];
    assert.ok(mockDataset, `Missing BANK_DASHBOARD_DATA entry for ${spec.bankId}`);
    assert.equal(mockDataset.bankId, spec.bankId);
    assert.equal(mockDataset.bankName, spec.bankName);
    assert.equal(mockDataset.shortCode, spec.shortCode);

    const bankProducts = LOAN_PRODUCTS_DATA.filter((p) => p.bankId === spec.bankId);
    assert.ok(bankProducts.length >= 2, `Expected loan products for ${spec.bankId}`);
  }
});

test('never falls back to Meridian when authentication is missing or bank_id is unrecognized', () => {
  assert.equal(normalizeCanonicalBankId(null), null);
  assert.equal(normalizeCanonicalBankId(undefined), null);
  assert.equal(normalizeCanonicalBankId(''), null);
  assert.equal(normalizeCanonicalBankId('unknown_bank'), null);

  const unauth = resolveAuthoritativeBankIdentity(null);
  assert.equal(unauth.status, 'unauthenticated');
  assert.equal(unauth.identity, null);

  const invalid = resolveAuthoritativeBankIdentity(
    makeEmployee({ employee_id: 'HTC-2134', bank_id: 'unknown_bank' })
  );
  assert.equal(invalid.status, 'invalid_bank');
  assert.equal(invalid.identity, null);
  assert.ok(invalid.errorMessage.length > 0);
  assert.notEqual(
    invalid.identity,
    AUTHORITATIVE_BANK_REGISTRY.meridian as unknown
  );
});

test('HTC-2134 login, refresh, logout, and cross-bank re-login maintain strict bank consistency', () => {
  const harborOfficer = makeEmployee({
    employee_id: 'HTC-2134',
    full_name: 'Karthik Subramanian',
    bank_id: 'harbor',
    branch_code: 'CHN-007',
  });
  const firstResolution = resolveAuthoritativeBankIdentity(harborOfficer);
  assert.equal(firstResolution.status, 'resolved');
  assert.equal(firstResolution.identity?.bankName, 'Harbor Trust & Credit');
  assert.equal(firstResolution.identity?.shortCode, 'HTC');

  // Simulated refresh retains HTC identity from server-verified employee profile.
  const refreshedResolution = resolveAuthoritativeBankIdentity({ ...harborOfficer });
  assert.equal(refreshedResolution.status, 'resolved');
  assert.equal(refreshedResolution.identity?.bankId, 'harbor');

  // Simulated logout clears bank identity cleanly with zero Meridian fallback.
  const loggedOutResolution = resolveAuthoritativeBankIdentity(null);
  assert.equal(loggedOutResolution.status, 'unauthenticated');
  assert.equal(loggedOutResolution.identity, null);

  // Subsequent login as Crestline officer switches context exclusively to Crestline.
  const crestlineOfficer = makeEmployee({
    employee_id: 'CCB-3108',
    full_name: 'Meera Krishnan',
    bank_id: 'crestline',
    branch_code: 'BLR-009',
  });
  const secondResolution = resolveAuthoritativeBankIdentity(crestlineOfficer);
  assert.equal(secondResolution.status, 'resolved');
  assert.equal(secondResolution.identity?.bankId, 'crestline');
  assert.equal(secondResolution.identity?.bankName, 'Crestline Corporate Bank');
  assert.equal(secondResolution.identity?.shortCode, 'CCB');
});

test('dashboard shell and workspace context contain no Backend Online UI or bank-switcher dropdown or Meridian fallback', () => {
  const frontendRoot = path.resolve(process.cwd());
  const shellSource = fs.readFileSync(
    path.join(frontendRoot, 'src', 'components', 'dashboard', 'WorkspaceShell.tsx'),
    'utf8'
  );
  const contextSource = fs.readFileSync(
    path.join(frontendRoot, 'src', 'context', 'WorkspaceContext.tsx'),
    'utf8'
  );

  assert.equal(shellSource.includes('BackendStatusControl'), false);
  assert.equal(shellSource.includes('Backend Online'), false);
  assert.equal(shellSource.includes('bank-preview-select'), false);
  assert.equal(shellSource.includes('Switch Bank Branding Preview'), false);
  assert.equal(shellSource.includes('<select'), false);
  assert.equal(shellSource.includes('authenticated-bank-identity'), true);

  assert.equal(contextSource.includes('setBankId'), false);
  assert.equal(contextSource.includes('?? BANK_DASHBOARD_DATA.meridian'), false);
});
