export const BUSINESS_STATE = 'Rajasthan';
export const DEFAULT_MAX_QTY_PER_ORDER = 10;
export const DEFAULT_COD_MAX_LIMIT = 5000;
export const DEFAULT_FREE_SHIPPING_THRESHOLD = 699;
export const DEFAULT_STANDARD_SHIPPING = 60;
export const DEFAULT_EXPRESS_SHIPPING = 130;
export const DEFAULT_COD_FEE = 40;

export type CouponType = 'percentage' | 'flat' | 'free_shipping';

export interface PricingCartLineInput {
  productId?: number;
  variantId?: number;
  categoryId?: number;
  unitPrice: number; // Selling price in whole INR rupees
  mrp?: number; // MRP in whole INR rupees
  quantity: number;
  gstRate?: number; // 5 or 12
}

export interface PricingCouponInput {
  id?: number;
  code: string;
  description?: string;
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

export interface PricingAddressOrPincode {
  pincode?: string;
  state?: string;
  city?: string;
  standardRate?: number;
  expressRate?: number;
  deliveryDays?: number;
  serviceable?: boolean;
  codAvailable?: boolean;
}

export interface PricingSettingsInput {
  freeShippingThreshold?: number;
  standardShippingFee?: number;
  expressShippingFee?: number;
  codFee?: number;
  codMaxLimit?: number;
  gstInclusive?: boolean;
  businessState?: string;
}

export interface ValidateCouponContext {
  items?: PricingCartLineInput[];
  subtotalRupees?: number;
  now?: Date;
  userUsageCount?: number;
  hasPriorOrders?: boolean;
}

export interface CouponValidationResult {
  valid: boolean;
  reason?: string;
  discount: number; // Integer INR rupees
  discountPaise: number;
  freeShippingGranted: boolean;
  eligibleSubtotal: number;
}

export interface CartCalculationResult {
  // Integer paise fields (authoritative arithmetic)
  subtotalPaise: number;
  mrpTotalPaise: number;
  productDiscountPaise: number;
  couponDiscountPaise: number;
  taxableValuePaise: number;
  gstPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  shippingPaise: number;
  codFeePaise: number;
  grandTotalPaise: number;
  totalSavingsPaise: number;

  // Rounded INR rupee mirrors for UI, DB columns, and Razorpay receipts
  subtotal: number;
  mrpTotal: number;
  productDiscount: number;
  couponDiscount: number;
  discountAmount: number;
  taxableValue: number;
  gstAmount: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  shippingFee: number;
  codFee: number;
  grandTotal: number;
  totalAmount: number;
  totalSavings: number;

  // Metadata & flags
  gstInclusive: boolean;
  isIntraState: boolean | null;
  businessState: string;
  destinationState: string | null;
  taxLabel: string;
  freeShippingThreshold: number;
  amountToFreeShipping: number;
  freeShippingProgressPct: number;
  freeShippingUnlocked: boolean;
  freeShippingViaCoupon: boolean;
  couponValid: boolean;
  couponReason?: string;
  codMaxLimit: number;
  codAllowedByAmount: boolean;
  codBlockedReason?: string;
  estimatedDeliveryDays: number;
}

export function toPaise(rupees: number): number {
  if (!Number.isFinite(rupees)) return 0;
  return Math.round(rupees * 100);
}

export function fromPaise(paise: number): number {
  if (!Number.isFinite(paise)) return 0;
  return Math.round(paise / 100);
}

export function formatINR(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(safe);
}

export function formatPaise(paise: number, showDecimals = false): string {
  const rupees = Number.isFinite(paise) ? paise / 100 : 0;
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    minimumFractionDigits: showDecimals ? 2 : 0,
    maximumFractionDigits: showDecimals ? 2 : 0,
  }).format(showDecimals ? rupees : Math.round(rupees));
}

function getEligibleLines(
  items: PricingCartLineInput[],
  coupon: PricingCouponInput
): PricingCartLineInput[] {
  const excluded = new Set(coupon.excludedProductIds ?? []);
  const appCats = coupon.applicableCategoryIds ?? [];
  const appProds = coupon.applicableProductIds ?? [];
  const hasScopedIncludes = appCats.length > 0 || appProds.length > 0;
  const catSet = new Set(appCats);
  const prodSet = new Set(appProds);

  return items.filter((item) => {
    if (item.quantity <= 0 || item.unitPrice < 0) return false;
    if (item.productId && excluded.has(item.productId)) return false;
    if (!hasScopedIncludes) return true;
    const catMatch = Boolean(item.categoryId && catSet.has(item.categoryId));
    const prodMatch = Boolean(item.productId && prodSet.has(item.productId));
    return catMatch || prodMatch;
  });
}

/**
 * Single-coupon validator enforcing:
 * - Only 1 active coupon per cart/order
 * - Case-insensitive trimmed code matching
 * - Activation window (startsAt / expiresAt)
 * - Global redemption cap & per-user limit
 * - First-order-only eligibility
 * - Category / Product inclusion & exclusion rules
 * - Minimum cart value threshold
 */
export function validateCoupon(
  coupon: PricingCouponInput | null | undefined,
  context: ValidateCouponContext = {}
): CouponValidationResult {
  if (!coupon) {
    return {
      valid: false,
      reason: 'Coupon code not found.',
      discount: 0,
      discountPaise: 0,
      freeShippingGranted: false,
      eligibleSubtotal: 0,
    };
  }

  const now = context.now ?? new Date();
  if (!coupon.active) {
    return {
      valid: false,
      reason: 'This coupon is currently inactive.',
      discount: 0,
      discountPaise: 0,
      freeShippingGranted: false,
      eligibleSubtotal: 0,
    };
  }

  if (coupon.startsAt && new Date(coupon.startsAt) > now) {
    const startLabel = new Date(coupon.startsAt).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
    });
    return {
      valid: false,
      reason: `This offer begins on ${startLabel}.`,
      discount: 0,
      discountPaise: 0,
      freeShippingGranted: false,
      eligibleSubtotal: 0,
    };
  }

  if (coupon.expiresAt && new Date(coupon.expiresAt) < now) {
    return {
      valid: false,
      reason: 'This coupon has expired.',
      discount: 0,
      discountPaise: 0,
      freeShippingGranted: false,
      eligibleSubtotal: 0,
    };
  }

  if (
    typeof coupon.usageLimit === 'number' &&
    coupon.usageLimit > 0 &&
    typeof coupon.usedCount === 'number' &&
    coupon.usedCount >= coupon.usageLimit
  ) {
    return {
      valid: false,
      reason: 'This coupon has reached its maximum redemption limit.',
      discount: 0,
      discountPaise: 0,
      freeShippingGranted: false,
      eligibleSubtotal: 0,
    };
  }

  if (
    typeof coupon.perUserLimit === 'number' &&
    coupon.perUserLimit > 0 &&
    typeof context.userUsageCount === 'number' &&
    context.userUsageCount >= coupon.perUserLimit
  ) {
    return {
      valid: false,
      reason: `You have already used ${coupon.code} the maximum allowed times.`,
      discount: 0,
      discountPaise: 0,
      freeShippingGranted: false,
      eligibleSubtotal: 0,
    };
  }

  if (coupon.firstOrderOnly && context.hasPriorOrders) {
    return {
      valid: false,
      reason: `${coupon.code} is valid only on your first Rana Aachar order.`,
      discount: 0,
      discountPaise: 0,
      freeShippingGranted: false,
      eligibleSubtotal: 0,
    };
  }

  const items = context.items ?? [];
  const totalFromItemsPaise = items.reduce(
    (sum, item) => sum + toPaise(Math.max(0, item.unitPrice)) * Math.max(0, Math.floor(item.quantity)),
    0
  );
  const subtotalPaise =
    items.length > 0 ? totalFromItemsPaise : toPaise(Math.max(0, context.subtotalRupees ?? 0));
  const subtotalRupees = fromPaise(subtotalPaise);

  let eligiblePaise = subtotalPaise;
  if (items.length > 0) {
    const eligibleLines = getEligibleLines(items, coupon);
    if (eligibleLines.length === 0) {
      return {
        valid: false,
        reason: `${coupon.code} is not applicable to the pickles in your bag.`,
        discount: 0,
        discountPaise: 0,
        freeShippingGranted: false,
        eligibleSubtotal: 0,
      };
    }
    eligiblePaise = eligibleLines.reduce(
      (sum, item) =>
        sum + toPaise(Math.max(0, item.unitPrice)) * Math.max(0, Math.floor(item.quantity)),
      0
    );
  }

  if (subtotalRupees < coupon.minCartValue) {
    const gap = Math.max(1, Math.ceil(coupon.minCartValue - subtotalRupees));
    return {
      valid: false,
      reason: `Add ${formatINR(gap)} more to unlock ${coupon.code} (min cart ${formatINR(
        coupon.minCartValue
      )}).`,
      discount: 0,
      discountPaise: 0,
      freeShippingGranted: false,
      eligibleSubtotal: fromPaise(eligiblePaise),
    };
  }

  if (coupon.type === 'free_shipping') {
    return {
      valid: true,
      discount: 0,
      discountPaise: 0,
      freeShippingGranted: true,
      eligibleSubtotal: fromPaise(eligiblePaise),
    };
  }

  let discountPaise =
    coupon.type === 'percentage'
      ? Math.round((eligiblePaise * Math.max(0, coupon.value)) / 100)
      : toPaise(Math.max(0, coupon.value));

  if (coupon.maxDiscount && coupon.maxDiscount > 0) {
    discountPaise = Math.min(discountPaise, toPaise(coupon.maxDiscount));
  }
  discountPaise = Math.min(discountPaise, eligiblePaise);
  // Round discount to whole rupee paise boundary so customer invoices match rupee lines cleanly
  const discountRupees = fromPaise(discountPaise);
  discountPaise = toPaise(discountRupees);

  return {
    valid: true,
    discount: discountRupees,
    discountPaise,
    freeShippingGranted: false,
    eligibleSubtotal: fromPaise(eligiblePaise),
  };
}

/**
 * Shiprocket / courier serviceability stub ready for API integration.
 * Uses DB zone row when available and falls back to store default fees.
 * // TODO: Integrate live Shiprocket /v1/external/courier/serviceability/ API when SHIPROCKET_EMAIL & SHIPROCKET_PASSWORD are configured.
 */
export function estimateShiprocketShipping(params: {
  pincode?: string;
  weightGrams?: number;
  rateRow?: PricingAddressOrPincode | null;
  settings?: PricingSettingsInput;
}): {
  serviceable: boolean;
  codAvailable: boolean;
  standardRate: number;
  expressRate: number;
  deliveryDays: number;
  courierPartner: string;
} {
  const baseStandard = params.settings?.standardShippingFee ?? DEFAULT_STANDARD_SHIPPING;
  const baseExpress = params.settings?.expressShippingFee ?? DEFAULT_EXPRESS_SHIPPING;

  if (params.rateRow) {
    return {
      serviceable: params.rateRow.serviceable ?? true,
      codAvailable: params.rateRow.codAvailable ?? true,
      standardRate: params.rateRow.standardRate ?? baseStandard,
      expressRate: params.rateRow.expressRate ?? baseExpress,
      deliveryDays: params.rateRow.deliveryDays ?? 4,
      courierPartner: 'Shiprocket Surface / BlueDart Air',
    };
  }

  // Regional fallback based on Indian pincode first digit when not explicitly in shipping_rates table
  const firstDigit = (params.pincode || '').trim().charAt(0);
  const remoteSur = firstDigit === '7' || firstDigit === '8' || firstDigit === '9' ? 20 : 0;
  return {
    serviceable: true,
    codAvailable: true,
    standardRate: baseStandard + remoteSur,
    expressRate: baseExpress + remoteSur,
    deliveryDays: firstDigit === '3' ? 3 : 4,
    courierPartner: 'Shiprocket National Surface',
  };
}

/**
 * Authoritative pure pricing engine operating strictly in integer paise.
 *
 * Rounding & GST policy:
 * - Line merchandise = toPaise(unitPrice) * qty
 * - Coupon discount applies across eligible items (single coupon max)
 * - GST is calculated per line item after proportional discount allocation, rounded at line level (`Math.round`),
 *   and summed. Under `gstInclusive = true` (Indian MRP default), `taxableValuePaise = netMerchandisePaise - gstPaise`.
 *   Under `gstInclusive = false`, `gstPaise` is added on top of `netMerchandisePaise`.
 * - Intra-state (`destinationState === businessState`, i.e., Rajasthan) splits GST equally into CGST + SGST;
 *   Inter-state charges IGST.
 */
export function calculateCart(
  items: PricingCartLineInput[],
  coupon?: PricingCouponInput | null,
  addressOrPincode?: PricingAddressOrPincode | string | null,
  paymentMethod: 'razorpay' | 'cod' = 'razorpay',
  options?: {
    shippingMethod?: 'standard' | 'express';
    settings?: PricingSettingsInput;
    userUsageCount?: number;
    hasPriorOrders?: boolean;
    now?: Date;
  }
): CartCalculationResult {
  const cfg = options?.settings ?? {};
  const freeShippingThreshold = cfg.freeShippingThreshold ?? DEFAULT_FREE_SHIPPING_THRESHOLD;
  const gstInclusive = cfg.gstInclusive ?? true;
  const businessState = cfg.businessState ?? BUSINESS_STATE;
  const codFeeAmount = cfg.codFee ?? DEFAULT_COD_FEE;
  const codMaxLimit = cfg.codMaxLimit ?? DEFAULT_COD_MAX_LIMIT;
  const shippingMethod = options?.shippingMethod ?? 'standard';

  const addrObj: PricingAddressOrPincode =
    typeof addressOrPincode === 'string'
      ? { pincode: addressOrPincode }
      : addressOrPincode ?? {};

  const shipEst = estimateShiprocketShipping({
    pincode: addrObj.pincode,
    rateRow: Object.keys(addrObj).length > 0 ? addrObj : null,
    settings: cfg,
  });

  const cleanItems = items
    .map((i) => ({
      ...i,
      quantity: Math.max(0, Math.floor(i.quantity)),
      unitPrice: Math.max(0, i.unitPrice),
      mrp: Math.max(Math.max(0, i.unitPrice), i.mrp ?? i.unitPrice),
      gstRate: i.gstRate ?? 12,
    }))
    .filter((i) => i.quantity > 0);

  let subtotalPaise = 0;
  let mrpTotalPaise = 0;
  for (const item of cleanItems) {
    subtotalPaise += toPaise(item.unitPrice) * item.quantity;
    mrpTotalPaise += toPaise(item.mrp) * item.quantity;
  }

  const productDiscountPaise = Math.max(0, mrpTotalPaise - subtotalPaise);

  const couponValidation = coupon
    ? validateCoupon(coupon, {
        items: cleanItems,
        userUsageCount: options?.userUsageCount,
        hasPriorOrders: options?.hasPriorOrders,
        now: options?.now,
      })
    : {
        valid: false,
        reason: undefined,
        discount: 0,
        discountPaise: 0,
        freeShippingGranted: false,
        eligibleSubtotal: 0,
      };

  const couponDiscountPaise = couponValidation.valid ? couponValidation.discountPaise : 0;
  const netMerchandisePaise = Math.max(0, subtotalPaise - couponDiscountPaise);

  // Per-line proportional discount & GST extraction/addition
  const discountRatio = subtotalPaise > 0 ? netMerchandisePaise / subtotalPaise : 1;
  let gstPaise = 0;
  for (const item of cleanItems) {
    const lineGrossPaise = toPaise(item.unitPrice) * item.quantity * discountRatio;
    const rate = item.gstRate;
    if (gstInclusive) {
      const lineTaxablePaise = lineGrossPaise / (1 + rate / 100);
      gstPaise += Math.round(lineGrossPaise - lineTaxablePaise);
    } else {
      gstPaise += Math.round((lineGrossPaise * rate) / 100);
    }
  }
  // Keep GST aligned cleanly in whole rupee paise boundary if subtotal is integer rupees
  const gstRupees = fromPaise(gstPaise);
  gstPaise = toPaise(gstRupees);

  const taxableValuePaise = gstInclusive
    ? Math.max(0, netMerchandisePaise - gstPaise)
    : netMerchandisePaise;

  const destinationState = addrObj.state ? addrObj.state.trim() : null;
  const isIntraState =
    destinationState !== null
      ? destinationState.toLowerCase() === businessState.toLowerCase()
      : null;

  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;
  if (isIntraState === true) {
    cgstPaise = Math.floor(gstPaise / 2);
    sgstPaise = gstPaise - cgstPaise;
  } else {
    igstPaise = gstPaise;
  }

  const taxLabel =
    isIntraState === true
      ? `${gstInclusive ? 'Includes ' : ''}GST (CGST + SGST)`
      : isIntraState === false
      ? `${gstInclusive ? 'Includes ' : ''}GST (IGST)`
      : `${gstInclusive ? 'Includes ' : ''}GST (CGST+SGST / IGST)`;

  const thresholdPaise = toPaise(freeShippingThreshold);
  const qualifiesByThreshold = netMerchandisePaise >= thresholdPaise;
  const freeShippingViaCoupon = couponValidation.valid && couponValidation.freeShippingGranted;
  const freeShippingUnlocked =
    netMerchandisePaise > 0 && (qualifiesByThreshold || freeShippingViaCoupon);

  const standardRatePaise = toPaise(shipEst.standardRate);
  const expressRatePaise = toPaise(shipEst.expressRate);

  const shippingPaise =
    netMerchandisePaise === 0
      ? 0
      : shippingMethod === 'express'
      ? expressRatePaise
      : freeShippingUnlocked
      ? 0
      : standardRatePaise;

  const netMerchandiseRupees = fromPaise(netMerchandisePaise);
  const codAllowedByAmount = netMerchandiseRupees <= codMaxLimit;
  const codBlockedReason =
    paymentMethod === 'cod' && !codAllowedByAmount
      ? `Cash on Delivery is available only for orders up to ${formatINR(
          codMaxLimit
        )}. Please choose UPI, Card, or NetBanking.`
      : paymentMethod === 'cod' && !shipEst.codAvailable
      ? `Cash on Delivery is unavailable for pincode ${addrObj.pincode}.`
      : undefined;

  const codFeePaise =
    netMerchandisePaise > 0 && paymentMethod === 'cod' && codAllowedByAmount && shipEst.codAvailable
      ? toPaise(codFeeAmount)
      : 0;

  const merchandisePlusTaxPaise = gstInclusive
    ? netMerchandisePaise
    : netMerchandisePaise + gstPaise;
  const grandTotalPaise = merchandisePlusTaxPaise + shippingPaise + codFeePaise;

  const shippingSavedPaise =
    netMerchandisePaise > 0 && shippingMethod === 'standard' && freeShippingUnlocked
      ? standardRatePaise
      : 0;
  const totalSavingsPaise = productDiscountPaise + couponDiscountPaise + shippingSavedPaise;

  const amountToFreeShipping =
    netMerchandisePaise === 0
      ? freeShippingThreshold
      : freeShippingUnlocked
      ? 0
      : Math.max(0, freeShippingThreshold - netMerchandiseRupees);

  const freeShippingProgressPct =
    freeShippingUnlocked
      ? 100
      : Math.min(
          100,
          Math.round((netMerchandiseRupees / Math.max(1, freeShippingThreshold)) * 100)
        );

  return {
    subtotalPaise,
    mrpTotalPaise,
    productDiscountPaise,
    couponDiscountPaise,
    taxableValuePaise,
    gstPaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
    shippingPaise,
    codFeePaise,
    grandTotalPaise,
    totalSavingsPaise,

    subtotal: fromPaise(subtotalPaise),
    mrpTotal: fromPaise(mrpTotalPaise),
    productDiscount: fromPaise(productDiscountPaise),
    couponDiscount: fromPaise(couponDiscountPaise),
    discountAmount: fromPaise(couponDiscountPaise),
    taxableValue: fromPaise(taxableValuePaise),
    gstAmount: fromPaise(gstPaise),
    cgstAmount: fromPaise(cgstPaise),
    sgstAmount: fromPaise(sgstPaise),
    igstAmount: fromPaise(igstPaise),
    shippingFee: fromPaise(shippingPaise),
    codFee: fromPaise(codFeePaise),
    grandTotal: fromPaise(grandTotalPaise),
    totalAmount: fromPaise(grandTotalPaise),
    totalSavings: fromPaise(totalSavingsPaise),

    gstInclusive,
    isIntraState,
    businessState,
    destinationState,
    taxLabel,
    freeShippingThreshold,
    amountToFreeShipping,
    freeShippingProgressPct,
    freeShippingUnlocked,
    freeShippingViaCoupon,
    couponValid: couponValidation.valid,
    couponReason: couponValidation.reason,
    codMaxLimit,
    codAllowedByAmount,
    codBlockedReason,
    estimatedDeliveryDays: shipEst.deliveryDays,
  };
}
