import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  buildPasswordResetRequestPayload,
  executeRecoveryOtpDispatch,
  validatePasswordResetRequestInput,
} from '../src/pages/auth/forgotPasswordUtils.ts';

test('ForgotPasswordPage initializes bank selection empty with explicit placeholder and invalidation notice', () => {
  const pagePath = path.resolve(import.meta.dirname, '../src/pages/auth/ForgotPasswordPage.tsx');
  const source = fs.readFileSync(pagePath, 'utf8');

  assert.match(source, /useState\(''\)/, 'Expected initial bankId state to be empty string');
  assert.doesNotMatch(
    source,
    /useState\(BANK_INSTITUTIONS\[0\]\.id\)/,
    'Silent default bankId to meridian must not be present'
  );
  assert.match(source, /placeholder="Select your bank institution"/);
  assert.match(
    source,
    /bank institution,\s*corporate work email,\s*and employee ID must all match/i
  );
  assert.match(
    source,
    /Requesting a new code invalidates all previously sent codes\. Always use the latest email\./
  );
  assert.match(source, /onClearOtp:\s*\(\)\s*=>\s*setOtp\(''\)/);
});

test('Empty bank selection fails validation and blocks form submission', () => {
  const err = validatePasswordResetRequestInput({
    bankId: '',
    workEmail: 'officer@harbortrust.example',
    employeeId: 'HTC-4821',
  });
  assert.deepEqual(err, {
    title: 'Bank Institution Required',
    message: 'Select the registered bank institution associated with your employee account.',
  });

  const whitespaceErr = validatePasswordResetRequestInput({
    bankId: '   ',
    workEmail: 'officer@harbortrust.example',
    employeeId: 'HTC-4821',
  });
  assert.equal(whitespaceErr?.title, 'Bank Institution Required');
});

test('Explicit bank selection passes validation and preserves exact normalized payload', () => {
  const err = validatePasswordResetRequestInput({
    bankId: 'harbor',
    workEmail: 'Officer@HarborTrust.Example',
    employeeId: 'htc-4821',
  });
  assert.equal(err, null);

  const payload = buildPasswordResetRequestPayload({
    bankId: ' Harbor ',
    workEmail: ' Officer@HarborTrust.Example ',
    employeeId: ' htc-4821 ',
  });
  assert.deepEqual(payload, {
    bank_id: 'harbor',
    work_email: 'officer@harbortrust.example',
    employee_id: 'HTC-4821',
  });
});

test('Successful resend clears current OTP input and updates cooldown', async () => {
  let otp = '654321';
  let dispatchMessage = '';
  let cooldown = 0;
  let movedToOtp = false;
  let loadingStates: boolean[] = [];

  const ok = await executeRecoveryOtpDispatch({
    bankId: 'harbor',
    workEmail: 'officer@harbortrust.example',
    employeeId: 'HTC-4821',
    requestOtp: async () => ({
      message: 'If a matching institutional employee account exists, a password recovery code has been dispatched.',
      expires_in_seconds: 600,
      cooldown_seconds: 30,
      provider: 'brevo',
    }),
    formatError: () => ({ title: 'Error', message: 'Error' }),
    onClearOtp: () => {
      otp = '';
    },
    onDispatchMessage: (msg) => {
      dispatchMessage = msg;
    },
    onCooldown: (sec) => {
      cooldown = sec;
    },
    onMoveToOtpStep: () => {
      movedToOtp = true;
    },
    onFeedback: () => {},
    onLoadingChange: (loading) => {
      loadingStates.push(loading);
    },
  });

  assert.equal(ok, true);
  assert.equal(otp, '');
  assert.match(dispatchMessage, /password recovery code/i);
  assert.equal(cooldown, 30);
  assert.equal(movedToOtp, true);
  assert.deepEqual(loadingStates, [true, false]);
});

test('Failed resend preserves current OTP input and exposes feedback', async () => {
  let otp = '123456';
  let cooldown = 0;
  let feedback: { title: string; message: string; retryAfterSeconds?: number } | null = null;
  let loadingStates: boolean[] = [];

  const ok = await executeRecoveryOtpDispatch({
    bankId: 'harbor',
    workEmail: 'officer@harbortrust.example',
    employeeId: 'HTC-4821',
    requestOtp: async () => {
      throw new Error('rate limited');
    },
    formatError: () => ({
      title: 'Rate Limit Active',
      message: 'Please wait 22 seconds before requesting another OTP.',
      retryAfterSeconds: 22,
    }),
    onClearOtp: () => {
      otp = '';
    },
    onDispatchMessage: () => {},
    onCooldown: (sec) => {
      cooldown = sec;
    },
    onMoveToOtpStep: () => {},
    onFeedback: (fb) => {
      feedback = fb;
    },
    onLoadingChange: (loading) => {
      loadingStates.push(loading);
    },
  });

  assert.equal(ok, false);
  assert.equal(otp, '123456');
  assert.equal(cooldown, 22);
  assert.equal(feedback?.title, 'Rate Limit Active');
  assert.deepEqual(loadingStates, [true, false]);
});
