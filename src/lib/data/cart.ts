import crypto from 'node:crypto';
import { and, desc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  cartItems,
  carts,
  categories,
  coupons,
  couponUsages,
  orders,
  products,
  productVariants,
  shippingRates,
  users,
  wishlists,
  wishlistShares,
} from '../../db/schema.ts';
import {
  calculateCart,
  DEFAULT_MAX_QTY_PER_ORDER,
  formatINR,
  validateCoupon,
  type CartCalculationResult,
  type CouponType,
  type PricingAddressOrPincode,
  type PricingCouponInput,
  type PricingSettingsInput,
} from '../pricing/engine.ts';

export const CART_COOKIE_NAME = 'rana_cart_id';

export interface HydratedVariantOption {
  id: number;
  weightLabel: string;
  sku: string;
  price: number;
  mrp: number;
  stock: number;
}

export interface HydratedCartItemDTO {
  productId: number;
  variantId: number;
  categoryId: number;
  name: string;
  nameHi: string;
  slug: string;
  weightLabel: string;
  sku: string;
  price: number;
  mrp: number;
  gstRate: number;
  image: string;
  quantity: number;
  maxStock: number;
  maxPerOrder: number;
  availableVariants: HydratedVariantOption[];
  priceChangedFrom?: number;
}

export interface HydratedCouponDTO {
  code: string;
  description: string;
  type: CouponType;
  value: number;
  minCartValue: number;
  maxDiscount: number | null;
  active: boolean;
}

export interface CartResponsePayload {
  cartId?: number;
  items: HydratedCartItemDTO[];
  coupon: HydratedCouponDTO | null;
  pricing: CartCalculationResult;
  giftWrap: boolean;
  giftMessage: string;
  orderNote: string;
  notices: string[];
}

export function parseCookies(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function couponRowToPricingInput(
  row: typeof coupons.$inferSelect
): PricingCouponInput {
  return {
    id: row.id,
    code: row.code,
    description: row.description,
    type: (row.type as CouponType) || 'percentage',
    value: row.value,
    minCartValue: row.minCartValue,
    maxDiscount: row.maxDiscount,
    active: row.active,
    startsAt: row.startsAt,
    expiresAt: row.expiresAt,
    usageLimit: row.usageLimit,
    usedCount: row.usedCount,
    perUserLimit: row.perUserLimit,
    firstOrderOnly: row.firstOrderOnly,
    applicableCategoryIds: row.applicableCategoryIds ?? [],
    applicableProductIds: row.applicableProductIds ?? [],
    excludedProductIds: row.excludedProductIds ?? [],
  };
}

export async function getUserCouponMetrics(params: {
  couponId: number;
  userId?: number | null;
  email?: string | null;
}): Promise<{ userUsageCount: number; hasPriorOrders: boolean }> {
  const cleanEmail = params.email ? params.email.toLowerCase().trim() : null;
  let userUsageCount = 0;
  let hasPriorOrders = false;

  if (params.userId || cleanEmail) {
    const usageConds = [];
    if (params.userId) usageConds.push(eq(couponUsages.userId, params.userId));
    if (cleanEmail) usageConds.push(eq(couponUsages.customerEmail, cleanEmail));

    const usageRows = await db
      .select({ id: couponUsages.id })
      .from(couponUsages)
      .where(and(eq(couponUsages.couponId, params.couponId), or(...usageConds)));
    userUsageCount = usageRows.length;

    const orderConds = [];
    if (params.userId) orderConds.push(eq(orders.userId, params.userId));
    if (cleanEmail) orderConds.push(eq(orders.customerEmail, cleanEmail));

    const priorOrders = await db
      .select({ id: orders.id })
      .from(orders)
      .where(
        and(
          or(...orderConds),
          ne(orders.orderStatus, 'cancelled'),
          ne(orders.paymentStatus, 'failed')
        )
      )
      .limit(1);
    hasPriorOrders = priorOrders.length > 0;
  }

  return { userUsageCount, hasPriorOrders };
}

export async function lookupShippingAddressByPincode(
  pincode?: string | null
): Promise<PricingAddressOrPincode | null> {
  const clean = (pincode || '').replace(/\D/g, '');
  if (clean.length !== 6) return null;
  const prefix = clean.slice(0, 3);
  const [rateRow] = await db
    .select()
    .from(shippingRates)
    .where(eq(shippingRates.pincodePrefix, prefix));

  if (!rateRow) {
    return { pincode: clean };
  }
  return {
    pincode: clean,
    city: rateRow.city,
    state: rateRow.state,
    standardRate: rateRow.standardRate,
    expressRate: rateRow.expressRate,
    deliveryDays: rateRow.deliveryDays,
    serviceable: rateRow.serviceable,
    codAvailable: rateRow.codAvailable,
  };
}

export async function resolveOrCreateCartRow(params: {
  userId?: number | null;
  userEmail?: string | null;
  guestToken?: string | null;
  createIfMissing?: boolean;
}): Promise<{
  cart: typeof carts.$inferSelect | null;
  newGuestToken?: string;
}> {
  if (params.userId) {
    const [existing] = await db
      .select()
      .from(carts)
      .where(eq(carts.userId, params.userId));
    if (existing) return { cart: existing };
    if (!params.createIfMissing) return { cart: null };
    const [created] = await db
      .insert(carts)
      .values({
        userId: params.userId,
        email: params.userEmail?.toLowerCase().trim() || null,
      })
      .returning();
    return { cart: created };
  }

  if (params.guestToken) {
    const [existing] = await db
      .select()
      .from(carts)
      .where(eq(carts.guestToken, params.guestToken));
    if (existing) return { cart: existing };
  }

  if (!params.createIfMissing) return { cart: null };

  const newGuestToken = params.guestToken || `gcart_${crypto.randomUUID()}`;
  const [created] = await db
    .insert(carts)
    .values({ guestToken: newGuestToken })
    .returning();
  return { cart: created, newGuestToken };
}

export async function hydrateAndRevalidateDbCart(params: {
  cart: typeof carts.$inferSelect | null;
  userId?: number | null;
  userEmail?: string | null;
  pincode?: string | null;
  shippingMethod?: 'standard' | 'express';
  paymentMethod?: 'razorpay' | 'cod';
  storeSettings: PricingSettingsInput;
}): Promise<CartResponsePayload> {
  const notices: string[] = [];
  const address = await lookupShippingAddressByPincode(params.pincode);

  if (!params.cart) {
    const emptyPricing = calculateCart([], null, address, params.paymentMethod ?? 'razorpay', {
      shippingMethod: params.shippingMethod ?? 'standard',
      settings: params.storeSettings,
    });
    return {
      items: [],
      coupon: null,
      pricing: emptyPricing,
      giftWrap: false,
      giftMessage: '',
      orderNote: '',
      notices,
    };
  }

  const rawItems = await db
    .select()
    .from(cartItems)
    .where(eq(cartItems.cartId, params.cart.id))
    .orderBy(cartItems.createdAt);

  if (rawItems.length === 0) {
    const emptyPricing = calculateCart([], null, address, params.paymentMethod ?? 'razorpay', {
      shippingMethod: params.shippingMethod ?? 'standard',
      settings: params.storeSettings,
    });
    return {
      cartId: params.cart.id,
      items: [],
      coupon: null,
      pricing: emptyPricing,
      giftWrap: params.cart.giftWrap,
      giftMessage: params.cart.giftMessage ?? '',
      orderNote: params.cart.orderNote ?? '',
      notices,
    };
  }

  const productIds = Array.from(new Set(rawItems.map((i) => i.productId)));
  const [prodRows, allVariantRows] = await Promise.all([
    db.select().from(products).where(inArray(products.id, productIds)),
    db
      .select()
      .from(productVariants)
      .where(inArray(productVariants.productId, productIds))
      .orderBy(productVariants.price),
  ]);

  const prodMap = new Map(prodRows.map((p) => [p.id, p]));
  const varMap = new Map(allVariantRows.map((v) => [v.id, v]));
  const variantsByProduct = new Map<number, HydratedVariantOption[]>();
  for (const v of allVariantRows) {
    if (!v.active) continue;
    const arr = variantsByProduct.get(v.productId) ?? [];
    arr.push({
      id: v.id,
      weightLabel: v.weightLabel,
      sku: v.sku,
      price: v.price,
      mrp: v.mrp,
      stock: v.stock,
    });
    variantsByProduct.set(v.productId, arr);
  }

  const hydratedItems: HydratedCartItemDTO[] = [];

  for (const row of rawItems) {
    const prod = prodMap.get(row.productId);
    const variant = varMap.get(row.variantId);
    if (!prod || !prod.active || !variant || !variant.active || variant.productId !== prod.id) {
      await db.delete(cartItems).where(eq(cartItems.id, row.id));
      notices.push(
        `${prod?.name ?? 'An item'} is no longer available and was removed from your bag.`
      );
      continue;
    }

    if (variant.stock <= 0) {
      await db.delete(cartItems).where(eq(cartItems.id, row.id));
      notices.push(
        `${prod.name} (${variant.weightLabel}) went out of stock and was removed.`
      );
      continue;
    }

    const allowedMax = Math.min(variant.stock, DEFAULT_MAX_QTY_PER_ORDER);
    let finalQty = row.quantity;
    if (finalQty > allowedMax) {
      finalQty = allowedMax;
      await db
        .update(cartItems)
        .set({ quantity: finalQty, updatedAt: new Date() })
        .where(eq(cartItems.id, row.id));
      if (variant.stock < row.quantity) {
        notices.push(
          `Only ${variant.stock} left for ${prod.name} (${variant.weightLabel}) — quantity adjusted.`
        );
      } else {
        notices.push(
          `Maximum ${DEFAULT_MAX_QTY_PER_ORDER} jars allowed per order for ${prod.name}.`
        );
      }
    }

    let priceChangedFrom: number | undefined;
    if (row.priceSnapshot !== variant.price) {
      priceChangedFrom = row.priceSnapshot;
      await db
        .update(cartItems)
        .set({ priceSnapshot: variant.price, updatedAt: new Date() })
        .where(eq(cartItems.id, row.id));
      notices.push(
        `Price updated for ${prod.name} (${variant.weightLabel}): ${formatINR(
          row.priceSnapshot
        )} → ${formatINR(variant.price)}`
      );
    }

    hydratedItems.push({
      productId: prod.id,
      variantId: variant.id,
      categoryId: prod.categoryId,
      name: prod.name,
      nameHi: prod.nameHi,
      slug: prod.slug,
      weightLabel: variant.weightLabel,
      sku: variant.sku,
      price: variant.price,
      mrp: variant.mrp,
      gstRate: prod.gstRate,
      image: prod.images[0] || '',
      quantity: finalQty,
      maxStock: variant.stock,
      maxPerOrder: allowedMax,
      availableVariants: variantsByProduct.get(prod.id) ?? [],
      priceChangedFrom,
    });
  }

  let appliedCoupon: HydratedCouponDTO | null = null;
  let couponInput: PricingCouponInput | null = null;
  let userUsageCount = 0;
  let hasPriorOrders = false;

  if (params.cart.couponCode && hydratedItems.length > 0) {
    const [couponRow] = await db
      .select()
      .from(coupons)
      .where(eq(coupons.code, params.cart.couponCode.trim().toUpperCase()));
    if (couponRow) {
      couponInput = couponRowToPricingInput(couponRow);
      const metrics = await getUserCouponMetrics({
        couponId: couponRow.id,
        userId: params.userId,
        email: params.userEmail || params.cart.email,
      });
      userUsageCount = metrics.userUsageCount;
      hasPriorOrders = metrics.hasPriorOrders;
    } else {
      await db
        .update(carts)
        .set({ couponCode: null, updatedAt: new Date() })
        .where(eq(carts.id, params.cart.id));
    }
  }

  const pricing = calculateCart(
    hydratedItems.map((i) => ({
      productId: i.productId,
      variantId: i.variantId,
      categoryId: i.categoryId,
      unitPrice: i.price,
      mrp: i.mrp,
      quantity: i.quantity,
      gstRate: i.gstRate,
    })),
    couponInput,
    address,
    params.paymentMethod ?? 'razorpay',
    {
      shippingMethod: params.shippingMethod ?? 'standard',
      settings: params.storeSettings,
      userUsageCount,
      hasPriorOrders,
    }
  );

  if (couponInput && pricing.couponValid) {
    appliedCoupon = {
      code: couponInput.code,
      description: couponInput.description || '',
      type: couponInput.type,
      value: couponInput.value,
      minCartValue: couponInput.minCartValue,
      maxDiscount: couponInput.maxDiscount ?? null,
      active: couponInput.active,
    };
  } else if (couponInput && !pricing.couponValid && pricing.couponReason) {
    notices.push(`Coupon ${couponInput.code} removed: ${pricing.couponReason}`);
    await db
      .update(carts)
      .set({ couponCode: null, updatedAt: new Date() })
      .where(eq(carts.id, params.cart.id));
  }

  return {
    cartId: params.cart.id,
    items: hydratedItems,
    coupon: appliedCoupon,
    pricing,
    giftWrap: params.cart.giftWrap,
    giftMessage: params.cart.giftMessage ?? '',
    orderNote: params.cart.orderNote ?? '',
    notices,
  };
}

/**
 * Revalidates a guest client cart payload against live PostgreSQL prices & inventory
 * without requiring an existing authenticated account.
 */
export async function revalidateClientCartSnapshot(params: {
  items: Array<{ productId: number; variantId: number; quantity: number; price?: number }>;
  couponCode?: string | null;
  pincode?: string | null;
  shippingMethod?: 'standard' | 'express';
  paymentMethod?: 'razorpay' | 'cod';
  storeSettings: PricingSettingsInput;
}): Promise<CartResponsePayload> {
  const notices: string[] = [];
  const address = await lookupShippingAddressByPincode(params.pincode);

  if (params.items.length === 0) {
    return {
      items: [],
      coupon: null,
      pricing: calculateCart([], null, address, params.paymentMethod ?? 'razorpay', {
        shippingMethod: params.shippingMethod ?? 'standard',
        settings: params.storeSettings,
      }),
      giftWrap: false,
      giftMessage: '',
      orderNote: '',
      notices,
    };
  }

  const productIds = Array.from(new Set(params.items.map((i) => i.productId)));
  const [prodRows, allVariantRows] = await Promise.all([
    db.select().from(products).where(inArray(products.id, productIds)),
    db
      .select()
      .from(productVariants)
      .where(inArray(productVariants.productId, productIds))
      .orderBy(productVariants.price),
  ]);

  const prodMap = new Map(prodRows.map((p) => [p.id, p]));
  const varMap = new Map(allVariantRows.map((v) => [v.id, v]));
  const variantsByProduct = new Map<number, HydratedVariantOption[]>();
  for (const v of allVariantRows) {
    if (!v.active) continue;
    const arr = variantsByProduct.get(v.productId) ?? [];
    arr.push({
      id: v.id,
      weightLabel: v.weightLabel,
      sku: v.sku,
      price: v.price,
      mrp: v.mrp,
      stock: v.stock,
    });
    variantsByProduct.set(v.productId, arr);
  }

  const hydratedItems: HydratedCartItemDTO[] = [];
  for (const reqItem of params.items) {
    const prod = prodMap.get(reqItem.productId);
    const variant = varMap.get(reqItem.variantId);
    if (!prod || !prod.active || !variant || !variant.active || variant.productId !== prod.id) {
      notices.push(`${prod?.name ?? 'Item'} is no longer available and was removed.`);
      continue;
    }
    if (variant.stock <= 0) {
      notices.push(`${prod.name} (${variant.weightLabel}) is out of stock and was removed.`);
      continue;
    }
    const allowedMax = Math.min(variant.stock, DEFAULT_MAX_QTY_PER_ORDER);
    const finalQty = Math.min(allowedMax, Math.max(1, Math.floor(reqItem.quantity)));
    if (reqItem.quantity > allowedMax) {
      notices.push(
        variant.stock < reqItem.quantity
          ? `Only ${variant.stock} left for ${prod.name} (${variant.weightLabel}).`
          : `Maximum ${DEFAULT_MAX_QTY_PER_ORDER} jars allowed per order for ${prod.name}.`
      );
    }
    if (typeof reqItem.price === 'number' && reqItem.price !== variant.price) {
      notices.push(
        `Price updated for ${prod.name} (${variant.weightLabel}): ${formatINR(
          reqItem.price
        )} → ${formatINR(variant.price)}`
      );
    }
    hydratedItems.push({
      productId: prod.id,
      variantId: variant.id,
      categoryId: prod.categoryId,
      name: prod.name,
      nameHi: prod.nameHi,
      slug: prod.slug,
      weightLabel: variant.weightLabel,
      sku: variant.sku,
      price: variant.price,
      mrp: variant.mrp,
      gstRate: prod.gstRate,
      image: prod.images[0] || '',
      quantity: finalQty,
      maxStock: variant.stock,
      maxPerOrder: allowedMax,
      availableVariants: variantsByProduct.get(prod.id) ?? [],
      priceChangedFrom:
        typeof reqItem.price === 'number' && reqItem.price !== variant.price
          ? reqItem.price
          : undefined,
    });
  }

  let couponInput: PricingCouponInput | null = null;
  if (params.couponCode && hydratedItems.length > 0) {
    const [couponRow] = await db
      .select()
      .from(coupons)
      .where(eq(coupons.code, params.couponCode.trim().toUpperCase()));
    if (couponRow) couponInput = couponRowToPricingInput(couponRow);
  }

  const pricing = calculateCart(
    hydratedItems.map((i) => ({
      productId: i.productId,
      variantId: i.variantId,
      categoryId: i.categoryId,
      unitPrice: i.price,
      mrp: i.mrp,
      quantity: i.quantity,
      gstRate: i.gstRate,
    })),
    couponInput,
    address,
    params.paymentMethod ?? 'razorpay',
    {
      shippingMethod: params.shippingMethod ?? 'standard',
      settings: params.storeSettings,
    }
  );

  const coupon: HydratedCouponDTO | null =
    couponInput && pricing.couponValid
      ? {
          code: couponInput.code,
          description: couponInput.description || '',
          type: couponInput.type,
          value: couponInput.value,
          minCartValue: couponInput.minCartValue,
          maxDiscount: couponInput.maxDiscount ?? null,
          active: couponInput.active,
        }
      : null;

  if (couponInput && !pricing.couponValid && pricing.couponReason) {
    notices.push(`Coupon ${couponInput.code} removed: ${pricing.couponReason}`);
  }

  return {
    items: hydratedItems,
    coupon,
    pricing,
    giftWrap: false,
    giftMessage: '',
    orderNote: '',
    notices,
  };
}

export async function mergeGuestCartIntoUserCart(params: {
  userId: number;
  userEmail: string;
  guestToken?: string | null;
  clientItems: Array<{ productId: number; variantId: number; quantity: number }>;
  couponCode?: string | null;
  giftWrap?: boolean;
  giftMessage?: string | null;
  orderNote?: string | null;
  storeSettings: PricingSettingsInput;
}): Promise<CartResponsePayload> {
  const notices: string[] = [];
  const { cart: userCart } = await resolveOrCreateCartRow({
    userId: params.userId,
    userEmail: params.userEmail,
    createIfMissing: true,
  });
  if (!userCart) {
    throw new Error('Could not create user cart');
  }

  // Pull items from DB guest cart if cookie present; fall back to clientItems if cookie guest cart empty
  let incomingItems: Array<{ productId: number; variantId: number; quantity: number }> = [];
  let guestCouponCode: string | null = params.couponCode ?? null;
  let guestGiftWrap = params.giftWrap;
  let guestGiftMessage = params.giftMessage;
  let guestOrderNote = params.orderNote;

  if (params.guestToken) {
    const [guestCart] = await db
      .select()
      .from(carts)
      .where(eq(carts.guestToken, params.guestToken));
    if (guestCart) {
      const dbGuestItems = await db
        .select()
        .from(cartItems)
        .where(eq(cartItems.cartId, guestCart.id));
      if (dbGuestItems.length > 0) {
        incomingItems = dbGuestItems.map((i) => ({
          productId: i.productId,
          variantId: i.variantId,
          quantity: i.quantity,
        }));
      }
      if (!guestCouponCode && guestCart.couponCode) guestCouponCode = guestCart.couponCode;
      if (guestGiftWrap === undefined) guestGiftWrap = guestCart.giftWrap;
      if (!guestGiftMessage && guestCart.giftMessage) guestGiftMessage = guestCart.giftMessage;
      if (!guestOrderNote && guestCart.orderNote) guestOrderNote = guestCart.orderNote;

      await db.delete(carts).where(eq(carts.id, guestCart.id));
    }
  }

  if (incomingItems.length === 0 && params.clientItems.length > 0) {
    incomingItems = params.clientItems;
  }

  let mergedCount = 0;
  for (const incoming of incomingItems) {
    const [variant] = await db
      .select()
      .from(productVariants)
      .where(eq(productVariants.id, incoming.variantId));
    const [prod] = await db
      .select()
      .from(products)
      .where(eq(products.id, incoming.productId));

    if (!variant || !prod || !prod.active || !variant.active || variant.productId !== prod.id) {
      notices.push(`${prod?.name ?? 'One unavailable jar'} could not be merged.`);
      continue;
    }
    if (variant.stock <= 0) {
      notices.push(`${prod.name} (${variant.weightLabel}) is out of stock and was skipped.`);
      continue;
    }

    const allowedMax = Math.min(variant.stock, DEFAULT_MAX_QTY_PER_ORDER);
    const [existingItem] = await db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.cartId, userCart.id), eq(cartItems.variantId, variant.id)));

    if (existingItem) {
      const combined = existingItem.quantity + Math.max(1, incoming.quantity);
      const nextQty = Math.min(allowedMax, combined);
      if (combined > allowedMax) {
        notices.push(
          `Merged ${prod.name} (${variant.weightLabel}) capped at ${nextQty} due to stock/order limit.`
        );
      }
      await db
        .update(cartItems)
        .set({
          quantity: nextQty,
          priceSnapshot: variant.price,
          updatedAt: new Date(),
        })
        .where(eq(cartItems.id, existingItem.id));
      mergedCount++;
    } else {
      const nextQty = Math.min(allowedMax, Math.max(1, incoming.quantity));
      if (incoming.quantity > allowedMax) {
        notices.push(`${prod.name} (${variant.weightLabel}) capped at ${nextQty}.`);
      }
      await db.insert(cartItems).values({
        cartId: userCart.id,
        productId: prod.id,
        variantId: variant.id,
        quantity: nextQty,
        priceSnapshot: variant.price,
      });
      mergedCount++;
    }
  }

  // Merge cart metadata if user didn't already have them set
  await db
    .update(carts)
    .set({
      email: params.userEmail.toLowerCase().trim(),
      couponCode: userCart.couponCode || guestCouponCode || null,
      giftWrap: userCart.giftWrap || Boolean(guestGiftWrap),
      giftMessage: userCart.giftMessage || guestGiftMessage || null,
      orderNote: userCart.orderNote || guestOrderNote || null,
      updatedAt: new Date(),
    })
    .where(eq(carts.id, userCart.id));

  const [refreshedCart] = await db.select().from(carts).where(eq(carts.id, userCart.id));
  const payload = await hydrateAndRevalidateDbCart({
    cart: refreshedCart,
    userId: params.userId,
    userEmail: params.userEmail,
    storeSettings: params.storeSettings,
  });

  if (mergedCount > 0) {
    payload.notices.unshift(
      `Merged ${mergedCount} ${mergedCount === 1 ? 'item' : 'items'} from your guest bag into your saved cart.`
    );
  }
  payload.notices.push(...notices);

  return payload;
}

export interface HydratedWishlistItemDTO {
  productId: number;
  name: string;
  nameHi: string;
  slug: string;
  shortDesc: string;
  categoryName: string;
  spiceLevel: number;
  isOilFree: boolean;
  isJainFriendly: boolean;
  gstRate: number;
  image: string;
  defaultVariant: HydratedVariantOption | null;
  variants: HydratedVariantOption[];
  inStock: boolean;
  addedPrice: number | null;
  priceDroppedBy: number;
  ratingAvg: string;
  reviewCount: number;
}

export async function hydrateWishlistByProductIds(
  entries: Array<{ productId: number; addedPrice?: number | null }>
): Promise<HydratedWishlistItemDTO[]> {
  if (entries.length === 0) return [];
  const productIds = entries.map((e) => e.productId);
  const addedPriceMap = new Map(entries.map((e) => [e.productId, e.addedPrice ?? null]));

  const [prodRows, varRows, catRows] = await Promise.all([
    db
      .select()
      .from(products)
      .where(and(inArray(products.id, productIds), eq(products.active, true))),
    db
      .select()
      .from(productVariants)
      .where(and(inArray(productVariants.productId, productIds), eq(productVariants.active, true)))
      .orderBy(productVariants.price),
    db.select().from(categories),
  ]);

  const catMap = new Map(catRows.map((c) => [c.id, c.name]));
  const varsByProd = new Map<number, HydratedVariantOption[]>();
  for (const v of varRows) {
    const list = varsByProd.get(v.productId) ?? [];
    list.push({
      id: v.id,
      weightLabel: v.weightLabel,
      sku: v.sku,
      price: v.price,
      mrp: v.mrp,
      stock: v.stock,
    });
    varsByProd.set(v.productId, list);
  }

  // Keep order matching `entries`
  const prodMap = new Map(prodRows.map((p) => [p.id, p]));
  const items: HydratedWishlistItemDTO[] = [];
  for (const entry of entries) {
    const p = prodMap.get(entry.productId);
    if (!p) continue;
    const vars = varsByProd.get(p.id) ?? [];
    const defaultVariant =
      vars.find((v) => v.weightLabel === '500g' && v.stock > 0) ??
      vars.find((v) => v.stock > 0) ??
      vars.find((v) => v.weightLabel === '500g') ??
      vars[0] ??
      null;
    const inStock = vars.some((v) => v.stock > 0);
    const addedPrice = addedPriceMap.get(p.id) ?? null;
    const currentPrice = defaultVariant?.price ?? 0;
    const priceDroppedBy =
      addedPrice !== null && currentPrice > 0 && addedPrice > currentPrice
        ? addedPrice - currentPrice
        : 0;

    items.push({
      productId: p.id,
      name: p.name,
      nameHi: p.nameHi,
      slug: p.slug,
      shortDesc: p.shortDesc,
      categoryName: catMap.get(p.categoryId) ?? 'Pickles',
      spiceLevel: p.spiceLevel,
      isOilFree: p.isOilFree,
      isJainFriendly: p.isJainFriendly,
      gstRate: p.gstRate,
      image: p.images[0] || '',
      defaultVariant,
      variants: vars,
      inStock,
      addedPrice,
      priceDroppedBy,
      ratingAvg: p.ratingAvg,
      reviewCount: p.reviewCount,
    });
  }
  return items;
}

export async function getUserHydratedWishlist(userId: number) {
  const rows = await db
    .select()
    .from(wishlists)
    .where(eq(wishlists.userId, userId))
    .orderBy(desc(wishlists.createdAt));

  const items = await hydrateWishlistByProductIds(
    rows.map((r) => ({ productId: r.productId, addedPrice: r.addedPrice }))
  );

  const [shareRow] = await db
    .select()
    .from(wishlistShares)
    .where(eq(wishlistShares.userId, userId));

  return {
    productIds: rows.map((r) => r.productId),
    items,
    shareToken: shareRow?.token ?? null,
  };
}

export async function getOrCreateWishlistShareToken(userId: number): Promise<string> {
  const [existing] = await db
    .select()
    .from(wishlistShares)
    .where(eq(wishlistShares.userId, userId));
  if (existing) return existing.token;

  const token = crypto.randomBytes(8).toString('hex');
  const [created] = await db
    .insert(wishlistShares)
    .values({ userId, token })
    .returning();
  return created.token;
}

export async function getSharedWishlistPayload(token: string) {
  const [shareRow] = await db
    .select()
    .from(wishlistShares)
    .where(eq(wishlistShares.token, token.trim()));
  if (!shareRow) return null;

  const [owner] = await db
    .select({ id: users.id, name: users.name })
    .from(users)
    .where(eq(users.id, shareRow.userId));

  const wishlist = await getUserHydratedWishlist(shareRow.userId);
  return {
    ownerName: owner?.name?.split(' ')[0] || 'Rana Aachar Lover',
    items: wishlist.items,
  };
}
