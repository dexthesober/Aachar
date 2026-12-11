import { trackEcommercePurchaseOnce } from '../analytics-events.ts';

export type ConsentFlags = {
  analytics: boolean;
  marketing: boolean;
};

export interface AnalyticsItemPayload {
  sku: string;
  name: string;
  category?: string;
  variant?: string;
  price: number;
  quantity?: number;
}

export interface AnalyticsWindow {
  gtag?: (...args: unknown[]) => void;
  fbq?: (...args: unknown[]) => void;
  sessionStorage?: Storage;
}

const dedupeTracker = new Set<string>();

export function resetAnalyticsSessionDedupe(): void {
  dedupeTracker.clear();
}

export function trackStoreEvent(
  eventName:
    | 'view_item'
    | 'add_to_cart'
    | 'begin_checkout'
    | 'search'
    | 'sign_up',
  payload: {
    currency?: string;
    value?: number;
    searchTerm?: string;
    method?: string;
    items?: AnalyticsItemPayload[];
    dedupeKey?: string;
  },
  consent: ConsentFlags,
  win: AnalyticsWindow | undefined = typeof window !== 'undefined' ? window : undefined
): boolean {
  if (!win) return false;
  if (!consent.analytics && !consent.marketing) return false;

  if (payload.dedupeKey) {
    if (dedupeTracker.has(payload.dedupeKey)) return false;
    dedupeTracker.add(payload.dedupeKey);
  }

  let fired = false;

  if (consent.analytics && typeof win.gtag === 'function') {
    if (eventName === 'search') {
      win.gtag('event', 'search', { search_term: payload.searchTerm || '' });
    } else if (eventName === 'sign_up') {
      win.gtag('event', 'sign_up', { method: payload.method || 'email' });
    } else {
      win.gtag('event', eventName, {
        currency: payload.currency || 'INR',
        value: payload.value ?? 0,
        items: (payload.items || []).map((it) => ({
          item_id: it.sku,
          item_name: it.name,
          item_category: it.category,
          item_variant: it.variant,
          price: it.price,
          quantity: it.quantity ?? 1,
        })),
      });
    }
    fired = true;
  }

  if (consent.marketing && typeof win.fbq === 'function') {
    const fbMap: Record<typeof eventName, string> = {
      view_item: 'ViewContent',
      add_to_cart: 'AddToCart',
      begin_checkout: 'InitiateCheckout',
      search: 'Search',
      sign_up: 'CompleteRegistration',
    };
    win.fbq('track', fbMap[eventName], {
      currency: payload.currency || 'INR',
      value: payload.value ?? 0,
      ...(payload.searchTerm ? { search_string: payload.searchTerm } : {}),
      ...(payload.items
        ? {
            content_ids: payload.items.map((i) => i.sku),
            content_type: 'product',
          }
        : {}),
    });
    fired = true;
  }

  return fired;
}

export { trackEcommercePurchaseOnce };
