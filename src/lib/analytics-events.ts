interface PurchaseTrackOrder {
  orderNumber: string;
  totalAmount: number;
  gstAmount?: number;
  shippingFee?: number;
  couponCode?: string | null;
  items: Array<{
    productId?: number;
    sku: string;
    productName: string;
    variantLabel: string;
    unitPrice: number;
    quantity: number;
  }>;
}

/**
 * Fires GA4 `purchase` and Meta Pixel `Purchase` strictly once per order
 * and only after cookie consent has been granted.
 */
export function trackEcommercePurchaseOnce(
  order: PurchaseTrackOrder,
  consent: { analytics: boolean; marketing: boolean }
): void {
  if (typeof window === 'undefined' || !order.orderNumber) return;
  const storageKey = `rana_purchase_tracked_${order.orderNumber}`;
  try {
    if (window.sessionStorage.getItem(storageKey)) return;
  } catch {
    // ignore storage errors
  }

  let fired = false;
  if (consent.analytics && typeof window.gtag === 'function') {
    window.gtag('event', 'purchase', {
      transaction_id: order.orderNumber,
      value: order.totalAmount,
      tax: order.gstAmount ?? 0,
      shipping: order.shippingFee ?? 0,
      currency: 'INR',
      coupon: order.couponCode || undefined,
      items: order.items.map((item) => ({
        item_id: item.sku,
        item_name: item.productName,
        item_variant: item.variantLabel,
        price: item.unitPrice,
        quantity: item.quantity,
      })),
    });
    fired = true;
  }

  if (consent.marketing && typeof window.fbq === 'function') {
    window.fbq('track', 'Purchase', {
      currency: 'INR',
      value: order.totalAmount,
      content_type: 'product',
      content_ids: order.items.map((i) => i.sku),
      num_items: order.items.reduce((s, i) => s + i.quantity, 0),
    });
    fired = true;
  }

  if (fired) {
    try {
      window.sessionStorage.setItem(storageKey, '1');
    } catch {
      // ignore
    }
  }
}
