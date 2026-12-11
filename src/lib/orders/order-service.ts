import crypto from 'node:crypto';
import { and, desc, eq, inArray, lt, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  cartItems,
  carts,
  coupons,
  couponUsages,
  inventoryReservations,
  invoiceSequences,
  orderItems,
  orderStatusHistory,
  orders,
  payments,
  productVariants,
  refunds,
  shipments,
} from '../../db/schema.ts';
import { getServerEnv } from '../env.ts';
import {
  buildAdminNewOrderEmail,
  buildOrderConfirmedEmail,
  buildOrderStatusEmail,
  queueOrderEmailAsync,
  type OrderEmailPayload,
} from '../email/order-emails.ts';
import { whatsappNotifier } from '../notifications/whatsapp.ts';
import { formatInvoiceNumber, getIndianFinancialYear } from './gst-invoice.ts';
import { validateRazorpayAmountCurrency } from './razorpay-crypto.ts';
import {
  assertValidOrderTransition,
  normalizeOrderStatus,
  type OrderStatus,
} from './state-machine.ts';

export class InsufficientStockError extends Error {
  readonly statusCode = 409;
  constructor(message: string) {
    super(message);
    this.name = 'InsufficientStockError';
  }
}

export class CouponLimitError extends Error {
  readonly statusCode = 409;
  constructor(message: string) {
    super(message);
    this.name = 'CouponLimitError';
  }
}

export function sanitizeOrderForCustomer<
  T extends {
    guestAccessTokenHash?: unknown;
    internalNotes?: unknown;
    idempotencyKey?: unknown;
  },
>(ord: T): Omit<T, 'guestAccessTokenHash' | 'internalNotes' | 'idempotencyKey'> {
  const {
    guestAccessTokenHash: _g,
    internalNotes: _n,
    idempotencyKey: _k,
    ...safe
  } = ord;
  return safe;
}

export function sanitizePaymentForCustomer<
  T extends {
    rawPayload?: unknown;
    razorpaySignature?: unknown;
  },
>(payment: T): Omit<T, 'rawPayload' | 'razorpaySignature'> {
  const { rawPayload: _r, razorpaySignature: _s, ...safe } = payment;
  return safe;
}

export type DbTx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export async function generateUniqueOrderNumber(tx: DbTx): Promise<string> {
  const year = new Date().getFullYear();
  for (let i = 0; i < 8; i++) {
    const suffix = String(Math.floor(100000 + Math.random() * 900000));
    const candidate = `RA-${year}-${suffix}`;
    const existing = await tx
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.orderNumber, candidate));
    if (existing.length === 0) return candidate;
  }
  return `RA-${year}-${Date.now().toString().slice(-6)}`;
}

/**
 * Concurrency-safe sequential FY invoice generator using Postgres INSERT ... ON CONFLICT DO UPDATE.
 */
export async function allocateNextInvoiceNumber(
  tx: DbTx,
  date = new Date()
): Promise<string> {
  const fy = getIndianFinancialYear(date);
  const rows = await tx
    .insert(invoiceSequences)
    .values({ financialYear: fy, lastSequence: 1, updatedAt: date })
    .onConflictDoUpdate({
      target: invoiceSequences.financialYear,
      set: {
        lastSequence: sql`${invoiceSequences.lastSequence} + 1`,
        updatedAt: date,
      },
    })
    .returning({ lastSequence: invoiceSequences.lastSequence });

  const seq = rows[0]?.lastSequence ?? 1;
  return formatInvoiceNumber(fy, seq);
}

/**
 * Releases expired active inventory reservations on specific variant IDs before attempting a new checkout hold,
 * so stale abandoned checkouts never permanently lock available stock.
 */
export async function expireStaleReservationsForVariants(
  tx: DbTx,
  variantIds: number[],
  now = new Date()
): Promise<void> {
  if (variantIds.length === 0) return;
  const expiredRows = await tx
    .select()
    .from(inventoryReservations)
    .where(
      and(
        inArray(inventoryReservations.variantId, variantIds),
        eq(inventoryReservations.status, 'active'),
        lt(inventoryReservations.expiresAt, now)
      )
    );

  if (expiredRows.length === 0) return;

  const affectedOrderIds = Array.from(new Set(expiredRows.map((r) => r.orderId)));
  for (const ordId of affectedOrderIds) {
    await releaseOrderInventory(tx, ordId, 'expired');
    const [ord] = await tx.select().from(orders).where(eq(orders.id, ordId));
    if (ord && ord.orderStatus === 'pending_payment') {
      await tx
        .update(orders)
        .set({
          orderStatus: 'cancelled',
          paymentStatus: ord.paymentStatus === 'paid' ? 'paid' : 'failed',
          timeline: [
            ...(ord.timeline || []),
            {
              status: 'cancelled',
              title: 'Payment Reservation Expired',
              description: 'Payment window elapsed; reserved jars returned to stock.',
              timestamp: now.toISOString(),
            },
          ],
          updatedAt: now,
        })
        .where(eq(orders.id, ord.id));

      await tx.insert(orderStatusHistory).values({
        orderId: ord.id,
        fromStatus: 'pending_payment',
        toStatus: 'cancelled',
        fromPaymentStatus: ord.paymentStatus,
        toPaymentStatus: 'failed',
        actorType: 'system',
        actorLabel: 'Reservation Sweeper',
        note: '15-minute Razorpay payment hold expired.',
      });
    }
  }
}

/**
 * Atomic conditional stock decrement (`WHERE id = $1 AND stock >= $2`) preventing overselling under concurrency.
 */
export async function reserveVariantStockAtomic(
  tx: DbTx,
  params: {
    orderId: number;
    variantId: number;
    productName: string;
    variantLabel: string;
    quantity: number;
    status: 'active' | 'committed';
    expiresAt: Date;
  }
): Promise<number> {
  const updatedRows = await tx
    .update(productVariants)
    .set({ stock: sql`${productVariants.stock} - ${params.quantity}` })
    .where(
      and(
        eq(productVariants.id, params.variantId),
        sql`${productVariants.stock} >= ${params.quantity}`
      )
    )
    .returning({ id: productVariants.id, stock: productVariants.stock });

  if (updatedRows.length === 0) {
    const [current] = await tx
      .select({ stock: productVariants.stock })
      .from(productVariants)
      .where(eq(productVariants.id, params.variantId));
    const available = current?.stock ?? 0;
    throw new InsufficientStockError(
      available <= 0
        ? `${params.productName} (${params.variantLabel}) just went out of stock.`
        : `Only ${available} jar(s) of ${params.productName} (${params.variantLabel}) remaining.`
    );
  }

  await tx.insert(inventoryReservations).values({
    orderId: params.orderId,
    variantId: params.variantId,
    quantity: params.quantity,
    status: params.status,
    expiresAt: params.expiresAt,
  });

  return updatedRows[0].stock;
}

/**
 * Idempotently restores reserved/committed inventory once when an order cancels or expires.
 */
export async function releaseOrderInventory(
  tx: DbTx,
  orderId: number,
  nextReservationStatus: 'released' | 'expired' = 'released'
): Promise<number> {
  const reservations = await tx
    .select()
    .from(inventoryReservations)
    .where(
      and(
        eq(inventoryReservations.orderId, orderId),
        inArray(inventoryReservations.status, ['active', 'committed'])
      )
    );

  let restoredUnits = 0;
  for (const resRow of reservations) {
    await tx
      .update(productVariants)
      .set({ stock: sql`${productVariants.stock} + ${resRow.quantity}` })
      .where(eq(productVariants.id, resRow.variantId));
    await tx
      .update(inventoryReservations)
      .set({ status: nextReservationStatus, updatedAt: new Date() })
      .where(eq(inventoryReservations.id, resRow.id));
    restoredUnits += resRow.quantity;
  }

  // Fallback for legacy Phase 1-6 orders that had no inventory_reservations rows
  if (reservations.length === 0) {
    const existingRes = await tx
      .select({ id: inventoryReservations.id })
      .from(inventoryReservations)
      .where(eq(inventoryReservations.orderId, orderId));
    if (existingRes.length === 0) {
      const items = await tx.select().from(orderItems).where(eq(orderItems.orderId, orderId));
      for (const item of items) {
        await tx
          .update(productVariants)
          .set({ stock: sql`${productVariants.stock} + ${item.quantity}` })
          .where(eq(productVariants.id, item.variantId));
        restoredUnits += item.quantity;
      }
    }
  }

  return restoredUnits;
}

export async function commitOrderPaid(
  tx: DbTx,
  params: {
    orderId: number;
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature?: string | null;
    paymentMethodLabel?: string;
    paidAmountPaise?: number;
    paidCurrency?: string;
    rawPayload?: Record<string, unknown>;
    actorType: 'customer' | 'webhook' | 'system';
    actorLabel: string;
    guestCartToken?: string | null;
  }
): Promise<{ order: typeof orders.$inferSelect; justPaid: boolean }> {
  const [ord] = await tx
    .select()
    .from(orders)
    .where(eq(orders.id, params.orderId))
    .for('update');
  if (!ord) {
    throw new Error('Order not found for payment confirmation.');
  }

  if (ord.paymentStatus === 'paid' && ord.orderStatus !== 'pending_payment') {
    return { order: ord, justPaid: false };
  }

  const expectedPaise = ord.totalAmount * 100;
  if (typeof params.paidAmountPaise === 'number') {
    const check = validateRazorpayAmountCurrency({
      expectedPaise,
      paidPaise: params.paidAmountPaise,
      currency: params.paidCurrency || 'INR',
    });
    if (!check.valid) {
      throw new Error(check.reason || 'Paid amount mismatch.');
    }
  }

  const now = new Date();
  // Ensure stock reservation exists or commit active reservations
  const existingRes = await tx
    .select()
    .from(inventoryReservations)
    .where(eq(inventoryReservations.orderId, ord.id));

  const hasActiveOrCommitted = existingRes.some(
    (r) => r.status === 'active' || r.status === 'committed'
  );

  if (hasActiveOrCommitted) {
    await tx
      .update(inventoryReservations)
      .set({ status: 'committed', updatedAt: now })
      .where(
        and(
          eq(inventoryReservations.orderId, ord.id),
          eq(inventoryReservations.status, 'active')
        )
      );
  } else {
    // Re-reserve stock if a webhook arrived slightly after a 15-min window
    const ordItems = await tx.select().from(orderItems).where(eq(orderItems.orderId, ord.id));
    for (const item of ordItems) {
      await reserveVariantStockAtomic(tx, {
        orderId: ord.id,
        variantId: item.variantId,
        productName: item.productName,
        variantLabel: item.variantLabel,
        quantity: item.quantity,
        status: 'committed',
        expiresAt: now,
      });
    }
  }

  const invoiceNumber = ord.invoiceNumber || (await allocateNextInvoiceNumber(tx, now));
  const nextOrderStatus: OrderStatus =
    ord.orderStatus === 'pending_payment' || ord.orderStatus === 'cancelled'
      ? 'placed'
      : normalizeOrderStatus(ord.orderStatus);

  const nextTimeline = [
    ...(ord.timeline || []),
    {
      status: 'confirmed',
      title: 'Payment Verified & Order Confirmed',
      description: `Razorpay payment ${params.razorpayPaymentId} verified. Invoice ${invoiceNumber} issued.`,
      timestamp: now.toISOString(),
    },
  ];

  const [updated] = await tx
    .update(orders)
    .set({
      orderStatus: nextOrderStatus,
      paymentStatus: 'paid',
      razorpayOrderId: params.razorpayOrderId || ord.razorpayOrderId,
      razorpayPaymentId: params.razorpayPaymentId,
      invoiceNumber,
      invoiceGeneratedAt: ord.invoiceGeneratedAt ?? now,
      timeline: nextTimeline,
      updatedAt: now,
    })
    .where(eq(orders.id, ord.id))
    .returning();

  // Upsert payment row idempotently
  const [existingPayment] = await tx
    .select()
    .from(payments)
    .where(eq(payments.razorpayPaymentId, params.razorpayPaymentId));

  if (existingPayment) {
    await tx
      .update(payments)
      .set({
        status: 'paid',
        razorpaySignature: params.razorpaySignature ?? existingPayment.razorpaySignature,
        method: params.paymentMethodLabel || existingPayment.method,
        verifiedAt: now,
        rawPayload: params.rawPayload ?? existingPayment.rawPayload,
        updatedAt: now,
      })
      .where(eq(payments.id, existingPayment.id));
  } else {
    // Update pending payment row for this order if one exists, else insert
    const [pendingRow] = await tx
      .select()
      .from(payments)
      .where(and(eq(payments.orderId, ord.id), eq(payments.provider, 'razorpay')))
      .orderBy(desc(payments.id));

    if (pendingRow && !pendingRow.razorpayPaymentId) {
      await tx
        .update(payments)
        .set({
          razorpayOrderId: params.razorpayOrderId,
          razorpayPaymentId: params.razorpayPaymentId,
          razorpaySignature: params.razorpaySignature ?? null,
          method: params.paymentMethodLabel || 'upi',
          status: 'paid',
          verifiedAt: now,
          rawPayload: params.rawPayload ?? {},
          updatedAt: now,
        })
        .where(eq(payments.id, pendingRow.id));
    } else {
      await tx.insert(payments).values({
        orderId: ord.id,
        provider: 'razorpay',
        razorpayOrderId: params.razorpayOrderId,
        razorpayPaymentId: params.razorpayPaymentId,
        razorpaySignature: params.razorpaySignature ?? null,
        method: params.paymentMethodLabel || 'upi',
        amountPaise: expectedPaise,
        currency: 'INR',
        status: 'paid',
        rawPayload: params.rawPayload ?? {},
        verifiedAt: now,
      });
    }
  }

  await tx.insert(orderStatusHistory).values({
    orderId: ord.id,
    fromStatus: ord.orderStatus,
    toStatus: nextOrderStatus,
    fromPaymentStatus: ord.paymentStatus,
    toPaymentStatus: 'paid',
    actorType: params.actorType,
    actorId: ord.userId ?? null,
    actorLabel: params.actorLabel,
    note: `Payment ${params.razorpayPaymentId} captured & stock committed.`,
  });

  // Idempotent coupon redemption tracking with row lock & limit guard
  if (ord.couponCode) {
    const existingUsage = await tx
      .select({ id: couponUsages.id })
      .from(couponUsages)
      .where(eq(couponUsages.orderId, ord.id));
    if (existingUsage.length === 0) {
      const [couponRow] = await tx
        .select()
        .from(coupons)
        .where(eq(coupons.code, ord.couponCode))
        .for('update');
      if (couponRow) {
        await tx
          .update(coupons)
          .set({ usedCount: sql`${coupons.usedCount} + 1` })
          .where(
            and(
              eq(coupons.id, couponRow.id),
              sql`(${coupons.usageLimit} <= 0 OR ${coupons.usedCount} < ${coupons.usageLimit})`
            )
          );
        await tx.insert(couponUsages).values({
          couponId: couponRow.id,
          userId: ord.userId ?? null,
          customerEmail: ord.customerEmail.toLowerCase(),
          orderId: ord.id,
          discountAmount: ord.discountAmount,
        });
      }
    }
  }

  // Clear owner DB cart cleanly
  const cartOwnerCond = ord.userId
    ? eq(carts.userId, ord.userId)
    : params.guestCartToken
    ? eq(carts.guestToken, params.guestCartToken)
    : null;
  if (cartOwnerCond) {
    const [activeCart] = await tx.select().from(carts).where(cartOwnerCond);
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

  return { order: updated, justPaid: true };
}

export async function transitionOrderState(
  tx: DbTx,
  params: {
    orderId: number;
    toStatus: string;
    toPaymentStatus?: string;
    actorType: 'customer' | 'admin' | 'system' | 'webhook';
    actorId?: number | null;
    actorLabel: string;
    note?: string;
    trackingNumber?: string | null;
    courierName?: string | null;
    force?: boolean;
  }
): Promise<typeof orders.$inferSelect> {
  const [existing] = await tx
    .select()
    .from(orders)
    .where(eq(orders.id, params.orderId))
    .for('update');
  if (!existing) {
    throw new Error('Order not found.');
  }

  const nextStatus = params.force
    ? normalizeOrderStatus(params.toStatus)
    : assertValidOrderTransition(existing.orderStatus, params.toStatus);
  const now = new Date();

  if (
    (nextStatus === 'cancelled' || nextStatus === 'returned') &&
    existing.orderStatus !== 'cancelled' &&
    existing.orderStatus !== 'returned'
  ) {
    await releaseOrderInventory(tx, existing.id, 'released');
  }

  const nextPaymentStatus =
    params.toPaymentStatus ??
    (nextStatus === 'delivered' && existing.paymentMethod === 'cod'
      ? 'cod_collected'
      : existing.paymentStatus);

  const timeline = [...(existing.timeline || [])];
  if (nextStatus !== existing.orderStatus || params.trackingNumber) {
    timeline.push({
      status: nextStatus,
      title: `Order ${nextStatus.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}`,
      description:
        params.note ||
        (params.trackingNumber
          ? `Tracking ID: ${params.trackingNumber} (${
              params.courierName || existing.courierName || 'Shiprocket'
            })`
          : `Status updated to ${nextStatus.replace(/_/g, ' ')}.`),
      timestamp: now.toISOString(),
    });
  }

  const [updated] = await tx
    .update(orders)
    .set({
      orderStatus: nextStatus,
      paymentStatus: nextPaymentStatus,
      trackingNumber: params.trackingNumber ?? existing.trackingNumber,
      courierName: params.courierName ?? existing.courierName,
      deliveredAt: nextStatus === 'delivered' ? existing.deliveredAt ?? now : existing.deliveredAt,
      timeline,
      updatedAt: now,
    })
    .where(eq(orders.id, existing.id))
    .returning();

  await tx.insert(orderStatusHistory).values({
    orderId: existing.id,
    fromStatus: existing.orderStatus,
    toStatus: nextStatus,
    fromPaymentStatus: existing.paymentStatus,
    toPaymentStatus: nextPaymentStatus,
    actorType: params.actorType,
    actorId: params.actorId ?? null,
    actorLabel: params.actorLabel,
    note: params.note || `Updated to ${nextStatus}`,
  });

  // Sync shipments row
  const [shipRow] = await tx.select().from(shipments).where(eq(shipments.orderId, existing.id));
  if (shipRow) {
    await tx
      .update(shipments)
      .set({
        courierName: params.courierName ?? shipRow.courierName,
        awbNumber: params.trackingNumber ?? shipRow.awbNumber,
        status: nextStatus,
        shippedAt:
          nextStatus === 'shipped' ? shipRow.shippedAt ?? now : shipRow.shippedAt,
        deliveredAt:
          nextStatus === 'delivered' ? shipRow.deliveredAt ?? now : shipRow.deliveredAt,
        updatedAt: now,
      })
      .where(eq(shipments.id, shipRow.id));
  }

  return updated;
}

export async function processRazorpayRefund(
  tx: DbTx,
  params: {
    order: typeof orders.$inferSelect;
    amountPaise: number;
    reason: string;
    initiatedBy: string;
  }
): Promise<{ refund: typeof refunds.$inferSelect; nextPaymentStatus: string }> {
  const env = getServerEnv();
  const [payRow] = await tx
    .select()
    .from(payments)
    .where(eq(payments.orderId, params.order.id))
    .orderBy(desc(payments.id));

  const targetPaymentId = params.order.razorpayPaymentId || payRow?.razorpayPaymentId;
  let razorpayRefundId = `rfnd_test_${crypto.randomBytes(6).toString('hex')}`;
  let refundStatus: 'pending' | 'processed' | 'failed' = 'processed';
  let rawPayload: Record<string, unknown> = {
    mode: 'test-stub',
    amount: params.amountPaise,
    reason: params.reason,
  };

  if (env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET && targetPaymentId && !targetPaymentId.startsWith('pay_test_')) {
    const authBasic = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
    const resp = await fetch(`https://api.razorpay.com/v1/payments/${encodeURIComponent(targetPaymentId)}/refund`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authBasic}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: params.amountPaise,
        speed: 'normal',
        notes: {
          orderNumber: params.order.orderNumber,
          reason: params.reason.slice(0, 120),
        },
      }),
    });
    const body = (await resp.json().catch(() => ({}))) as Record<string, unknown>;
    if (!resp.ok) {
      throw new Error(
        String((body.error as Record<string, unknown> | undefined)?.description || 'Razorpay refund gateway call failed.')
      );
    }
    razorpayRefundId = String(body.id || razorpayRefundId);
    refundStatus = String(body.status || 'processed') === 'processed' ? 'processed' : 'pending';
    rawPayload = body;
  }

  const [refundRow] = await tx
    .insert(refunds)
    .values({
      orderId: params.order.id,
      paymentId: payRow?.id ?? null,
      razorpayRefundId,
      amountPaise: params.amountPaise,
      reason: params.reason,
      status: refundStatus,
      initiatedBy: params.initiatedBy,
      rawPayload,
      processedAt: refundStatus === 'processed' ? new Date() : null,
    })
    .returning();

  const allRefunds = await tx.select().from(refunds).where(eq(refunds.orderId, params.order.id));
  const totalRefundedPaise = allRefunds.reduce((s, r) => s + r.amountPaise, 0);
  const fullOrderPaise = params.order.totalAmount * 100;
  const nextPaymentStatus = totalRefundedPaise >= fullOrderPaise ? 'refunded' : 'partially_refunded';

  await tx
    .update(orders)
    .set({
      paymentStatus: nextPaymentStatus,
      orderStatus:
        nextPaymentStatus === 'refunded' &&
        (params.order.orderStatus === 'cancelled' || params.order.orderStatus === 'returned')
          ? 'refunded'
          : params.order.orderStatus,
      updatedAt: new Date(),
    })
    .where(eq(orders.id, params.order.id));

  if (payRow) {
    await tx
      .update(payments)
      .set({ status: nextPaymentStatus, updatedAt: new Date() })
      .where(eq(payments.id, payRow.id));
  }

  await tx.insert(orderStatusHistory).values({
    orderId: params.order.id,
    fromStatus: params.order.orderStatus,
    toStatus: params.order.orderStatus,
    fromPaymentStatus: params.order.paymentStatus,
    toPaymentStatus: nextPaymentStatus,
    actorType: 'system',
    actorLabel: params.initiatedBy,
    note: `Refund of ₹${Math.round(params.amountPaise / 100)} (${razorpayRefundId}): ${params.reason}`,
  });

  return { refund: refundRow, nextPaymentStatus };
}

export async function dispatchOrderConfirmedAlerts(
  order: typeof orders.$inferSelect,
  guestToken?: string
): Promise<void> {
  const env = getServerEnv();
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
  const payload: OrderEmailPayload = {
    ...order,
    items,
    guestToken,
  };
  const customerMail = buildOrderConfirmedEmail(payload);
  queueOrderEmailAsync({
    to: order.customerEmail,
    ...customerMail,
    attachPdfOrder: payload,
  });

  const adminMail = buildAdminNewOrderEmail(payload);
  queueOrderEmailAsync({
    to: env.ORDER_NOTIFICATION_EMAIL,
    ...adminMail,
  });

  if (order.whatsappOptIn) {
    void whatsappNotifier.sendOrderAlert({
      phone: order.customerPhone,
      template: 'order_confirmed',
      orderNumber: order.orderNumber,
      variables: {
        name: order.customerName,
        total: String(order.totalAmount),
      },
    });
  }
}

export async function dispatchOrderStatusAlert(
  order: typeof orders.$inferSelect,
  status: 'shipped' | 'out_for_delivery' | 'delivered' | 'cancelled' | 'refunded',
  extra?: { cancelReason?: string; refundAmount?: number }
): Promise<void> {
  const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
  const payload: OrderEmailPayload = {
    ...order,
    items,
    cancelReason: extra?.cancelReason,
    refundAmount: extra?.refundAmount,
  };
  const mail = buildOrderStatusEmail(payload, status);
  queueOrderEmailAsync({
    to: order.customerEmail,
    ...mail,
    attachPdfOrder: status === 'delivered' ? payload : undefined,
  });

  if (order.whatsappOptIn && (status === 'shipped' || status === 'delivered')) {
    void whatsappNotifier.sendOrderAlert({
      phone: order.customerPhone,
      template: status === 'shipped' ? 'order_shipped' : 'order_delivered',
      orderNumber: order.orderNumber,
      variables: {
        trackingNumber: order.trackingNumber || '',
      },
    });
  }
}

/**
 * Reconciles pending_payment Razorpay orders older than 20 minutes:
 * checks Razorpay Orders API if live keys are set; commits captured payments or cancels & restores expired stock.
 */
export async function reconcileStalePendingOrders(cutoffMinutes = 20): Promise<{
  checked: number;
  committed: number;
  expired: number;
}> {
  const env = getServerEnv();
  const cutoff = new Date(Date.now() - cutoffMinutes * 60_000);
  const staleOrders = await db
    .select()
    .from(orders)
    .where(and(eq(orders.orderStatus, 'pending_payment'), lt(orders.createdAt, cutoff)));

  let committed = 0;
  let expired = 0;

  for (const ord of staleOrders) {
    let capturedPayment: { id: string; amount: number; currency: string; method?: string } | null = null;

    if (
      env.RAZORPAY_KEY_ID &&
      env.RAZORPAY_KEY_SECRET &&
      ord.razorpayOrderId &&
      !ord.razorpayOrderId.startsWith('order_test_')
    ) {
      try {
        const authBasic = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString(
          'base64'
        );
        const resp = await fetch(
          `https://api.razorpay.com/v1/orders/${encodeURIComponent(ord.razorpayOrderId)}/payments`,
          { headers: { Authorization: `Basic ${authBasic}` } }
        );
        if (resp.ok) {
          const data = (await resp.json()) as {
            items?: Array<{ id: string; status: string; amount: number; currency: string; method?: string }>;
          };
          const found = (data.items || []).find((p) => p.status === 'captured');
          if (found) capturedPayment = found;
        }
      } catch (err) {
        console.warn(`Razorpay reconcile lookup failed for ${ord.orderNumber}:`, err);
      }
    }

    if (capturedPayment) {
      await db.transaction(async (tx) => {
        await commitOrderPaid(tx, {
          orderId: ord.id,
          razorpayOrderId: ord.razorpayOrderId || '',
          razorpayPaymentId: capturedPayment!.id,
          paymentMethodLabel: capturedPayment!.method || 'upi',
          paidAmountPaise: capturedPayment!.amount,
          paidCurrency: capturedPayment!.currency,
          actorType: 'system',
          actorLabel: 'Reconcile Cron',
        });
      });
      await dispatchOrderConfirmedAlerts(ord);
      committed += 1;
    } else {
      await db.transaction(async (tx) => {
        await releaseOrderInventory(tx, ord.id, 'expired');
        await transitionOrderState(tx, {
          orderId: ord.id,
          toStatus: 'cancelled',
          toPaymentStatus: 'failed',
          actorType: 'system',
          actorLabel: 'Reconcile Cron',
          note: 'Pending payment timed out after 20 minutes; reserved inventory released.',
        });
      });
      expired += 1;
    }
  }

  return { checked: staleOrders.length, committed, expired };
}
