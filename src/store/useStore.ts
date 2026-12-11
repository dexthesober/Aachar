import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { signOut } from 'firebase/auth';
import { trackStoreEvent } from '../lib/analytics/events';
import { auth } from '../lib/firebase';
import type { Language } from '../lib/i18n';
import type {
  CartResponsePayload,
  HydratedCartItemDTO,
  HydratedVariantOption,
} from '../lib/data/cart';
import { DEFAULT_MAX_QTY_PER_ORDER, type CouponType } from '../lib/pricing/engine';

export interface CartItem {
  productId: number;
  variantId: number;
  categoryId?: number;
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
  maxPerOrder?: number;
  availableVariants?: HydratedVariantOption[];
  priceChangedFrom?: number;
}

export interface AppliedCoupon {
  code: string;
  description: string;
  type: CouponType;
  value: number;
  minCartValue: number;
  maxDiscount?: number | null;
  active?: boolean;
}

export interface SessionUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  phone?: string | null;
  phoneVerified?: boolean;
  birthday?: string | null;
  avatarUrl?: string | null;
  pendingEmail?: string | null;
  role: string;
  permissions?: string[];
  isBlocked?: boolean;
  emailVerified: boolean;
  notificationPrefs?: {
    orderUpdates: boolean;
    offers: boolean;
    whatsappOptIn: boolean;
  };
  authProviders?: string[];
  hasPassword?: boolean;
  createdAt?: string | Date;
}

export interface ToastItem {
  id: string;
  message: string;
  tone: 'success' | 'error' | 'info';
}

export interface CookieConsentState {
  status: 'unset' | 'accepted' | 'essential' | 'custom';
  necessary: true;
  analytics: boolean;
  marketing: boolean;
}

interface StoreState {
  cart: CartItem[];
  coupon: AppliedCoupon | null;
  wishlistIds: number[];
  wishlistAddedPrices: Record<number, number>;
  cartGiftWrap: boolean;
  cartGiftMessage: string;
  cartOrderNote: string;
  cartNotices: string[];
  cartSyncing: boolean;
  cartOwnerUserId: number | null;
  lastRemovedItem: CartItem | null;
  recentSearches: string[];
  lang: Language;
  cookieAccepted: boolean;
  cookieConsent: CookieConsentState;
  announcementDismissed: boolean;
  newsletterDismissed: boolean;
  cartOpen: boolean;
  cartOpenerEl: HTMLElement | null;
  searchOpen: boolean;
  user: SessionUser | null;
  sessionToken: string | null; // Held strictly in memory ('cookie-session' or opaque/JWT token)
  authInitialized: boolean;
  toasts: ToastItem[];

  addToCart: (item: Omit<CartItem, 'quantity'>, qty?: number) => Promise<void>;
  updateQty: (variantId: number, qty: number) => Promise<void>;
  changeCartVariant: (fromVariantId: number, nextVariantId: number) => Promise<void>;
  removeFromCart: (variantId: number) => Promise<void>;
  undoRemove: () => Promise<void>;
  saveForLater: (variantId: number) => Promise<void>;
  clearCart: () => Promise<void>;
  setCoupon: (coupon: AppliedCoupon | null) => void;
  applyCouponCode: (code: string) => Promise<{ ok: boolean; reason?: string }>;
  removeCouponCode: () => Promise<void>;
  setCartOptions: (opts: {
    giftWrap?: boolean;
    giftMessage?: string;
    orderNote?: string;
    email?: string;
  }) => Promise<void>;
  clearCartNotices: () => void;
  revalidateCartOnLoad: (pincode?: string) => Promise<void>;
  mergeGuestSessionOnLogin: (token: string, userId: number) => Promise<void>;
  restoreSession: () => Promise<void>;
  logout: () => Promise<void>;
  logoutAll: (keepCurrent?: boolean) => Promise<boolean>;

  toggleWishlist: (productId: number, addedPrice?: number) => Promise<void>;
  setWishlistIds: (ids: number[]) => void;

  addRecentSearch: (query: string) => void;
  clearRecentSearches: () => void;
  setLang: (lang: Language) => void;
  acceptCookies: () => void;
  setCookieConsent: (consent: Omit<CookieConsentState, 'necessary'>) => void;
  dismissAnnouncement: () => void;
  dismissNewsletter: () => void;
  setCartOpen: (open: boolean, opener?: HTMLElement | null) => void;
  setSearchOpen: (open: boolean) => void;
  setAuth: (user: SessionUser | null, token: string | null) => void;
  pushToast: (message: string, tone?: 'success' | 'error' | 'info') => void;
  dismissToast: (id: string) => void;
}

const DEFAULT_COOKIE_CONSENT: CookieConsentState = {
  status: 'unset',
  necessary: true,
  analytics: false,
  marketing: false,
};

function mapHydratedItem(item: HydratedCartItemDTO): CartItem {
  return {
    productId: item.productId,
    variantId: item.variantId,
    categoryId: item.categoryId,
    name: item.name,
    nameHi: item.nameHi,
    slug: item.slug,
    weightLabel: item.weightLabel,
    sku: item.sku,
    price: item.price,
    mrp: item.mrp,
    gstRate: item.gstRate,
    image: item.image,
    quantity: item.quantity,
    maxStock: item.maxStock,
    maxPerOrder: item.maxPerOrder,
    availableVariants: item.availableVariants,
    priceChangedFrom: item.priceChangedFrom,
  };
}

export function buildAuthHeaders(
  token: string | null,
  extra?: Record<string, string>
): Record<string, string> {
  const sendBearer = Boolean(token && token !== 'cookie-session');
  return {
    ...(extra || {}),
    ...(sendBearer ? { Authorization: `Bearer ${token}` } : {}),
  };
}

let inFlightLoginMergeUserId: number | null = null;
let inFlightRestorePromise: Promise<void> | null = null;

export const useStore = create<StoreState>()(
  persist(
    (set, get) => ({
      cart: [],
      coupon: null,
      wishlistIds: [],
      wishlistAddedPrices: {},
      cartGiftWrap: false,
      cartGiftMessage: '',
      cartOrderNote: '',
      cartNotices: [],
      cartSyncing: false,
      cartOwnerUserId: null,
      lastRemovedItem: null,
      recentSearches: [],
      lang: 'en',
      cookieAccepted: false,
      cookieConsent: DEFAULT_COOKIE_CONSENT,
      announcementDismissed: false,
      newsletterDismissed: false,
      cartOpen: false,
      cartOpenerEl: null,
      searchOpen: false,
      user: null,
      sessionToken: null,
      authInitialized: false,
      toasts: [],

      addToCart: async (item, qty = 1) => {
        const prevCart = get().cart;
        const allowedMax = Math.min(item.maxStock, item.maxPerOrder ?? DEFAULT_MAX_QTY_PER_ORDER);
        if (allowedMax <= 0) {
          get().pushToast(`${item.name} (${item.weightLabel}) is out of stock.`, 'error');
          return;
        }

        const existing = prevCart.find((c) => c.variantId === item.variantId);
        let nextCart: CartItem[];
        if (existing) {
          const desired = existing.quantity + qty;
          const nextQty = Math.min(allowedMax, desired);
          if (desired > allowedMax) {
            get().pushToast(
              item.maxStock < desired
                ? `Only ${item.maxStock} jars available for ${item.name}.`
                : `Maximum ${DEFAULT_MAX_QTY_PER_ORDER} jars allowed per order.`,
              'info'
            );
          }
          nextCart = prevCart.map((c) =>
            c.variantId === item.variantId ? { ...c, quantity: nextQty } : c
          );
        } else {
          nextCart = [
            ...prevCart,
            {
              ...item,
              maxPerOrder: allowedMax,
              quantity: Math.min(allowedMax, Math.max(1, qty)),
            },
          ];
        }

        set({ cart: nextCart, cartOpen: true, lastRemovedItem: null });
        get().pushToast(`Added ${item.name} (${item.weightLabel}) to bag`, 'success');
        trackStoreEvent(
          'add_to_cart',
          {
            currency: 'INR',
            value: item.price * qty,
            items: [
              {
                sku: item.sku,
                name: item.name,
                variant: item.weightLabel,
                price: item.price,
                quantity: qty,
              },
            ],
          },
          get().cookieConsent
        );

        try {
          const res = await fetch('/api/cart/items', {
            method: 'POST',
            credentials: 'include',
            headers: buildAuthHeaders(get().sessionToken, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({
              productId: item.productId,
              variantId: item.variantId,
              quantity: Math.min(allowedMax, Math.max(1, qty)),
            }),
          });
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            set({ cart: prevCart });
            get().pushToast(err.error || 'Could not update bag.', 'error');
            return;
          }
          const payload = (await res.json()) as CartResponsePayload;
          set({
            cart: payload.items.map(mapHydratedItem),
            coupon: payload.coupon,
            cartNotices: payload.notices ?? [],
          });
        } catch {
          // Offline fallback retains optimistic bag
        }
      },

      updateQty: async (variantId, qty) => {
        const prevCart = get().cart;
        const target = prevCart.find((c) => c.variantId === variantId);
        if (!target) return;

        if (qty <= 0) {
          await get().removeFromCart(variantId);
          return;
        }

        const allowedMax = Math.min(target.maxStock, target.maxPerOrder ?? DEFAULT_MAX_QTY_PER_ORDER);
        const clamped = Math.min(allowedMax, qty);
        if (qty > allowedMax) {
          get().pushToast(
            target.maxStock < qty
              ? `Only ${target.maxStock} jars available.`
              : `Maximum ${DEFAULT_MAX_QTY_PER_ORDER} jars allowed per order.`,
            'info'
          );
        }

        set({
          cart: prevCart.map((c) =>
            c.variantId === variantId ? { ...c, quantity: clamped } : c
          ),
        });

        try {
          const res = await fetch(`/api/cart/items/${variantId}`, {
            method: 'PATCH',
            credentials: 'include',
            headers: buildAuthHeaders(get().sessionToken, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({ quantity: clamped }),
          });
          if (res.status === 404 && !get().sessionToken) {
            return;
          }
          if (!res.ok) {
            const err = await res.json().catch(() => ({}));
            set({ cart: prevCart });
            get().pushToast(err.error || 'Failed to update quantity.', 'error');
            return;
          }
          const payload = (await res.json()) as CartResponsePayload;
          set({
            cart: payload.items.map(mapHydratedItem),
            coupon: payload.coupon,
            cartNotices: payload.notices ?? [],
          });
        } catch {
          // Keep optimistic qty offline
        }
      },

      changeCartVariant: async (fromVariantId, nextVariantId) => {
        if (fromVariantId === nextVariantId) return;
        const prevCart = get().cart;
        const current = prevCart.find((c) => c.variantId === fromVariantId);
        if (!current) return;
        const chosen = current.availableVariants?.find((v) => v.id === nextVariantId);
        if (!chosen) return;
        if (chosen.stock <= 0) {
          get().pushToast(`${chosen.weightLabel} pack is currently out of stock.`, 'error');
          return;
        }

        const allowedMax = Math.min(chosen.stock, DEFAULT_MAX_QTY_PER_ORDER);
        const nextQty = Math.min(allowedMax, current.quantity);
        const existingTarget = prevCart.find((c) => c.variantId === nextVariantId);

        const optimisticCart = existingTarget
          ? prevCart
              .filter((c) => c.variantId !== fromVariantId)
              .map((c) =>
                c.variantId === nextVariantId
                  ? { ...c, quantity: Math.min(allowedMax, c.quantity + nextQty) }
                  : c
              )
          : prevCart.map((c) =>
              c.variantId === fromVariantId
                ? {
                    ...c,
                    variantId: chosen.id,
                    weightLabel: chosen.weightLabel,
                    sku: chosen.sku,
                    price: chosen.price,
                    mrp: chosen.mrp,
                    maxStock: chosen.stock,
                    maxPerOrder: allowedMax,
                    quantity: nextQty,
                  }
                : c
            );

        set({ cart: optimisticCart });

        try {
          const res = await fetch(`/api/cart/items/${fromVariantId}`, {
            method: 'PATCH',
            credentials: 'include',
            headers: buildAuthHeaders(get().sessionToken, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({ quantity: current.quantity, nextVariantId }),
          });
          if (res.ok) {
            const payload = (await res.json()) as CartResponsePayload;
            set({
              cart: payload.items.map(mapHydratedItem),
              coupon: payload.coupon,
              cartNotices: payload.notices ?? [],
            });
            get().pushToast(`Switched pack to ${chosen.weightLabel}`, 'info');
          } else if (res.status !== 404) {
            const err = await res.json().catch(() => ({}));
            set({ cart: prevCart });
            get().pushToast(err.error || 'Could not change pack size.', 'error');
          }
        } catch {
          // Offline retains optimistic switch
        }
      },

      removeFromCart: async (variantId) => {
        const prevCart = get().cart;
        const removed = prevCart.find((c) => c.variantId === variantId) ?? null;
        set({
          cart: prevCart.filter((c) => c.variantId !== variantId),
          lastRemovedItem: removed,
        });
        if (removed) {
          get().pushToast(`Removed ${removed.name} (${removed.weightLabel})`, 'info');
        }

        try {
          const res = await fetch(`/api/cart/items/${variantId}`, {
            method: 'DELETE',
            credentials: 'include',
            headers: buildAuthHeaders(get().sessionToken),
          });
          if (res.ok) {
            const payload = (await res.json()) as CartResponsePayload;
            if (Array.isArray(payload.items)) {
              set({
                cart: payload.items.map(mapHydratedItem),
                coupon: payload.coupon ?? null,
                cartNotices: payload.notices ?? [],
              });
            }
          }
        } catch {
          // Offline retains optimistic removal
        }
      },

      undoRemove: async () => {
        const last = get().lastRemovedItem;
        if (!last) return;
        set({ lastRemovedItem: null });
        const { quantity, ...rest } = last;
        await get().addToCart(rest, quantity);
      },

      saveForLater: async (variantId) => {
        const target = get().cart.find((c) => c.variantId === variantId);
        if (!target) return;

        if (!get().wishlistIds.includes(target.productId)) {
          await get().toggleWishlist(target.productId, target.price);
        }
        await get().removeFromCart(variantId);
        get().pushToast(`Saved ${target.name} to your wishlist`, 'success');
      },

      clearCart: async () => {
        set({
          cart: [],
          coupon: null,
          cartGiftWrap: false,
          cartGiftMessage: '',
          cartOrderNote: '',
          cartNotices: [],
          lastRemovedItem: null,
        });
        try {
          await fetch('/api/cart', {
            method: 'DELETE',
            credentials: 'include',
            headers: buildAuthHeaders(get().sessionToken),
          });
        } catch {
          // Non-blocking
        }
      },

      setCoupon: (coupon) => set({ coupon }),

      applyCouponCode: async (codeInput) => {
        const clean = codeInput.trim().toUpperCase();
        if (!clean) {
          return { ok: false, reason: 'Please enter a coupon code.' };
        }
        try {
          const res = await fetch('/api/coupons/validate', {
            method: 'POST',
            credentials: 'include',
            headers: buildAuthHeaders(get().sessionToken, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({
              code: clean,
              items: get().cart.map((c) => ({
                productId: c.productId,
                variantId: c.variantId,
                quantity: c.quantity,
              })),
            }),
          });
          const data = await res.json();
          if (!res.ok || !data.valid) {
            return { ok: false, reason: data.reason || 'Coupon code is not eligible.' };
          }
          set({ coupon: data.coupon });

          await fetch('/api/cart/coupon', {
            method: 'POST',
            credentials: 'include',
            headers: buildAuthHeaders(get().sessionToken, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({ code: clean }),
          }).catch(() => {});

          return { ok: true };
        } catch {
          return { ok: false, reason: 'Unable to validate coupon right now.' };
        }
      },

      removeCouponCode: async () => {
        set({ coupon: null });
        try {
          await fetch('/api/cart/coupon', {
            method: 'DELETE',
            credentials: 'include',
            headers: buildAuthHeaders(get().sessionToken),
          });
        } catch {
          // Non-blocking
        }
      },

      setCartOptions: async (opts) => {
        set((state) => ({
          ...(typeof opts.giftWrap === 'boolean' ? { cartGiftWrap: opts.giftWrap } : {}),
          ...(opts.giftMessage !== undefined ? { cartGiftMessage: opts.giftMessage } : {}),
          ...(opts.orderNote !== undefined ? { cartOrderNote: opts.orderNote } : {}),
        }));
        try {
          await fetch('/api/cart/options', {
            method: 'PATCH',
            credentials: 'include',
            headers: buildAuthHeaders(get().sessionToken, { 'Content-Type': 'application/json' }),
            body: JSON.stringify(opts),
          });
        } catch {
          // Non-blocking
        }
      },

      clearCartNotices: () => set({ cartNotices: [] }),

      revalidateCartOnLoad: async (pincode) => {
        const token = get().sessionToken;
        const currentCart = get().cart;
        if (!token && currentCart.length === 0) return;

        set({ cartSyncing: true });
        try {
          const res = await fetch('/api/cart/revalidate', {
            method: 'POST',
            credentials: 'include',
            headers: buildAuthHeaders(token, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({
              items: currentCart.map((c) => ({
                productId: c.productId,
                variantId: c.variantId,
                quantity: c.quantity,
                price: c.price,
              })),
              couponCode: get().coupon?.code ?? null,
              pincode,
            }),
          });
          if (!res.ok) return;
          const payload = (await res.json()) as CartResponsePayload;
          set((state) => ({
            cart: payload.items.map(mapHydratedItem),
            coupon: payload.coupon,
            cartGiftWrap: token ? payload.giftWrap : state.cartGiftWrap,
            cartGiftMessage: token ? payload.giftMessage : state.cartGiftMessage,
            cartOrderNote: token ? payload.orderNote : state.cartOrderNote,
            cartNotices: payload.notices ?? [],
          }));
          for (const msg of payload.notices ?? []) {
            get().pushToast(msg, 'info');
          }
        } catch {
          // Keep current state offline
        } finally {
          set({ cartSyncing: false });
        }
      },

      mergeGuestSessionOnLogin: async (token, userId) => {
        if (inFlightLoginMergeUserId === userId) return;
        inFlightLoginMergeUserId = userId;

        const alreadyOwned = get().cartOwnerUserId === userId;
        const localGuestItems = alreadyOwned ? [] : get().cart;
        const localGuestWishlist = alreadyOwned ? [] : get().wishlistIds;
        const addedPrices = get().wishlistAddedPrices;

        try {
          if (alreadyOwned) {
            const [cartRes, wishRes] = await Promise.all([
              fetch('/api/cart', {
                credentials: 'include',
                headers: buildAuthHeaders(token),
              }),
              fetch('/api/wishlist', {
                credentials: 'include',
                headers: buildAuthHeaders(token),
              }),
            ]);
            if (cartRes.ok) {
              const payload = (await cartRes.json()) as CartResponsePayload;
              set({
                cart: payload.items.map(mapHydratedItem),
                coupon: payload.coupon,
                cartGiftWrap: payload.giftWrap,
                cartGiftMessage: payload.giftMessage,
                cartOrderNote: payload.orderNote,
                cartNotices: payload.notices ?? [],
                cartOwnerUserId: userId,
              });
            }
            if (wishRes.ok) {
              const wData = await wishRes.json();
              if (Array.isArray(wData.productIds)) {
                set({ wishlistIds: wData.productIds });
              }
            }
            return;
          }

          const [cartMergeRes, wishMergeRes] = await Promise.all([
            fetch('/api/cart/merge', {
              method: 'POST',
              credentials: 'include',
              headers: buildAuthHeaders(token, { 'Content-Type': 'application/json' }),
              body: JSON.stringify({
                items: localGuestItems.map((c) => ({
                  productId: c.productId,
                  variantId: c.variantId,
                  quantity: c.quantity,
                })),
                couponCode: get().coupon?.code ?? null,
                giftWrap: get().cartGiftWrap,
                giftMessage: get().cartGiftMessage || null,
                orderNote: get().cartOrderNote || null,
              }),
            }),
            fetch('/api/wishlist/merge', {
              method: 'POST',
              credentials: 'include',
              headers: buildAuthHeaders(token, { 'Content-Type': 'application/json' }),
              body: JSON.stringify({
                items: localGuestWishlist.map((productId) => ({
                  productId,
                  ...(addedPrices[productId] ? { addedPrice: addedPrices[productId] } : {}),
                })),
              }),
            }),
          ]);

          if (cartMergeRes.ok) {
            const payload = (await cartMergeRes.json()) as CartResponsePayload;
            set({
              cart: payload.items.map(mapHydratedItem),
              coupon: payload.coupon,
              cartGiftWrap: payload.giftWrap,
              cartGiftMessage: payload.giftMessage,
              cartOrderNote: payload.orderNote,
              cartNotices: payload.notices ?? [],
              cartOwnerUserId: userId,
            });
            for (const msg of payload.notices ?? []) {
              get().pushToast(msg, 'info');
            }
          }

          if (wishMergeRes.ok) {
            const wData = await wishMergeRes.json();
            if (Array.isArray(wData.productIds)) {
              set({ wishlistIds: wData.productIds });
            }
            if (Number(wData.mergedCount) > 0) {
              get().pushToast(
                `Merged ${wData.mergedCount} saved wishlist jar(s) to your account.`,
                'info'
              );
            }
          }
        } catch {
          // Non-blocking fallback
        } finally {
          inFlightLoginMergeUserId = null;
        }
      },

      restoreSession: async () => {
        if (inFlightRestorePromise) return inFlightRestorePromise;
        inFlightRestorePromise = (async () => {
          try {
            const res = await fetch('/api/auth/me', {
              credentials: 'include',
              headers: buildAuthHeaders(get().sessionToken),
            });
            if (res.ok) {
              const data = await res.json();
              if (data.user) {
                const activeToken = get().sessionToken || 'cookie-session';
                set({ user: data.user, sessionToken: activeToken, authInitialized: true });
                await get().mergeGuestSessionOnLogin(activeToken, data.user.id);
                return;
              }
            }
          } catch {
            // Non-blocking
          } finally {
            set({ authInitialized: true });
            inFlightRestorePromise = null;
          }
        })();
        return inFlightRestorePromise;
      },

      logout: async () => {
        try {
          await fetch('/api/auth/logout', {
            method: 'POST',
            credentials: 'include',
            headers: buildAuthHeaders(get().sessionToken),
          });
        } catch {
          // Ignore network errors
        }
        try {
          await signOut(auth);
        } catch {
          // Ignore if non-Firebase session
        }
        get().setAuth(null, null);
      },

      logoutAll: async (keepCurrent = false) => {
        try {
          const res = await fetch('/api/auth/logout-all', {
            method: 'POST',
            credentials: 'include',
            headers: buildAuthHeaders(get().sessionToken, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({ keepCurrent }),
          });
          if (!res.ok) return false;
          if (!keepCurrent) {
            try {
              await signOut(auth);
            } catch {
              // Non-blocking
            }
            get().setAuth(null, null);
          }
          return true;
        } catch {
          return false;
        }
      },

      toggleWishlist: async (productId, addedPrice) => {
        const prevIds = get().wishlistIds;
        const prevPrices = get().wishlistAddedPrices;
        const exists = prevIds.includes(productId);
        const nextIds = exists
          ? prevIds.filter((id) => id !== productId)
          : [...prevIds, productId];

        const nextPrices = { ...prevPrices };
        if (exists) {
          delete nextPrices[productId];
        } else if (addedPrice && addedPrice > 0) {
          nextPrices[productId] = addedPrice;
        }

        set({ wishlistIds: nextIds, wishlistAddedPrices: nextPrices });
        get().pushToast(
          exists ? 'Removed from wishlist' : 'Saved to wishlist',
          exists ? 'info' : 'success'
        );

        const token = get().sessionToken;
        if (!token) return;

        try {
          const res = await fetch('/api/wishlist/toggle', {
            method: 'POST',
            credentials: 'include',
            headers: buildAuthHeaders(token, { 'Content-Type': 'application/json' }),
            body: JSON.stringify({ productId, addedPrice }),
          });
          if (!res.ok) {
            set({ wishlistIds: prevIds, wishlistAddedPrices: prevPrices });
            get().pushToast('Could not update wishlist.', 'error');
            return;
          }
          const data = await res.json();
          if (Array.isArray(data.productIds)) {
            set({ wishlistIds: data.productIds });
          }
        } catch {
          // Keep optimistic wishlist offline
        }
      },

      setWishlistIds: (ids) => set({ wishlistIds: ids }),

      addRecentSearch: (query) => {
        const clean = query.trim();
        if (!clean || clean.length < 2) return;
        const current = get().recentSearches.filter(
          (item) => item.toLowerCase() !== clean.toLowerCase()
        );
        set({ recentSearches: [clean, ...current].slice(0, 5) });
      },

      clearRecentSearches: () => set({ recentSearches: [] }),

      setLang: (lang) => set({ lang }),

      acceptCookies: () =>
        set({
          cookieAccepted: true,
          cookieConsent: {
            status: 'accepted',
            necessary: true,
            analytics: true,
            marketing: true,
          },
        }),

      setCookieConsent: (next) =>
        set({
          cookieAccepted: true,
          cookieConsent: {
            necessary: true,
            status: next.status,
            analytics: next.analytics,
            marketing: next.marketing,
          },
        }),

      dismissAnnouncement: () => set({ announcementDismissed: true }),

      dismissNewsletter: () => set({ newsletterDismissed: true }),

      setCartOpen: (cartOpen, opener) => {
        if (cartOpen && opener) {
          set({ cartOpen: true, cartOpenerEl: opener });
        } else {
          set({ cartOpen });
        }
      },

      setSearchOpen: (searchOpen) => set({ searchOpen }),

      setAuth: (user, sessionToken) => {
        if (!user || !sessionToken) {
          set({
            user: null,
            sessionToken: null,
            cartOwnerUserId: null,
            cart: [],
            coupon: null,
            cartGiftWrap: false,
            cartGiftMessage: '',
            cartOrderNote: '',
            cartNotices: [],
            wishlistIds: [],
          });
          return;
        }
        set({ user, sessionToken, authInitialized: true });
      },

      pushToast: (message, tone = 'info') => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        set({ toasts: [...get().toasts.slice(-3), { id, message, tone }] });
        setTimeout(() => {
          get().dismissToast(id);
        }, 3600);
      },

      dismissToast: (id) => {
        set({ toasts: get().toasts.filter((t) => t.id !== id) });
      },
    }),
    {
      name: 'rana-aachar-store',
      partialize: (state) => ({
        cart: state.cart,
        coupon: state.coupon,
        wishlistIds: state.wishlistIds,
        wishlistAddedPrices: state.wishlistAddedPrices,
        cartGiftWrap: state.cartGiftWrap,
        cartGiftMessage: state.cartGiftMessage,
        cartOrderNote: state.cartOrderNote,
        cartOwnerUserId: state.cartOwnerUserId,
        recentSearches: state.recentSearches,
        lang: state.lang,
        cookieAccepted: state.cookieAccepted,
        cookieConsent: state.cookieConsent,
        announcementDismissed: state.announcementDismissed,
        newsletterDismissed: state.newsletterDismissed,
      }),
    }
  )
);

export function initCrossTabStoreSync(): () => void {
  if (typeof window === 'undefined') return () => {};
  const onStorage = (event: StorageEvent) => {
    if (event.key === 'rana-aachar-store') {
      void useStore.persist.rehydrate();
    }
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}
