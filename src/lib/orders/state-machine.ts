export const ORDER_STATUSES = [
  'pending_payment',
  'placed',
  'confirmed',
  'packed',
  'shipped',
  'out_for_delivery',
  'delivered',
  'cancelled',
  'return_requested',
  'returned',
  'refunded',
] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const PAYMENT_STATUSES = [
  'pending',
  'authorized',
  'paid',
  'failed',
  'refunded',
  'partially_refunded',
  'cod_pending',
  'cod_collected',
] as const;

export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

const ORDER_STATUS_SET = new Set<string>(ORDER_STATUSES);

/**
 * Central state transition matrix enforcing valid order lifecycles.
 * Every admin update, webhook event, customer cancel, or return goes through this guard.
 */
export const ORDER_STATUS_TRANSITIONS: Record<OrderStatus, readonly OrderStatus[]> = {
  pending_payment: ['placed', 'confirmed', 'cancelled'],
  placed: ['confirmed', 'packed', 'cancelled'],
  confirmed: ['packed', 'cancelled'],
  packed: ['shipped', 'cancelled'],
  shipped: ['out_for_delivery', 'delivered', 'cancelled'],
  out_for_delivery: ['delivered', 'cancelled'],
  delivered: ['return_requested', 'refunded'],
  return_requested: ['returned', 'delivered', 'refunded'],
  returned: ['refunded'],
  cancelled: ['refunded'],
  refunded: [],
};

export function normalizeOrderStatus(raw: string | null | undefined): OrderStatus {
  const clean = (raw || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (clean === 'pending') return 'pending_payment';
  if (ORDER_STATUS_SET.has(clean)) {
    return clean as OrderStatus;
  }
  return 'placed';
}

export function getAllowedNextStatuses(currentRaw: string): OrderStatus[] {
  const current = normalizeOrderStatus(currentRaw);
  return [...(ORDER_STATUS_TRANSITIONS[current] ?? [])];
}

export function canTransitionOrderStatus(fromRaw: string, toRaw: string): boolean {
  const from = normalizeOrderStatus(fromRaw);
  const to = normalizeOrderStatus(toRaw);
  if (from === to) return true;
  const allowed = ORDER_STATUS_TRANSITIONS[from] ?? [];
  return allowed.includes(to);
}

export function assertValidOrderTransition(fromRaw: string, toRaw: string): OrderStatus {
  const from = normalizeOrderStatus(fromRaw);
  const to = normalizeOrderStatus(toRaw);
  if (!canTransitionOrderStatus(from, to)) {
    throw new Error(
      `Invalid order status transition from "${from}" to "${to}".`
    );
  }
  return to;
}

/**
 * Customers may self-cancel ONLY before the order reaches PACKED.
 */
export function canCustomerCancelOrder(statusRaw: string): boolean {
  const status = normalizeOrderStatus(statusRaw);
  return status === 'pending_payment' || status === 'placed' || status === 'confirmed';
}

/**
 * Customers may request a return/issue ONLY for DELIVERED orders within the configured return window.
 */
export function canCustomerRequestReturn(
  statusRaw: string,
  deliveredAt?: Date | string | null,
  returnWindowDays = 7,
  now = new Date()
): { allowed: boolean; reason?: string; daysRemaining?: number } {
  const status = normalizeOrderStatus(statusRaw);
  if (status !== 'delivered') {
    return {
      allowed: false,
      reason: 'Return requests can only be submitted after delivery.',
    };
  }
  if (!deliveredAt) {
    return { allowed: true, daysRemaining: returnWindowDays };
  }
  const deliveredDate = deliveredAt instanceof Date ? deliveredAt : new Date(deliveredAt);
  if (Number.isNaN(deliveredDate.getTime())) {
    return { allowed: true, daysRemaining: returnWindowDays };
  }
  const elapsedMs = Math.max(0, now.getTime() - deliveredDate.getTime());
  const windowMs = Math.max(1, returnWindowDays) * 86400000;
  if (elapsedMs > windowMs) {
    return {
      allowed: false,
      reason: `The ${returnWindowDays}-day return & damage claim window has closed for this order.`,
      daysRemaining: 0,
    };
  }
  const daysRemaining = Math.max(0, Math.ceil((windowMs - elapsedMs) / 86400000));
  return { allowed: true, daysRemaining };
}

export function getOrderStatusLabel(statusRaw: string): string {
  const map: Record<OrderStatus, string> = {
    pending_payment: 'Pending Payment',
    placed: 'Order Placed',
    confirmed: 'Confirmed',
    packed: 'Packed & Sealed',
    shipped: 'Shipped',
    out_for_delivery: 'Out for Delivery',
    delivered: 'Delivered',
    cancelled: 'Cancelled',
    return_requested: 'Return Requested',
    returned: 'Returned',
    refunded: 'Refunded',
  };
  return map[normalizeOrderStatus(statusRaw)] ?? 'Order Placed';
}

export function getPaymentStatusLabel(statusRaw: string): string {
  const clean = (statusRaw || '').trim().toLowerCase();
  const map: Record<string, string> = {
    pending: 'Payment Pending',
    authorized: 'Payment Authorized',
    paid: 'Paid Online',
    failed: 'Payment Failed',
    refunded: 'Refunded',
    partially_refunded: 'Partially Refunded',
    cod_pending: 'Cash on Delivery',
    cod_collected: 'COD Collected',
  };
  return map[clean] ?? 'Pending';
}
