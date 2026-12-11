import crypto from 'node:crypto';
import express, { Router } from 'express';
import { and, desc, eq, inArray, ne, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  addresses,
  cartItems,
  carts,
  coupons,
  couponUsages,
  inventoryReservations,
  orderItems,
  orderStatusHistory,
  orders,
  payments,
  productVariants,
  products,
  razorpayWebhookEvents,
  refunds,
  returnRequests,
  shipments,
  users,
} from '../db/schema.ts';
import { ensureSeeded } from '../db/seed.ts';
import { hashPassword } from '../lib/auth/password.ts';
import { createDbSession, parsePositiveIntId, setSessionCookie } from '../middleware/auth.ts';
import {
  couponRowToPricingInput,
  getUserCouponMetrics,
  lookupShippingAddressByPincode,
} from '../lib/data/cart.ts';
import {
  buildPaymentFailedEmail,
  queueOrderEmailAsync,
} from '../lib/email/order-emails.ts';
import { getAuthSecret, getServerEnv } from '../lib/env.ts';
import { evaluateCodEligibility } from '../lib/orders/cod-rules.ts';
import {
  computeOrderItemsTaxSnapshot,
  generateOrderPdfBuffer,
} from '../lib/orders/gst-invoice.ts';
import {
  allocateNextInvoiceNumber,
  commitOrderPaid,
  CouponLimitError,
  dispatchOrderConfirmedAlerts,
  dispatchOrderStatusAlert,
  expireStaleReservationsForVariants,
  generateUniqueOrderNumber,
  InsufficientStockError,
  processRazorpayRefund,
  reconcileStalePendingOrders,
  releaseOrderInventory,
  reserveVariantStockAtomic,
  sanitizeOrderForCustomer,
  sanitizePaymentForCustomer,
  transitionOrderState,
} from '../lib/orders/order-service.ts';
import {
  hashGuestAccessToken,
  hashWebhookPayload,
  signGuestOrderToken,
  validateRazorpayAmountCurrency,
  verifyGuestOrderToken,
  verifyRazorpayPaymentSignature,
  verifyRazorpayWebhookSignature,
} from '../lib/orders/razorpay-crypto.ts';
import { canCustomerCancelOrder } from '../lib/orders/state-machine.ts';
import {
  calculateCart,
  DEFAULT_COD_MAX_LIMIT,
  type PricingSettingsInput,
} from '../lib/pricing/engine.ts';
import {
  adminRefundSchema,
  cancelOrderSchema,
  checkoutRequestSchema,
  guestRegisterAfterOrderSchema,
  paymentFailedSchema,
  verifyPaymentSchema,
} from '../lib/validations/checkout.ts';
import {
  type AuthRequest,
  optionalAuth,
  requirePermission,
  verifyActorReauthPassword,
} from '../middleware/auth.ts';
import { writeAuditLog } from '../lib/admin/audit.ts';
import { invalidateAdminAnalyticsCache } from '../lib/admin/dashboard-analytics.ts';
import { sanitizePlainText } from '../lib/admin/html-sanitize.ts';
import { can, PERMISSIONS, type AdminPermission } from '../lib/admin/permissions.ts';

function sanitizeText(value: string): string {
  return sanitizePlainText(value);
}

class RefundError extends Error {
  constructor(
    public readonly statusCode: number,
    message: string
  ) {
    super(message);
    this.name = 'RefundError';
  }
}

function getGuestTokenFromReq(req: express.Request): string | null {
  const q = typeof req.query.token === 'string' ? req.query.token.trim() : '';
  const h =
    typeof req.headers['x-guest-order-token'] === 'string'
      ? req.headers['x-guest-order-token'].trim()
      : '';
  const b =
    req.body && typeof req.body.guestToken === 'string'
      ? req.body.guestToken.trim()
      : '';
  return q || h || b || null;
}

function isOrderAuthorized(
  req: AuthRequest,
  ord: typeof orders.$inferSelect,
  requiredAdminPermission: AdminPermission = PERMISSIONS.ORDERS_VIEW
): boolean {
  if (can(req.authUser, requiredAdminPermission)) return true;
  if (ord.userId && req.authUser?.id === ord.userId) return true;
  if (
    !ord.userId &&
    req.authUser &&
    req.authUser.emailVerified &&
    ord.customerEmail.toLowerCase() === req.authUser.email.toLowerCase()
  ) {
    return true;
  }
  const guestToken = getGuestTokenFromReq(req);
  if (guestToken) {
    const verified = verifyGuestOrderToken(guestToken, ord.orderNumber, getAuthSecret());
    if (verified.valid) return true;
    if (
      ord.guestAccessTokenHash &&
      hashGuestAccessToken(guestToken) === ord.guestAccessTokenHash
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Registers raw-body Razorpay webhook endpoints BEFORE `express.json()` parses the body,
 * guaranteeing exact byte-level HMAC-SHA256 verification.
 */
export function registerRazorpayWebhookRoute(app: express.Application): void {
  const handler = async (req: express.Request, res: express.Response) => {
    try {
      await ensureSeeded();
      const env = getServerEnv();
      const rawBuffer = Buffer.isBuffer(req.body)
        ? req.body
        : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {}));

      const sigHeader = req.headers['x-razorpay-signature'];
      const sig = Array.isArray(sigHeader) ? sigHeader[0] : sigHeader;

      if (env.NODE_ENV === 'production' && !env.RAZORPAY_WEBHOOK_SECRET) {
        res.status(503).json({ error: 'Webhook verification secret is not configured.' });
        return;
      }

      if (env.RAZORPAY_WEBHOOK_SECRET) {
        const ok = verifyRazorpayWebhookSignature({
          rawBody: rawBuffer,
          signatureHeader: sig,
          webhookSecret: env.RAZORPAY_WEBHOOK_SECRET,
        });
        if (!ok) {
          res.status(401).json({ error: 'Invalid webhook signature.' });
          return;
        }
      }

      let payload: Record<string, unknown>;
      try {
        payload = JSON.parse(rawBuffer.toString('utf8')) as Record<string, unknown>;
      } catch {
        res.status(400).json({ error: 'Malformed webhook JSON payload.' });
        return;
      }

      const eventType = String(payload.event || '');
      const payloadHash = hashWebhookPayload(rawBuffer);
      const headerEventId = req.headers['x-razorpay-event-id'];
      const eventId = String(
        (Array.isArray(headerEventId) ? headerEventId[0] : headerEventId) ||
          payload.event_id ||
          payloadHash
      );

      const entityContainer = (payload.payload || {}) as Record<string, unknown>;
      const paymentEntity = ((entityContainer.payment as Record<string, unknown> | undefined)
        ?.entity || {}) as Record<string, unknown>;
      const orderEntity = ((entityContainer.order as Record<string, unknown> | undefined)
        ?.entity || {}) as Record<string, unknown>;
      const refundEntity = ((entityContainer.refund as Record<string, unknown> | undefined)
        ?.entity || {}) as Record<string, unknown>;

      const rzpOrderId = String(
        paymentEntity.order_id || orderEntity.id || ''
      );
      const rzpPaymentId = String(
        paymentEntity.id || refundEntity.payment_id || ''
      );
      const rzpRefundId = String(refundEntity.id || '');

      // Atomic idempotency claim against razorpay_webhook_events
      const [insertedEvent] = await db
        .insert(razorpayWebhookEvents)
        .values({
          eventId,
          eventType,
          razorpayOrderId: rzpOrderId || null,
          razorpayPaymentId: rzpPaymentId || null,
          razorpayRefundId: rzpRefundId || null,
          payloadHash,
          status: 'processed',
          processedAt: new Date(),
        })
        .onConflictDoNothing()
        .returning({ id: razorpayWebhookEvents.id });
      if (!insertedEvent) {
        res.json({ received: true, duplicate: true, eventId });
        return;
      }

      if (!rzpOrderId && !rzpPaymentId) {
        res.json({ received: true, ignored: true });
        return;
      }

      const [ord] = rzpOrderId
        ? await db.select().from(orders).where(eq(orders.razorpayOrderId, rzpOrderId))
        : await db.select().from(orders).where(eq(orders.razorpayPaymentId, rzpPaymentId));

      if (!ord) {
        res.json({ received: true, orderFound: false });
        return;
      }

      if (eventType === 'payment.authorized') {
        await db
          .update(payments)
          .set({
            status: 'authorized',
            razorpayPaymentId: rzpPaymentId || undefined,
            method: String(paymentEntity.method || 'upi'),
            rawPayload: paymentEntity,
            updatedAt: new Date(),
          })
          .where(eq(payments.orderId, ord.id));
        if (ord.paymentStatus === 'pending') {
          await db
            .update(orders)
            .set({ paymentStatus: 'authorized', updatedAt: new Date() })
            .where(eq(orders.id, ord.id));
        }
      } else if (eventType === 'payment.captured' || eventType === 'order.paid') {
        const paidPaise = Number(paymentEntity.amount || orderEntity.amount_paid || ord.totalAmount * 100);
        const paidCurrency = String(paymentEntity.currency || orderEntity.currency || 'INR');
        const amtCheck = validateRazorpayAmountCurrency({
          expectedPaise: ord.totalAmount * 100,
          paidPaise,
          currency: paidCurrency,
        });
        if (!amtCheck.valid) {
          await db
            .update(razorpayWebhookEvents)
            .set({ status: 'failed', errorMessage: amtCheck.reason || 'Amount mismatch' })
            .where(eq(razorpayWebhookEvents.eventId, eventId));
          res.status(400).json({ error: amtCheck.reason });
          return;
        }

        const result = await db.transaction(async (tx) =>
          commitOrderPaid(tx, {
            orderId: ord.id,
            razorpayOrderId: rzpOrderId || ord.razorpayOrderId || '',
            razorpayPaymentId: rzpPaymentId || `pay_wh_${ord.orderNumber}`,
            paymentMethodLabel: String(paymentEntity.method || 'upi'),
            paidAmountPaise: paidPaise,
            paidCurrency,
            rawPayload: payload,
            actorType: 'webhook',
            actorLabel: `Razorpay Webhook (${eventType})`,
          })
        );
        if (result.justPaid) {
          await dispatchOrderConfirmedAlerts(result.order);
        }
      } else if (eventType === 'payment.failed') {
        const failReason = String(
          paymentEntity.error_description || paymentEntity.error_reason || 'Payment failed at gateway.'
        );
        const failCode = String(paymentEntity.error_code || 'PAYMENT_FAILED');
        await db.transaction(async (tx) => {
          await tx
            .update(orders)
            .set({
              paymentStatus: ord.paymentStatus === 'paid' ? 'paid' : 'failed',
              updatedAt: new Date(),
            })
            .where(eq(orders.id, ord.id));
          await tx
            .update(payments)
            .set({
              status: 'failed',
              failureCode: failCode,
              failureReason: failReason,
              rawPayload: paymentEntity,
              updatedAt: new Date(),
            })
            .where(eq(payments.orderId, ord.id));
          await tx.insert(orderStatusHistory).values({
            orderId: ord.id,
            fromStatus: ord.orderStatus,
            toStatus: ord.orderStatus,
            fromPaymentStatus: ord.paymentStatus,
            toPaymentStatus: 'failed',
            actorType: 'webhook',
            actorLabel: 'Razorpay Webhook',
            note: `Payment failed (${failCode}): ${failReason}`,
          });
        });
      } else if (eventType === 'refund.created' || eventType === 'refund.processed') {
        const refPaise = Number(refundEntity.amount || ord.totalAmount * 100);
        const refId = rzpRefundId || `rfnd_wh_${Date.now()}`;
        await db.transaction(async (tx) => {
          const [lockedOrd] = await tx
            .select()
            .from(orders)
            .where(eq(orders.id, ord.id))
            .for('update');
          if (!lockedOrd) return;

          const existingRef = await tx
            .select()
            .from(refunds)
            .where(eq(refunds.razorpayRefundId, refId));
          if (existingRef.length === 0) {
            await tx.insert(refunds).values({
              orderId: lockedOrd.id,
              razorpayRefundId: refId,
              amountPaise: refPaise,
              reason: sanitizeText(
                String(
                  (refundEntity.notes as Record<string, unknown> | undefined)?.reason ||
                    'Razorpay dashboard refund'
                )
              ),
              status: eventType === 'refund.processed' ? 'processed' : 'pending',
              initiatedBy: 'webhook',
              rawPayload: refundEntity,
              processedAt: eventType === 'refund.processed' ? new Date() : null,
            });
          } else {
            await tx
              .update(refunds)
              .set({
                status: eventType === 'refund.processed' ? 'processed' : 'pending',
                processedAt: eventType === 'refund.processed' ? new Date() : null,
                rawPayload: refundEntity,
              })
              .where(eq(refunds.razorpayRefundId, refId));
          }

          const totalRefundedRows = await tx
            .select()
            .from(refunds)
            .where(eq(refunds.orderId, lockedOrd.id));
          const sumRef = totalRefundedRows.reduce((s, r) => s + r.amountPaise, 0);
          const nextPayStatus =
            sumRef >= lockedOrd.totalAmount * 100 ? 'refunded' : 'partially_refunded';
          await tx
            .update(orders)
            .set({ paymentStatus: nextPayStatus, updatedAt: new Date() })
            .where(eq(orders.id, lockedOrd.id));
        });
      }

      res.json({ received: true, eventId, eventType });
    } catch (error) {
      console.error('Razorpay webhook error:', error);
      res.status(500).json({ error: 'Webhook processing failed.' });
    }
  };

  app.post('/api/webhooks/razorpay', express.raw({ type: 'application/json' }), handler);
  app.post('/api/payments/razorpay/webhook', express.raw({ type: 'application/json' }), handler);
}

export function createOrdersRouter(deps: {
  rateLimit: (maxHits: number, windowMs: number) => express.RequestHandler;
  getStoreSettings: () => Promise<Record<string, unknown> & PricingSettingsInput>;
  getGuestCartToken: (req: express.Request) => string | null;
}): Router {
  const router = Router();
  const { rateLimit, getStoreSettings, getGuestCartToken } = deps;

  // ---------- Checkout Public Config ----------
  router.get('/checkout/config', async (_req, res) => {
    try {
      const storeCfg = await getStoreSettings();
      const env = getServerEnv();
      res.json({
        freeShippingThreshold: Number(storeCfg.freeShippingThreshold ?? 699),
        standardShippingFee: Number(storeCfg.standardShippingFee ?? 60),
        expressShippingFee: Number(storeCfg.expressShippingFee ?? 130),
        codFee: Number(storeCfg.codFee ?? 40),
        codMaxLimit: Number(storeCfg.codMaxLimit ?? DEFAULT_COD_MAX_LIMIT),
        codConfirmationThreshold: Number(storeCfg.codConfirmationThreshold ?? 2500),
        blockedCodPincodes: Array.isArray(storeCfg.blockedCodPincodes)
          ? storeCfg.blockedCodPincodes
          : ['999001', '799001'],
        returnWindowDays: Number(storeCfg.returnWindowDays ?? 7),
        businessState: String(storeCfg.businessState || 'Rajasthan'),
        gstInclusive: storeCfg.gstInclusive !== false,
        razorpayConfigured: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
        razorpayKeyId: env.RAZORPAY_KEY_ID || 'rzp_test_ranaaachar',
        whatsappSupportNumber: env.WHATSAPP_SUPPORT_NUMBER,
      });
    } catch (error) {
      console.error('GET /api/checkout/config failed:', error);
      res.status(500).json({ error: 'Failed to load checkout config.' });
    }
  });

  // ---------- Authoritative Checkout Creation (Idempotent + Atomic Stock Lock) ----------
  router.post(
    '/orders/checkout',
    optionalAuth,
    rateLimit(15, 60_000),
    async (req: AuthRequest, res) => {
      try {
        await ensureSeeded();
        const parsed = checkoutRequestSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: parsed.error.issues[0]?.message || 'Please check your checkout details.',
            fieldErrors: parsed.error.flatten().fieldErrors,
          });
          return;
        }
        const payload = parsed.data;
        const env = getServerEnv();
        const storeCfg = await getStoreSettings();
        const customerEmail = payload.customerEmail.toLowerCase().trim();

        // 1. Idempotency short-circuit scoped strictly to matching owner
        const [existingIdemOrder] = await db
          .select()
          .from(orders)
          .where(eq(orders.idempotencyKey, payload.idempotencyKey));
        if (existingIdemOrder) {
          const sameOwner = existingIdemOrder.userId
            ? req.authUser?.id === existingIdemOrder.userId
            : customerEmail === existingIdemOrder.customerEmail.toLowerCase();
          if (!sameOwner) {
            res.status(409).json({ error: 'Checkout idempotency key belongs to another request.' });
            return;
          }
          const existingItems = await db
            .select()
            .from(orderItems)
            .where(eq(orderItems.orderId, existingIdemOrder.id));
          const guestToken = signGuestOrderToken({
            orderNumber: existingIdemOrder.orderNumber,
            email: existingIdemOrder.customerEmail,
            secret: getAuthSecret(),
          });
          res.json({
            order: sanitizeOrderForCustomer(existingIdemOrder),
            items: existingItems,
            guestToken,
            idempotentReplay: true,
            razorpay:
              existingIdemOrder.paymentMethod === 'razorpay' &&
              existingIdemOrder.paymentStatus !== 'paid'
                ? {
                    orderId: existingIdemOrder.razorpayOrderId,
                    amountPaise: existingIdemOrder.totalAmount * 100,
                    currency: 'INR',
                    keyId: env.RAZORPAY_KEY_ID || 'rzp_test_ranaaachar',
                    isTestMode: !env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET,
                  }
                : null,
          });
          return;
        }

        // 2. Gather items (prefer submitted snapshot validated against DB; fallback to active DB cart if empty)
        let inputItems = payload.items;
        const guestCartToken = getGuestCartToken(req);
        if (inputItems.length === 0) {
          const cartOwnerCond = req.authUser?.id
            ? eq(carts.userId, req.authUser.id)
            : guestCartToken
            ? eq(carts.guestToken, guestCartToken)
            : null;
          if (cartOwnerCond) {
            const [cartRow] = await db.select().from(carts).where(cartOwnerCond);
            if (cartRow) {
              const dbItems = await db
                .select()
                .from(cartItems)
                .where(eq(cartItems.cartId, cartRow.id));
              inputItems = dbItems.map((d) => ({
                productId: d.productId,
                variantId: d.variantId,
                quantity: d.quantity,
              }));
            }
          }
        }

        if (inputItems.length === 0) {
          res.status(400).json({ error: 'Your cart is empty. Add jars before placing an order.' });
          return;
        }

        // Deduplicate by variantId just in case
        const qtyByVariant = new Map<number, { productId: number; variantId: number; quantity: number }>();
        for (const item of inputItems) {
          const prev = qtyByVariant.get(item.variantId);
          qtyByVariant.set(item.variantId, {
            productId: item.productId,
            variantId: item.variantId,
            quantity: Math.min(10, (prev?.quantity ?? 0) + item.quantity),
          });
        }
        const normalizedInputItems = Array.from(qtyByVariant.values());

        // 3. Revalidate items authoritatively from PostgreSQL
        const resolvedItems: Array<{
          productId: number;
          variantId: number;
          categoryId: number;
          productName: string;
          variantLabel: string;
          sku: string;
          hsnCode: string;
          quantity: number;
          unitPrice: number;
          mrp: number;
          gstRate: number;
        }> = [];

        for (const reqItem of normalizedInputItems) {
          const [varRow] = await db
            .select()
            .from(productVariants)
            .where(eq(productVariants.id, reqItem.variantId));
          const [prodRow] = await db
            .select()
            .from(products)
            .where(eq(products.id, reqItem.productId));

          if (!varRow || !prodRow || !prodRow.active || !varRow.active || varRow.productId !== prodRow.id) {
            res.status(400).json({ error: 'One or more jars in your bag are no longer available.' });
            return;
          }
          resolvedItems.push({
            productId: prodRow.id,
            variantId: varRow.id,
            categoryId: prodRow.categoryId,
            productName: prodRow.name,
            variantLabel: varRow.weightLabel,
            sku: varRow.sku,
            hsnCode: prodRow.hsnCode || '20019000',
            quantity: reqItem.quantity,
            unitPrice: varRow.price,
            mrp: varRow.mrp,
            gstRate: prodRow.gstRate,
          });
        }

        // 4. Validate Coupon
        let couponInput: ReturnType<typeof couponRowToPricingInput> | null = null;
        let couponId: number | null = null;
        let userUsageCount = 0;
        let hasPriorOrders = false;

        if (payload.couponCode && payload.couponCode.trim()) {
          const [c] = await db
            .select()
            .from(coupons)
            .where(eq(coupons.code, payload.couponCode.trim().toUpperCase()));
          if (!c) {
            res.status(400).json({ error: 'Applied coupon code is invalid.' });
            return;
          }
          couponId = c.id;
          couponInput = couponRowToPricingInput(c);
          const metrics = await getUserCouponMetrics({
            couponId: c.id,
            userId: req.authUser?.id,
            email: customerEmail,
          });
          userUsageCount = metrics.userUsageCount;
          hasPriorOrders = metrics.hasPriorOrders;
        }

        // 5. Pincode Serviceability + COD Eligibility
        const addressEstimate = await lookupShippingAddressByPincode(
          payload.shippingAddress.pincode
        );
        const serviceable = addressEstimate ? addressEstimate.serviceable !== false : true;
        if (!serviceable) {
          res.status(400).json({
            error: `Delivery is currently unavailable for pincode ${payload.shippingAddress.pincode}.`,
          });
          return;
        }

        const pricing = calculateCart(
          resolvedItems.map((i) => ({
            productId: i.productId,
            variantId: i.variantId,
            categoryId: i.categoryId,
            unitPrice: i.unitPrice,
            mrp: i.mrp,
            quantity: i.quantity,
            gstRate: i.gstRate,
          })),
          couponInput,
          {
            ...(addressEstimate ?? {}),
            pincode: payload.shippingAddress.pincode,
            state: payload.shippingAddress.state || addressEstimate?.state,
          },
          payload.paymentMethod,
          {
            shippingMethod: payload.shippingMethod,
            settings: storeCfg,
            userUsageCount,
            hasPriorOrders,
          }
        );

        if (couponInput && !pricing.couponValid) {
          res.status(400).json({
            error: pricing.couponReason || 'Coupon is not eligible for this order.',
          });
          return;
        }

        // Check repeat failed COD attempts by phone
        const failedCodHistory = await db
          .select({ id: orders.id })
          .from(orders)
          .where(
            and(
              eq(orders.customerPhone, payload.customerPhone),
              eq(orders.paymentMethod, 'cod'),
              eq(orders.paymentStatus, 'failed')
            )
          );

        const codCheck = evaluateCodEligibility({
          pincode: payload.shippingAddress.pincode,
          netAmountRupees: Math.max(0, pricing.subtotal - pricing.couponDiscount),
          codMaxLimit: Number(storeCfg.codMaxLimit ?? DEFAULT_COD_MAX_LIMIT),
          codConfirmationThreshold: Number(storeCfg.codConfirmationThreshold ?? 2500),
          serviceable,
          codAvailableByZone: addressEstimate?.codAvailable ?? true,
          blockedCodPincodes: Array.isArray(storeCfg.blockedCodPincodes)
            ? (storeCfg.blockedCodPincodes as string[])
            : ['999001', '799001'],
          failedCodCountForPhone: failedCodHistory.length,
        });

        const isCod = payload.paymentMethod === 'cod';
        if (isCod && (storeCfg.codEnabled === false || !codCheck.eligible)) {
          res.status(400).json({
            error:
              storeCfg.codEnabled === false
                ? 'Cash on Delivery is currently disabled.'
                : codCheck.reason || 'Cash on Delivery is unavailable.',
          });
          return;
        }

        const cleanShippingAddress = {
          ...payload.shippingAddress,
          fullName: sanitizeText(payload.shippingAddress.fullName),
          line1: sanitizeText(payload.shippingAddress.line1),
          line2: sanitizeText(payload.shippingAddress.line2 || ''),
          landmark: sanitizeText(payload.shippingAddress.landmark || ''),
          city: sanitizeText(payload.shippingAddress.city),
          state: sanitizeText(payload.shippingAddress.state),
          country: sanitizeText(payload.shippingAddress.country || 'India'),
        };
        const cleanBillingAddress =
          payload.billingSameAsShipping || !payload.billingAddress
            ? null
            : {
                ...payload.billingAddress,
                fullName: sanitizeText(payload.billingAddress.fullName),
                line1: sanitizeText(payload.billingAddress.line1),
                line2: sanitizeText(payload.billingAddress.line2 || ''),
                landmark: sanitizeText(payload.billingAddress.landmark || ''),
                city: sanitizeText(payload.billingAddress.city),
                state: sanitizeText(payload.billingAddress.state),
                country: sanitizeText(payload.billingAddress.country || 'India'),
              };

        const isIntraState = pricing.isIntraState === true;
        const itemTaxSnapshots = computeOrderItemsTaxSnapshot({
          items: resolvedItems.map((i) => ({
            unitPrice: i.unitPrice,
            quantity: i.quantity,
            gstRate: i.gstRate,
            hsnCode: i.hsnCode,
          })),
          discountRupees: pricing.couponDiscount,
          isIntraState,
          gstInclusive: storeCfg.gstInclusive !== false,
        });

        const deliveryDays =
          payload.shippingMethod === 'express'
            ? Math.max(1, pricing.estimatedDeliveryDays - 1)
            : pricing.estimatedDeliveryDays;
        const estimatedDeliveryDate = new Date(Date.now() + deliveryDays * 86400000);
        const now = new Date();
        const paymentExpiresAt = isCod ? null : new Date(now.getTime() + 15 * 60_000);
        const courierName =
          payload.shippingMethod === 'express'
            ? 'BlueDart Air Express'
            : 'Shiprocket Surface';

        // 6. Save address optionally if logged in
        if (req.authUser && payload.saveAddress) {
          const existingAddrs = await db
            .select({ id: addresses.id })
            .from(addresses)
            .where(eq(addresses.userId, req.authUser.id));
          if (existingAddrs.length < 10) {
            await db.insert(addresses).values({
              userId: req.authUser.id,
              label: 'Checkout Address',
              addressType: 'home',
              fullName: cleanShippingAddress.fullName,
              phone: cleanShippingAddress.phone,
              line1: cleanShippingAddress.line1,
              line2: cleanShippingAddress.line2,
              landmark: cleanShippingAddress.landmark,
              city: cleanShippingAddress.city,
              state: cleanShippingAddress.state,
              pincode: cleanShippingAddress.pincode,
              country: cleanShippingAddress.country,
              isDefault: existingAddrs.length === 0,
            });
          }
        }

        // 7. Create Order & Atomically Lock Inventory + Coupon Caps inside DB Transaction
        const { createdOrder, createdItems, guestToken } = await db.transaction(async (tx) => {
          await expireStaleReservationsForVariants(
            tx,
            resolvedItems.map((i) => i.variantId),
            now
          );

          if (pricing.couponValid && couponId && couponInput) {
            const [lockedCoupon] = await tx
              .select()
              .from(coupons)
              .where(eq(coupons.id, couponId))
              .for('update');
            if (!lockedCoupon || !lockedCoupon.active) {
              throw new CouponLimitError('Applied coupon is no longer active.');
            }
            if (lockedCoupon.usageLimit > 0) {
              if (isCod) {
                if (lockedCoupon.usedCount >= lockedCoupon.usageLimit) {
                  throw new CouponLimitError('Coupon usage limit has been reached.');
                }
              } else {
                const pendingWithCoupon = await tx
                  .select({ id: orders.id })
                  .from(orders)
                  .where(
                    and(
                      eq(orders.couponCode, lockedCoupon.code),
                      eq(orders.orderStatus, 'pending_payment'),
                      ne(orders.paymentStatus, 'failed')
                    )
                  );
                if (lockedCoupon.usedCount + pendingWithCoupon.length >= lockedCoupon.usageLimit) {
                  throw new CouponLimitError('Coupon usage limit has been reached.');
                }
              }
            }
            if (lockedCoupon.perUserLimit > 0) {
              const userConds = [];
              if (req.authUser?.id) userConds.push(eq(couponUsages.userId, req.authUser.id));
              userConds.push(eq(couponUsages.customerEmail, customerEmail));
              const redeemedRows = await tx
                .select({ id: couponUsages.id })
                .from(couponUsages)
                .where(and(eq(couponUsages.couponId, lockedCoupon.id), or(...userConds)));
              const pendingOrderConds = [];
              if (req.authUser?.id) pendingOrderConds.push(eq(orders.userId, req.authUser.id));
              pendingOrderConds.push(eq(orders.customerEmail, customerEmail));
              const pendingUserCouponRows = await tx
                .select({ id: orders.id })
                .from(orders)
                .where(
                  and(
                    eq(orders.couponCode, lockedCoupon.code),
                    eq(orders.orderStatus, 'pending_payment'),
                    ne(orders.paymentStatus, 'failed'),
                    or(...pendingOrderConds)
                  )
                );
              if (redeemedRows.length + pendingUserCouponRows.length >= lockedCoupon.perUserLimit) {
                throw new CouponLimitError('You have reached the usage limit for this coupon.');
              }
            }
          }

          const orderNumber = await generateUniqueOrderNumber(tx);
          const rawGuestToken = signGuestOrderToken({
            orderNumber,
            email: customerEmail,
            secret: getAuthSecret(),
          });
          const invoiceNumber = isCod ? await allocateNextInvoiceNumber(tx, now) : null;

          const [ord] = await tx
            .insert(orders)
            .values({
              orderNumber,
              idempotencyKey: payload.idempotencyKey,
              userId: req.authUser?.id ?? null,
              customerName: sanitizeText(payload.customerName),
              customerEmail,
              customerPhone: payload.customerPhone,
              whatsappOptIn: payload.whatsappOptIn,
              shippingAddress: cleanShippingAddress,
              billingAddress: cleanBillingAddress,
              billingSameAsShipping: payload.billingSameAsShipping,
              buyerGstin: payload.buyerGstin || null,
              shippingMethod: payload.shippingMethod,
              paymentMethod: payload.paymentMethod,
              paymentStatus: isCod ? 'cod_pending' : 'pending',
              orderStatus: isCod ? 'placed' : 'pending_payment',
              subtotal: pricing.subtotal,
              discountAmount: pricing.couponDiscount,
              taxableValue: pricing.taxableValue,
              gstAmount: pricing.gstAmount,
              cgstAmount: pricing.cgstAmount,
              sgstAmount: pricing.sgstAmount,
              igstAmount: pricing.igstAmount,
              isIntraState,
              gstInclusive: storeCfg.gstInclusive !== false,
              shippingFee: pricing.shippingFee,
              codFee: pricing.codFee,
              totalAmount: pricing.grandTotal,
              couponCode: pricing.couponValid && couponInput ? couponInput.code : null,
              giftMessage: payload.giftMessage ? sanitizeText(payload.giftMessage) : null,
              hidePricesOnPackingSlip: payload.hidePricesOnPackingSlip,
              orderNotes: payload.orderNotes ? sanitizeText(payload.orderNotes) : null,
              courierName,
              invoiceNumber,
              invoiceGeneratedAt: invoiceNumber ? now : null,
              estimatedDeliveryDate,
              paymentExpiresAt,
              guestAccessTokenHash: hashGuestAccessToken(rawGuestToken),
              timeline: [
                {
                  status: isCod ? 'placed' : 'pending_payment',
                  title: isCod ? 'COD Order Confirmed' : 'Awaiting Online Payment',
                  description: isCod
                    ? 'Cash on Delivery confirmed. Preparing your fresh batch at Jaipur Kitchen.'
                    : 'Jars reserved for 15 minutes while awaiting Razorpay payment confirmation.',
                  timestamp: now.toISOString(),
                },
              ],
            })
            .returning();

          const insertedItems: (typeof orderItems.$inferSelect)[] = [];
          for (let i = 0; i < resolvedItems.length; i++) {
            const item = resolvedItems[i];
            const snap = itemTaxSnapshots[i];

            await reserveVariantStockAtomic(tx, {
              orderId: ord.id,
              variantId: item.variantId,
              productName: item.productName,
              variantLabel: item.variantLabel,
              quantity: item.quantity,
              status: isCod ? 'committed' : 'active',
              expiresAt: paymentExpiresAt ?? new Date(now.getTime() + 86400000),
            });

            const [oi] = await tx
              .insert(orderItems)
              .values({
                orderId: ord.id,
                productId: item.productId,
                variantId: item.variantId,
                productName: item.productName,
                variantLabel: item.variantLabel,
                sku: item.sku,
                hsnCode: item.hsnCode,
                gstRate: item.gstRate,
                mrp: item.mrp,
                quantity: item.quantity,
                unitPrice: item.unitPrice,
                discountAmount: snap.discountAmount,
                taxableValue: snap.taxableValue,
                cgstAmount: snap.cgstAmount,
                sgstAmount: snap.sgstAmount,
                igstAmount: snap.igstAmount,
                gstAmount: snap.gstAmount,
                totalPrice: item.unitPrice * item.quantity,
              })
              .returning();
            insertedItems.push(oi);
          }

          await tx.insert(payments).values({
            orderId: ord.id,
            provider: isCod ? 'cod' : 'razorpay',
            method: isCod ? 'cod' : 'upi',
            amountPaise: pricing.grandTotalPaise,
            currency: 'INR',
            status: isCod ? 'cod_pending' : 'pending',
          });

          await tx.insert(shipments).values({
            orderId: ord.id,
            courierName,
            shippingMethod: payload.shippingMethod,
            shippingCost: pricing.shippingFee,
            weightGrams: resolvedItems.reduce((s, x) => s + x.quantity * 500, 0),
            status: isCod ? 'placed' : 'pending',
            estimatedDeliveryDate,
          });

          await tx.insert(orderStatusHistory).values({
            orderId: ord.id,
            fromStatus: null,
            toStatus: ord.orderStatus,
            fromPaymentStatus: null,
            toPaymentStatus: ord.paymentStatus,
            actorType: 'customer',
            actorId: req.authUser?.id ?? null,
            actorLabel: ord.customerName,
            note: isCod
              ? `COD order created (${invoiceNumber}).`
              : 'Razorpay checkout initiated; 15-min stock hold created.',
          });

          if (isCod && pricing.couponValid && couponId && couponInput) {
            const [updatedCoupon] = await tx
              .update(coupons)
              .set({ usedCount: sql`${coupons.usedCount} + 1` })
              .where(
                and(
                  eq(coupons.id, couponId),
                  sql`(${coupons.usageLimit} <= 0 OR ${coupons.usedCount} < ${coupons.usageLimit})`
                )
              )
              .returning({ id: coupons.id });
            if (!updatedCoupon) {
              throw new CouponLimitError('Coupon usage limit has been reached.');
            }
            await tx.insert(couponUsages).values({
              couponId,
              userId: req.authUser?.id ?? null,
              customerEmail,
              orderId: ord.id,
              discountAmount: pricing.couponDiscount,
            });
          }

          if (isCod) {
            const cartCond = req.authUser?.id
              ? eq(carts.userId, req.authUser.id)
              : guestCartToken
              ? eq(carts.guestToken, guestCartToken)
              : null;
            if (cartCond) {
              const [activeCart] = await tx.select().from(carts).where(cartCond);
              if (activeCart) {
                await tx.delete(cartItems).where(eq(cartItems.cartId, activeCart.id));
                await tx
                  .update(carts)
                  .set({
                    couponCode: null,
                    giftWrap: false,
                    giftMessage: null,
                    orderNote: null,
                    updatedAt: now,
                  })
                  .where(eq(carts.id, activeCart.id));
              }
            }
          }

          return { createdOrder: ord, createdItems: insertedItems, guestToken: rawGuestToken };
        });

        // 8. Create Razorpay Order on server (amount strictly in integer paise)
        let finalOrder = createdOrder;
        let razorpayOrderId: string | null = null;
        if (!isCod) {
          if (env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET) {
            const authBasic = Buffer.from(
              `${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`
            ).toString('base64');
            const rzpResp = await fetch('https://api.razorpay.com/v1/orders', {
              method: 'POST',
              headers: {
                Authorization: `Basic ${authBasic}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                amount: pricing.grandTotalPaise,
                currency: 'INR',
                receipt: createdOrder.orderNumber,
                notes: {
                  orderNumber: createdOrder.orderNumber,
                  customerEmail,
                },
              }),
            });
            if (!rzpResp.ok) {
              // Release reservation if gateway creation failed
              await db.transaction(async (tx) => {
                await releaseOrderInventory(tx, createdOrder.id, 'released');
                await transitionOrderState(tx, {
                  orderId: createdOrder.id,
                  toStatus: 'cancelled',
                  toPaymentStatus: 'failed',
                  actorType: 'system',
                  actorLabel: 'Razorpay Gateway',
                  note: 'Failed to create Razorpay order.',
                });
              });
              res.status(502).json({
                error: 'Could not reach Razorpay payment gateway. Please retry or choose Cash on Delivery.',
              });
              return;
            }
            const rzpJson = (await rzpResp.json()) as { id: string };
            razorpayOrderId = rzpJson.id;
          } else {
            razorpayOrderId = `order_test_${crypto.randomBytes(6).toString('hex')}`;
          }

          const [updatedWithRzp] = await db
            .update(orders)
            .set({ razorpayOrderId })
            .where(eq(orders.id, createdOrder.id))
            .returning();
          finalOrder = updatedWithRzp;
          await db
            .update(payments)
            .set({ razorpayOrderId })
            .where(eq(payments.orderId, createdOrder.id));
        } else {
          await dispatchOrderConfirmedAlerts(finalOrder, guestToken);
        }

        res.status(201).json({
          order: sanitizeOrderForCustomer(finalOrder),
          items: createdItems,
          pricing,
          guestToken,
          codConfirmationRequired: isCod && codCheck.requiresConfirmation,
          razorpay: isCod
            ? null
            : {
                orderId: razorpayOrderId,
                amountPaise: pricing.grandTotalPaise,
                currency: 'INR',
                keyId: env.RAZORPAY_KEY_ID || 'rzp_test_ranaaachar',
                isTestMode: !env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET,
              },
        });
      } catch (error) {
        if (error instanceof InsufficientStockError || error instanceof CouponLimitError) {
          res.status(409).json({ error: error.message });
          return;
        }
        console.error('POST /api/orders/checkout failed:', error);
        res.status(500).json({ error: 'Unable to process checkout right now.' });
      }
    }
  );

  // ---------- Verify Razorpay Payment ----------
  router.post(
    '/orders/verify-payment',
    optionalAuth,
    rateLimit(25, 60_000),
    async (req: AuthRequest, res) => {
      try {
        await ensureSeeded();
        const env = getServerEnv();
        const rawSignature = String(
          req.body?.razorpaySignature || req.body?.razorpay_signature || ''
        ).trim();

        // Normalize both camelCase and Razorpay's snake_case payload keys
        const rawBody = {
          orderNumber: req.body?.orderNumber,
          razorpayOrderId: req.body?.razorpayOrderId || req.body?.razorpay_order_id,
          razorpayPaymentId: req.body?.razorpayPaymentId || req.body?.razorpay_payment_id,
          razorpaySignature:
            rawSignature || (env.NODE_ENV !== 'production' && !env.RAZORPAY_KEY_SECRET ? 'test_signature_payload' : ''),
          method: req.body?.method || 'upi',
          guestToken: req.body?.guestToken,
        };

        const parsed = verifyPaymentSchema.safeParse(rawBody);
        if (!parsed.success) {
          res.status(400).json({
            error: parsed.error.issues[0]?.message || 'Missing payment verification fields.',
          });
          return;
        }
        const data = parsed.data;

        const [ord] = await db
          .select()
          .from(orders)
          .where(eq(orders.orderNumber, data.orderNumber.toUpperCase()));
        if (!ord || !isOrderAuthorized(req, ord)) {
          res.status(404).json({ error: 'Order not found.' });
          return;
        }

        if (ord.paymentStatus === 'paid' && ord.orderStatus !== 'pending_payment') {
          res.json({ verified: true, order: sanitizeOrderForCustomer(ord) });
          return;
        }

        if (ord.razorpayOrderId && data.razorpayOrderId !== ord.razorpayOrderId) {
          res.status(400).json({ error: 'Payment order reference mismatch.' });
          return;
        }

        if (env.NODE_ENV === 'production' && !env.RAZORPAY_KEY_SECRET) {
          res.status(503).json({ error: 'Payment verification secret is not configured.' });
          return;
        }

        if (env.RAZORPAY_KEY_SECRET || env.NODE_ENV === 'production') {
          const validSig = verifyRazorpayPaymentSignature({
            razorpayOrderId: data.razorpayOrderId,
            razorpayPaymentId: data.razorpayPaymentId,
            razorpaySignature: data.razorpaySignature,
            secret: env.RAZORPAY_KEY_SECRET,
          });
          if (!validSig) {
            await db.transaction(async (tx) => {
              await tx
                .update(orders)
                .set({ paymentStatus: 'failed', updatedAt: new Date() })
                .where(eq(orders.id, ord.id));
              await tx
                .update(payments)
                .set({
                  status: 'failed',
                  failureCode: 'INVALID_SIGNATURE',
                  failureReason: 'Payment signature verification failed.',
                  updatedAt: new Date(),
                })
                .where(eq(payments.orderId, ord.id));
              await tx.insert(orderStatusHistory).values({
                orderId: ord.id,
                fromStatus: ord.orderStatus,
                toStatus: ord.orderStatus,
                fromPaymentStatus: ord.paymentStatus,
                toPaymentStatus: 'failed',
                actorType: 'system',
                actorLabel: 'Signature Verifier',
                note: 'HMAC payment signature mismatch rejected.',
              });
            });
            res.status(400).json({ error: 'Payment signature could not be verified.' });
            return;
          }
        }

        const { order: updatedOrder, justPaid } = await db.transaction(async (tx) =>
          commitOrderPaid(tx, {
            orderId: ord.id,
            razorpayOrderId: data.razorpayOrderId,
            razorpayPaymentId: data.razorpayPaymentId,
            razorpaySignature: data.razorpaySignature,
            paymentMethodLabel: data.method,
            paidAmountPaise: ord.totalAmount * 100,
            paidCurrency: 'INR',
            actorType: 'customer',
            actorLabel: ord.customerName,
            guestCartToken: getGuestCartToken(req),
          })
        );

        if (justPaid) {
          const guestToken = getGuestTokenFromReq(req) ?? undefined;
          await dispatchOrderConfirmedAlerts(updatedOrder, guestToken);
        }

        res.json({ verified: true, order: sanitizeOrderForCustomer(updatedOrder) });
      } catch (error) {
        if (error instanceof InsufficientStockError || error instanceof CouponLimitError) {
          res.status(409).json({ error: error.message });
          return;
        }
        console.error('POST /api/orders/verify-payment failed:', error);
        res.status(500).json({ error: 'Payment verification failed.' });
      }
    }
  );

  // ---------- Record Payment Failure (keeps order in pending_payment for retry) ----------
  router.post('/orders/payment-failed', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const parsed = paymentFailedSchema.safeParse({
        orderNumber: req.body?.orderNumber,
        failureCode: req.body?.failureCode || req.body?.code || 'PAYMENT_FAILED',
        failureReason: req.body?.failureReason || req.body?.reason || 'Payment cancelled or declined.',
        guestToken: req.body?.guestToken,
      });
      if (!parsed.success) {
        res.status(400).json({ error: 'Order number is required.' });
        return;
      }

      const [ord] = await db
        .select()
        .from(orders)
        .where(eq(orders.orderNumber, parsed.data.orderNumber.toUpperCase()));
      if (!ord || !isOrderAuthorized(req, ord)) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      if (ord.paymentStatus === 'paid') {
        res.json({ ok: true, alreadyPaid: true });
        return;
      }

      await db.transaction(async (tx) => {
        await tx
          .update(orders)
          .set({ paymentStatus: 'failed', updatedAt: new Date() })
          .where(eq(orders.id, ord.id));
        await tx
          .update(payments)
          .set({
            status: 'failed',
            failureCode: parsed.data.failureCode,
            failureReason: sanitizeText(parsed.data.failureReason),
            updatedAt: new Date(),
          })
          .where(eq(payments.orderId, ord.id));
        await tx.insert(orderStatusHistory).values({
          orderId: ord.id,
          fromStatus: ord.orderStatus,
          toStatus: ord.orderStatus,
          fromPaymentStatus: ord.paymentStatus,
          toPaymentStatus: 'failed',
          actorType: 'customer',
          actorLabel: ord.customerName,
          note: `${parsed.data.failureCode}: ${parsed.data.failureReason}`,
        });
      });

      const items = await db.select().from(orderItems).where(eq(orderItems.orderId, ord.id));
      const failMail = buildPaymentFailedEmail({
        ...ord,
        items,
        failureReason: parsed.data.failureReason,
        guestToken: getGuestTokenFromReq(req) ?? undefined,
      });
      queueOrderEmailAsync({ to: ord.customerEmail, ...failMail });

      res.json({ ok: true, orderNumber: ord.orderNumber });
    } catch (error) {
      console.error('POST /api/orders/payment-failed failed:', error);
      res.status(500).json({ error: 'Failed to record payment status.' });
    }
  });

  // ---------- Retry Payment on Existing Order Without Duplicating ----------
  router.post(
    '/orders/:orderNumber/retry-payment',
    optionalAuth,
    rateLimit(10, 60_000),
    async (req: AuthRequest, res) => {
      try {
        const orderNumber = String(req.params.orderNumber || '').toUpperCase();
        const [ord] = await db
          .select()
          .from(orders)
          .where(eq(orders.orderNumber, orderNumber));
        if (!ord || !isOrderAuthorized(req, ord)) {
          res.status(404).json({ error: 'Order not found.' });
          return;
        }
        if (ord.paymentStatus === 'paid') {
          res.status(400).json({ error: 'This order is already paid.' });
          return;
        }

        const env = getServerEnv();
        const now = new Date();
        const newExpiresAt = new Date(now.getTime() + 15 * 60_000);

        const lockedOrder = await db.transaction(async (tx) => {
          const [lockedOrd] = await tx
            .select()
            .from(orders)
            .where(eq(orders.id, ord.id))
            .for('update');
          if (!lockedOrd || lockedOrd.paymentStatus === 'paid') {
            return null;
          }
          const activeRes = await tx
            .select()
            .from(inventoryReservations)
            .where(
              and(
                eq(inventoryReservations.orderId, lockedOrd.id),
                eq(inventoryReservations.status, 'active')
              )
            );
          if (activeRes.length > 0) {
            await tx
              .update(inventoryReservations)
              .set({ expiresAt: newExpiresAt, updatedAt: now })
              .where(
                and(
                  eq(inventoryReservations.orderId, lockedOrd.id),
                  eq(inventoryReservations.status, 'active')
                )
              );
          } else {
            const ordItems = await tx.select().from(orderItems).where(eq(orderItems.orderId, lockedOrd.id));
            for (const item of ordItems) {
              await reserveVariantStockAtomic(tx, {
                orderId: lockedOrd.id,
                variantId: item.variantId,
                productName: item.productName,
                variantLabel: item.variantLabel,
                quantity: item.quantity,
                status: 'active',
                expiresAt: newExpiresAt,
              });
            }
          }

          const [updOrd] = await tx
            .update(orders)
            .set({
              orderStatus: 'pending_payment',
              paymentStatus: 'pending',
              paymentExpiresAt: newExpiresAt,
              updatedAt: now,
            })
            .where(eq(orders.id, lockedOrd.id))
            .returning();
          return updOrd;
        });

        if (!lockedOrder) {
          res.status(400).json({ error: 'This order is already paid.' });
          return;
        }

        let rzpOrderId = lockedOrder.razorpayOrderId;
        if (!rzpOrderId || ord.paymentStatus === 'failed') {
          if (env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET) {
            const authBasic = Buffer.from(
              `${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`
            ).toString('base64');
            const rzpResp = await fetch('https://api.razorpay.com/v1/orders', {
              method: 'POST',
              headers: {
                Authorization: `Basic ${authBasic}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                amount: lockedOrder.totalAmount * 100,
                currency: 'INR',
                receipt: lockedOrder.orderNumber,
              }),
            });
            if (rzpResp.ok) {
              const rzpJson = (await rzpResp.json()) as { id: string };
              rzpOrderId = rzpJson.id;
            }
          } else {
            rzpOrderId = `order_test_${crypto.randomBytes(6).toString('hex')}`;
          }
          await db
            .update(orders)
            .set({ razorpayOrderId: rzpOrderId })
            .where(eq(orders.id, lockedOrder.id));
        }

        res.json({
          order: sanitizeOrderForCustomer({
            ...lockedOrder,
            razorpayOrderId: rzpOrderId,
            orderStatus: 'pending_payment',
            paymentStatus: 'pending',
          }),
          razorpay: {
            orderId: rzpOrderId,
            amountPaise: lockedOrder.totalAmount * 100,
            currency: 'INR',
            keyId: env.RAZORPAY_KEY_ID || 'rzp_test_ranaaachar',
            isTestMode: !env.RAZORPAY_KEY_ID || !env.RAZORPAY_KEY_SECRET,
          },
        });
      } catch (error) {
        if (error instanceof InsufficientStockError) {
          res.status(409).json({ error: error.message });
          return;
        }
        console.error('POST /api/orders/:orderNumber/retry-payment failed:', error);
        res.status(500).json({ error: 'Unable to initiate payment retry.' });
      }
    }
  );

  // ---------- Switch Unpaid Order to Cash on Delivery ----------
  router.post(
    '/orders/:orderNumber/switch-to-cod',
    optionalAuth,
    rateLimit(10, 60_000),
    async (req: AuthRequest, res) => {
      try {
        const orderNumber = String(req.params.orderNumber || '').toUpperCase();
        const [ord] = await db
          .select()
          .from(orders)
          .where(eq(orders.orderNumber, orderNumber));
        if (!ord || !isOrderAuthorized(req, ord)) {
          res.status(404).json({ error: 'Order not found.' });
          return;
        }
        if (ord.paymentStatus === 'paid' || ord.paymentMethod === 'cod') {
          res.status(400).json({ error: 'Order cannot be switched to COD.' });
          return;
        }

        const storeCfg = await getStoreSettings();
        if (storeCfg.codEnabled === false) {
          res.status(400).json({ error: 'Cash on Delivery is currently disabled.' });
          return;
        }
        const addressEstimate = await lookupShippingAddressByPincode(
          ord.shippingAddress.pincode
        );
        const failedCodHistory = await db
          .select({ id: orders.id })
          .from(orders)
          .where(
            and(
              eq(orders.customerPhone, ord.customerPhone),
              eq(orders.paymentMethod, 'cod'),
              eq(orders.paymentStatus, 'failed')
            )
          );
        const codCheck = evaluateCodEligibility({
          pincode: ord.shippingAddress.pincode,
          netAmountRupees: Math.max(0, ord.subtotal - ord.discountAmount),
          codMaxLimit: Number(storeCfg.codMaxLimit ?? DEFAULT_COD_MAX_LIMIT),
          codConfirmationThreshold: Number(storeCfg.codConfirmationThreshold ?? 2500),
          serviceable: addressEstimate?.serviceable !== false,
          codAvailableByZone: addressEstimate?.codAvailable ?? true,
          blockedCodPincodes: Array.isArray(storeCfg.blockedCodPincodes)
            ? (storeCfg.blockedCodPincodes as string[])
            : ['999001', '799001'],
          failedCodCountForPhone: failedCodHistory.length,
        });
        if (!codCheck.eligible) {
          res.status(400).json({ error: codCheck.reason || 'COD is unavailable for this order.' });
          return;
        }

        const codFee = Number(storeCfg.codFee ?? 40);
        const now = new Date();

        const updatedOrder = await db.transaction(async (tx) => {
          const [lockedOrd] = await tx
            .select()
            .from(orders)
            .where(eq(orders.id, ord.id))
            .for('update');
          if (!lockedOrd || lockedOrd.paymentStatus === 'paid' || lockedOrd.paymentMethod === 'cod') {
            return null;
          }
          const newTotal =
            lockedOrd.subtotal - lockedOrd.discountAmount + lockedOrd.shippingFee + codFee;

          const activeRes = await tx
            .select()
            .from(inventoryReservations)
            .where(
              and(
                eq(inventoryReservations.orderId, lockedOrd.id),
                eq(inventoryReservations.status, 'active')
              )
            );
          if (activeRes.length > 0) {
            await tx
              .update(inventoryReservations)
              .set({ status: 'committed', updatedAt: now })
              .where(
                and(
                  eq(inventoryReservations.orderId, lockedOrd.id),
                  eq(inventoryReservations.status, 'active')
                )
              );
          } else {
            const items = await tx
              .select()
              .from(orderItems)
              .where(eq(orderItems.orderId, lockedOrd.id));
            for (const item of items) {
              await reserveVariantStockAtomic(tx, {
                orderId: lockedOrd.id,
                variantId: item.variantId,
                productName: item.productName,
                variantLabel: item.variantLabel,
                quantity: item.quantity,
                status: 'committed',
                expiresAt: now,
              });
            }
          }

          const invoiceNumber =
            lockedOrd.invoiceNumber || (await allocateNextInvoiceNumber(tx, now));
          const [nextOrd] = await tx
            .update(orders)
            .set({
              paymentMethod: 'cod',
              paymentStatus: 'cod_pending',
              orderStatus: 'placed',
              codFee,
              totalAmount: newTotal,
              invoiceNumber,
              invoiceGeneratedAt: now,
              timeline: [
                ...(lockedOrd.timeline || []),
                {
                  status: 'placed',
                  title: 'Switched to Cash on Delivery',
                  description: `Order confirmed via COD (₹${newTotal} payable on delivery). Invoice ${invoiceNumber} issued.`,
                  timestamp: now.toISOString(),
                },
              ],
              updatedAt: now,
            })
            .where(eq(orders.id, lockedOrd.id))
            .returning();

          await tx
            .update(payments)
            .set({
              provider: 'cod',
              method: 'cod',
              amountPaise: newTotal * 100,
              status: 'cod_pending',
              updatedAt: now,
            })
            .where(eq(payments.orderId, lockedOrd.id));

          await tx.insert(orderStatusHistory).values({
            orderId: lockedOrd.id,
            fromStatus: lockedOrd.orderStatus,
            toStatus: 'placed',
            fromPaymentStatus: lockedOrd.paymentStatus,
            toPaymentStatus: 'cod_pending',
            actorType: 'customer',
            actorLabel: lockedOrd.customerName,
            note: `Switched unpaid order to COD (+₹${codFee} COD fee).`,
          });

          const cartCond = lockedOrd.userId
            ? eq(carts.userId, lockedOrd.userId)
            : getGuestCartToken(req)
            ? eq(carts.guestToken, getGuestCartToken(req)!)
            : null;
          if (cartCond) {
            const [c] = await tx.select().from(carts).where(cartCond);
            if (c) {
              await tx.delete(cartItems).where(eq(cartItems.cartId, c.id));
            }
          }

          return nextOrd;
        });

        if (!updatedOrder) {
          res.status(400).json({ error: 'Order cannot be switched to COD.' });
          return;
        }

        await dispatchOrderConfirmedAlerts(updatedOrder, getGuestTokenFromReq(req) ?? undefined);
        res.json({ order: sanitizeOrderForCustomer(updatedOrder) });
      } catch (error) {
        if (error instanceof InsufficientStockError) {
          res.status(409).json({ error: error.message });
          return;
        }
        console.error('POST /api/orders/:orderNumber/switch-to-cod failed:', error);
        res.status(500).json({ error: 'Unable to switch order to COD.' });
      }
    }
  );

  // ---------- Pending Order Reconciliation Endpoint (Cron / Admin) ----------
  router.post('/orders/reconcile', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const env = getServerEnv();
      const cronHeader = String(req.headers['x-reconcile-secret'] || '');
      const hasAdminPermission = can(req.authUser, PERMISSIONS.ORDERS_UPDATE);
      const hasSecret = Boolean(
        env.RECONCILE_CRON_SECRET &&
          cronHeader.length === env.RECONCILE_CRON_SECRET.length &&
          crypto.timingSafeEqual(Buffer.from(cronHeader), Buffer.from(env.RECONCILE_CRON_SECRET))
      );
      if (!hasAdminPermission && !hasSecret) {
        res.status(401).json({ error: 'Unauthorized reconciliation request.' });
        return;
      }
      const cutoffMinutes = Math.max(1, Number(req.body?.cutoffMinutes ?? 20));
      const summary = await reconcileStalePendingOrders(cutoffMinutes);
      res.json(summary);
    } catch (error) {
      console.error('POST /api/orders/reconcile failed:', error);
      res.status(500).json({ error: 'Reconciliation job failed.' });
    }
  });

  // ---------- Authorized Order Summary & Success/Failure Lookup ----------
  router.get('/orders/:orderNumber/summary', optionalAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      const orderNumber = String(req.params.orderNumber || '').toUpperCase();
      if (!orderNumber || orderNumber === 'TRACK') {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const [ord] = await db
        .select()
        .from(orders)
        .where(eq(orders.orderNumber, orderNumber));
      if (!ord || !isOrderAuthorized(req, ord)) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const [items, payRows, shipRows, historyRows, returnRows] = await Promise.all([
        db.select().from(orderItems).where(eq(orderItems.orderId, ord.id)),
        db.select().from(payments).where(eq(payments.orderId, ord.id)).orderBy(desc(payments.createdAt)),
        db.select().from(shipments).where(eq(shipments.orderId, ord.id)),
        db
          .select()
          .from(orderStatusHistory)
          .where(eq(orderStatusHistory.orderId, ord.id))
          .orderBy(orderStatusHistory.createdAt),
        db
          .select()
          .from(returnRequests)
          .where(eq(returnRequests.orderId, ord.id))
          .orderBy(desc(returnRequests.createdAt)),
      ]);

      const prodIds = Array.from(new Set(items.map((i) => i.productId)));
      const slugMap: Record<number, { slug: string; image: string }> = {};
      if (prodIds.length > 0) {
        const prodRows = await db
          .select({ id: products.id, slug: products.slug, images: products.images })
          .from(products)
          .where(inArray(products.id, prodIds));
        for (const p of prodRows) {
          slugMap[p.id] = { slug: p.slug, image: p.images[0] || '' };
        }
      }

      res.json({
        order: {
          ...sanitizeOrderForCustomer(ord),
          items: items.map((it) => ({
            ...it,
            productSlug: slugMap[it.productId]?.slug ?? '',
            image: slugMap[it.productId]?.image ?? '',
          })),
        },
        items: items.map((it) => ({
          ...it,
          productSlug: slugMap[it.productId]?.slug ?? '',
          image: slugMap[it.productId]?.image ?? '',
        })),
        payments: payRows.map(sanitizePaymentForCustomer),
        shipments: shipRows,
        history: historyRows,
        returnRequests: returnRows,
        canGuestCreateAccount: !ord.userId,
      });
    } catch (error) {
      console.error('GET /api/orders/:orderNumber/summary failed:', error);
      res.status(500).json({ error: 'Failed to load order summary.' });
    }
  });

  // ---------- Server GST Tax Invoice & Packing Slip PDF Download ----------
  router.get('/invoices/:orderNumber', optionalAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      const orderNumber = String(req.params.orderNumber || '').toUpperCase();
      const [ord] = await db
        .select()
        .from(orders)
        .where(eq(orders.orderNumber, orderNumber));
      if (!ord || !isOrderAuthorized(req, ord)) {
        res.status(404).json({ error: 'Invoice not found.' });
        return;
      }

      const items = await db.select().from(orderItems).where(eq(orderItems.orderId, ord.id));
      const variantType =
        String(req.query.type || 'invoice').toLowerCase() === 'packing-slip'
          ? 'packing_slip'
          : 'invoice';

      const env = getServerEnv();
      const pdfBuffer = generateOrderPdfBuffer(
        { ...ord, items },
        {
          variant: variantType,
          seller: {
            legalName: env.BUSINESS_LEGAL_NAME,
            gstin: env.BUSINESS_GSTIN,
            fssai: env.BUSINESS_FSSAI,
            address: env.BUSINESS_ADDRESS,
            state: env.BUSINESS_STATE,
            stateCode: env.BUSINESS_STATE_CODE,
            supportEmail: env.REPLY_TO_EMAIL,
          },
        }
      );

      const filePrefix =
        variantType === 'packing_slip' ? 'Rana-Aachar-Packing-Slip' : 'Rana-Aachar-Invoice';
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${filePrefix}-${ord.orderNumber}.pdf"`
      );
      res.setHeader('Cache-Control', 'private, no-store');
      res.send(pdfBuffer);
    } catch (error) {
      console.error('GET /api/invoices/:orderNumber failed:', error);
      res.status(500).json({ error: 'Unable to generate invoice PDF.' });
    }
  });

  // ---------- Post-Order Guest -> Account Conversion ----------
  router.post(
    '/orders/:orderNumber/guest-register',
    rateLimit(5, 60_000),
    async (req, res) => {
      try {
        const orderNumber = String(req.params.orderNumber || '').toUpperCase();
        const parsed = guestRegisterAfterOrderSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: parsed.error.issues[0]?.message || 'Enter a strong password (8+ characters).',
          });
          return;
        }

        const [ord] = await db
          .select()
          .from(orders)
          .where(eq(orders.orderNumber, orderNumber));
        if (!ord) {
          res.status(404).json({ error: 'Order not found.' });
          return;
        }

        const tokenCheck = verifyGuestOrderToken(
          parsed.data.guestToken,
          ord.orderNumber,
          getAuthSecret()
        );
        if (!tokenCheck.valid) {
          res.status(403).json({ error: 'Order session link expired or invalid.' });
          return;
        }

        const email = ord.customerEmail.toLowerCase().trim();
        const [existingUser] = await db
          .select()
          .from(users)
          .where(eq(users.email, email));
        if (existingUser) {
          res.status(409).json({
            error: 'An account already exists with this email. Please sign in to link this order.',
          });
          return;
        }

        const user = await db.transaction(async (tx) => {
          const [created] = await tx
            .insert(users)
            .values({
              uid: `usr_${crypto.randomUUID()}`,
              email,
              name: ord.customerName,
              phone: ord.customerPhone,
              passwordHash: hashPassword(parsed.data.password),
              role: 'customer',
              emailVerified: false,
              authProviders: ['password'],
              notificationPrefs: {
                orderUpdates: true,
                offers: true,
                whatsappOptIn: ord.whatsappOptIn,
              },
            })
            .returning();

          await tx
            .update(orders)
            .set({ userId: created.id, updatedAt: new Date() })
            .where(eq(orders.id, ord.id));

          await tx.insert(addresses).values({
            userId: created.id,
            label: 'Home',
            addressType: 'home',
            fullName: ord.shippingAddress.fullName || ord.customerName,
            phone: ord.shippingAddress.phone || ord.customerPhone,
            line1: ord.shippingAddress.line1,
            line2: ord.shippingAddress.line2 || '',
            city: ord.shippingAddress.city,
            state: ord.shippingAddress.state,
            pincode: ord.shippingAddress.pincode,
            country: ord.shippingAddress.country || 'India',
            isDefault: true,
          });

          return created;
        });

        const session = await createDbSession({
          userId: user.id,
          req,
          rememberMe: true,
        });
        setSessionCookie(res, req, session.rawToken, true);

        res.status(201).json({
          token: session.rawToken,
          user: {
            id: user.id,
            uid: user.uid,
            email: user.email,
            name: user.name,
            phone: user.phone,
            role: user.role,
            emailVerified: user.emailVerified,
          },
        });
      } catch (error) {
        console.error('POST /api/orders/:orderNumber/guest-register failed:', error);
        res.status(500).json({ error: 'Unable to create account from order.' });
      }
    }
  );

  // ---------- Customer Order Cancellation (only before PACKED) ----------
  router.post(
    '/orders/:orderNumber/cancel',
    optionalAuth,
    async (req: AuthRequest, res) => {
      try {
        const orderNumber = String(req.params.orderNumber || '').toUpperCase();
        const parsed = cancelOrderSchema.safeParse(req.body || {});
        const reason = parsed.success
          ? sanitizeText(parsed.data.reason)
          : 'Customer requested cancellation';

        const [ord] = await db
          .select()
          .from(orders)
          .where(eq(orders.orderNumber, orderNumber));
        if (!ord || !isOrderAuthorized(req, ord, PERMISSIONS.ORDERS_UPDATE)) {
          res.status(404).json({ error: 'Order not found.' });
          return;
        }
        if (ord.orderStatus === 'cancelled' || ord.orderStatus === 'refunded') {
          res.json({ order: sanitizeOrderForCustomer(ord) });
          return;
        }
        if (!canCustomerCancelOrder(ord.orderStatus)) {
          res.status(400).json({
            error:
              'This order is already packed or dispatched and can no longer be cancelled online. Please contact Jaipur support.',
          });
          return;
        }

        const updated = await db.transaction(async (tx) => {
          const [lockedOrd] = await tx
            .select()
            .from(orders)
            .where(eq(orders.id, ord.id))
            .for('update');
          if (!lockedOrd) throw new RefundError(404, 'Order not found.');
          if (lockedOrd.orderStatus === 'cancelled' || lockedOrd.orderStatus === 'refunded') {
            return lockedOrd;
          }
          if (!canCustomerCancelOrder(lockedOrd.orderStatus)) {
            throw new RefundError(
              400,
              'This order is already packed or dispatched and can no longer be cancelled online. Please contact Jaipur support.'
            );
          }

          const nextOrd = await transitionOrderState(tx, {
            orderId: lockedOrd.id,
            toStatus: 'cancelled',
            actorType: can(req.authUser, PERMISSIONS.ORDERS_UPDATE) ? 'admin' : 'customer',
            actorId: req.authUser?.id ?? null,
            actorLabel: req.authUser?.name || lockedOrd.customerName,
            note: reason,
          });

          if (lockedOrd.paymentStatus === 'paid' || lockedOrd.paymentStatus === 'authorized') {
            const existingRefs = await tx
              .select({ amountPaise: refunds.amountPaise, status: refunds.status })
              .from(refunds)
              .where(eq(refunds.orderId, lockedOrd.id));
            const refundedSoFar = existingRefs
              .filter((r) => r.status === 'processed' || r.status === 'pending')
              .reduce((acc, r) => acc + r.amountPaise, 0);
            const remaining = Math.max(0, lockedOrd.totalAmount * 100 - refundedSoFar);
            if (remaining > 0) {
              await processRazorpayRefund(tx, {
                order: nextOrd,
                amountPaise: remaining,
                reason,
                initiatedBy: 'customer-cancel',
              });
            }
          }

          const [refreshed] = await tx.select().from(orders).where(eq(orders.id, lockedOrd.id));
          return refreshed;
        });

        await dispatchOrderStatusAlert(updated, 'cancelled', {
          cancelReason: reason,
          refundAmount: ord.paymentStatus === 'paid' ? ord.totalAmount : 0,
        });

        res.json({ order: sanitizeOrderForCustomer(updated) });
      } catch (error) {
        if (error instanceof RefundError) {
          res.status(error.statusCode).json({ error: error.message });
          return;
        }
        console.error('POST /api/orders/:orderNumber/cancel failed:', error);
        res.status(500).json({ error: 'Unable to cancel order.' });
      }
    }
  );

  // ---------- Admin Full or Partial Refund (RBAC + Re-auth + Cumulative Cap + AuditLog) ----------
  router.post(
    '/admin/orders/:id/refund',
    requirePermission(PERMISSIONS.ORDERS_REFUND),
    async (req: AuthRequest, res) => {
      try {
        const reauth = await verifyActorReauthPassword(req);
        if (!reauth.ok) {
          res.status(403).json({ error: reauth.error, reauthRequired: true });
          return;
        }

        const orderId = parsePositiveIntId(req.params.id);
        if (!orderId) {
          res.status(400).json({ error: 'Invalid order ID.' });
          return;
        }
        const parsed = adminRefundSchema.safeParse(req.body || {});
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid refund request.' });
          return;
        }

        const cleanReason = sanitizeText(parsed.data.reason);

        const result = await db.transaction(async (tx) => {
          const [ord] = await tx
            .select()
            .from(orders)
            .where(eq(orders.id, orderId))
            .for('update');
          if (!ord) {
            throw new RefundError(404, 'Order not found.');
          }
          if (ord.paymentStatus !== 'paid' && ord.paymentStatus !== 'partially_refunded') {
            throw new RefundError(400, 'Only paid online orders can be refunded via Razorpay.');
          }

          const existingRefunds = await tx
            .select()
            .from(refunds)
            .where(eq(refunds.orderId, ord.id));
          const alreadyRefundedPaise = existingRefunds
            .filter((r) => r.status === 'processed' || r.status === 'pending')
            .reduce((acc, r) => acc + r.amountPaise, 0);
          const remainingPaise = Math.max(0, ord.totalAmount * 100 - alreadyRefundedPaise);
          if (remainingPaise <= 0) {
            throw new RefundError(400, 'This order has already been fully refunded.');
          }

          const requestedPaise = parsed.data.amountRupees
            ? Math.round(parsed.data.amountRupees * 100)
            : remainingPaise;
          if (requestedPaise > remainingPaise) {
            throw new RefundError(
              400,
              `Refund exceeds remaining refundable balance of ₹${Math.round(remainingPaise / 100)}.`
            );
          }
          const amountPaise = Math.min(remainingPaise, requestedPaise);

          const ref = await processRazorpayRefund(tx, {
            order: ord,
            amountPaise,
            reason: cleanReason,
            initiatedBy: req.authUser?.email || 'admin',
          });
          const [refreshed] = await tx.select().from(orders).where(eq(orders.id, ord.id));
          return {
            ...ref,
            order: refreshed,
            beforeOrd: ord,
            amountPaise,
            alreadyRefundedPaise,
          };
        });

        await dispatchOrderStatusAlert(result.order, 'refunded', {
          refundAmount: Math.round(result.amountPaise / 100),
        });

        invalidateAdminAnalyticsCache();
        await writeAuditLog({
          req,
          action: 'refund',
          entityType: 'order',
          entityId: result.beforeOrd.id,
          summary: `Issued ₹${Math.round(result.amountPaise / 100)} refund for ${result.beforeOrd.orderNumber}: ${cleanReason}`,
          beforeValues: {
            paymentStatus: result.beforeOrd.paymentStatus,
            refundedPaise: result.alreadyRefundedPaise,
          },
          afterValues: {
            paymentStatus: result.order.paymentStatus,
            refundedPaise: result.alreadyRefundedPaise + result.amountPaise,
          },
        });

        res.json({ refund: result.refund, order: result.order });
      } catch (error) {
        if (error instanceof RefundError) {
          res.status(error.statusCode).json({ error: error.message });
          return;
        }
        console.error('POST /api/admin/orders/:id/refund failed:', error);
        res.status(500).json({ error: 'Unable to issue refund.' });
      }
    }
  );

  // ---------- Guest Order Lookup (/track-order) ----------
  router.get('/orders/track', rateLimit(15, 60_000), async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      const orderNumber = String(req.query.orderNumber || '').trim().toUpperCase();
      const contact = String(req.query.contact || '').trim().toLowerCase();
      const tokenParam = getGuestTokenFromReq(req);

      if (!orderNumber) {
        res.status(400).json({ error: 'Order number is required.' });
        return;
      }

      if (!tokenParam && !contact) {
        res.status(403).json({
          error: 'Enter the email address or 10-digit phone number used at checkout to verify this order.',
        });
        return;
      }

      const [ord] = await db
        .select()
        .from(orders)
        .where(eq(orders.orderNumber, orderNumber));
      if (!ord) {
        res.status(404).json({ error: 'No matching order found for those details.' });
        return;
      }

      const tokenValid = tokenParam
        ? verifyGuestOrderToken(tokenParam, ord.orderNumber, getAuthSecret()).valid
        : false;

      if (!tokenValid) {
        const digits = contact.replace(/\D/g, '').slice(-10);
        const ordPhoneDigits = ord.customerPhone.replace(/\D/g, '').slice(-10);
        const matchesEmail = ord.customerEmail.toLowerCase() === contact;
        const matchesPhone = Boolean(digits.length === 10 && ordPhoneDigits === digits);
        if (!matchesEmail && !matchesPhone) {
          res.status(404).json({ error: 'No matching order found for those details.' });
          return;
        }
      }

      const [items, history] = await Promise.all([
        db.select().from(orderItems).where(eq(orderItems.orderId, ord.id)),
        db
          .select()
          .from(orderStatusHistory)
          .where(eq(orderStatusHistory.orderId, ord.id))
          .orderBy(orderStatusHistory.createdAt),
      ]);

      const guestToken = signGuestOrderToken({
        orderNumber: ord.orderNumber,
        email: ord.customerEmail,
        secret: getAuthSecret(),
      });

      res.json({ order: sanitizeOrderForCustomer(ord), items, history, guestToken });
    } catch (error) {
      console.error('GET /api/orders/track failed:', error);
      res.status(500).json({ error: 'Order lookup failed.' });
    }
  });

  return router;
}
