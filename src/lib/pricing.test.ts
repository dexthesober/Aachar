import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateOrderTotals,
  formatINR,
  validateCouponForSubtotal,
} from './pricing';

test('formatINR formats Indian rupees without decimals', () => {
  assert.equal(formatINR(1250), '₹1,250');
  assert.equal(formatINR(349), '₹349');
});

test('validateCouponForSubtotal enforces minimum cart and max discount cap', () => {
  const coupon = {
    code: 'RANA10',
    type: 'percentage' as const,
    value: 10,
    minCartValue: 500,
    maxDiscount: 150,
    active: true,
  };

  const tooLow = validateCouponForSubtotal(coupon, 400);
  assert.equal(tooLow.valid, false);
  assert.equal(tooLow.discount, 0);

  const validSmall = validateCouponForSubtotal(coupon, 800);
  assert.equal(validSmall.valid, true);
  assert.equal(validSmall.discount, 80);

  const capped = validateCouponForSubtotal(coupon, 2500);
  assert.equal(capped.valid, true);
  assert.equal(capped.discount, 150);
});

test('calculateOrderTotals computes free shipping, GST breakup, and COD fee', () => {
  const belowThreshold = calculateOrderTotals({
    items: [{ unitPrice: 320, quantity: 1, gstRate: 12 }],
    shippingMethod: 'standard',
    paymentMethod: 'cod',
  });

  assert.equal(belowThreshold.subtotal, 320);
  assert.equal(belowThreshold.shippingFee, 60);
  assert.equal(belowThreshold.codFee, 40);
  assert.equal(belowThreshold.totalAmount, 420);
  assert.equal(belowThreshold.amountToFreeShipping, 379);

  const aboveThreshold = calculateOrderTotals({
    items: [{ unitPrice: 400, quantity: 2, gstRate: 12 }],
    shippingMethod: 'standard',
    paymentMethod: 'razorpay',
  });

  assert.equal(aboveThreshold.subtotal, 800);
  assert.equal(aboveThreshold.shippingFee, 0);
  assert.equal(aboveThreshold.codFee, 0);
  assert.equal(aboveThreshold.totalAmount, 800);
  assert.equal(aboveThreshold.gstAmount + aboveThreshold.taxableValue, 800);
});
