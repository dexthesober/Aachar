import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  Heart,
  RotateCcw,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { useHasHydrated } from '../hooks/useHasHydrated';
import { getDefaultVariant, type ProductDTO } from '../lib/catalog';
import { t } from '../lib/i18n';
import { calculateCart, DEFAULT_MAX_QTY_PER_ORDER, formatINR } from '../lib/pricing';
import { useStore } from '../store/useStore';
import { QuantityStepper, Skeleton } from './ui/index';

interface CartDrawerProps {
  onNavigate: (path: string) => void;
  bestsellers?: ProductDTO[];
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  onNavigate,
  bestsellers = [],
}) => {
  const hydrated = useHasHydrated();
  const reduceMotion = useReducedMotion();
  const {
    cart,
    coupon,
    cartOpen,
    cartOpenerEl,
    cartNotices,
    lastRemovedItem,
    lang,
    setCartOpen,
    addToCart,
    updateQty,
    removeFromCart,
    undoRemove,
    saveForLater,
    applyCouponCode,
    removeCouponCode,
    clearCartNotices,
    pushToast,
  } = useStore();

  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState('');
  const [couponLoading, setCouponLoading] = useState(false);
  const [liveStatus, setLiveStatus] = useState('');
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);
  const fallbackOpenerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!cartOpen) return;
    if (!cartOpenerEl && document.activeElement instanceof HTMLElement) {
      fallbackOpenerRef.current = document.activeElement;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = window.setTimeout(() => {
      closeBtnRef.current?.focus();
    }, 40);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleClose();
        return;
      }
      if (e.key === 'Tab' && drawerRef.current) {
        const focusable = Array.from(
          drawerRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [cartOpen]);

  const handleClose = () => {
    setCartOpen(false);
    const opener = cartOpenerEl || fallbackOpenerRef.current;
    if (opener && opener.isConnected) {
      window.setTimeout(() => opener.focus(), 60);
    }
    fallbackOpenerRef.current = null;
  };

  const safeCart = hydrated ? cart : [];
  const totalCount = safeCart.reduce((s, i) => s + i.quantity, 0);

  const pricing = calculateCart(
    safeCart.map((c) => ({
      productId: c.productId,
      variantId: c.variantId,
      categoryId: c.categoryId,
      unitPrice: c.price,
      mrp: c.mrp,
      quantity: c.quantity,
      gstRate: c.gstRate,
    })),
    coupon ? { ...coupon, active: coupon.active ?? true } : null,
    null,
    'razorpay',
    { shippingMethod: 'standard' }
  );

  const handleApplyCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponError('Enter a promo code first.');
      return;
    }
    setCouponError('');
    setCouponLoading(true);
    try {
      const res = await applyCouponCode(code);
      if (!res.ok) {
        setCouponError(res.reason || 'Invalid coupon code.');
        setLiveStatus(res.reason || 'Invalid coupon code.');
        return;
      }
      setCouponInput('');
      setLiveStatus(`Applied coupon ${code}.`);
      pushToast(`Applied ${code} to your bag`, 'success');
    } finally {
      setCouponLoading(false);
    }
  };

  const suggestedBestsellers = bestsellers
    .filter((p) => p.variants.some((v) => v.active && v.stock > 0))
    .slice(0, 3);

  return (
    <AnimatePresence>
      {cartOpen && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Shopping Bag"
        >
          <motion.div
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={handleClose}
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
          />

          <motion.aside
            ref={drawerRef}
            initial={reduceMotion ? false : { x: '100%' }}
            animate={{ x: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { x: '100%' }}
            transition={reduceMotion ? { duration: 0.1 } : { type: 'spring', damping: 28, stiffness: 280 }}
            className="relative z-10 flex h-full w-full max-w-md flex-col bg-[#FAF9F6] shadow-2xl"
          >
            {/* Screen-reader live region */}
            <div className="sr-only" aria-live="polite" aria-atomic="true">
              {liveStatus}
            </div>

            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#D8C7FA] px-5 py-4">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-[#6C42B8]" />
                <h2 className="font-serif text-lg font-semibold text-[#0B0A0F]">
                  Your Pantry Bag ({totalCount})
                </h2>
              </div>
              <button
                ref={closeBtnRef}
                type="button"
                onClick={handleClose}
                aria-label="Close bag"
                className="inline-flex h-10 w-10 items-center justify-center rounded-md text-[#4A435C] hover:bg-[#F4F1EB] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Free Shipping Progress */}
            <div className="border-b border-[#D8C7FA] bg-[#F4F1EB] px-5 py-3">
              <div className="flex items-center gap-2 text-xs font-medium text-[#0B0A0F]">
                <Truck className="h-4 w-4 shrink-0 text-[#6C42B8]" />
                {pricing.freeShippingViaCoupon ? (
                  <span className="text-[#6C42B8]">
                    Free Pan-India shipping unlocked with <strong>{coupon?.code}</strong>!
                  </span>
                ) : pricing.amountToFreeShipping > 0 ? (
                  <span>
                    Add{' '}
                    <strong className="font-mono tabular-nums">
                      {formatINR(pricing.amountToFreeShipping)}
                    </strong>{' '}
                    more for free pan-India delivery
                  </span>
                ) : (
                  <span className="text-[#6C42B8]">
                    Unlocked free standard shipping across India
                  </span>
                )}
              </div>
              <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#D8C7FA]">
                <div
                  className="h-full bg-[#6C42B8] transition-all duration-300"
                  style={{ width: `${pricing.freeShippingProgressPct}%` }}
                />
              </div>
            </div>

            {/* Notices / Undo Bars */}
            {cartNotices.length > 0 && (
              <div className="border-b border-[#B896FA]/30 bg-[#FAF9F6] px-5 py-2.5 text-xs text-[#4C2889]">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    {cartNotices.slice(0, 2).map((notice, i) => (
                      <p key={i} className="flex items-center gap-1.5">
                        <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#B896FA]" />
                        <span>{notice}</span>
                      </p>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={clearCartNotices}
                    className="shrink-0 font-semibold underline hover:text-[#0B0A0F]"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {lastRemovedItem && (
              <div className="flex items-center justify-between gap-2 border-b border-[#D8C7FA] bg-[#0B0A0F] px-5 py-2 text-xs text-[#FAF9F6]">
                <span className="truncate">
                  Removed {lastRemovedItem.name} ({lastRemovedItem.weightLabel})
                </span>
                <button
                  type="button"
                  onClick={() => void undoRemove()}
                  className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#D6C2FF] hover:underline"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Undo</span>
                </button>
              </div>
            )}

            {/* Items Body */}
            <div className="flex-1 overflow-y-auto px-5 py-4">
              {!hydrated ? (
                <div className="space-y-3" aria-label="Loading pantry bag">
                  <Skeleton className="h-24 w-full rounded-lg" />
                  <Skeleton className="h-24 w-full rounded-lg" />
                </div>
              ) : safeCart.length === 0 ? (
                <div className="flex flex-col py-6 text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#F4F1EB]">
                    <ShoppingBag className="h-7 w-7 text-[#4A435C]" aria-hidden="true" />
                  </div>
                  <p className="mt-3 font-serif text-lg font-semibold text-[#0B0A0F]">
                    {t(lang, 'emptyCart')}
                  </p>
                  <p className="mt-1 text-xs text-[#4A435C]">
                    Explore sun-cured mango, garlic, and zero-oil lemon jars.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      onNavigate('/shop');
                    }}
                    className="mx-auto mt-4 rounded-md bg-[#6C42B8] px-5 py-2.5 text-xs font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
                  >
                    Browse All Pickles
                  </button>

                  {suggestedBestsellers.length > 0 && (
                    <div className="mt-7 border-t border-[#D8C7FA] pt-5 text-left">
                      <p className="mb-3 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#4A435C]">
                        <Sparkles className="h-3.5 w-3.5 text-[#B896FA]" />
                        <span>Popular Pantry Jars</span>
                      </p>
                      <div className="space-y-2.5">
                        {suggestedBestsellers.map((prod) => {
                          const v = getDefaultVariant(prod);
                          if (!v) return null;
                          return (
                            <div
                              key={prod.id}
                              className="flex items-center justify-between gap-2.5 rounded-lg border border-[#D8C7FA] bg-white p-2.5"
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <img
                                  src={prod.images[0] || ''}
                                  alt={prod.name}
                                  className="h-12 w-12 shrink-0 rounded object-cover bg-[#F4F1EB]"
                                />
                                <div className="min-w-0">
                                  <p className="truncate font-serif text-xs font-semibold text-[#0B0A0F]">
                                    {lang === 'hi' ? prod.nameHi : prod.name}
                                  </p>
                                  <p className="font-mono text-[11px] text-[#4A435C] tabular-nums">
                                    {v.weightLabel} · {formatINR(v.price)}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  void addToCart({
                                    productId: prod.id,
                                    variantId: v.id,
                                    categoryId: prod.categoryId,
                                    name: prod.name,
                                    nameHi: prod.nameHi,
                                    slug: prod.slug,
                                    weightLabel: v.weightLabel,
                                    sku: v.sku,
                                    price: v.price,
                                    mrp: v.mrp,
                                    gstRate: prod.gstRate,
                                    image: prod.images[0] || '',
                                    maxStock: v.stock,
                                  })
                                }
                                className="shrink-0 rounded border border-[#6C42B8] px-2.5 py-1.5 text-[11px] font-semibold text-[#6C42B8] hover:bg-[#6C42B8] hover:text-white transition-colors"
                              >
                                + Add
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <ul className="space-y-3.5">
                  {safeCart.map((item) => {
                    const effectiveMax = Math.min(
                      item.maxStock,
                      item.maxPerOrder ?? DEFAULT_MAX_QTY_PER_ORDER
                    );
                    const atLimit = item.quantity >= effectiveMax;
                    return (
                      <li
                        key={item.variantId}
                        className="rounded-lg border border-[#D8C7FA] bg-white p-3"
                      >
                        <div className="flex gap-3">
                          <img
                            src={item.image}
                            alt={item.name}
                            referrerPolicy="no-referrer"
                            className="h-20 w-20 shrink-0 rounded-md object-cover bg-[#F4F1EB]"
                          />
                          <div className="flex min-w-0 flex-1 flex-col justify-between">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <a
                                  href={`/product/${item.slug}`}
                                  onClick={(e) => {
                                    e.preventDefault();
                                    handleClose();
                                    onNavigate(`/product/${item.slug}`);
                                  }}
                                  className="line-clamp-1 font-serif text-sm font-semibold text-[#0B0A0F] hover:text-[#6C42B8]"
                                >
                                  {lang === 'hi' ? item.nameHi : item.name}
                                </a>
                                <p className="text-xs text-[#4A435C]">
                                  Pack: {item.weightLabel} ·{' '}
                                  <span className="font-mono font-medium text-[#0B0A0F]">
                                    {formatINR(item.price)}
                                  </span>
                                  {item.mrp > item.price && (
                                    <span className="ml-1.5 font-mono text-[11px] text-[#4A435C] line-through">
                                      {formatINR(item.mrp)}
                                    </span>
                                  )}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  void removeFromCart(item.variantId);
                                  setLiveStatus(`Removed ${item.name} from bag.`);
                                }}
                                aria-label={`Remove ${item.name}`}
                                className="p-1 text-[#4A435C] hover:text-[#6C42B8]"
                              >
                                <Trash2 className="h-4 w-4" aria-hidden="true" />
                              </button>
                            </div>

                            <div className="mt-2 flex items-center justify-between gap-2">
                              <QuantityStepper
                                size="sm"
                                min={0}
                                max={effectiveMax}
                                value={item.quantity}
                                itemName={item.name}
                                onChange={(nextQty) => {
                                  void updateQty(item.variantId, nextQty);
                                  setLiveStatus(`Updated ${item.name} quantity to ${nextQty}.`);
                                }}
                              />
                              <span className="font-mono text-sm font-semibold text-[#0B0A0F] tabular-nums">
                                {formatINR(item.price * item.quantity)}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="mt-2 flex items-center justify-between border-t border-[#F4F1EB] pt-2 text-[11px]">
                          <button
                            type="button"
                            onClick={() => void saveForLater(item.variantId)}
                            className="inline-flex items-center gap-1 font-medium text-[#4A435C] hover:text-[#6C42B8]"
                          >
                            <Heart className="h-3 w-3" />
                            <span>Save for later</span>
                          </button>
                          {atLimit ? (
                            <span className="font-medium text-[#B896FA]">
                              {item.maxStock <= (item.maxPerOrder ?? DEFAULT_MAX_QTY_PER_ORDER)
                                ? `Only ${item.maxStock} left in stock`
                                : `Max ${DEFAULT_MAX_QTY_PER_ORDER} per order`}
                            </span>
                          ) : item.priceChangedFrom ? (
                            <span className="font-medium text-[#6C42B8]">
                              Price updated from {formatINR(item.priceChangedFrom)}
                            </span>
                          ) : null}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {/* Footer Summary */}
            {hydrated && safeCart.length > 0 && (
              <div className="space-y-3 border-t border-[#D8C7FA] bg-white px-5 py-4">
                <div>
                  <form onSubmit={handleApplyCoupon} className="flex gap-2">
                    <label htmlFor="drawer-coupon" className="sr-only">
                      Coupon code
                    </label>
                    <input
                      id="drawer-coupon"
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(e.target.value);
                        if (couponError) setCouponError('');
                      }}
                      placeholder="Promo code (e.g. RANA10)"
                      className="h-9 flex-1 rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3 text-xs uppercase"
                    />
                    <button
                      type="submit"
                      disabled={couponLoading}
                      className="h-9 rounded-md border border-[#0B0A0F] px-3 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB] disabled:opacity-60"
                    >
                      {couponLoading ? '...' : 'Apply'}
                    </button>
                  </form>
                  {couponError && (
                    <p className="mt-1 text-[11px] font-medium text-[#6C42B8]">{couponError}</p>
                  )}
                  {coupon && (
                    <div className="mt-1.5 flex items-center justify-between rounded bg-[#EFE8FF] px-2.5 py-1 text-xs text-[#6C42B8]">
                      <span className="inline-flex items-center gap-1">
                        <Tag className="h-3 w-3" />
                        <strong>{coupon.code}</strong> applied
                      </span>
                      <button
                        type="button"
                        onClick={() => void removeCouponCode()}
                        className="text-[#6C42B8] underline"
                      >
                        Remove
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-1 text-xs text-[#4A435C] tabular-nums">
                  {pricing.totalSavings > 0 && (
                    <div className="flex justify-between font-medium text-[#6C42B8]">
                      <span>Total Savings</span>
                      <span className="font-mono">{formatINR(pricing.totalSavings)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>Subtotal</span>
                    <span className="font-mono text-[#0B0A0F]">{formatINR(pricing.subtotal)}</span>
                  </div>
                  {pricing.couponDiscount > 0 && (
                    <div className="flex justify-between text-[#6C42B8]">
                      <span>Coupon ({coupon?.code})</span>
                      <span className="font-mono">-{formatINR(pricing.couponDiscount)}</span>
                    </div>
                  )}
                  <div className="flex justify-between">
                    <span>{pricing.taxLabel}</span>
                    <span className="font-mono">{formatINR(pricing.gstAmount)}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Standard Shipping</span>
                    <span className="font-mono">
                      {pricing.shippingFee === 0 ? 'FREE' : formatINR(pricing.shippingFee)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[#D8C7FA] pt-2 text-sm font-semibold text-[#0B0A0F]">
                    <span>Estimated Total</span>
                    <span className="font-mono">{formatINR(pricing.grandTotal)}</span>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      onNavigate('/cart');
                    }}
                    className="inline-flex h-10 items-center justify-center gap-1 rounded-md border border-[#D8C7FA] text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
                  >
                    <Bookmark className="h-3.5 w-3.5" />
                    <span>View Full Cart</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      handleClose();
                      onNavigate('/checkout');
                    }}
                    className="h-10 rounded-md bg-[#6C42B8] text-xs font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
                  >
                    {t(lang, 'checkoutNow')}
                  </button>
                </div>
              </div>
            )}
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  );
};
