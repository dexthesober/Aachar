import crypto from 'node:crypto';

export * from './password-policy.ts';

/**
 * Password hashing using Node's native scrypt KDF:
 * - N = 16384 (2^14 cost parameter)
 * - r = 8 block size
 * - p = 1 parallelization
 * - keylen = 64 bytes with 16-byte CSPRNG salt
 * Equivalent security margin to bcrypt cost ~12 without native addon fragility.
 */
export const SCRYPT_OPTIONS = {
  N: 16384,
  r: 8,
  p: 1,
  maxmem: 32 * 1024 * 1024,
} as const;

const KEYLEN = 64;

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, KEYLEN, SCRYPT_OPTIONS).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  try {
    const actualBuf = crypto.scryptSync(password, salt, KEYLEN, SCRYPT_OPTIONS);
    const expectedBuf = Buffer.from(expectedHex, 'hex');
    if (actualBuf.length !== expectedBuf.length) return false;
    return crypto.timingSafeEqual(actualBuf, expectedBuf);
  } catch {
    return false;
  }
}
