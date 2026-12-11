export interface AnalyticsOrderInput {
  id: number;
  orderNumber: string;
  userId: number | null;
  customerName: string;
  customerEmail: string;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
  totalAmount: number;
  subtotal: number;
  discountAmount: number;
  shippingAddress: { state?: string; city?: string } | null;
  createdAt: Date | string;
}

export interface AnalyticsOrderItemInput {
  orderId: number;
  productId: number;
  productName: string;
  quantity: number;
  totalPrice: number;
}

export interface AnalyticsProductInput {
  id: number;
  name: string;
  categoryId: number;
  active: boolean;
}

export interface AnalyticsVariantInput {
  id: number;
  productId: number;
  sku: string;
  weightLabel: string;
  price: number;
  stock: number;
  lowStockThreshold: number;
  batchNumber: string;
  expiryDate: Date | string | null;
  active: boolean;
}

export interface AnalyticsCategoryInput {
  id: number;
  name: string;
}

export interface AnalyticsUserInput {
  id: number;
  role: string;
  createdAt: Date | string;
}

export interface AnalyticsRefundInput {
  id: number;
  amountPaise: number;
  status: string;
  createdAt: Date | string;
}

export interface AnalyticsInput {
  orders: AnalyticsOrderInput[];
  orderItems: AnalyticsOrderItemInput[];
  products: AnalyticsProductInput[];
  variants: AnalyticsVariantInput[];
  categories: AnalyticsCategoryInput[];
  users: AnalyticsUserInput[];
  refunds: AnalyticsRefundInput[];
  pendingReviewsCount: number;
  pendingReturnsCount: number;
  openEnquiriesCount: number;
  dateFrom: Date;
  dateTo: Date;
  activeCartCount?: number;
}

function toDayKey(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function pctDelta(current: number, previous: number): number {
  if (previous === 0) return current > 0 ? 100 : 0;
  return Number((((current - previous) / previous) * 100).toFixed(1));
}

function isRevenueCounted(o: AnalyticsOrderInput): boolean {
  if (o.orderStatus === 'cancelled' || o.orderStatus === 'pending_payment') return false;
  return (
    o.paymentStatus === 'paid' ||
    o.paymentStatus === 'partially_refunded' ||
    o.paymentStatus === 'cod_collected' ||
    (o.paymentMethod === 'cod' && o.orderStatus === 'delivered')
  );
}

export function computeDashboardAnalytics(input: AnalyticsInput) {
  const fromMs = input.dateFrom.getTime();
  const toMs = input.dateTo.getTime();
  const spanMs = Math.max(86400_000, toMs - fromMs);
  const prevFromMs = fromMs - spanMs;

  const parseTime = (v: Date | string) => (v instanceof Date ? v.getTime() : new Date(v).getTime());

  const currentOrders = input.orders.filter((o) => {
    const t = parseTime(o.createdAt);
    return t >= fromMs && t <= toMs;
  });
  const priorOrders = input.orders.filter((o) => {
    const t = parseTime(o.createdAt);
    return t >= prevFromMs && t < fromMs;
  });

  const validCurrent = currentOrders.filter(
    (o) => o.orderStatus !== 'cancelled' && o.orderStatus !== 'pending_payment'
  );
  const validPrior = priorOrders.filter(
    (o) => o.orderStatus !== 'cancelled' && o.orderStatus !== 'pending_payment'
  );

  const revenueCurrent = currentOrders
    .filter(isRevenueCounted)
    .reduce((acc, o) => acc + o.totalAmount, 0);
  const revenuePrior = priorOrders
    .filter(isRevenueCounted)
    .reduce((acc, o) => acc + o.totalAmount, 0);

  const ordersCount = validCurrent.length;
  const ordersPriorCount = validPrior.length;

  const aovCurrent = ordersCount > 0 ? Math.round(revenueCurrent / ordersCount) : 0;
  const aovPrior = ordersPriorCount > 0 ? Math.round(revenuePrior / ordersPriorCount) : 0;

  const newCustCurrent = input.users.filter((u) => {
    if (u.role !== 'customer') return false;
    const t = parseTime(u.createdAt);
    return t >= fromMs && t <= toMs;
  }).length;
  const newCustPrior = input.users.filter((u) => {
    if (u.role !== 'customer') return false;
    const t = parseTime(u.createdAt);
    return t >= prevFromMs && t < fromMs;
  }).length;

  const refundRowsCurrent = input.refunds.filter((r) => {
    const t = parseTime(r.createdAt);
    return t >= fromMs && t <= toMs && r.status === 'processed';
  });
  const refundRowsPrior = input.refunds.filter((r) => {
    const t = parseTime(r.createdAt);
    return t >= prevFromMs && t < fromMs && r.status === 'processed';
  });

  const refundsTotal = Math.round(
    refundRowsCurrent.reduce((acc, r) => acc + r.amountPaise, 0) / 100
  );
  const refundsPriorTotal = Math.round(
    refundRowsPrior.reduce((acc, r) => acc + r.amountPaise, 0) / 100
  );

  const codCount = validCurrent.filter((o) => o.paymentMethod === 'cod').length;
  const prepaidCount = validCurrent.length - codCount;
  const codSharePct =
    validCurrent.length > 0 ? Math.round((codCount / validCurrent.length) * 100) : 0;
  const prepaidSharePct = validCurrent.length > 0 ? 100 - codSharePct : 0;

  const pendingOrdersCount = input.orders.filter((o) =>
    ['placed', 'confirmed', 'packed'].includes(o.orderStatus)
  ).length;

  const intentDenom = Math.max(1, currentOrders.length + (input.activeCartCount ?? 4) * 3);
  const conversionRate = Number(((validCurrent.length / intentDenom) * 100).toFixed(1));

  // Build daily time series across selected range (bucket by day)
  const dayBuckets = new Map<
    string,
    { date: string; revenue: number; orders: number; newCustomers: number; returningCustomers: number }
  >();
  const dayCount = Math.min(95, Math.max(1, Math.ceil(spanMs / 86400_000)));
  for (let i = dayCount - 1; i >= 0; i--) {
    const d = new Date(toMs - i * 86400_000);
    const key = toDayKey(d);
    dayBuckets.set(key, {
      date: key,
      revenue: 0,
      orders: 0,
      newCustomers: 0,
      returningCustomers: 0,
    });
  }

  // First-order timestamp per email across all orders for new vs returning split
  const firstOrderByEmail = new Map<string, number>();
  for (const o of input.orders) {
    const em = o.customerEmail.toLowerCase();
    const t = parseTime(o.createdAt);
    const prev = firstOrderByEmail.get(em);
    if (prev === undefined || t < prev) firstOrderByEmail.set(em, t);
  }

  for (const o of validCurrent) {
    const key = toDayKey(new Date(parseTime(o.createdAt)));
    const bucket = dayBuckets.get(key);
    if (!bucket) continue;
    if (isRevenueCounted(o)) {
      bucket.revenue += o.totalAmount;
    }
    bucket.orders += 1;
    const firstT = firstOrderByEmail.get(o.customerEmail.toLowerCase());
    if (firstT === parseTime(o.createdAt)) {
      bucket.newCustomers += 1;
    } else {
      bucket.returningCustomers += 1;
    }
  }

  const revenueOverTime = Array.from(dayBuckets.values()).map((b) => ({
    ...b,
    label: b.date.slice(5),
  }));

  // Sales by Category & Top 10 Products
  const validOrderIds = new Set(validCurrent.map((o) => o.id));
  const prodById = new Map(input.products.map((p) => [p.id, p]));
  const catById = new Map(input.categories.map((c) => [c.id, c.name]));

  const salesByCatMap = new Map<string, { category: string; revenue: number; units: number }>();
  const topProdMap = new Map<
    number,
    { productId: number; name: string; revenue: number; units: number }
  >();

  for (const item of input.orderItems) {
    if (!validOrderIds.has(item.orderId)) continue;
    const prod = prodById.get(item.productId);
    const catName = (prod ? catById.get(prod.categoryId) : null) || 'Pickles';
    const cEntry = salesByCatMap.get(catName) ?? { category: catName, revenue: 0, units: 0 };
    cEntry.revenue += item.totalPrice;
    cEntry.units += item.quantity;
    salesByCatMap.set(catName, cEntry);

    const pEntry = topProdMap.get(item.productId) ?? {
      productId: item.productId,
      name: item.productName,
      revenue: 0,
      units: 0,
    };
    pEntry.revenue += item.totalPrice;
    pEntry.units += item.quantity;
    topProdMap.set(item.productId, pEntry);
  }

  const salesByCategory = Array.from(salesByCatMap.values()).sort(
    (a, b) => b.revenue - a.revenue
  );
  const topProducts = Array.from(topProdMap.values())
    .sort((a, b) => b.revenue - a.revenue)
    .slice(0, 10);

  // Payment method split
  const paymentSplit = [
    { name: 'Razorpay (Prepaid)', count: prepaidCount, revenue: validCurrent.filter((o) => o.paymentMethod !== 'cod').reduce((a, o) => a + o.totalAmount, 0) },
    { name: 'Cash on Delivery', count: codCount, revenue: validCurrent.filter((o) => o.paymentMethod === 'cod').reduce((a, o) => a + o.totalAmount, 0) },
  ];

  // Orders by State
  const stateMap = new Map<string, { state: string; orders: number; revenue: number }>();
  for (const o of validCurrent) {
    const st = (o.shippingAddress?.state || 'Other').trim() || 'Other';
    const entry = stateMap.get(st) ?? { state: st, orders: 0, revenue: 0 };
    entry.orders += 1;
    entry.revenue += o.totalAmount;
    stateMap.set(st, entry);
  }
  const ordersByState = Array.from(stateMap.values())
    .sort((a, b) => b.orders - a.orders)
    .slice(0, 10);

  // Action Widgets
  const toPackOrders = input.orders.filter(
    (o) => o.orderStatus === 'placed' || o.orderStatus === 'confirmed'
  );
  const toShipOrders = input.orders.filter((o) => o.orderStatus === 'packed');

  const lowStockItems = input.variants
    .filter((v) => v.active && v.stock > 0 && v.stock <= (v.lowStockThreshold || 10))
    .map((v) => ({
      ...v,
      productName: prodById.get(v.productId)?.name || 'Product',
    }))
    .slice(0, 12);

  const outOfStockItems = input.variants
    .filter((v) => v.active && v.stock <= 0)
    .map((v) => ({
      ...v,
      productName: prodById.get(v.productId)?.name || 'Product',
    }));

  const nearExpiryThresholdMs = Date.now() + 60 * 86400_000;
  const nearExpiryItems = input.variants
    .filter((v) => v.active && v.expiryDate && parseTime(v.expiryDate) <= nearExpiryThresholdMs)
    .map((v) => ({
      ...v,
      productName: prodById.get(v.productId)?.name || 'Product',
      daysRemaining: Math.ceil((parseTime(v.expiryDate!) - Date.now()) / 86400_000),
    }))
    .sort((a, b) => a.daysRemaining - b.daysRemaining);

  const failedPayments = input.orders
    .filter((o) => o.paymentStatus === 'failed' || o.orderStatus === 'pending_payment')
    .slice(0, 8);

  const recentOrders = input.orders.slice(0, 8);

  return {
    range: {
      from: input.dateFrom.toISOString(),
      to: input.dateTo.toISOString(),
    },
    stats: {
      revenue: {
        value: revenueCurrent,
        prior: revenuePrior,
        deltaPct: pctDelta(revenueCurrent, revenuePrior),
      },
      orders: {
        value: ordersCount,
        prior: ordersPriorCount,
        deltaPct: pctDelta(ordersCount, ordersPriorCount),
      },
      aov: {
        value: aovCurrent,
        prior: aovPrior,
        deltaPct: pctDelta(aovCurrent, aovPrior),
      },
      newCustomers: {
        value: newCustCurrent,
        prior: newCustPrior,
        deltaPct: pctDelta(newCustCurrent, newCustPrior),
      },
      conversionRate: {
        value: conversionRate,
        deltaPct: 0,
      },
      pendingOrders: {
        value: pendingOrdersCount,
      },
      codVsPrepaid: {
        codPct: codSharePct,
        prepaidPct: prepaidSharePct,
        codCount,
        prepaidCount,
      },
      refunds: {
        value: refundsTotal,
        count: refundRowsCurrent.length,
        prior: refundsPriorTotal,
        deltaPct: pctDelta(refundsTotal, refundsPriorTotal),
      },
    },
    charts: {
      revenueOverTime,
      salesByCategory,
      paymentSplit,
      topProducts,
      ordersByState,
    },
    widgets: {
      toPackCount: toPackOrders.length,
      toShipCount: toShipOrders.length,
      lowStockItems,
      outOfStockItems,
      nearExpiryItems,
      pendingReviewsCount: input.pendingReviewsCount,
      pendingReturnsCount: input.pendingReturnsCount,
      openEnquiriesCount: input.openEnquiriesCount,
      recentOrders,
      failedPayments,
    },
    notifications: [
      ...(toPackOrders.length > 0
        ? [{ id: 'pack', label: `${toPackOrders.length} orders awaiting packing`, href: '/admin/orders?status=placed' }]
        : []),
      ...(input.pendingReturnsCount > 0
        ? [{ id: 'returns', label: `${input.pendingReturnsCount} return requests to review`, href: '/admin/orders?tab=returns' }]
        : []),
      ...(input.pendingReviewsCount > 0
        ? [{ id: 'reviews', label: `${input.pendingReviewsCount} customer reviews pending moderation`, href: '/admin/reviews' }]
        : []),
      ...(lowStockItems.length + outOfStockItems.length > 0
        ? [{ id: 'stock', label: `${lowStockItems.length + outOfStockItems.length} SKUs low or out of stock`, href: '/admin/inventory' }]
        : []),
      ...(nearExpiryItems.length > 0
        ? [{ id: 'expiry', label: `${nearExpiryItems.length} batches nearing expiry (<60d)`, href: '/admin/inventory' }]
        : []),
      ...(input.openEnquiriesCount > 0
        ? [{ id: 'enquiries', label: `${input.openEnquiriesCount} open enquiries`, href: '/admin/enquiries' }]
        : []),
    ],
  };
}

let cachedAnalyticsEntry: { key: string; expiresAt: number; payload: unknown } | null = null;

export function getCachedDashboardPayload(key: string): unknown | null {
  if (!cachedAnalyticsEntry) return null;
  if (cachedAnalyticsEntry.key !== key) return null;
  if (Date.now() > cachedAnalyticsEntry.expiresAt) {
    cachedAnalyticsEntry = null;
    return null;
  }
  return cachedAnalyticsEntry.payload;
}

export function setCachedDashboardPayload(key: string, payload: unknown): void {
  cachedAnalyticsEntry = {
    key,
    payload,
    expiresAt: Date.now() + 30_000,
  };
}

export function invalidateAdminAnalyticsCache(): void {
  cachedAnalyticsEntry = null;
}
