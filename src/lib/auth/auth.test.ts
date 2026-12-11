import assert from 'node:assert/strict';
import test from 'node:test';
import {
  evaluatePasswordStrength,
  hashPassword,
  isCommonOrBreachedPassword,
  validatePasswordPolicy,
  verifyPassword,
} from './password.ts';
import {
  generateNumericOtp,
  generateOpaqueToken,
  hashToken,
  verifyHashedToken,
} from './tokens.ts';
import { validateCallbackUrl } from './redirect.ts';
import {
  InMemoryRateLimiter,
  LOCKOUT_DURATION_MS,
  MAX_FAILED_LOGIN_ATTEMPTS,
  computeNextLockoutState,
  isAccountLocked,
} from './rate-limiter.ts';
import { canAccessUserResource, hasRequiredRole } from './guards.ts';
import { indianAddressSchema, registerSchema } from '../validations/auth.ts';

test('password policy rejects short or breached passwords and hashes securely with scrypt', () => {
  assert.equal(isCommonOrBreachedPassword('password123'), true);
  assert.equal(isCommonOrBreachedPassword('RanaAachar'), true);
  assert.equal(validatePasswordPolicy('password123').ok, false);
  assert.equal(validatePasswordPolicy('short1A').ok, false);
  assert.equal(validatePasswordPolicy('nouppercase12').ok, false);
  assert.equal(validatePasswordPolicy('JaipurPickle#2026').ok, true);

  const strength = evaluatePasswordStrength('JaipurPickle#2026');
  assert.equal(strength.score, 4);
  assert.equal(strength.label, 'Strong');

  const stored = hashPassword('JaipurPickle#2026');
  assert.equal(verifyPassword('JaipurPickle#2026', stored), true);
  assert.equal(verifyPassword('WrongPassword1!', stored), false);
});

test('hashed one-time verification tokens validate expiry, reuse, and constant-time match', () => {
  const secret = 'unit-test-secret';
  const { raw, hash } = generateOpaqueToken(24, secret);
  assert.notEqual(raw, hash);
  assert.equal(hashToken(raw, secret), hash);

  const future = new Date(Date.now() + 60_000);
  const past = new Date(Date.now() - 60_000);

  assert.deepEqual(verifyHashedToken(raw, hash, future, null, new Date(), secret), { valid: true });
  assert.deepEqual(verifyHashedToken('tampered', hash, future, null, new Date(), secret), {
    valid: false,
    reason: 'mismatch',
  });
  assert.deepEqual(verifyHashedToken(raw, hash, past, null, new Date(), secret), {
    valid: false,
    reason: 'expired',
  });
  assert.deepEqual(verifyHashedToken(raw, hash, future, new Date(), new Date(), secret), {
    valid: false,
    reason: 'used',
  });

  const otp = generateNumericOtp(6, secret);
  assert.match(otp.otp, /^\d{6}$/);
  assert.equal(verifyHashedToken(otp.otp, otp.hash, future, null, new Date(), secret).valid, true);
});

test('validateCallbackUrl blocks open redirects and recursive auth loops', () => {
  assert.equal(validateCallbackUrl('/checkout?step=2'), '/checkout?step=2');
  assert.equal(validateCallbackUrl('/account/orders/RA-2026-1001'), '/account/orders/RA-2026-1001');
  assert.equal(validateCallbackUrl('https://evil.example.com/steal'), '/account');
  assert.equal(validateCallbackUrl('//evil.example.com'), '/account');
  assert.equal(validateCallbackUrl('/\\evil.example.com'), '/account');
  assert.equal(validateCallbackUrl('javascript:alert(1)'), '/account');
  assert.equal(validateCallbackUrl('/login'), '/account');
  assert.equal(validateCallbackUrl('/register?foo=1', '/shop'), '/shop');
});

test('rate limiter throttles after limit and brute-force lockout locks at 5 attempts', async () => {
  const limiter = new InMemoryRateLimiter();
  for (let i = 0; i < 3; i++) {
    const res = await limiter.consume('ip:login', 3, 60_000);
    assert.equal(res.allowed, true);
  }
  const blocked = await limiter.consume('ip:login', 3, 60_000);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);

  const now = new Date();
  let attempts = 0;
  let lockedUntil: Date | null = null;
  for (let i = 0; i < MAX_FAILED_LOGIN_ATTEMPTS; i++) {
    const next = computeNextLockoutState(attempts, now);
    attempts = next.failedLoginAttempts;
    lockedUntil = next.lockedUntil;
  }
  assert.equal(attempts, 5);
  assert.ok(lockedUntil);
  assert.equal(isAccountLocked(lockedUntil, now), true);
  assert.equal(
    isAccountLocked(lockedUntil, new Date(now.getTime() + LOCKOUT_DURATION_MS + 1000)),
    false
  );
});

test('role and ownership guards isolate customer orders properly', () => {
  assert.equal(hasRequiredRole('super_admin', ['super_admin', 'staff']), true);
  assert.equal(hasRequiredRole('customer', ['super_admin', 'staff']), false);
  assert.equal(canAccessUserResource(10, { id: 10, role: 'customer' }), true);
  assert.equal(canAccessUserResource(11, { id: 10, role: 'customer' }), false);
  assert.equal(canAccessUserResource(11, { id: 2, role: 'staff' }), true);
});

test('Indian address and registration Zod schemas validate mobile, pincode, terms, and confirmPassword', () => {
  const validAddr = indianAddressSchema.safeParse({
    label: 'Home',
    addressType: 'home',
    fullName: 'Priya Verma',
    phone: '+91 98290-55441',
    line1: '18, Civil Lines Road',
    landmark: 'Near Raj Bhavan Circle',
    pincode: '302006',
    city: 'Jaipur',
    state: 'Rajasthan',
    isDefault: true,
  });
  assert.equal(validAddr.success, true);
  if (validAddr.success) {
    assert.equal(validAddr.data.phone, '9829055441');
  }

  const badPhoneAddr = indianAddressSchema.safeParse({
    label: 'Home',
    fullName: 'Priya Verma',
    phone: '1234567890',
    line1: '18, Civil Lines Road',
    pincode: '302006',
    city: 'Jaipur',
    state: 'Rajasthan',
  });
  assert.equal(badPhoneAddr.success, false);

  const mismatchReg = registerSchema.safeParse({
    name: 'Aarav Singh',
    email: 'aarav@ranaaachar.in',
    phone: '9829044112',
    password: 'JaipurPickle#2026',
    confirmPassword: 'DifferentPassword1!',
    acceptTerms: true,
  });
  assert.equal(mismatchReg.success, false);
});
