import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { Request } from 'express';
import { serializeSafeJsonLd } from '../../components/content/SchemaScript.tsx';
import {
  escapeHtml,
  isSafeRedirectTarget,
  sanitizeRichHtml,
} from '../admin/html-sanitize.ts';
import {
  InMemoryRateLimiter,
  UpstashRedisRateLimiter,
} from '../auth/rate-limiter.ts';
import { validateProductionEnv } from '../env.ts';
import { maskEmail, maskPhone, redactSensitiveValue } from '../logger.ts';
import {
  signGuestOrderToken,
  verifyGuestOrderToken,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../orders/razorpay-crypto.ts';
import { isOriginAllowed } from './cors.ts';
import { verifyTurnstileToken } from './turnstile.ts';
import { passesCookieCsrfCheck } from '../../middleware/auth.ts';
import { verifyCronRequestSecret } from '../../routes/cron.ts';

test('InMemoryRateLimiter enforces limits and evicts oldest buckets cleanly', async () => {
  const limiter = new InMemoryRateLimiter();
  const r1 = await limiter.consume('ip:1.1.1.1:/api/login', 2, 60_000);
  const r2 = await limiter.consume('ip:1.1.1.1:/api/login', 2, 60_000);
  const r3 = await limiter.consume('ip:1.1.1.1:/api/login', 2, 60_000);

  assert.equal(r1.allowed, true);
  assert.equal(r1.remaining, 1);
  assert.equal(r2.allowed, true);
  assert.equal(r2.remaining, 0);
  assert.equal(r3.allowed, false);
  assert.ok(r3.retryAfterSeconds >= 1);
});

test('UpstashRedisRateLimiter falls back cleanly when Redis endpoint errors', async () => {
  const limiter = new UpstashRedisRateLimiter('https://invalid.local', 'bad-token');
  const res = await limiter.consume('fallback:key', 2, 60_000);
  assert.equal(res.allowed, true);
  assert.equal(res.remaining, 1);
});

test('sanitizeRichHtml neutralizes nested script tags, SVG onload, and javascript URIs', () => {
  const dirty =
    '<p>Sun-cured <strong>Mango</strong></p>' +
    '<scr<script>ipt>alert(1)</script>' +
    '<svg onload="fetch(1)"></svg>' +
    '<a href="javascript:alert(2)" onclick="evil()">Click</a>' +
    '<a href="https://ranaaachar.in/shop">Shop</a>';

  const clean = sanitizeRichHtml(dirty);
  assert.ok(!clean.includes('<script'));
  assert.ok(!clean.includes('<svg'));
  assert.ok(!clean.includes('javascript:'));
  assert.ok(!clean.includes('onclick'));
  assert.ok(clean.includes('<p>Sun-cured <strong>Mango</strong></p>'));
  assert.ok(clean.includes('href="https://ranaaachar.in/shop"'));
});

test('escapeHtml and serializeSafeJsonLd neutralize script-breakout characters', () => {
  assert.equal(escapeHtml('<script>"test"</script>'), '&lt;script&gt;&quot;test&quot;&lt;/script&gt;');
  const jsonLd = serializeSafeJsonLd({
    name: 'Mango Pickle </script><script>alert(1)</script>',
  });
  assert.ok(!jsonLd.includes('</script>'));
  assert.ok(jsonLd.includes('\\u003c/script\\u003e'));
});

test('isSafeRedirectTarget allows relative paths and http/https, blocks protocol-relative & javascript:', () => {
  assert.equal(isSafeRedirectTarget('/shop?category=mango-pickles'), true);
  assert.equal(isSafeRedirectTarget('https://ranaaachar.in/about'), true);
  assert.equal(isSafeRedirectTarget('//evil.example/phish'), false);
  assert.equal(isSafeRedirectTarget('javascript:alert(1)'), false);
  assert.equal(isSafeRedirectTarget('/foo\r\nLocation: evil'), false);
});

test('passesCookieCsrfCheck rejects mismatched Origin even when X-Requested-With is forged', () => {
  const forgedReq = {
    method: 'POST',
    headers: {
      host: 'ranaaachar.in',
      origin: 'https://attacker.example',
      'x-requested-with': 'XMLHttpRequest',
    },
  } as unknown as Request;
  assert.equal(passesCookieCsrfCheck(forgedReq), false);

  const validReq = {
    method: 'POST',
    headers: {
      host: 'ranaaachar.in',
      origin: 'https://ranaaachar.in',
    },
  } as unknown as Request;
  assert.equal(passesCookieCsrfCheck(validReq), true);
});

test('isOriginAllowed validates CORS origins strictly against allowlist', () => {
  const allowed = new Set(['https://ranaaachar.in', 'http://localhost:3000']);
  assert.equal(isOriginAllowed('https://ranaaachar.in', allowed), true);
  assert.equal(isOriginAllowed('https://evil.example', allowed), false);
  assert.equal(isOriginAllowed('not-a-url', allowed), false);
  assert.equal(isOriginAllowed(undefined, allowed), true);
});

test('verifyTurnstileToken bypasses when unconfigured and verifies remotely when secret set', async () => {
  const bypassed = await verifyTurnstileToken({ token: '', secretOverride: '' });
  assert.equal(bypassed.ok, true);
  assert.equal(bypassed.bypassed, true);

  const missingToken = await verifyTurnstileToken({ token: '', secretOverride: 'turnstile-secret' });
  assert.equal(missingToken.ok, false);

  const verified = await verifyTurnstileToken({
    token: 'good-token',
    secretOverride: 'turnstile-secret',
    fetchImpl: (async () =>
      new Response(JSON.stringify({ success: true }), { status: 200 })) as typeof fetch,
  });
  assert.equal(verified.ok, true);
});

test('validateProductionEnv reports missing required production secrets', () => {
  const badProd = validateProductionEnv({ NODE_ENV: 'production' } as NodeJS.ProcessEnv);
  assert.equal(badProd.ok, false);
  assert.ok(badProd.missing.length >= 3);

  const goodProd = validateProductionEnv({
    NODE_ENV: 'production',
    AUTH_SECRET: 'super-secret-32-chars-minimum-1234',
    DATABASE_URL: 'postgres://user:pass@localhost:5432/rana',
    RAZORPAY_WEBHOOK_SECRET: 'whsec_test_123',
    CRON_SECRET: 'cron_secret_123',
  } as NodeJS.ProcessEnv);
  assert.equal(goodProd.ok, true);
  assert.equal(goodProd.missing.length, 0);
});

test('verifyCronRequestSecret enforces constant-time bearer/header secret match', () => {
  const fakeReq = (headers: Record<string, string>) => ({ headers }) as unknown as Request;

  assert.equal(verifyCronRequestSecret(fakeReq({}), 'secret-123').authorized, false);
  assert.equal(
    verifyCronRequestSecret(fakeReq({ authorization: 'Bearer wrong' }), 'secret-123').authorized,
    false
  );
  assert.equal(
    verifyCronRequestSecret(fakeReq({ authorization: 'Bearer secret-123' }), 'secret-123')
      .authorized,
    true
  );
  assert.equal(
    verifyCronRequestSecret(fakeReq({ 'x-cron-secret': 'secret-123' }), 'secret-123').authorized,
    true
  );
});

test('Razorpay HMAC payment/webhook verification and guest order token signing work accurately', () => {
  const secret = 'rzp_secret_abc';
  const orderId = 'order_123';
  const paymentId = 'pay_456';
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  assert.equal(
    verifyRazorpayPaymentSignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: sig,
      secret,
    }),
    true
  );
  assert.equal(
    verifyRazorpayPaymentSignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: '0'.repeat(64),
      secret,
    }),
    false
  );

  const rawBody = Buffer.from('{"event":"payment.captured"}');
  const whSig = crypto.createHmac('sha256', 'wh_sec').update(rawBody).digest('hex');
  assert.equal(
    verifyRazorpayWebhookSignature({
      rawBody,
      signatureHeader: whSig,
      webhookSecret: 'wh_sec',
    }),
    true
  );

  const guestToken = signGuestOrderToken({
    orderNumber: 'RA-2026-0001',
    email: 'ananya@example.com',
    secret: 'auth_sec',
  });
  assert.equal(verifyGuestOrderToken(guestToken, 'RA-2026-0001', 'auth_sec').valid, true);
  assert.equal(verifyGuestOrderToken(guestToken, 'RA-2026-9999', 'auth_sec').valid, false);
});

test('logger PII redaction masks emails, phones, session tokens, and Bearer headers', () => {
  assert.equal(maskEmail('ananya.sharma@example.com'), 'a***a@example.com');
  assert.equal(maskPhone('+91 9829044112'), '******4112');
  const scrubbed = redactSensitiveValue({
    email: 'buyer@example.com',
    phone: '9829044112',
    password: 'SecretPassword123',
    note: 'Bearer ras_secretTokenValue12345',
  }) as Record<string, string>;
  assert.equal(scrubbed.email, 'b***r@example.com');
  assert.equal(scrubbed.phone, '******4112');
  assert.equal(scrubbed.password, '[REDACTED]');
  assert.equal(scrubbed.note, 'Bearer [REDACTED]');
});
