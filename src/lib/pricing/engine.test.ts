import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCart,
  formatPaise,
  toPaise,
  validateCoupon,
  type PricingCouponInput,
} from './engine';

test('integer paise conversion avoids IEEE 754 floating-point drift', () => {
  assert.equal(toPaise(19.99), 1999);
  assert.equal(toPaise(449), 44900);
  assert.equal(formatPaise(44900), '₹449');
  assert.equal(formatPaise(44950, true), '₹449.50');
});

test('calculateCart computes free shipping above threshold and standard shipping below', () => {
  const below = calculateCart(
    [{ productId: 1, categoryId: 1, unitPrice: 350, mrp: 420, quantity: 1, gstRate: 12 }],
    null,
    { pincode: '400001', state: 'Maharashtra', standardRate: 60, expressRate: 130 },
    'razorpay'
  );
  assert.equal(below.subtotalPaise, 35000);
  assert.equal(below.mrpTotalPaise, 42000);
  assert.equal(below.productDiscountPaise, 7000);
  assert.equal(below.shippingPaise, 6000);
  assert.equal(below.grandTotalPaise, 41000);
  assert.equal(below.isIntraState, false);
  assert.equal(below.igstPaise, below.gstPaise);
  assert.equal(below.cgstPaise, 0);

  const above = calculateCart(
    [{ productId: 1, categoryId: 1, unitPrice: 449, mrp: 525, quantity: 2, gstRate: 12 }],
    null,
    { pincode: '302001', state: 'Rajasthan', standardRate: 40, expressRate: 90 },
    'razorpay'
  );
  assert.equal(above.subtotal, 898);
  assert.equal(above.shippingFee, 0);
  assert.equal(above.freeShippingUnlocked, true);
  assert.equal(above.isIntraState, true);
  assert.equal(above.cgstPaise + above.sgstPaise, above.gstPaise);
  assert.equal(above.igstPaise, 0);
  assert.equal(above.taxableValuePaise + above.gstPaise, above.subtotalPaise);
});

test('calculateCart supports GST-exclusive pricing mode accurately', () => {
  const res = calculateCart(
    [{ productId: 1, unitPrice: 500, quantity: 2, gstRate: 12 }],
    null,
    { pincode: '302001', state: 'Rajasthan' },
    'razorpay',
    {
      settings: { gstInclusive: false, freeShippingThreshold: 699 },
    }
  );
  assert.equal(res.subtotal, 1000);
  assert.equal(res.gstAmount, 120);
  assert.equal(res.cgstAmount, 60);
  assert.equal(res.sgstAmount, 60);
  assert.equal(res.grandTotal, 1120);
});

test('validateCoupon enforces expired, not-started, usage limit, per-user limit, and firstOrderOnly', () => {
  const base: PricingCouponInput = {
    code: 'WELCOME10',
    type: 'percentage',
    value: 10,
    minCartValue: 399,
    maxDiscount: 150,
    active: true,
    usageLimit: 100,
    usedCount: 10,
    perUserLimit: 1,
    firstOrderOnly: true,
  };

  // Not yet started
  const future = validateCoupon(
    { ...base, startsAt: new Date(Date.now() + 86400_000) },
    { subtotalRupees: 600 }
  );
  assert.equal(future.valid, false);
  assert.match(future.reason || '', /begins/i);

  // Expired
  const expired = validateCoupon(
    { ...base, expiresAt: new Date('2023-01-01T00:00:00Z') },
    { subtotalRupees: 600 }
  );
  assert.equal(expired.valid, false);
  assert.match(expired.reason || '', /expired/i);

  // Global usage exhausted
  const globalFull = validateCoupon({ ...base, usedCount: 100 }, { subtotalRupees: 600 });
  assert.equal(globalFull.valid, false);
  assert.match(globalFull.reason || '', /redemption limit/i);

  // Per-user usage exhausted
  const perUserFull = validateCoupon(base, { subtotalRupees: 600, userUsageCount: 1 });
  assert.equal(perUserFull.valid, false);
  assert.match(perUserFull.reason || '', /already used/i);

  // Returning customer blocked on first-order-only coupon
  const returning = validateCoupon(base, { subtotalRupees: 600, hasPriorOrders: true });
  assert.equal(returning.valid, false);
  assert.match(returning.reason || '', /first/i);

  // Eligible first-time shopper
  const eligible = validateCoupon(base, { subtotalRupees: 600, hasPriorOrders: false });
  assert.equal(eligible.valid, true);
  assert.equal(eligible.discount, 60);
});

test('validateCoupon handles category scoping, excluded products, and free_shipping type', () => {
  const scoped: PricingCouponInput = {
    code: 'MANGO12',
    type: 'percentage',
    value: 12,
    minCartValue: 400,
    maxDiscount: 180,
    active: true,
    applicableCategoryIds: [1],
    excludedProductIds: [99],
  };

  const wrongCat = validateCoupon(scoped, {
    items: [{ productId: 5, categoryId: 2, unitPrice: 500, quantity: 1 }],
  });
  assert.equal(wrongCat.valid, false);
  assert.match(wrongCat.reason || '', /not applicable/i);

  const mixedItems = validateCoupon(scoped, {
    items: [
      { productId: 10, categoryId: 1, unitPrice: 500, quantity: 1 },
      { productId: 99, categoryId: 1, unitPrice: 800, quantity: 1 },
    ],
  });
  assert.equal(mixedItems.valid, true);
  // Only non-excluded item (₹500) receives 12% => ₹60
  assert.equal(mixedItems.discount, 60);

  const freeShipCoupon: PricingCouponInput = {
    code: 'FREESHIP',
    type: 'free_shipping',
    value: 0,
    minCartValue: 400,
    active: true,
  };
  const cartWithFreeShip = calculateCart(
    [{ productId: 10, categoryId: 1, unitPrice: 450, quantity: 1 }],
    freeShipCoupon,
    { pincode: '400001', state: 'Maharashtra', standardRate: 60 },
    'razorpay'
  );
  assert.equal(cartWithFreeShip.couponValid, true);
  assert.equal(cartWithFreeShip.freeShippingViaCoupon, true);
  assert.equal(cartWithFreeShip.shippingFee, 0);
  assert.equal(cartWithFreeShip.grandTotal, 450);
});

test('calculateCart enforces COD maximum order limit and handles zero/negative edge cases', () => {
  const hugeOrder = calculateCart(
    [{ productId: 1, unitPrice: 1200, quantity: 5 }],
    null,
    { pincode: '302001', state: 'Rajasthan' },
    'cod'
  );
  assert.equal(hugeOrder.subtotal, 6000);
  assert.equal(hugeOrder.codAllowedByAmount, false);
  assert.equal(hugeOrder.codFee, 0);
  assert.match(hugeOrder.codBlockedReason || '', /5,000/);

  const empty = calculateCart(
    [{ productId: 1, unitPrice: 400, quantity: -2 }],
    null,
    null,
    'cod'
  );
  assert.equal(empty.subtotal, 0);
  assert.equal(empty.shippingFee, 0);
  assert.equal(empty.codFee, 0);
  assert.equal(empty.grandTotal, 0);
});
