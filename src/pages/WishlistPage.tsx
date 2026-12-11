import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Heart,
  Share2,
  ShoppingBag,
  Sparkles,
  Trash2,
  TrendingDown,
} from 'lucide-react';
import { useHasHydrated } from '../hooks/useHasHydrated';
import type { HydratedWishlistItemDTO } from '../lib/data/cart';
import { formatINR } from '../lib/pricing';
import { buildAuthHeaders, useStore } from '../store/useStore';
import { Breadcrumbs } from '../components/shared/Breadcrumbs';
import { Badge, RatingStars, Skeleton, SpiceIndicator } from '../components/ui/index';

interface WishlistPageProps {
  onNavigate: (path: string) => void;
  shareToken?: string;
  shareIdsParam?: string;
  embedded?: boolean;
}

export const WishlistPage: React.FC<WishlistPageProps> = ({
  onNavigate,
  shareToken,
  shareIdsParam,
  embedded = false,
}) => {
  const hydrated = useHasHydrated();
  const {
    user,
    sessionToken,
    wishlistIds,
    wishlistAddedPrices,
    lang,
    toggleWishlist,
    addToCart,
    pushToast,
  } = useStore();

  const isSharedView = Boolean(shareToken || shareIdsParam);
  const [loading, setLoading] = useState(true);
  const [items, setItems] = useState<HydratedWishlistItemDTO[]>([]);
  const [ownerName, setOwnerName] = useState<string>('');
  const [selectedVariantByProd, setSelectedVariantByProd] = useState<Record<number, number>>({});
  const [copiedUrl, setCopiedUrl] = useState('');

  useEffect(() => {
    if (!hydrated) return;
    let active = true;
    setLoading(true);

    const load = async () => {
      try {
        if (shareToken) {
          const res = await fetch(`/api/wishlist/shared/${encodeURIComponent(shareToken)}`);
          if (!res.ok) throw new Error('Not found');
          const data = await res.json();
          if (!active) return;
          setOwnerName(data.ownerName || 'A Pickle Lover');
          setItems(data.items ?? []);
          return;
        }

        if (shareIdsParam) {
          const res = await fetch(`/api/wishlist?ids=${encodeURIComponent(shareIdsParam)}`);
          const data = await res.json();
          if (!active) return;
          setOwnerName('Shared');
          setItems(data.items ?? []);
          return;
        }

        if (sessionToken) {
          const res = await fetch('/api/wishlist', {
            credentials: 'include',
            headers: buildAuthHeaders(sessionToken),
          });
          const data = await res.json();
          if (!active) return;
          setItems(data.items ?? []);
          return;
        }

        if (wishlistIds.length === 0) {
          if (active) setItems([]);
          return;
        }
        const res = await fetch(`/api/wishlist?ids=${encodeURIComponent(wishlistIds.join(','))}`);
        const data = await res.json();
        if (!active) return;
        const hydratedItems = (data.items ?? []) as HydratedWishlistItemDTO[];
        // Apply guest price-drop snapshot if local addedPrice was captured
        setItems(
          hydratedItems.map((item) => {
            const snap = wishlistAddedPrices[item.productId];
            const current = item.defaultVariant?.price ?? 0;
            const drop = snap && current > 0 && snap > current ? snap - current : item.priceDroppedBy;
            return { ...item, addedPrice: snap ?? item.addedPrice, priceDroppedBy: drop };
          })
        );
      } catch {
        if (active) setItems([]);
      } finally {
        if (active) setLoading(false);
      }
    };

    void load();
    return () => {
      active = false;
    };
  }, [hydrated, shareToken, shareIdsParam, sessionToken, wishlistIds.join(',')]);

  const getActiveVariant = (item: HydratedWishlistItemDTO) => {
    const pickedId = selectedVariantByProd[item.productId];
    return (
      item.variants.find((v) => v.id === pickedId) ??
      item.defaultVariant ??
      item.variants[0] ??
      null
    );
  };

  const handleMoveToBag = async (item: HydratedWishlistItemDTO) => {
    const v = getActiveVariant(item);
    if (!v || v.stock <= 0) {
      pushToast(`${item.name} is currently out of stock.`, 'error');
      return;
    }
    await addToCart({
      productId: item.productId,
      variantId: v.id,
      name: item.name,
      nameHi: item.nameHi,
      slug: item.slug,
      weightLabel: v.weightLabel,
      sku: v.sku,
      price: v.price,
      mrp: v.mrp,
      gstRate: item.gstRate,
      image: item.image,
      maxStock: v.stock,
    });
    if (!isSharedView) {
      await toggleWishlist(item.productId);
    }
  };

  const handleAddAllToBag = async () => {
    const available = items.filter((item) => {
      const v = getActiveVariant(item);
      return Boolean(v && v.stock > 0);
    });
    if (available.length === 0) {
      pushToast('No in-stock jars available to add right now.', 'info');
      return;
    }
    for (const item of available) {
      const v = getActiveVariant(item)!;
      await addToCart({
        productId: item.productId,
        variantId: v.id,
        name: item.name,
        nameHi: item.nameHi,
        slug: item.slug,
        weightLabel: v.weightLabel,
        sku: v.sku,
        price: v.price,
        mrp: v.mrp,
        gstRate: item.gstRate,
        image: item.image,
        maxStock: v.stock,
      });
    }
    pushToast(`Added ${available.length} available jar(s) to bag`, 'success');
  };

  const handleShareWishlist = async () => {
    let url = '';
    if (sessionToken) {
      const res = await fetch('/api/wishlist/share', {
        method: 'POST',
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      });
      const data = await res.json();
      if (res.ok && data.sharePath) {
        url = `${window.location.origin}${data.sharePath}`;
      }
    } else if (wishlistIds.length > 0) {
      url = `${window.location.origin}/wishlist?shareIds=${wishlistIds.join(',')}`;
    }
    if (!url) return;
    setCopiedUrl(url);
    try {
      await navigator.clipboard.writeText(url);
      pushToast('Shareable wishlist link copied!', 'success');
    } catch {
      pushToast('Wishlist share link ready below.', 'info');
    }
  };

  return (
    <div className={embedded ? 'space-y-6' : 'mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8'}>
      {!embedded && (
        <Breadcrumbs
          items={[{ label: isSharedView ? 'Shared Wishlist' : 'Saved Wishlist' }]}
          onNavigate={onNavigate}
        />
      )}

      <div
        className={`${
          embedded ? 'mb-5' : 'mt-3 mb-8'
        } flex flex-wrap items-end justify-between gap-4 border-b border-[#D8C7FA] pb-5`}
      >
        <div>
          <p className="font-mono text-xs uppercase tracking-wider text-[#6C42B8]">
            {isSharedView ? 'Curated Pantry List' : 'Your Saved Collection'}
          </p>
          <h1 className="mt-1 font-serif text-2xl sm:text-3xl font-bold text-[#0B0A0F]">
            {isSharedView
              ? `${ownerName}'s Rana Aachar Wishlist`
              : `Saved Pickles (${items.length})`}
          </h1>
          {!user && !isSharedView && items.length > 0 && (
            <p className="mt-1 text-xs text-[#4A435C]">
              <button
                type="button"
                onClick={() => onNavigate('/login?callbackUrl=%2Fwishlist')}
                className="font-semibold text-[#6C42B8] underline"
              >
                Sign in
              </button>{' '}
              to sync your wishlist across devices and unlock permanent share links.
            </p>
          )}
        </div>

        {items.length > 0 && (
          <div className="flex flex-wrap items-center gap-2.5">
            {!isSharedView && (
              <button
                type="button"
                onClick={() => void handleShareWishlist()}
                className="inline-flex h-10 items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-white px-4 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
              >
                <Share2 className="h-3.5 w-3.5 text-[#6C42B8]" />
                <span>Share Wishlist</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleAddAllToBag()}
              className="inline-flex h-10 items-center gap-1.5 rounded-md bg-[#6C42B8] px-4 text-xs font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span>Add All Available to Bag</span>
            </button>
          </div>
        )}
      </div>

      {copiedUrl && (
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#6C42B8]/30 bg-[#EFE8FF] px-4 py-3 text-xs text-[#3B1F73]">
          <div className="flex items-center gap-2 min-w-0">
            <Check className="h-4 w-4 shrink-0" />
            <span className="truncate font-mono">{copiedUrl}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(copiedUrl);
              pushToast('Link copied again', 'info');
            }}
            className="inline-flex items-center gap-1 font-semibold underline shrink-0"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>Copy Link</span>
          </button>
        </div>
      )}

      {loading ? (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          <Skeleton className="h-80 w-full rounded-xl" />
          <Skeleton className="h-80 w-full rounded-xl" />
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      ) : items.length === 0 ? (
        <div className="mx-auto max-w-xl rounded-2xl border border-[#D8C7FA] bg-white p-12 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#F4F1EB]">
            <Heart className="h-8 w-8 text-[#6C42B8]" />
          </div>
          <h2 className="mt-4 font-serif text-2xl font-bold text-[#0B0A0F]">
            Your Wishlist Is Empty
          </h2>
          <p className="mt-2 text-sm text-[#4A435C]">
            Tap the heart icon on any pickle jar, chutney, or festive gift box to save it for later or track price drops.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('/shop')}
              className="rounded-md bg-[#6C42B8] px-6 py-3 text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A]"
            >
              Discover Pickles
            </button>
            <button
              type="button"
              onClick={() => onNavigate('/shop/combos')}
              className="rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-6 py-3 text-sm font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
            >
              Browse Gift Boxes
            </button>
          </div>
        </div>
      ) : (
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const v = getActiveVariant(item);
            const inStock = Boolean(v && v.stock > 0);
            const lowStock = Boolean(v && v.stock > 0 && v.stock <= 10);

            return (
              <article
                key={item.productId}
                className="flex flex-col rounded-xl border border-[#D8C7FA] bg-white overflow-hidden"
              >
                <div className="relative aspect-[4/3] bg-[#F4F1EB]">
                  <a
                    href={`/product/${item.slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(`/product/${item.slug}`);
                    }}
                    className="block h-full w-full"
                  >
                    <img
                      src={item.image}
                      alt={item.name}
                      className="h-full w-full object-cover"
                    />
                  </a>
                  <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                    {!inStock ? (
                      <Badge variant="outline">Out of Stock</Badge>
                    ) : item.priceDroppedBy > 0 ? (
                      <Badge variant="olive">
                        <TrendingDown className="mr-1 inline h-3 w-3" />
                        Price dropped {formatINR(item.priceDroppedBy)}
                      </Badge>
                    ) : lowStock ? (
                      <Badge variant="turmeric">Only {v!.stock} left</Badge>
                    ) : (
                      <Badge variant="olive">
                        <Sparkles className="mr-1 inline h-3 w-3" />
                        In Stock
                      </Badge>
                    )}
                  </div>

                  {!isSharedView && (
                    <button
                      type="button"
                      onClick={() => void toggleWishlist(item.productId)}
                      aria-label={`Remove ${item.name} from wishlist`}
                      className="absolute right-3 top-3 inline-flex h-9 w-9 items-center justify-center rounded-md bg-white/95 text-[#4A435C] hover:text-[#6C42B8] shadow-xs"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>

                <div className="flex flex-1 flex-col justify-between p-4 space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs text-[#4A435C]">
                      <span className="uppercase tracking-wide text-[11px]">
                        {item.categoryName}
                      </span>
                      <RatingStars rating={item.ratingAvg} size="sm" />
                    </div>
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
                    <SpiceIndicator level={item.spiceLevel} lang={lang} />
                    <p className="line-clamp-2 text-xs text-[#4A435C]">{item.shortDesc}</p>
                  </div>

                  <div className="space-y-3 border-t border-[#F4F1EB] pt-3">
                    {item.variants.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {item.variants.map((variant) => {
                          const active = variant.id === v?.id;
                          return (
                            <button
                              key={variant.id}
                              type="button"
                              onClick={() =>
                                setSelectedVariantByProd((prev) => ({
                                  ...prev,
                                  [item.productId]: variant.id,
                                }))
                              }
                              className={`rounded px-2.5 py-1 text-xs font-medium ${
                                active
                                  ? 'bg-[#0B0A0F] text-[#FAF9F6]'
                                  : 'bg-[#F4F1EB] text-[#4A435C] hover:text-[#0B0A0F]'
                              }`}
                            >
                              {variant.weightLabel}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {v && (
                      <div className="flex items-baseline gap-2 font-mono tabular-nums">
                        <span className="text-base font-bold text-[#0B0A0F]">
                          {formatINR(v.price)}
                        </span>
                        {v.mrp > v.price && (
                          <span className="text-xs text-[#6D6482] line-through">
                            {formatINR(v.mrp)}
                          </span>
                        )}
                      </div>
                    )}

                    <button
                      type="button"
                      disabled={!inStock}
                      onClick={() => void handleMoveToBag(item)}
                      className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-md bg-[#6C42B8] text-xs font-semibold text-[#FAF9F6] hover:bg-[#55309A] disabled:bg-[#B5A4DE]"
                    >
                      <ShoppingBag className="h-3.5 w-3.5" />
                      <span>
                        {!inStock
                          ? 'Out of Stock'
                          : isSharedView
                          ? 'Add to My Bag'
                          : 'Move to Bag'}
                      </span>
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
