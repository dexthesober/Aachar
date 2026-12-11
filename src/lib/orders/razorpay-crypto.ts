import crypto from 'node:crypto';

function timingSafeHexEquals(expectedHex: string, actualHex: string): boolean {
  const a = expectedHex.trim().toLowerCase();
  const b = actualHex.trim().toLowerCase();
  if (!/^[a-f0-9]+$/.test(a) || !/^[a-f0-9]+$/.test(b)) {
    return false;
  }
  const bufA = Buffer.from(a, 'hex');
  const bufB = Buffer.from(b, 'hex');
  if (bufA.length === 0 || bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Verifies Razorpay Checkout callback signature:
 * HMAC-SHA256(razorpay_order_id + "|" + razorpay_payment_id, RAZORPAY_KEY_SECRET)
 */
export function verifyRazorpayPaymentSignature(params: {
  razorpayOrderId: string;
  razorpayPaymentId: string;
  razorpaySignature: string;
  secret: string;
}): boolean {
  if (!params.razorpayOrderId || !params.razorpayPaymentId || !params.razorpaySignature || !params.secret) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', params.secret)
    .update(`${params.razorpayOrderId}|${params.razorpayPaymentId}`)
    .digest('hex');
  return timingSafeHexEquals(expected, params.razorpaySignature);
}

/**
 * Verifies Razorpay webhook signature (`X-Razorpay-Signature`) against exact raw request bytes.
 */
export function verifyRazorpayWebhookSignature(params: {
  rawBody: Buffer | string;
  signatureHeader: string | undefined;
  webhookSecret: string;
}): boolean {
  if (!params.signatureHeader || !params.webhookSecret) {
    return false;
  }
  const expected = crypto
    .createHmac('sha256', params.webhookSecret)
    .update(params.rawBody)
    .digest('hex');
  return timingSafeHexEquals(expected, params.signatureHeader);
}

export function hashWebhookPayload(rawBody: Buffer | string): string {
  return crypto.createHash('sha256').update(rawBody).digest('hex');
}

export function validateRazorpayAmountCurrency(params: {
  expectedPaise: number;
  paidPaise: number;
  currency?: string | null;
}): { valid: boolean; reason?: string } {
  const currency = (params.currency || 'INR').toUpperCase();
  if (currency !== 'INR') {
    return { valid: false, reason: `Unexpected currency "${currency}". Expected INR.` };
  }
  if (!Number.isFinite(params.paidPaise) || params.paidPaise <= 0) {
    return { valid: false, reason: 'Invalid paid amount in paise.' };
  }
  if (Math.round(params.expectedPaise) !== Math.round(params.paidPaise)) {
    return {
      valid: false,
      reason: `Paid amount (${params.paidPaise} paise) does not match order total (${params.expectedPaise} paise).`,
    };
  }
  return { valid: true };
}

export function hashGuestAccessToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Generates an expiring HMAC-signed token allowing guest buyers to view their order,
 * invoice PDF, and post-order account conversion link safely without logging in.
 */
export function signGuestOrderToken(params: {
  orderNumber: string;
  email: string;
  secret: string;
  ttlSeconds?: number;
}): string {
  const exp = Math.floor(Date.now() / 1000) + (params.ttlSeconds ?? 14 * 86400);
  const payload = Buffer.from(
    JSON.stringify({
      o: params.orderNumber,
      e: params.email.trim().toLowerCase(),
      exp,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', params.secret)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyGuestOrderToken(
  token: string | null | undefined,
  expectedOrderNumber: string,
  secret: string
): { valid: boolean; email?: string } {
  if (!token || !secret || !token.includes('.')) {
    return { valid: false };
  }
  const parts = token.split('.');
  if (parts.length !== 2) return { valid: false };
  const [payload, providedSig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(payload)
    .digest('base64url');
  const a = Buffer.from(expectedSig);
  const b = Buffer.from(providedSig);
  if (a.length === 0 || a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false };
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      o?: string;
      e?: string;
      exp?: number;
    };
    if (!parsed.o || !parsed.exp) return { valid: false };
    if (parsed.o.toUpperCase() !== expectedOrderNumber.trim().toUpperCase()) {
      return { valid: false };
    }
    if (Math.floor(Date.now() / 1000) > parsed.exp) {
      return { valid: false };
    }
    return { valid: true, email: parsed.e };
  } catch {
    return { valid: false };
  }
}
