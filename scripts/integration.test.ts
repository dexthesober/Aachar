import test from 'node:test';
import assert from 'node:assert/strict';

const BASE_URL = (process.env.TEST_BASE_URL || 'http://localhost:3000').replace(/\/+$/, '');

test('GET /api/health confirms DB readiness and returns X-Request-Id header', async () => {
  const res = await fetch(`${BASE_URL}/api/health`);
  assert.equal(res.status, 200);
  assert.ok(res.headers.get('x-request-id'));
  assert.equal(res.headers.get('x-powered-by'), null);
  const body = (await res.json()) as {
    ok: boolean;
    service: string;
    database: { ok: boolean; latencyMs: number };
    integrations: Record<string, boolean>;
  };
  assert.equal(body.ok, true);
  assert.equal(body.service, 'rana-aachar-api');
  assert.equal(body.database.ok, true);
  assert.equal(typeof body.database.latencyMs, 'number');
});

test('Protected customer & admin endpoints enforce authentication and RBAC', async () => {
  const unauthAccount = await fetch(`${BASE_URL}/api/account/orders`);
  assert.equal(unauthAccount.status, 401);

  const unauthAdmin = await fetch(`${BASE_URL}/api/admin/orders`);
  assert.equal(unauthAdmin.status, 401);

  const unauthCron = await fetch(`${BASE_URL}/api/cron/reconcile-payments`, {
    method: 'POST',
  });
  assert.equal(unauthCron.status, 401);
});

test('Customer account cannot access /api/admin/orders (IDOR / privilege escalation check)', async () => {
  const uniqueEmail = `integration_${Date.now()}@example.com`;
  const password = 'TestPassword!123';
  const regRes = await fetch(`${BASE_URL}/api/auth/register`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'Integration Tester',
      email: uniqueEmail,
      phone: '9829012345',
      password,
      confirmPassword: password,
      acceptTerms: true,
    }),
  });
  assert.equal(regRes.status, 201);
  const regData = (await regRes.json()) as { token?: string };
  assert.ok(regData.token);

  const adminAttempt = await fetch(`${BASE_URL}/api/admin/orders`, {
    headers: { Authorization: `Bearer ${regData.token}` },
  });
  assert.equal(adminAttempt.status, 403);
});

test('Storefront catalog, enquiry XSS neutralization, robots.txt, and sitemap.xml respond cleanly', async () => {
  const prodRes = await fetch(`${BASE_URL}/api/products`);
  assert.equal(prodRes.status, 200);
  const prodJson = (await prodRes.json()) as { products?: unknown[] };
  assert.ok(Array.isArray(prodJson.products) && prodJson.products.length > 0);

  const enqRes = await fetch(`${BASE_URL}/api/enquiries`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      type: 'contact',
      name: '<script>alert(1)</script> Aarav',
      email: 'aarav@example.com',
      subject: 'Jar storage advice',
      message: 'Please keep <img src=x onerror=alert(2)> safe from moisture.',
    }),
  });
  assert.equal(enqRes.status, 201);
  const enqData = (await enqRes.json()) as { enquiry?: { name: string; message: string } };
  assert.ok(enqData.enquiry);
  assert.ok(!enqData.enquiry.name.includes('<script>'));
  assert.ok(!enqData.enquiry.message.includes('<img'));

  const robotsRes = await fetch(`${BASE_URL}/robots.txt`);
  assert.equal(robotsRes.status, 200);
  const robotsTxt = await robotsRes.text();
  assert.ok(robotsTxt.includes('Disallow: /admin'));

  const sitemapRes = await fetch(`${BASE_URL}/sitemap.xml`);
  assert.equal(sitemapRes.status, 200);
  const sitemapXml = await sitemapRes.text();
  assert.ok(sitemapXml.includes('/accessibility'));
});

test('Untrusted cross-origin API preflight/POST is rejected by CORS middleware', async () => {
  const res = await fetch(`${BASE_URL}/api/products`, {
    headers: { Origin: 'https://untrusted-origin.example' },
  });
  assert.equal(res.status, 403);
});

test('Genie 4 session and email-only newsletter unsubscribe require authentication or signed token', async () => {
  const genieRes = await fetch(`${BASE_URL}/api/genie/session`, { method: 'POST' });
  assert.equal(genieRes.status, 401);

  const unauthUnsub = await fetch(`${BASE_URL}/api/newsletter/unsubscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'priya.verma@ranaaachar.in' }),
  });
  assert.equal(unauthUnsub.status, 401);

  const emptyUnsub = await fetch(`${BASE_URL}/api/newsletter/unsubscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(emptyUnsub.status, 400);

  // Full token-based subscribe -> confirm -> unsubscribe lifecycle when devConfirmPath is returned
  const subEmail = `sub_${Date.now()}_${Math.floor(Math.random() * 1000)}@example.com`;
  const subRes = await fetch(`${BASE_URL}/api/newsletter/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: subEmail, name: 'Test Reader', source: 'footer' }),
  });
  assert.equal(subRes.status, 201);
  const subJson = (await subRes.json()) as { devConfirmPath?: string };
  if (subJson.devConfirmPath) {
    const confirmToken = new URL(`http://localhost:3000${subJson.devConfirmPath}`).searchParams.get('token');
    assert.ok(confirmToken);
    const confRes = await fetch(`${BASE_URL}/api/newsletter/confirm`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: confirmToken }),
    });
    assert.equal(confRes.status, 200);
    const confJson = (await confRes.json()) as { preferencesPath?: string };
    const prefToken = confJson.preferencesPath
      ? new URL(`http://localhost:3000${confJson.preferencesPath}`).searchParams.get('token')
      : null;
    if (prefToken) {
      const unsubRes = await fetch(`${BASE_URL}/api/newsletter/unsubscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: prefToken }),
      });
      assert.equal(unsubRes.status, 200);
      const unsubJson = (await unsubRes.json()) as { status?: string };
      assert.equal(unsubJson.status, 'unsubscribed');
    }
  }
});

test('Checkout idempotency isolation, order response sanitization, uniform tracking 404, and invalid ID checks', async () => {
  const ts = Date.now();
  const pw = 'TestPassword!123';

  // Register Customer A and Customer B
  const [regARes, regBRes, prodRes] = await Promise.all([
    fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Customer Alpha',
        email: `alpha_${ts}@example.com`,
        phone: '9829011111',
        password: pw,
        confirmPassword: pw,
        acceptTerms: true,
      }),
    }),
    fetch(`${BASE_URL}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Customer Beta',
        email: `beta_${ts}@example.com`,
        phone: '9829022222',
        password: pw,
        confirmPassword: pw,
        acceptTerms: true,
      }),
    }),
    fetch(`${BASE_URL}/api/products`),
  ]);

  assert.equal(regARes.status, 201);
  assert.equal(regBRes.status, 201);
  assert.equal(prodRes.status, 200);

  const regA = (await regARes.json()) as { token: string };
  const regB = (await regBRes.json()) as { token: string };
  const prodJson = (await prodRes.json()) as {
    products: Array<{
      id: number;
      variants: Array<{ id: number; stock: number; active: boolean; price: number }>;
    }>;
  };
  const prodWithStock = prodJson.products.find((p) =>
    p.variants.some((v) => v.active && v.stock >= 4)
  );
  assert.ok(prodWithStock, 'Expected at least one active product variant with stock >= 4');
  const variant = prodWithStock.variants.find((v) => v.active && v.stock >= 4)!;

  // Invalid route ID checks on Customer A account endpoints
  const badAddr = await fetch(`${BASE_URL}/api/account/addresses/not-an-id`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regA.token}`,
    },
    body: JSON.stringify({ label: 'Home' }),
  });
  assert.equal(badAddr.status, 400);

  const badWish = await fetch(`${BASE_URL}/api/account/wishlist/0`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${regA.token}` },
  });
  assert.equal(badWish.status, 400);

  // Place a COD order as Customer A with unique idempotencyKey
  const sharedIdemKey = `idem_cross_user_${ts}_${Math.floor(Math.random() * 10000)}`;
  const checkoutPayloadA = {
    idempotencyKey: sharedIdemKey,
    customerName: 'Customer Alpha',
    customerEmail: `alpha_${ts}@example.com`,
    customerPhone: '9829011111',
    shippingAddress: {
      fullName: 'Customer Alpha',
      phone: '9829011111',
      line1: '24 MI Road Heritage Lane',
      city: 'Jaipur',
      state: 'Rajasthan',
      pincode: '302001',
      country: 'India',
    },
    billingSameAsShipping: true,
    shippingMethod: 'standard',
    paymentMethod: 'cod',
    termsAccepted: true,
    items: [{ productId: prodWithStock.id, variantId: variant.id, quantity: 1 }],
  };

  const coResA = await fetch(`${BASE_URL}/api/orders/checkout`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regA.token}`,
    },
    body: JSON.stringify(checkoutPayloadA),
  });
  assert.equal(coResA.status, 201);
  const coJsonA = (await coResA.json()) as { order: Record<string, unknown>; guestToken: string };
  assert.ok(coJsonA.order.orderNumber);
  assert.equal('guestAccessTokenHash' in coJsonA.order, false);
  assert.equal('internalNotes' in coJsonA.order, false);
  assert.equal('idempotencyKey' in coJsonA.order, false);

  // Customer B attempting replay with Customer A's idempotencyKey must be rejected with 409
  const coResB = await fetch(`${BASE_URL}/api/orders/checkout`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${regB.token}`,
    },
    body: JSON.stringify({
      ...checkoutPayloadA,
      customerName: 'Customer Beta',
      customerEmail: `beta_${ts}@example.com`,
      customerPhone: '9829022222',
    }),
  });
  assert.equal(coResB.status, 409);

  // Order tracking anti-enumeration: wrong contact returns uniform 404 (not 403)
  const trackWrongContact = await fetch(
    `${BASE_URL}/api/orders/track?orderNumber=${encodeURIComponent(String(coJsonA.order.orderNumber))}&contact=wrong@example.com`
  );
  assert.equal(trackWrongContact.status, 404);

  const trackMissingOrder = await fetch(
    `${BASE_URL}/api/orders/track?orderNumber=RA-2099-000000&contact=wrong@example.com`
  );
  assert.equal(trackMissingOrder.status, 404);

  // Cancel test order to restore inventory cleanly
  const cancelRes = await fetch(
    `${BASE_URL}/api/orders/${encodeURIComponent(String(coJsonA.order.orderNumber))}/cancel`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regA.token}`,
      },
      body: JSON.stringify({ reason: 'Integration test cleanup' }),
    }
  );
  assert.equal(cancelRes.status, 200);
});

