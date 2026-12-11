import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import { eq } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  invoiceSequences,
  inventoryReservations,
  orderStatusHistory,
  orders,
  productVariants,
} from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import { evaluateCodEligibility } from './cod-rules.ts';
import {
  amountInWordsINR,
  buildOrderPdfDocument,
  computeOrderItemsTaxSnapshot,
  formatInvoiceNumber,
  generateOrderPdfBuffer,
  getIndianFinancialYear,
} from './gst-invoice.ts';
import {
  InsufficientStockError,
  allocateNextInvoiceNumber,
  reserveVariantStockAtomic,
} from './order-service.ts';
import {
  signGuestOrderToken,
  validateRazorpayAmountCurrency,
  verifyGuestOrderToken,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from './razorpay-crypto.ts';
import {
  assertValidOrderTransition,
  canCustomerCancelOrder,
  canCustomerRequestReturn,
  canTransitionOrderStatus,
} from './state-machine.ts';

test('Order state machine: valid & invalid transitions, cancel & return rules', () => {
  assert.equal(canTransitionOrderStatus('pending_payment', 'confirmed'), true);
  assert.equal(canTransitionOrderStatus('confirmed', 'packed'), true);
  assert.equal(canTransitionOrderStatus('packed', 'shipped'), true);
  assert.equal(canTransitionOrderStatus('shipped', 'out_for_delivery'), true);
  assert.equal(canTransitionOrderStatus('out_for_delivery', 'delivered'), true);
  assert.equal(canTransitionOrderStatus('delivered', 'placed'), false);
  assert.equal(canTransitionOrderStatus('refunded', 'delivered'), false);
  assert.throws(() => assertValidOrderTransition('refunded', 'shipped'));

  // Customer cancellation strictly before PACKED
  assert.equal(canCustomerCancelOrder('pending_payment'), true);
  assert.equal(canCustomerCancelOrder('placed'), true);
  assert.equal(canCustomerCancelOrder('confirmed'), true);
  assert.equal(canCustomerCancelOrder('packed'), false);
  assert.equal(canCustomerCancelOrder('shipped'), false);
  assert.equal(canCustomerCancelOrder('delivered'), false);

  // Return window check
  const now = new Date('2026-12-10T10:00:00Z');
  const recentDelivery = new Date('2026-12-06T10:00:00Z');
  const expiredDelivery = new Date('2026-11-30T10:00:00Z');
  assert.equal(canCustomerRequestReturn('delivered', recentDelivery, 7, now).allowed, true);
  assert.equal(canCustomerRequestReturn('delivered', expiredDelivery, 7, now).allowed, false);
  assert.equal(canCustomerRequestReturn('shipped', recentDelivery, 7, now).allowed, false);
});

test('Razorpay HMAC payment/webhook verification, amount guard & guest token HMAC', () => {
  const secret = 'test_rzp_secret_key_123';
  const orderId = 'order_test_991122';
  const paymentId = 'pay_test_887766';
  const validSig = crypto
    .createHmac('sha256', secret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  assert.equal(
    verifyRazorpayPaymentSignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: validSig,
      secret,
    }),
    true
  );
  assert.equal(
    verifyRazorpayPaymentSignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: `${validSig.slice(0, -2)}00`,
      secret,
    }),
    false
  );
  assert.equal(
    verifyRazorpayPaymentSignature({
      razorpayOrderId: orderId,
      razorpayPaymentId: paymentId,
      razorpaySignature: 'not-even-hex!',
      secret,
    }),
    false
  );

  // Webhook raw body verification
  const rawBody = Buffer.from(JSON.stringify({ event: 'payment.captured', orderId }), 'utf8');
  const webhookSig = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  assert.equal(
    verifyRazorpayWebhookSignature({ rawBody, signatureHeader: webhookSig, webhookSecret: secret }),
    true
  );
  assert.equal(
    verifyRazorpayWebhookSignature({
      rawBody: Buffer.from(`${rawBody.toString()} `, 'utf8'),
      signatureHeader: webhookSig,
      webhookSecret: secret,
    }),
    false
  );

  // Currency & paise mismatch rejection
  assert.equal(
    validateRazorpayAmountCurrency({ expectedPaise: 79900, paidPaise: 79900, currency: 'INR' })
      .valid,
    true
  );
  assert.equal(
    validateRazorpayAmountCurrency({ expectedPaise: 79900, paidPaise: 79800, currency: 'INR' })
      .valid,
    false
  );
  assert.equal(
    validateRazorpayAmountCurrency({ expectedPaise: 79900, paidPaise: 79900, currency: 'USD' })
      .valid,
    false
  );

  // Guest HMAC order token
  const guestToken = signGuestOrderToken({
    orderNumber: 'RA-2026-554433',
    email: 'Guest@Example.com',
    secret,
    ttlSeconds: 300,
  });
  assert.equal(verifyGuestOrderToken(guestToken, 'RA-2026-554433', secret).valid, true);
  assert.equal(verifyGuestOrderToken(guestToken, 'RA-2026-999999', secret).valid, false);
  const expiredToken = signGuestOrderToken({
    orderNumber: 'RA-2026-554433',
    email: 'guest@example.com',
    secret,
    ttlSeconds: -10,
  });
  assert.equal(verifyGuestOrderToken(expiredToken, 'RA-2026-554433', secret).valid, false);
});

test('COD eligibility evaluates serviceable zone, blocked pincodes, limit, and failed-phone rule', () => {
  assert.deepEqual(
    evaluateCodEligibility({
      pincode: '302001',
      netAmountRupees: 2800,
      codMaxLimit: 5000,
      codConfirmationThreshold: 2500,
      serviceable: true,
      codAvailableByZone: true,
      blockedCodPincodes: ['999001'],
      failedCodCountForPhone: 0,
    }),
    {
      eligible: true,
      requiresConfirmation: true,
      confirmationThreshold: 2500,
    }
  );

  const blockedPin = evaluateCodEligibility({
    pincode: '999001',
    netAmountRupees: 800,
    codMaxLimit: 5000,
    serviceable: true,
    codAvailableByZone: true,
    blockedCodPincodes: ['999001'],
  });
  assert.equal(blockedPin.eligible, false);
  assert.match(blockedPin.reason || '', /999001/);

  const overLimit = evaluateCodEligibility({
    pincode: '302001',
    netAmountRupees: 6500,
    codMaxLimit: 5000,
    serviceable: true,
    codAvailableByZone: true,
  });
  assert.equal(overLimit.eligible, false);

  const repeatFailPhone = evaluateCodEligibility({
    pincode: '302001',
    netAmountRupees: 800,
    codMaxLimit: 5000,
    serviceable: true,
    codAvailableByZone: true,
    failedCodCountForPhone: 2,
  });
  assert.equal(repeatFailPhone.eligible, false);
});

test('Indian FY invoice helper, currency words, GST split (CGST+SGST vs IGST) & PDF generation', () => {
  assert.equal(getIndianFinancialYear(new Date('2026-12-06T00:00:00Z')), '26-27');
  assert.equal(getIndianFinancialYear(new Date('2027-02-15T00:00:00Z')), '26-27');
  assert.equal(getIndianFinancialYear(new Date('2027-04-01T00:00:00Z')), '27-28');
  assert.equal(formatInvoiceNumber('26-27', 42), 'RA/26-27/00042');

  assert.equal(amountInWordsINR(0), 'Rupees Zero Only');
  assert.equal(amountInWordsINR(1245), 'Rupees One Thousand Two Hundred Forty Five Only');
  assert.equal(amountInWordsINR(102500), 'Rupees One Lakh Two Thousand Five Hundred Only');

  const intra = computeOrderItemsTaxSnapshot({
    items: [{ unitPrice: 400, quantity: 2, gstRate: 12, hsnCode: '20019000' }],
    discountRupees: 80,
    isIntraState: true,
    gstInclusive: true,
  });
  assert.equal(intra[0].netLineAmount, 720);
  assert.equal(intra[0].igstAmount, 0);
  assert.equal(intra[0].cgstAmount + intra[0].sgstAmount, intra[0].gstAmount);

  const inter = computeOrderItemsTaxSnapshot({
    items: [{ unitPrice: 400, quantity: 2, gstRate: 12, hsnCode: '20019000' }],
    discountRupees: 80,
    isIntraState: false,
    gstInclusive: true,
  });
  assert.equal(inter[0].cgstAmount, 0);
  assert.equal(inter[0].sgstAmount, 0);
  assert.equal(inter[0].igstAmount, inter[0].gstAmount);

  const pdfOrder = {
    orderNumber: 'RA-2026-777888',
    invoiceNumber: 'RA/26-27/00042',
    createdAt: new Date('2026-12-06T12:00:00Z'),
    customerName: 'Aarav Rathore',
    customerEmail: 'aarav@example.com',
    customerPhone: '9829012345',
    paymentMethod: 'razorpay',
    paymentStatus: 'paid',
    subtotal: 800,
    discountAmount: 80,
    taxableValue: intra[0].taxableValue,
    gstAmount: intra[0].gstAmount,
    cgstAmount: intra[0].cgstAmount,
    sgstAmount: intra[0].sgstAmount,
    igstAmount: 0,
    isIntraState: true,
    gstInclusive: true,
    shippingFee: 0,
    codFee: 0,
    totalAmount: 720,
    hidePricesOnPackingSlip: true,
    giftMessage: 'Happy Diwali!',
    shippingAddress: {
      fullName: 'Aarav Rathore',
      phone: '9829012345',
      line1: '14 Civil Lines',
      city: 'Jaipur',
      state: 'Rajasthan',
      pincode: '302001',
    },
    items: [
      {
        productName: 'Rajasthani Aam Ka Aachar',
        variantLabel: '500g',
        sku: 'RA-AAM-500',
        hsnCode: '20019000',
        gstRate: 12,
        quantity: 2,
        unitPrice: 400,
        discountAmount: 80,
        taxableValue: intra[0].taxableValue,
        cgstAmount: intra[0].cgstAmount,
        sgstAmount: intra[0].sgstAmount,
        igstAmount: 0,
        gstAmount: intra[0].gstAmount,
        totalPrice: 720,
      },
    ],
  };

  const invoiceDoc = buildOrderPdfDocument(pdfOrder, { variant: 'invoice' });
  const invoicePdf = generateOrderPdfBuffer(pdfOrder, { variant: 'invoice' });
  assert.ok(invoicePdf.subarray(0, 5).toString('ascii') === '%PDF-');
  const invoiceCommands = Object.values(
    invoiceDoc.internal.pages as unknown as Record<string, string[]>
  )
    .flat()
    .join('\n');
  assert.ok(invoiceCommands.includes('Grand Total:'));

  const packingDoc = buildOrderPdfDocument(pdfOrder, { variant: 'packing_slip' });
  const packingPdf = generateOrderPdfBuffer(pdfOrder, { variant: 'packing_slip' });
  assert.ok(packingPdf.subarray(0, 5).toString('ascii') === '%PDF-');
  const packingCommands = Object.values(
    packingDoc.internal.pages as unknown as Record<string, string[]>
  )
    .flat()
    .join('\n');
  assert.ok(packingCommands.includes('PACKING SLIP'));
  assert.equal(packingCommands.includes('Grand Total:'), false);
});

test('PostgreSQL concurrency: atomic stock lock prevents oversell & FY sequence stays unique', async () => {
  await ensureSeeded();

  // 1. Atomic sequential invoice number allocation under concurrency
  const testFy = '98-99';
  await db.delete(invoiceSequences).where(eq(invoiceSequences.financialYear, testFy));
  const seqResults = await Promise.all([
    db.transaction(async (tx) => {
      const n = await allocateNextInvoiceNumber(tx, new Date('2098-06-15T00:00:00Z'));
      return n;
    }),
    db.transaction(async (tx) => {
      const n = await allocateNextInvoiceNumber(tx, new Date('2098-06-15T00:00:00Z'));
      return n;
    }),
    db.transaction(async (tx) => {
      const n = await allocateNextInvoiceNumber(tx, new Date('2098-06-15T00:00:00Z'));
      return n;
    }),
  ]);
  await db.delete(invoiceSequences).where(eq(invoiceSequences.financialYear, testFy));
  assert.equal(new Set(seqResults).size, 3);

  // 2. Concurrent atomic stock reservation race on 1 variant with temporary stock = 1
  const [variant] = await db.select().from(productVariants).limit(1);
  assert.ok(variant, 'Expected seeded variant');
  const originalStock = variant.stock;

  const tempOrders: number[] = [];
  try {
    await db
      .update(productVariants)
      .set({ stock: 1 })
      .where(eq(productVariants.id, variant.id));

    for (let i = 0; i < 2; i++) {
      const [ord] = await db
        .insert(orders)
        .values({
          orderNumber: `RA-TEST-${Date.now()}-${i}`,
          customerName: 'Concurrency Tester',
          customerEmail: 'race@example.com',
          customerPhone: '9876543210',
          shippingAddress: {
            fullName: 'Concurrency Tester',
            phone: '9876543210',
            line1: '1 Test Street',
            city: 'Jaipur',
            state: 'Rajasthan',
            pincode: '302001',
            country: 'India',
          },
          paymentMethod: 'razorpay',
          paymentStatus: 'pending',
          orderStatus: 'pending_payment',
          subtotal: variant.price,
          totalAmount: variant.price,
          timeline: [],
        })
        .returning({ id: orders.id });
      tempOrders.push(ord.id);
    }

    const attempts = await Promise.allSettled(
      tempOrders.map((ordId) =>
        db.transaction((tx) =>
          reserveVariantStockAtomic(tx, {
            orderId: ordId,
            variantId: variant.id,
            productName: 'Test Pickle',
            variantLabel: variant.weightLabel,
            quantity: 1,
            status: 'active',
            expiresAt: new Date(Date.now() + 15 * 60_000),
          })
        )
      )
    );

    const successes = attempts.filter((r) => r.status === 'fulfilled');
    const failures = attempts.filter((r) => r.status === 'rejected');
    assert.equal(successes.length, 1, 'Exactly one concurrent buyer must win the last jar');
    assert.equal(failures.length, 1, 'Second concurrent buyer must be rejected cleanly');
    assert.ok((failures[0] as PromiseRejectedResult).reason instanceof InsufficientStockError);

    const [afterVariant] = await db
      .select()
      .from(productVariants)
      .where(eq(productVariants.id, variant.id));
    assert.equal(afterVariant.stock, 0, 'Stock must never drop below zero');
  } finally {
    for (const ordId of tempOrders) {
      await db.delete(inventoryReservations).where(eq(inventoryReservations.orderId, ordId));
      await db.delete(orderStatusHistory).where(eq(orderStatusHistory.orderId, ordId));
      await db.delete(orders).where(eq(orders.id, ordId));
    }
    await db
      .update(productVariants)
      .set({ stock: originalStock })
      .where(eq(productVariants.id, variant.id));
  }
});
