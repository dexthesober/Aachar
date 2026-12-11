import {
  BUSINESS_STATE,
  calculateCart,
  DEFAULT_COD_FEE,
  DEFAULT_COD_MAX_LIMIT,
  DEFAULT_EXPRESS_SHIPPING,
  DEFAULT_FREE_SHIPPING_THRESHOLD,
  DEFAULT_MAX_QTY_PER_ORDER,
  DEFAULT_STANDARD_SHIPPING,
  estimateShiprocketShipping,
  formatINR,
  formatPaise,
  fromPaise,
  toPaise,
  validateCoupon,
  type CartCalculationResult,
  type CouponType,
  type PricingCartLineInput,
  type PricingCouponInput,
  type PricingSettingsInput,
} from './pricing/engine';

export {
  BUSINESS_STATE,
  calculateCart,
  DEFAULT_COD_FEE,
  DEFAULT_COD_MAX_LIMIT,
  DEFAULT_EXPRESS_SHIPPING,
  DEFAULT_FREE_SHIPPING_THRESHOLD,
  DEFAULT_MAX_QTY_PER_ORDER,
  DEFAULT_STANDARD_SHIPPING,
  estimateShiprocketShipping,
  formatINR,
  formatPaise,
  fromPaise,
  toPaise,
  validateCoupon,
  type CartCalculationResult,
  type CouponType,
  type PricingCartLineInput,
  type PricingCouponInput,
  type PricingSettingsInput,
};

export interface CartLineInput {
  unitPrice: number;
  quantity: number;
  gstRate?: number; // 5 or 12
  productId?: number;
  categoryId?: number;
  mrp?: number;
}

export interface CouponInput {
  code: string;
  type: CouponType;
  value: number;
  minCartValue: number;
  maxDiscount?: number | null;
  active: boolean;
  startsAt?: string | Date | null;
  expiresAt?: string | Date | null;
  usageLimit?: number | null;
  usedCount?: number | null;
  perUserLimit?: number | null;
  firstOrderOnly?: boolean;
  applicableCategoryIds?: number[] | null;
  applicableProductIds?: number[] | null;
  excludedProductIds?: number[] | null;
}

export interface PriceBreakdown {
  subtotal: number;
  discountAmount: number;
  taxableValue: number;
  gstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  shippingFee: number;
  codFee: number;
  totalAmount: number;
  freeShippingThreshold: number;
  amountToFreeShipping: number;
  freeShippingProgressPct: number;
  mrpTotal: number;
  productDiscount: number;
  totalSavings: number;
  taxLabel: string;
  isIntraState: boolean | null;
  codAllowedByAmount: boolean;
  codMaxLimit: number;
  codBlockedReason?: string;
}

export function validateCouponForSubtotal(
  coupon: CouponInput | null | undefined,
  subtotal: number,
  now: Date = new Date()
): { valid: boolean; reason?: string; discount: number; freeShippingGranted?: boolean } {
  const res = validateCoupon(coupon, { subtotalRupees: subtotal, now });
  return {
    valid: res.valid,
    reason: res.reason,
    discount: res.discount,
    freeShippingGranted: res.freeShippingGranted,
  };
}

export function calculateOrderTotals(params: {
  items: CartLineInput[];
  coupon?: CouponInput | null;
  shippingMethod?: 'standard' | 'express';
  paymentMethod?: 'razorpay' | 'cod';
  freeShippingThreshold?: number;
  standardRate?: number;
  expressRate?: number;
  codFeeAmount?: number;
  codMaxLimit?: number;
  destinationState?: string;
  gstInclusive?: boolean;
}): PriceBreakdown {
  const result = calculateCart(
    params.items,
    params.coupon ?? null,
    {
      state: params.destinationState,
      standardRate: params.standardRate,
      expressRate: params.expressRate,
    },
    params.paymentMethod ?? 'razorpay',
    {
      shippingMethod: params.shippingMethod ?? 'standard',
      settings: {
        freeShippingThreshold: params.freeShippingThreshold,
        standardShippingFee: params.standardRate,
        expressShippingFee: params.expressRate,
        codFee: params.codFeeAmount,
        codMaxLimit: params.codMaxLimit,
        gstInclusive: params.gstInclusive,
      },
    }
  );

  return {
    subtotal: result.subtotal,
    discountAmount: result.discountAmount,
    taxableValue: result.taxableValue,
    gstAmount: result.gstAmount,
    cgstAmount: result.cgstAmount,
    sgstAmount: result.sgstAmount,
    igstAmount: result.igstAmount,
    shippingFee: result.shippingFee,
    codFee: result.codFee,
    totalAmount: result.totalAmount,
    freeShippingThreshold: result.freeShippingThreshold,
    amountToFreeShipping: result.amountToFreeShipping,
    freeShippingProgressPct: result.freeShippingProgressPct,
    mrpTotal: result.mrpTotal,
    productDiscount: result.productDiscount,
    totalSavings: result.totalSavings,
    taxLabel: result.taxLabel,
    isIntraState: result.isIntraState,
    codAllowedByAmount: result.codAllowedByAmount,
    codMaxLimit: result.codMaxLimit,
    codBlockedReason: result.codBlockedReason,
  };
}
