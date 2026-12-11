import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Gift,
  Heart,
  Lock,
  MapPin,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Tag,
  Trash2,
  Truck,
} from 'lucide-react';
import { siteConfig } from '../config/site';
import { useHasHydrated } from '../hooks/useHasHydrated';
import { getDefaultVariant, type ProductDTO } from '../lib/catalog';
import { t } from '../lib/i18n';
import {
  calculateCart,
  DEFAULT_MAX_QTY_PER_ORDER,
  formatINR,
  type CartCalculationResult,
} from '../lib/pricing';
import { useStore } from '../store/useStore';
import { ProductCarousel } from '../components/home/ProductCarousel';
import { Breadcrumbs } from '../components/shared/Breadcrumbs';
import { Skeleton } from '../components/ui/index';

interface CartPageProps {
  onNavigate: (path: string) => void;
  catalogProducts?: ProductDTO[];
}

interface PublicOffer {
  code: string;
  description: string;
  type: string;
  value: number;
  minCartValue: number;
  maxDiscount: number | null;
  firstOrderOnly: boolean;
}

export const CartPage: React.FC<CartPageProps> = ({
  onNavigate,
  catalogProducts = [],
}) => {
  const hydrated = useHasHydrated();
  const {
    cart,
    coupon,
    cartGiftWrap,
    cartGiftMessage,
    cartOrderNote,
    cartNotices,
    lastRemovedItem,
    lang,
    addToCart,
    updateQty,
    changeCartVariant,
    removeFromCart,
    undoRemove,
    saveForLater,
    applyCouponCode,
    removeCouponCode,
    setCartOptions,
    clearCartNotices,
    revalidateCartOnLoad,
    pushToast,
  } = useStore();

  const [couponInput, setCouponInput] = useState('');
  const [couponError, setCouponError] = useState('');
  const [applyingCoupon, setApplyingCoupon] = useState(false);
  const [publicOffers, setPublicOffers] = useState<PublicOffer[]>([]);
  const [offersOpen, setOffersOpen] = useState(true);

  // Pincode shipping & GST estimator
  const [pincode, setPincode] = useState('');
  const [estimatingShip, setEstimatingShip] = useState(false);
  const [estimateError, setEstimateError] = useState('');
  const [shippingEstimate, setShippingEstimate] = useState<{
    pincode: string;
    city: string;
    state: string;
    deliveryDays: number;
    codAvailable: boolean;
    pricing: CartCalculationResult;
  } | null>(null);

  // Local editable notes synced to server on blur / save
  const [giftWrapLocal, setGiftWrapLocal] = useState(cartGiftWrap);
  const [giftMsgLocal, setGiftMsgLocal] = useState(cartGiftMessage);
  const [orderNoteLocal, setOrderNoteLocal] = useState(cartOrderNote);
  const [liveAnnouncement, setLiveAnnouncement] = useState('');

  useEffect(() => {
    setGiftWrapLocal(cartGiftWrap);
    setGiftMsgLocal(cartGiftMessage);
    setOrderNoteLocal(cartOrderNote);
  }, [cartGiftWrap, cartGiftMessage, cartOrderNote]);

  // Revalidate cart items + load public coupons on mount
  useEffect(() => {
    if (!hydrated) return;
    void revalidateCartOnLoad(shippingEstimate?.pincode);
    fetch('/api/coupons/public')
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.coupons) setPublicOffers(data.coupons);
      })
      .catch(() => {});
  }, [hydrated]);

  // Re-estimate when cart or coupon changes if user already entered a pincode
  useEffect(() => {
    if (!shippingEstimate?.pincode || cart.length === 0) return;
    void runPincodeEstimate(shippingEstimate.pincode, true);
  }, [cart, coupon?.code]);

  const localPricing = calculateCart(
    cart.map((c) => ({
      productId: c.productId,
      variantId: c.variantId,
      categoryId: c.categoryId,
      unitPrice: c.price,
      mrp: c.mrp,
      quantity: c.quantity,
      gstRate: c.gstRate,
    })),
    coupon ? { ...coupon, active: coupon.active ?? true } : null,
    shippingEstimate
      ? {
          pincode: shippingEstimate.pincode,
          state: shippingEstimate.state,
          city: shippingEstimate.city,
        }
      : null,
    'razorpay',
    { shippingMethod: 'standard' }
  );

  const pricing = shippingEstimate?.pricing ?? localPricing;

  const runPincodeEstimate = async (pin: string, silent = false) => {
    const clean = pin.replace(/\D/g, '').slice(0, 6);
    if (clean.length !== 6) {
      if (!silent) setEstimateError('Enter a valid 6-digit Indian pincode.');
      return;
    }
    if (!silent) setEstimatingShip(true);
    setEstimateError('');
    try {
      const res = await fetch('/api/cart/estimate-shipping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pincode: clean,
          shippingMethod: 'standard',
          paymentMethod: 'razorpay',
          items: cart.map((c) => ({
            productId: c.productId,
            variantId: c.variantId,
            quantity: c.quantity,
          })),
          couponCode: coupon?.code ?? null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setEstimateError(data.error || 'Delivery unavailable for this pincode.');
        setShippingEstimate(null);
        return;
      }
      setShippingEstimate(data);
      setLiveAnnouncement(`Estimated delivery to ${data.city}, ${data.state} in ${data.deliveryDays} days.`);
    } catch {
      if (!silent) setEstimateError('Could not check pincode right now.');
    } finally {
      if (!silent) setEstimatingShip(false);
    }
  };

  const handleApplyCoupon = async (codeToApply: string) => {
    const code = codeToApply.trim().toUpperCase();
    if (!code) {
      setCouponError('Please enter a coupon code.');
      return;
    }
    setCouponError('');
    setApplyingCoupon(true);
    try {
      const res = await applyCouponCode(code);
      if (!res.ok) {
        setCouponError(res.reason || 'This coupon cannot be applied to your bag.');
        setLiveAnnouncement(res.reason || 'Coupon ineligible.');
        return;
      }
      setCouponInput('');
      setLiveAnnouncement(`Coupon ${code} applied.`);
      pushToast(`Applied ${code} to your bag`, 'success');
    } finally {
      setApplyingCoupon(false);
    }
  };

  const cartProductIds = useMemo(() => new Set(cart.map((c) => c.productId)), [cart]);

  const freeShippingUpsells = useMemo(() => {
    if (pricing.amountToFreeShipping <= 0 || catalogProducts.length === 0) return [];
    return catalogProducts
      .filter((p) => !cartProductIds.has(p.id) && p.variants.some((v) => v.active && v.stock > 0))
      .sort((a, b) => {
        const va = getDefaultVariant(a)?.price ?? 999;
        const vb = getDefaultVariant(b)?.price ?? 999;
        return va - vb;
      })
      .slice(0, 3);
  }, [pricing.amountToFreeShipping, catalogProducts, cartProductIds]);

  const recommendedProducts = useMemo(() => {
    return catalogProducts
      .filter((p) => !cartProductIds.has(p.id))
      .slice(0, 8);
  }, [catalogProducts, cartProductIds]);

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-6">
        <Skeleton className="h-10 w-64" />
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-4">
            <Skeleton className="h-32 w-full rounded-xl" />
            <Skeleton className="h-32 w-full rounded-xl" />
          </div>
          <div className="lg:col-span-4">
            <Skeleton className="h-96 w-full rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (cart.length === 0) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <div className="mx-auto max-w-2xl rounded-2xl border border-[#D8C7FA] bg-white p-10 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#F4F1EB]">
            <ShoppingBag className="h-8 w-8 text-[#6D6482]" />
          </div>
          <h1 className="mt-4 font-serif text-3xl font-bold text-[#0B0A0F]">
            {t(lang, 'emptyCart')}
          </h1>
          <p className="mt-2 text-sm text-[#4A435C]">
            Pick your favourite sun-cured mango, garlic, or oil-free nimbu jars to get started.
          </p>
          {lastRemovedItem && (
            <button
              type="button"
              onClick={() => void undoRemove()}
              className="mt-4 inline-flex items-center gap-1.5 rounded-md border border-[#0B0A0F] px-4 py-2 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Undo remove {lastRemovedItem.name}</span>
            </button>
          )}
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/shop')}
              className="rounded-md bg-[#6C42B8] px-6 py-3 text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
            >
              Explore All Pickles
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/wishlist')}
              className="rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-6 py-3 text-sm font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
            >
              View Saved Wishlist
            </button>
          </div>
        </div>

        {recommendedProducts.length > 0 && (
          <section className="mt-14 border-t border-[#D8C7FA] pt-10">
            <div className="mb-6">
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
                Curated From Jaipur
              </p>
              <h2 className="mt-1 font-serif text-2xl font-bold text-[#0B0A0F]">
                You May Also Like
              </h2>
              <p className="mt-1 text-sm text-[#4A435C]">
                Freshly sun-cured jars straight from our Jaipur courtyard
              </p>
            </div>
            <ProductCarousel
              products={recommendedProducts}
              onNavigate={onNavigate}
              ariaLabel="Recommended pickles"
            />
          </section>
        )}
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 pb-28 sm:px-6 lg:px-8 lg:pb-12">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {liveAnnouncement}
      </div>

      <Breadcrumbs items={[{ label: 'Pantry Bag' }]} onNavigate={onNavigate} />

      <div className="mt-3 mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-serif text-3xl font-bold text-[#0B0A0F]">
            Your Pantry Bag ({cart.reduce((s, i) => s + i.quantity, 0)}{' '}
            {cart.reduce((s, i) => s + i.quantity, 0) === 1 ? 'jar' : 'jars'})
          </h1>
          <p className="mt-1 text-sm text-[#4A435C]">
            Small-batch glass &amp; travel-safe stoneware jars packed fresh in Jaipur
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigate('/shop')}
          className="text-xs font-semibold text-[#6C42B8] hover:underline"
        >
          + Continue Shopping
        </button>
      </div>

      {/* Notices & Undo Bar */}
      {cartNotices.length > 0 && (
        <div
          role="status"
          className="mb-4 flex items-start justify-between gap-3 rounded-lg border border-[#B896FA]/40 bg-[#FAF9F6] p-3.5 text-xs text-[#4C2889]"
        >
          <div className="space-y-1">
            {cartNotices.map((msg, idx) => (
              <p key={idx} className="flex items-center gap-1.5 font-medium">
                <AlertCircle className="h-4 w-4 shrink-0 text-[#B896FA]" />
                <span>{msg}</span>
              </p>
            ))}
          </div>
          <button
            type="button"
            onClick={clearCartNotices}
            className="shrink-0 font-semibold underline"
          >
            Dismiss
          </button>
        </div>
      )}

      {lastRemovedItem && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-lg bg-[#0B0A0F] px-4 py-2.5 text-xs text-[#FAF9F6]">
          <span>
            Removed <strong>{lastRemovedItem.name}</strong> ({lastRemovedItem.weightLabel}) from your bag.
          </span>
          <button
            type="button"
            onClick={() => void undoRemove()}
            className="inline-flex items-center gap-1 rounded border border-[#D6C2FF]/50 px-2.5 py-1 font-semibold text-[#D6C2FF] hover:bg-white/10"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Undo</span>
          </button>
        </div>
      )}

      {/* Free Shipping Banner */}
      <div className="mb-6 rounded-xl border border-[#D8C7FA] bg-[#F4F1EB] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-medium text-[#0B0A0F]">
          <div className="flex items-center gap-2">
            <Truck className="h-4 w-4 text-[#6C42B8]" />
            {pricing.freeShippingViaCoupon ? (
              <span className="text-[#6C42B8]">
                Free Pan-India shipping unlocked with coupon <strong>{coupon?.code}</strong>!
              </span>
            ) : pricing.amountToFreeShipping > 0 ? (
              <span>
                Add{' '}
                <strong className="font-mono text-[#6C42B8] tabular-nums">
                  {formatINR(pricing.amountToFreeShipping)}
                </strong>{' '}
                more to unlock FREE pan-India shipping (above {formatINR(pricing.freeShippingThreshold)}).
              </span>
            ) : (
              <span className="text-[#6C42B8]">
                Your order qualifies for FREE standard shipping across India.
              </span>
            )}
          </div>
          <span className="font-mono text-xs text-[#4A435C] tabular-nums">
            {pricing.freeShippingProgressPct}%
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#D8C7FA]">
          <div
            className="h-full bg-[#6C42B8] transition-all duration-300"
            style={{ width: `${pricing.freeShippingProgressPct}%` }}
          />
        </div>

        {/* Free-shipping upsell jars */}
        {freeShippingUpsells.length > 0 && (
          <div className="mt-3.5 border-t border-[#D8C7FA] pt-3">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-[#0B0A0F]">
              <Sparkles className="h-3.5 w-3.5 text-[#B896FA]" />
              <span>Quick Add-ons to Unlock Free Shipping</span>
            </p>
            <div className="grid gap-2 sm:grid-cols-3">
              {freeShippingUpsells.map((prod) => {
                const v = getDefaultVariant(prod);
                if (!v) return null;
                return (
                  <div
                    key={prod.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[#D8C7FA] bg-white p-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <img
                        src={prod.images[0] || ''}
                        alt={prod.name}
                        className="h-10 w-10 shrink-0 rounded object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[#0B0A0F]">
                          {prod.name}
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
                      className="shrink-0 rounded bg-[#0B0A0F] px-2.5 py-1 text-[11px] font-semibold text-[#FAF9F6] hover:bg-[#6C42B8]"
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

      {/* Main 12-col Cart Grid */}
      <div className="grid gap-8 lg:grid-cols-12">
        {/* Left: Cart Items + Gift/Order Notes */}
        <div className="lg:col-span-8 min-w-0 space-y-5">
          <div className="space-y-4">
            {cart.map((item) => {
              const effectiveMax = Math.min(
                item.maxStock,
                item.maxPerOrder ?? DEFAULT_MAX_QTY_PER_ORDER
              );
              const atLimit = item.quantity >= effectiveMax;
              const catalogMatch = catalogProducts.find((p) => p.id === item.productId);
              const variants =
                item.availableVariants && item.availableVariants.length > 0
                  ? item.availableVariants
                  : (catalogMatch?.variants ?? []).filter((v) => v.active);

              return (
                <div
                  key={item.variantId}
                  className="rounded-xl border border-[#D8C7FA] bg-white p-4 sm:p-5"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex gap-4">
                      <a
                        href={`/product/${item.slug}`}
                        onClick={(e) => {
                          e.preventDefault();
                          onNavigate(`/product/${item.slug}`);
                        }}
                        className="shrink-0"
                      >
                        <img
                          src={item.image}
                          alt={item.name}
                          className="h-24 w-24 rounded-lg object-cover bg-[#F4F1EB]"
                        />
                      </a>
                      <div className="min-w-0 space-y-1.5">
                        <a
                          href={`/product/${item.slug}`}
                          onClick={(e) => {
                            e.preventDefault();
                            onNavigate(`/product/${item.slug}`);
                          }}
                          className="block font-serif text-lg font-semibold text-[#0B0A0F] hover:text-[#6C42B8]"
                        >
                          {lang === 'hi' ? item.nameHi : item.name}
                        </a>
                        <p className="font-mono text-xs text-[#4A435C] tabular-nums">
                          SKU {item.sku} · {formatINR(item.price)} / jar
                          {item.mrp > item.price && (
                            <span className="ml-2 text-[#6D6482] line-through">
                              MRP {formatINR(item.mrp)}
                            </span>
                          )}
                        </p>

                        {/* Pack Weight Switcher */}
                        {variants.length > 1 ? (
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            <label
                              htmlFor={`variant-${item.variantId}`}
                              className="text-xs font-medium text-[#4A435C]"
                            >
                              Pack size:
                            </label>
                            <select
                              id={`variant-${item.variantId}`}
                              value={item.variantId}
                              onChange={(e) => {
                                const nextId = Number(e.target.value);
                                void changeCartVariant(item.variantId, nextId);
                                setLiveAnnouncement(`Changed pack size for ${item.name}.`);
                              }}
                              className="h-8 rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-2.5 text-xs font-medium text-[#0B0A0F]"
                            >
                              {variants.map((v) => (
                                <option key={v.id} value={v.id} disabled={v.stock <= 0}>
                                  {v.weightLabel} — {formatINR(v.price)}
                                  {v.stock <= 0 ? ' (Out of stock)' : ''}
                                </option>
                              ))}
                            </select>
                          </div>
                        ) : (
                          <p className="text-xs text-[#4A435C]">Pack: {item.weightLabel}</p>
                        )}
                      </div>
                    </div>

                    {/* Quantity Stepper + Line Total */}
                    <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                      <span className="font-mono text-lg font-bold text-[#0B0A0F] tabular-nums">
                        {formatINR(item.price * item.quantity)}
                      </span>
                      <div className="inline-flex items-center rounded-md border border-[#D8C7FA]">
                        <button
                          type="button"
                          onClick={() => {
                            void updateQty(item.variantId, item.quantity - 1);
                            setLiveAnnouncement(
                              `Decreased quantity of ${item.name} to ${Math.max(0, item.quantity - 1)}.`
                            );
                          }}
                          aria-label={`Decrease quantity for ${item.name}`}
                          className="inline-flex h-10 w-10 items-center justify-center hover:bg-[#F4F1EB]"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-10 text-center font-mono text-sm font-semibold tabular-nums">
                          {item.quantity}
                        </span>
                        <button
                          type="button"
                          disabled={atLimit}
                          onClick={() => {
                            void updateQty(item.variantId, item.quantity + 1);
                            setLiveAnnouncement(
                              `Increased quantity of ${item.name} to ${item.quantity + 1}.`
                            );
                          }}
                          aria-label={`Increase quantity for ${item.name}`}
                          className="inline-flex h-10 w-10 items-center justify-center hover:bg-[#F4F1EB] disabled:opacity-40"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Row Actions & Inline Stock/Price Feedback */}
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#F4F1EB] pt-3 text-xs">
                    <div className="flex items-center gap-4">
                      <button
                        type="button"
                        onClick={() => {
                          void saveForLater(item.variantId);
                          setLiveAnnouncement(`Moved ${item.name} to wishlist.`);
                        }}
                        className="inline-flex items-center gap-1.5 font-semibold text-[#4A435C] hover:text-[#6C42B8]"
                      >
                        <Heart className="h-3.5 w-3.5" />
                        <span>Save for later</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void removeFromCart(item.variantId);
                          setLiveAnnouncement(`Removed ${item.name}.`);
                        }}
                        className="inline-flex items-center gap-1.5 font-medium text-[#6D6482] hover:text-[#6C42B8]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>

                    {atLimit && (
                      <span className="font-medium text-[#B896FA]">
                        {item.maxStock <= (item.maxPerOrder ?? DEFAULT_MAX_QTY_PER_ORDER)
                          ? `Maximum available stock (${item.maxStock} left)`
                          : `Limit of ${DEFAULT_MAX_QTY_PER_ORDER} jars per order reached`}
                      </span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Gift Wrap & Order Packing Notes */}
          <div className="rounded-xl border border-[#D8C7FA] bg-white p-5 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-[#F4F1EB] text-[#6C42B8]">
                  <Gift className="h-4.5 w-4.5" />
                </div>
                <div>
                  <label
                    htmlFor="cart-gift-toggle"
                    className="font-serif text-base font-bold text-[#0B0A0F] cursor-pointer"
                  >
                    Add Handcrafted Gift Wrap &amp; Handwritten Note
                  </label>
                  <p className="text-xs text-[#4A435C]">
                    Complimentary cotton-paper wrapping &amp; personal message card for loved ones
                  </p>
                </div>
              </div>
              <input
                id="cart-gift-toggle"
                type="checkbox"
                checked={giftWrapLocal}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setGiftWrapLocal(checked);
                  void setCartOptions({ giftWrap: checked });
                }}
                className="mt-1 h-5 w-5 accent-[#6C42B8] cursor-pointer"
              />
            </div>

            {giftWrapLocal && (
              <div>
                <label
                  htmlFor="cart-gift-msg"
                  className="mb-1 block text-xs font-semibold text-[#0B0A0F]"
                >
                  Gift Message (max 300 characters)
                </label>
                <input
                  id="cart-gift-msg"
                  maxLength={300}
                  value={giftMsgLocal}
                  onChange={(e) => setGiftMsgLocal(e.target.value)}
                  onBlur={() => void setCartOptions({ giftMessage: giftMsgLocal })}
                  placeholder="Warm Diwali & housewarming wishes from Jaipur..."
                  className="h-10 w-full rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3 text-sm"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="cart-order-note"
                className="mb-1 block text-xs font-semibold text-[#0B0A0F]"
              >
                Order Packing / Delivery Note (optional)
              </label>
              <textarea
                id="cart-order-note"
                rows={2}
                maxLength={400}
                value={orderNoteLocal}
                onChange={(e) => setOrderNoteLocal(e.target.value)}
                onBlur={() => void setCartOptions({ orderNote: orderNoteLocal })}
                placeholder="e.g. Double induction seal for international flight luggage..."
                className="w-full rounded-md border border-[#D8C7FA] bg-[#FAF9F6] p-3 text-sm"
              />
            </div>
          </div>
        </div>

        {/* Right: Sticky Desktop Summary */}
        <div className="lg:col-span-4 min-w-0">
          <div className="sticky top-24 space-y-4">
            {/* Total Savings Banner */}
            {pricing.totalSavings > 0 && (
              <div className="rounded-xl border border-[#6C42B8]/30 bg-[#EFE8FF] px-4 py-3 text-xs font-semibold text-[#3B1F73]">
                You&apos;re saving{' '}
                <span className="font-mono text-sm font-bold tabular-nums">
                  {formatINR(pricing.totalSavings)}
                </span>{' '}
                on this order
                {pricing.productDiscount > 0 ? ' (MRP markdowns' : ''}
                {pricing.couponDiscount > 0
                  ? `${pricing.productDiscount > 0 ? ' + ' : ' ('}coupon`
                  : ''}
                {pricing.freeShippingUnlocked && pricing.shippingFee === 0
                  ? `${pricing.productDiscount > 0 || pricing.couponDiscount > 0 ? ' + ' : ' ('}free delivery`
                  : ''}
                {pricing.productDiscount > 0 ||
                pricing.couponDiscount > 0 ||
                pricing.freeShippingUnlocked
                  ? ')'
                  : ''}
                !
              </div>
            )}

            <div className="rounded-xl border border-[#D8C7FA] bg-white p-6 space-y-5">
              <h2 className="font-serif text-xl font-bold text-[#0B0A0F]">Order Summary</h2>

              {/* Coupon Box + Tap-to-Apply Public Offers */}
              <div className="space-y-2.5">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleApplyCoupon(couponInput);
                  }}
                  className="space-y-1.5"
                >
                  <label htmlFor="cart-coupon" className="block text-xs font-semibold text-[#0B0A0F]">
                    Apply Promo Coupon (1 coupon per order)
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="cart-coupon"
                      value={couponInput}
                      onChange={(e) => {
                        setCouponInput(e.target.value);
                        if (couponError) setCouponError('');
                      }}
                      placeholder="Enter code"
                      className="h-10 min-w-0 flex-1 rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3 text-xs uppercase"
                    />
                    <button
                      type="submit"
                      disabled={applyingCoupon}
                      className="h-10 shrink-0 rounded-md bg-[#0B0A0F] px-4 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335] disabled:opacity-60"
                    >
                      {applyingCoupon ? '...' : 'Apply'}
                    </button>
                  </div>
                  {couponError && (
                    <p className="text-xs font-medium text-[#6C42B8]">{couponError}</p>
                  )}
                </form>

                {coupon && (
                  <div className="flex items-center justify-between rounded-md border border-[#6C42B8]/30 bg-[#EFE8FF] px-3 py-2 text-xs text-[#3B1F73]">
                    <div className="min-w-0">
                      <p className="font-semibold flex items-center gap-1">
                        <Tag className="h-3.5 w-3.5 shrink-0" />
                        <span>{coupon.code}</span>
                      </p>
                      <p className="truncate text-[11px] opacity-85">{coupon.description}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void removeCouponCode()}
                      className="ml-2 shrink-0 font-semibold text-[#6C42B8] underline"
                    >
                      Remove
                    </button>
                  </div>
                )}

                {publicOffers.length > 0 && (
                  <div className="rounded-lg border border-[#D8C7FA] bg-[#FAF9F6] p-3">
                    <button
                      type="button"
                      onClick={() => setOffersOpen((v) => !v)}
                      className="flex w-full items-center justify-between text-xs font-semibold text-[#0B0A0F]"
                    >
                      <span>Available Offers ({publicOffers.length})</span>
                      <span className="text-[#6C42B8]">{offersOpen ? 'Hide' : 'Show'}</span>
                    </button>
                    {offersOpen && (
                      <div className="mt-2.5 space-y-2 max-h-48 overflow-y-auto pr-1">
                        {publicOffers.map((offer) => {
                          const isApplied = coupon?.code === offer.code;
                          const unlocked = pricing.subtotal >= offer.minCartValue;
                          return (
                            <div
                              key={offer.code}
                              className="flex items-center justify-between gap-2 rounded border border-[#D8C7FA] bg-white px-2.5 py-2 text-[11px]"
                            >
                              <div className="min-w-0">
                                <p className="font-mono font-bold text-[#0B0A0F]">
                                  {offer.code}
                                </p>
                                <p className="text-[#4A435C] leading-snug">{offer.description}</p>
                              </div>
                              <button
                                type="button"
                                disabled={isApplied || applyingCoupon}
                                onClick={() => void handleApplyCoupon(offer.code)}
                                className={`shrink-0 rounded px-2 py-1 font-semibold ${
                                  isApplied
                                    ? 'bg-[#EFE8FF] text-[#6C42B8]'
                                    : unlocked
                                    ? 'border border-[#6C42B8] text-[#6C42B8] hover:bg-[#6C42B8] hover:text-white'
                                    : 'border border-[#D8C7FA] text-[#6D6482] hover:border-[#0B0A0F] hover:text-[#0B0A0F]'
                                }`}
                              >
                                {isApplied ? 'Applied' : 'Tap to apply'}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Pincode Shipping & Tax Estimator */}
              <div className="border-t border-[#D8C7FA] pt-4 space-y-2">
                <label
                  htmlFor="cart-pincode"
                  className="flex items-center gap-1.5 text-xs font-semibold text-[#0B0A0F]"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#6C42B8]" />
                  <span>Estimate Delivery &amp; GST by Pincode</span>
                </label>
                <div className="flex gap-2">
                  <input
                    id="cart-pincode"
                    inputMode="numeric"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => {
                      setPincode(e.target.value.replace(/\D/g, '').slice(0, 6));
                      if (estimateError) setEstimateError('');
                    }}
                    placeholder="e.g. 302001 or 400001"
                    className="h-9 min-w-0 flex-1 rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3 font-mono text-xs"
                  />
                  <button
                    type="button"
                    disabled={estimatingShip}
                    onClick={() => void runPincodeEstimate(pincode)}
                    className="h-9 shrink-0 rounded-md border border-[#0B0A0F] px-3 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
                  >
                    {estimatingShip ? '...' : 'Estimate'}
                  </button>
                </div>
                {estimateError && <p className="text-xs text-[#6C42B8]">{estimateError}</p>}
                {shippingEstimate && (
                  <p className="text-xs text-[#6C42B8]">
                    Delivery to <strong>{shippingEstimate.city}</strong> ({shippingEstimate.state}) in{' '}
                    <strong>{shippingEstimate.deliveryDays} days</strong> ·{' '}
                    {shippingEstimate.codAvailable ? 'COD Available' : 'Prepaid Only'}
                  </p>
                )}
              </div>

              {/* Authoritative Price & GST Breakup */}
              <div className="space-y-2 border-t border-[#D8C7FA] pt-4 text-sm text-[#4A435C] tabular-nums">
                {pricing.mrpTotal > pricing.subtotal && (
                  <div className="flex justify-between text-xs">
                    <span>Total MRP</span>
                    <span className="font-mono line-through">{formatINR(pricing.mrpTotal)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Bag Subtotal</span>
                  <span className="font-mono text-[#0B0A0F]">{formatINR(pricing.subtotal)}</span>
                </div>
                {pricing.couponDiscount > 0 && (
                  <div className="flex justify-between text-[#6C42B8]">
                    <span>Coupon ({coupon?.code})</span>
                    <span className="font-mono">-{formatINR(pricing.couponDiscount)}</span>
                  </div>
                )}
                <div className="flex justify-between text-xs">
                  <span>Taxable Value</span>
                  <span className="font-mono">{formatINR(pricing.taxableValue)}</span>
                </div>
                {pricing.isIntraState === true ? (
                  <div className="flex justify-between text-xs">
                    <span>Includes CGST + SGST (Rajasthan)</span>
                    <span className="font-mono">
                      {formatINR(pricing.cgstAmount)} + {formatINR(pricing.sgstAmount)}
                    </span>
                  </div>
                ) : (
                  <div className="flex justify-between text-xs">
                    <span>{pricing.taxLabel}</span>
                    <span className="font-mono">{formatINR(pricing.gstAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Standard Shipping</span>
                  <span className="font-mono">
                    {pricing.shippingFee === 0 ? 'FREE' : formatINR(pricing.shippingFee)}
                  </span>
                </div>
                <div className="flex justify-between border-t border-[#D8C7FA] pt-3 text-base font-bold text-[#0B0A0F]">
                  <span>Total Payable</span>
                  <span className="font-mono">{formatINR(pricing.grandTotal)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onNavigate('/checkout')}
                className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-md bg-[#6C42B8] text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
              >
                <Lock className="h-4 w-4" />
                <span>{t(lang, 'checkoutNow')}</span>
                <ArrowRight className="h-4 w-4" />
              </button>

              {/* Trust Badges & Payment Methods */}
              <div className="space-y-2.5 border-t border-[#F4F1EB] pt-3 text-center">
                <p className="flex items-center justify-center gap-1.5 text-xs text-[#4A435C]">
                  <ShieldCheck className="h-4 w-4 text-[#6C42B8]" />
                  <span>FSSAI {siteConfig.fssaiNumber} · Zero Preservatives · Leak-Lock Seal</span>
                </p>
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  {siteConfig.paymentMethods.map((method) => (
                    <span
                      key={method}
                      className="rounded border border-[#D8C7FA] bg-[#FAF9F6] px-2 py-0.5 font-mono text-[10px] font-semibold text-[#4A435C]"
                    >
                      {method}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Cross-sell Carousel */}
      {recommendedProducts.length > 0 && (
        <section className="mt-14 border-t border-[#D8C7FA] pt-10">
          <div className="mb-6">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
              Pair With Your Jars
            </p>
            <h2 className="mt-1 font-serif text-2xl font-bold text-[#0B0A0F]">
              You May Also Like
            </h2>
            <p className="mt-1 text-sm text-[#4A435C]">
              Complete your thali with sun-cured chutneys &amp; festive boxes
            </p>
          </div>
          <ProductCarousel
            products={recommendedProducts}
            onNavigate={onNavigate}
            ariaLabel="Recommended pairings"
          />
        </section>
      )}

      {/* Mobile Sticky Bottom Checkout Bar */}
      <div className="fixed inset-x-0 bottom-[var(--mobile-bottom-nav-h,0px)] z-30 border-t border-[#D8C7FA] bg-[#FAF9F6]/95 px-4 py-2.5 backdrop-blur-md shadow-[0_-4px_12px_rgba(11,10,15,0.08)] lg:hidden">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-medium text-[#4A435C]">Total Payable</p>
            <p className="font-mono text-base font-bold text-[#0B0A0F] tabular-nums">
              {formatINR(pricing.grandTotal)}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('/checkout')}
            className="inline-flex min-h-[44px] flex-1 max-w-[210px] items-center justify-center gap-1.5 rounded-md bg-[#6C42B8] px-4 text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
          >
            <span>Proceed to Checkout</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
