import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_PERMISSIONS,
  can,
  canAny,
  DEFAULT_STAFF_PERMISSIONS,
  PERMISSIONS,
  resolveEffectivePermissions,
} from './permissions.ts';
import { sanitizePlainText, sanitizeRichHtml, sanitizeSafeHref } from './html-sanitize.ts';
import { validateProductCsvBatch } from './csv-products.ts';
import { computeDashboardAnalytics } from './dashboard-analytics.ts';
import { aggregateGstReportByRate, aggregateSalesByPeriod, buildCsvDocument } from './reports.ts';
import { MockShiprocketService } from '../shipping/shiprocket.ts';
import { buildShippingLabelPdf } from '../orders/shipping-label.ts';

test('RBAC: super_admin has all permissions, customer has none, staff resolves custom or default', () => {
  assert.equal(can({ role: 'super_admin' }, PERMISSIONS.ORDERS_REFUND), true);
  assert.equal(can({ role: 'super_admin' }, PERMISSIONS.STAFF_MANAGE), true);
  assert.deepEqual(resolveEffectivePermissions({ role: 'super_admin' }), ALL_PERMISSIONS);

  assert.equal(can({ role: 'customer' }, PERMISSIONS.DASHBOARD_VIEW), false);
  assert.equal(can(null, PERMISSIONS.ORDERS_VIEW), false);
  assert.deepEqual(resolveEffectivePermissions({ role: 'customer' }), []);

  const restrictedStaff = {
    role: 'staff',
    permissions: [PERMISSIONS.ORDERS_VIEW, PERMISSIONS.ORDERS_UPDATE],
  };
  assert.equal(can(restrictedStaff, PERMISSIONS.ORDERS_VIEW), true);
  assert.equal(can(restrictedStaff, PERMISSIONS.ORDERS_REFUND), false);
  assert.equal(can(restrictedStaff, PERMISSIONS.SETTINGS_EDIT), false);
  assert.equal(
    canAny(restrictedStaff, [PERMISSIONS.SETTINGS_EDIT, PERMISSIONS.ORDERS_UPDATE]),
    true
  );

  const defaultStaff = { role: 'staff', permissions: [] };
  assert.deepEqual(resolveEffectivePermissions(defaultStaff), DEFAULT_STAFF_PERMISSIONS);
});

test('HTML sanitizer neutralizes XSS payloads while preserving safe editorial markup', () => {
  const dirty =
    '<h2>Sun-Cured Pickles</h2><script>alert(1)</script><p onclick="evil()">Enjoy <strong class="x">mustard oil</strong> &amp; <a href="https://ranaaachar.in/shop">jars</a> <a href="javascript:alert(2)">bad link</a><img src="x" onerror="alert(3)"></p>';
  const cleaned = sanitizeRichHtml(dirty);

  assert.equal(cleaned.includes('<script'), false);
  assert.equal(cleaned.includes('onclick'), false);
  assert.equal(cleaned.includes('onerror'), false);
  assert.equal(cleaned.includes('javascript:'), false);
  assert.equal(cleaned.includes('<h2>Sun-Cured Pickles</h2>'), true);
  assert.equal(cleaned.includes('<strong>mustard oil</strong>'), true);
  assert.equal(cleaned.includes('href="https://ranaaachar.in/shop"'), true);

  assert.equal(sanitizeSafeHref('javascript:alert(1)'), null);
  assert.equal(sanitizeSafeHref('/shop?cat=mango'), '/shop?cat=mango');
  assert.equal(sanitizePlainText('<p>Hello <b>Jaipur</b></p>'), 'Hello Jaipur');
});

test('Product CSV validator distinguishes creates, updates, and validation errors', () => {
  const csv = [
    'sku,name,nameHi,categorySlug,shortDesc,weightLabel,price,mrp,costPrice,stock,gstRate,hsnCode,spiceLevel,isOilFree,isJainFriendly',
    'RA-EXIST-500,Updated Mango Pickle,आम अचार,mango-pickles,Classic Jaipur sun-cured pickle.,500g,399,450,190,40,12,20019000,3,false,true',
    'RA-BRAND-250,New Lemon Pickle,नींबू अचार,citrus-pickles,Oil-free sun matured lemon pickle.,250g,249,299,110,18,12,20019000,2,true,true',
    'RA-BAD-100,Broken Item,,invalid-cat,Too cheap,250g,500,400,100,5,12,20019000,3,false,false',
  ].join('\n');

  const result = validateProductCsvBatch(
    csv,
    new Set(['RA-EXIST-500']),
    new Set(['mango-pickles', 'citrus-pickles'])
  );

  assert.equal(result.fatalError, undefined);
  assert.deepEqual(result.summary, {
    total: 3,
    toCreate: 1,
    toUpdate: 1,
    errors: 1,
  });
  assert.equal(result.rows[0].action, 'update');
  assert.equal(result.rows[1].action, 'create');
  assert.equal(result.rows[2].action, 'error');
  assert.ok(result.rows[2].errors.some((e) => e.includes('MRP')));
  assert.ok(result.rows[2].errors.some((e) => e.includes('categorySlug')));
});

test('Dashboard analytics computes KPIs, period deltas, payment splits, and near-expiry alerts', () => {
  const now = Date.now();
  const inRange = new Date(now - 2 * 86400_000);
  const inRange2 = new Date(now - 1 * 86400_000);
  const priorRange = new Date(now - 12 * 86400_000);

  const analytics = computeDashboardAnalytics({
    dateFrom: new Date(now - 7 * 86400_000),
    dateTo: new Date(now + 60_000),
    pendingReviewsCount: 2,
    pendingReturnsCount: 1,
    openEnquiriesCount: 3,
    categories: [{ id: 1, name: 'Mango Pickles' }],
    products: [{ id: 10, name: 'Heeng Kairi Pickle', categoryId: 1, active: true }],
    variants: [
      {
        id: 100,
        productId: 10,
        sku: 'RA-HK-500',
        weightLabel: '500g',
        price: 449,
        stock: 4,
        lowStockThreshold: 10,
        batchNumber: 'BATCH-JAIPUR-01',
        expiryDate: new Date(now + 20 * 86400_000),
        active: true,
      },
    ],
    users: [
      { id: 1, role: 'customer', createdAt: inRange },
      { id: 2, role: 'super_admin', createdAt: inRange },
    ],
    orders: [
      {
        id: 1,
        orderNumber: 'RA-2026-1001',
        userId: 1,
        customerName: 'Meera Jain',
        customerEmail: 'meera@example.com',
        paymentMethod: 'razorpay',
        paymentStatus: 'paid',
        orderStatus: 'delivered',
        totalAmount: 1000,
        subtotal: 950,
        discountAmount: 0,
        shippingAddress: { state: 'Rajasthan', city: 'Jaipur' },
        createdAt: inRange,
      },
      {
        id: 2,
        orderNumber: 'RA-2026-1002',
        userId: 1,
        customerName: 'Meera Jain',
        customerEmail: 'meera@example.com',
        paymentMethod: 'cod',
        paymentStatus: 'cod_collected',
        orderStatus: 'delivered',
        totalAmount: 500,
        subtotal: 460,
        discountAmount: 0,
        shippingAddress: { state: 'Delhi', city: 'New Delhi' },
        createdAt: inRange2,
      },
      {
        id: 3,
        orderNumber: 'RA-2026-0990',
        userId: 1,
        customerName: 'Meera Jain',
        customerEmail: 'meera@example.com',
        paymentMethod: 'razorpay',
        paymentStatus: 'paid',
        orderStatus: 'delivered',
        totalAmount: 750,
        subtotal: 750,
        discountAmount: 0,
        shippingAddress: { state: 'Rajasthan', city: 'Jaipur' },
        createdAt: priorRange,
      },
    ],
    orderItems: [
      { orderId: 1, productId: 10, productName: 'Heeng Kairi Pickle', quantity: 2, totalPrice: 950 },
      { orderId: 2, productId: 10, productName: 'Heeng Kairi Pickle', quantity: 1, totalPrice: 460 },
    ],
    refunds: [{ id: 1, amountPaise: 25000, status: 'processed', createdAt: inRange2 }],
  });

  assert.equal(analytics.stats.revenue.value, 1500);
  assert.equal(analytics.stats.revenue.prior, 750);
  assert.equal(analytics.stats.revenue.deltaPct, 100);
  assert.equal(analytics.stats.orders.value, 2);
  assert.equal(analytics.stats.aov.value, 750);
  assert.equal(analytics.stats.newCustomers.value, 1);
  assert.equal(analytics.stats.refunds.value, 250);
  assert.equal(analytics.stats.codVsPrepaid.codPct, 50);
  assert.equal(analytics.stats.codVsPrepaid.prepaidPct, 50);
  assert.equal(analytics.widgets.lowStockItems.length, 1);
  assert.equal(analytics.widgets.nearExpiryItems.length, 1);
  assert.equal(analytics.charts.topProducts[0].units, 3);
});

test('GST & sales report aggregation + CSV builder produce accurate tax buckets', () => {
  const gstBuckets = aggregateGstReportByRate([
    {
      gstRate: 12,
      hsnCode: '20019000',
      taxableValue: 800,
      cgstAmount: 48,
      sgstAmount: 48,
      igstAmount: 0,
      gstAmount: 96,
      totalPrice: 896,
    },
    {
      gstRate: 5,
      hsnCode: '20079990',
      taxableValue: 400,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 20,
      gstAmount: 20,
      totalPrice: 420,
    },
  ]);

  assert.equal(gstBuckets.length, 2);
  assert.equal(gstBuckets[0].gstRate, 5);
  assert.equal(gstBuckets[1].cgstAmount, 48);

  const monthly = aggregateSalesByPeriod(
    [
      {
        createdAt: '2026-11-10T10:00:00Z',
        totalAmount: 900,
        subtotal: 850,
        discountAmount: 50,
        gstAmount: 96,
        shippingFee: 0,
        orderStatus: 'delivered',
        paymentStatus: 'paid',
      },
      {
        createdAt: '2026-11-12T10:00:00Z',
        totalAmount: 400,
        subtotal: 400,
        discountAmount: 0,
        gstAmount: 40,
        shippingFee: 60,
        orderStatus: 'cancelled',
        paymentStatus: 'refunded',
      },
    ],
    'month'
  );
  assert.equal(monthly.length, 1);
  assert.equal(monthly[0].orders, 1);
  assert.equal(monthly[0].netRevenue, 900);

  const csv = buildCsvDocument(['Name', 'Note'], [['Mango "Achar"', 'Line 1\nLine 2']]);
  assert.equal(csv, 'Name,Note\n"Mango ""Achar""","Line 1\nLine 2"');
});

test('Shiprocket mock adapter and A6 shipping label PDF generator produce deterministic output', async () => {
  const svc = new MockShiprocketService();
  const shipment = await svc.createShipment({
    orderNumber: 'RA-2026-7788',
    weightGrams: 1000,
    shippingMethod: 'express',
    paymentMethod: 'razorpay',
    totalAmountRupees: 1120,
    destinationPincode: '302001',
    destinationCity: 'Jaipur',
    destinationState: 'Rajasthan',
  });

  assert.equal(shipment.courierName, 'BlueDart Air Express');
  assert.ok(shipment.awbNumber.startsWith('SRAIR'));

  const doc = buildShippingLabelPdf({
    orderNumber: 'RA-2026-7788',
    createdAt: new Date().toISOString(),
    customerName: 'Aarav Sharma',
    customerPhone: '9829011223',
    shippingAddress: {
      fullName: 'Aarav Sharma',
      phone: '9829011223',
      line1: '14 MI Road',
      city: 'Jaipur',
      state: 'Rajasthan',
      pincode: '302001',
      country: 'India',
    },
    shippingMethod: 'express',
    paymentMethod: 'cod',
    totalAmount: 1120,
    courierName: shipment.courierName,
    trackingNumber: shipment.awbNumber,
    itemCount: 2,
    weightGrams: 1000,
  });

  const pdfBytes = doc.output('arraybuffer');
  assert.ok(pdfBytes.byteLength > 1000);
  const header = new TextDecoder().decode(pdfBytes.slice(0, 5));
  assert.equal(header, '%PDF-');
});
