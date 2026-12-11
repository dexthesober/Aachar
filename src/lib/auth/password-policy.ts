export const COMMON_BREACHED_PASSWORDS = new Set([
  'password',
  'password123',
  '123456',
  '12345678',
  '123456789',
  '1234567890',
  'qwerty',
  'qwerty123',
  'admin123',
  'welcome123',
  'letmein',
  'iloveyou',
  'abc123',
  '111111',
  '000000',
  'india123',
  'ranaaachar',
  'rana1234',
  'achar123',
  'sunshine',
  'princess',
  'football',
  'monkey123',
  'dragon123',
  'pass@123',
  'test@123',
  'user@123',
]);

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  label: 'Very Weak' | 'Weak' | 'Fair' | 'Good' | 'Strong';
  checks: {
    minLength: boolean;
    hasUpper: boolean;
    hasLower: boolean;
    hasNumber: boolean;
    hasSymbol: boolean;
    notCommon: boolean;
  };
}

export function isCommonOrBreachedPassword(password: string): boolean {
  const normalized = password.trim().toLowerCase();
  if (!normalized) return true;
  if (COMMON_BREACHED_PASSWORDS.has(normalized)) return true;
  if (/^(.)\1{5,}$/.test(normalized)) return true;
  return false;
}

export function evaluatePasswordStrength(password: string): PasswordStrengthResult {
  const checks = {
    minLength: password.length >= 8,
    hasUpper: /[A-Z]/.test(password),
    hasLower: /[a-z]/.test(password),
    hasNumber: /\d/.test(password),
    hasSymbol: /[^A-Za-z0-9]/.test(password),
    notCommon: !isCommonOrBreachedPassword(password),
  };

  let rawScore = 0;
  if (checks.minLength) rawScore += 1;
  if (checks.hasUpper && checks.hasLower) rawScore += 1;
  if (checks.hasNumber) rawScore += 1;
  if (checks.hasSymbol || password.length >= 12) rawScore += 1;
  if (!checks.notCommon || password.length < 6) {
    rawScore = Math.min(rawScore, 1);
  }

  const score = Math.max(0, Math.min(4, rawScore)) as 0 | 1 | 2 | 3 | 4;
  const labels: Record<PasswordStrengthResult['score'], PasswordStrengthResult['label']> = {
    0: 'Very Weak',
    1: 'Weak',
    2: 'Fair',
    3: 'Good',
    4: 'Strong',
  };

  return {
    score,
    label: labels[score],
    checks,
  };
}

export function validatePasswordPolicy(password: string): { ok: boolean; error?: string } {
  if (password.length < 8) {
    return { ok: false, error: 'Password must be at least 8 characters long.' };
  }
  if (password.length > 100) {
    return { ok: false, error: 'Password must not exceed 100 characters.' };
  }
  if (isCommonOrBreachedPassword(password)) {
    return {
      ok: false,
      error: 'This password appears in common breach lists. Choose a unique passphrase.',
    };
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/\d/.test(password)) {
    return {
      ok: false,
      error: 'Include at least one uppercase letter, one lowercase letter, and one number.',
    };
  }
  return { ok: true };
}
