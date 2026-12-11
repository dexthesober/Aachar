import crypto from 'node:crypto';
import { getAuthSecret } from '../env.ts';

export function hashToken(rawToken: string, secretOverride?: string): string {
  const secret = secretOverride ?? getAuthSecret();
  return crypto.createHmac('sha256', secret).update(rawToken).digest('hex');
}

export function generateOpaqueToken(byteLength = 32, secretOverride?: string): {
  raw: string;
  hash: string;
} {
  const raw = crypto.randomBytes(byteLength).toString('base64url');
  return {
    raw,
    hash: hashToken(raw, secretOverride),
  };
}

export function generateNumericOtp(digits = 6, secretOverride?: string): {
  otp: string;
  hash: string;
} {
  const min = 10 ** (digits - 1);
  const max = 10 ** digits;
  const otp = String(crypto.randomInt(min, max));
  return {
    otp,
    hash: hashToken(otp, secretOverride),
  };
}

export function timingSafeEqualStrings(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifyHashedToken(
  rawToken: string,
  expectedHash: string,
  expiresAt: Date,
  usedAt?: Date | null,
  now = new Date(),
  secretOverride?: string
): { valid: boolean; reason?: 'used' | 'expired' | 'mismatch' } {
  if (usedAt) return { valid: false, reason: 'used' };
  if (expiresAt.getTime() <= now.getTime()) return { valid: false, reason: 'expired' };
  const candidateHash = hashToken(rawToken, secretOverride);
  if (!timingSafeEqualStrings(candidateHash, expectedHash)) {
    return { valid: false, reason: 'mismatch' };
  }
  return { valid: true };
}
