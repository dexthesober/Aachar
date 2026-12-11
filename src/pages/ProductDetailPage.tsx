import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Clock,
  Copy,
  Heart,
  Leaf,
  PackageCheck,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Sun,
  Truck,
  Utensils,
} from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { siteConfig } from '../config/site';
import { getDefaultVariant, type ProductDTO } from '../lib/catalog';
import type { ProductDetailPayload, ProductReviewDTO } from '../lib/data/products';
import { t } from '../lib/i18n';
import { formatINR } from '../lib/pricing';
import { trackStoreEvent } from '../lib/analytics/events';
import { applyDocumentSeo } from '../lib/seo';
import { useStore } from '../store/useStore';
import { PincodeChecker } from '../components/PincodeChecker';
import { ProductCarousel } from '../components/home/ProductCarousel';
import { ImageGallery } from '../components/product/ImageGallery';
import { RatingBreakdown } from '../components/product/RatingBreakdown';
import { ReviewList } from '../components/product/ReviewList';
import { StickyAddToCart } from '../components/product/StickyAddToCart';
import { VariantSelector } from '../components/product/VariantSelector';
import { Breadcrumbs } from '../components/shared/Breadcrumbs';
import { QuantityStepper, RatingStars, Skeleton, SpiceIndicator } from '../components/ui/index';

const ReviewForm = lazy(() => import('../components/product/ReviewForm'));

interface ProductDetailPageProps {
  slug: string;
  initialVariant?: string;
  catalogProducts?: ProductDTO[];
  onNavigate: (path: string) => void;
}

type DetailTabId = 'description' | 'ingredients' | 'storage' | 'usage' | 'shipping';

const RECENTLY_VIEWED_KEY = 'rana-aachar-recently-viewed';

function recordRecentlyViewedSlug(slug: string): string[] {
  try {
    const raw = window.localStorage.getItem(RECENTLY_VIEWED_KEY);
    const prev: string[] = raw ? JSON.parse(raw) : [];
    const next = [slug, ...prev.filter((s) => s !== slug)].slice(0, 8);
    window.localStorage.setItem(RECENTLY_VIEWED_KEY, JSON.stringify(next));
    return next;
  } catch {
    return [];
  }
}

export const ProductDetailPage: React.FC<ProductDetailPageProps> = ({
  slug,
  initialVariant = '',
  catalogProducts = [],
  onNavigate,
}) => {
  const { lang, wishlistIds, toggleWishlist, addToCart, pushToast } = useStore();
  const reduceMotion = useReducedMotion();
  const [detail, setDetail] = useState<ProductDetailPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [selectedVariantId, setSelectedVariantId] = useState<number>(0);
  const [qty, setQty] = useState(1);
  const [activeTab, setActiveTab] = useState<DetailTabId>('description');

  // Review filtering/pagination state
  const [reviews, setReviews] = useState<ProductReviewDTO[]>([]);
  const [pendingLocalReviews, setPendingLocalReviews] = useState<ProductReviewDTO[]>([]);
  const [reviewPagination, setReviewPagination] = useState({
    page: 1,
    limit: 4,
    total: 0,
    totalPages: 1,
  });
  const [reviewRatingFilter, setReviewRatingFilter] = useState<number | undefined>(undefined);
  const [reviewSort, setReviewSort] = useState<'recent' | 'rating' | 'helpful'>('recent');
  const [reviewPage, setReviewPage] = useState(1);
  const [reviewsLoading, setReviewsLoading] = useState(false);

  const [recentSlugs, setRecentSlugs] = useState<string[]>([]);
  const purchaseCtaRef = useRef<HTMLDivElement>(null);

  // Fetch Product Detail
  useEffect(() => {
    let active = true;
    setLoading(true);
    setPendingLocalReviews([]);
    setReviewRatingFilter(undefined);
    setReviewSort('recent');
    setReviewPage(1);

    const savedSlugs = recordRecentlyViewedSlug(slug);
    setRecentSlugs(savedSlugs);

    fetch(`/api/products/${encodeURIComponent(slug)}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Not found'))))
      .then((payload: ProductDetailPayload) => {
        if (!active) return;
        setDetail(payload);
        setReviews(payload.reviews);
        setReviewPagination(payload.reviewPagination);

        const paramVariant =
          initialVariant ||
          new URLSearchParams(window.location.search).get('variant') ||
          '';
        const activeVars = payload.product.variants.filter((v) => v.active);
        const matched = paramVariant
          ? activeVars.find(
              (v) => v.weightLabel.toLowerCase() === paramVariant.trim().toLowerCase()
            )
          : undefined;
        const chosen = matched ?? getDefaultVariant(payload.product);
        setSelectedVariantId(chosen?.id ?? 0);
        setQty(1);
      })
      .catch(() => {
        if (active) setDetail(null);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug, initialVariant]);

  // Fetch filtered / sorted / paginated reviews cleanly
  const loadFilteredReviews = useCallback(
    async (nextRating: number | undefined, nextSort: 'recent' | 'rating' | 'helpful', nextPage: number) => {
      setReviewsLoading(true);
      try {
        const qs = new URLSearchParams();
        if (nextRating) qs.set('rating', String(nextRating));
        qs.set('sort', nextSort);
        qs.set('page', String(nextPage));
        const res = await fetch(`/api/products/${encodeURIComponent(slug)}/reviews?${qs.toString()}`);
        if (!res.ok) return;
        const json = await res.json();
        setReviews(json.reviews ?? []);
        setReviewPagination(
          json.reviewPagination ?? { page: nextPage, limit: 4, total: 0, totalPages: 1 }
        );
      } finally {
        setReviewsLoading(false);
      }
    },
    [slug]
  );

  const product = detail?.product ?? null;
  const activeVariants = useMemo(
    () => (product ? product.variants.filter((v) => v.active) : []),
    [product]
  );
  const selectedVariant = useMemo(() => {
    if (!product) return undefined;
    return activeVariants.find((v) => v.id === selectedVariantId) ?? getDefaultVariant(product);
  }, [product, activeVariants, selectedVariantId]);

  const handleSelectVariant = (variant: NonNullable<typeof selectedVariant>) => {
    setSelectedVariantId(variant.id);
    setQty((prev) => Math.min(prev, Math.max(1, variant.stock)));
    const nextUrl = `${window.location.pathname}?variant=${encodeURIComponent(variant.weightLabel)}`;
    window.history.replaceState({}, '', nextUrl);
  };

  // Document SEO + Product JSON-LD + BreadcrumbList JSON-LD
  useEffect(() => {
    if (!product) return;
    const def = selectedVariant ?? getDefaultVariant(product);
    const catSlug = product.categorySlug || 'pickles';
    const catPath = catSlug === 'gift-hampers' ? '/shop/combos' : `/shop/${catSlug}`;
    const canonicalUrl = `${siteConfig.url}/product/${product.slug}`;

    return applyDocumentSeo(
      {
        title: `${product.name} (${def?.weightLabel ?? 'Handmade Jar'}) | Rana Aachar`,
        description: product.shortDesc,
        canonicalUrl,
        robots: 'index, follow',
        ogType: 'product',
        ogImage: product.images[0] || `/api/og/product/${product.slug}.svg`,
        hreflangPath: `/product/${product.slug}`,
      },
      [
        {
          id: 'rana-product-breadcrumb-jsonld',
          data: {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: siteConfig.url },
              { '@type': 'ListItem', position: 2, name: 'Shop', item: `${siteConfig.url}/shop` },
              {
                '@type': 'ListItem',
                position: 3,
                name: product.categoryName || 'Pickles',
                item: `${siteConfig.url}${catPath}`,
              },
              {
                '@type': 'ListItem',
                position: 4,
                name: product.name,
                item: canonicalUrl,
              },
            ],
          },
        },
        {
          id: 'rana-product-jsonld',
          data: {
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: product.name,
            image: product.images,
            description: product.description || product.shortDesc,
            sku: def?.sku,
            brand: { '@type': 'Brand', name: siteConfig.brandName },
            aggregateRating: {
              '@type': 'AggregateRating',
              ratingValue: detail?.ratingBreakdown?.average || product.ratingAvg,
              reviewCount: Math.max(
                1,
                detail?.ratingBreakdown?.total || product.reviewCount
              ),
            },
            offers: {
              '@type': 'Offer',
              url: canonicalUrl,
              priceCurrency: 'INR',
              price: def?.price ?? 299,
              availability:
                (def?.stock ?? 0) > 0
                  ? 'https://schema.org/InStock'
                  : 'https://schema.org/OutOfStock',
            },
            review: reviews.slice(0, 5).map((r) => ({
              '@type': 'Review',
              author: { '@type': 'Person', name: r.authorName },
              datePublished: r.createdAt,
              name: r.title,
              reviewBody: r.comment,
              reviewRating: {
                '@type': 'Rating',
                ratingValue: r.rating,
                bestRating: 5,
                worstRating: 1,
              },
            })),
          },
        },
      ]
    );
  }, [product, selectedVariant, detail?.ratingBreakdown, reviews]);

  useEffect(() => {
    if (!product) return;
    const def = selectedVariant ?? getDefaultVariant(product);
    trackStoreEvent(
      'view_item',
      {
        currency: 'INR',
        value: def?.price ?? 0,
        items: [
          {
            sku: def?.sku || product.slug,
            name: product.name,
            category: product.categoryName,
            variant: def?.weightLabel,
            price: def?.price ?? 0,
            quantity: 1,
          },
        ],
        dedupeKey: `view_item:${product.id}`,
      },
      useStore.getState().cookieConsent
    );
  }, [product, selectedVariant]);

  const recentlyViewedProducts = useMemo(() => {
    if (!product || catalogProducts.length === 0) return [];
    const bySlug = new Map(catalogProducts.map((p) => [p.slug, p]));
    return recentSlugs
      .filter((s) => s !== product.slug)
      .map((s) => bySlug.get(s))
      .filter((p): p is ProductDTO => Boolean(p))
      .slice(0, 6);
  }, [product, catalogProducts, recentSlugs]);

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <div className="grid gap-10 lg:grid-cols-12">
          <div className="lg:col-span-6">
            <Skeleton className="aspect-[4/3] w-full rounded-xl" />
          </div>
          <div className="lg:col-span-6 space-y-4">
            <Skeleton className="h-6 w-1/3" />
            <Skeleton className="h-10 w-3/4" />
            <Skeleton className="h-20 w-full" />
            <Skeleton className="h-36 w-full" />
          </div>
        </div>
      </div>
    );
  }

  if (!product || !detail) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <h1 className="font-serif text-3xl font-bold text-[#0B0A0F]">Pickle Jar Not Found</h1>
        <p className="mt-2 text-sm text-[#4A435C]">
          This seasonal jar may have rotated out of our courtyard batch. Explore our active jars.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/shop')}
          className="mt-6 rounded-md bg-[#6C42B8] px-5 py-2.5 text-sm font-semibold text-[#FAF9F6] cursor-pointer"
        >
          Back to Shop
        </button>
      </div>
    );
  }

  const isWishlisted = wishlistIds.includes(product.id);
  const inStock = Boolean(selectedVariant && selectedVariant.stock > 0);
  const catSlug = product.categorySlug || 'pickles';
  const catRoute = catSlug === 'gift-hampers' ? '/shop/combos' : `/shop/${catSlug}`;
  const images =
    product.images.length > 0
      ? product.images
      : ['/src/assets/images/product_mango_achar_1796205207440.jpg'];

  const handleAddToBag = (buyNow = false) => {
    if (!selectedVariant || selectedVariant.stock <= 0) return;
    addToCart(
      {
        productId: product.id,
        variantId: selectedVariant.id,
        name: product.name,
        nameHi: product.nameHi,
        slug: product.slug,
        weightLabel: selectedVariant.weightLabel,
        sku: selectedVariant.sku,
        price: selectedVariant.price,
        mrp: selectedVariant.mrp,
        gstRate: product.gstRate,
        image: images[0],
        maxStock: selectedVariant.stock,
      },
      qty
    );
    if (buyNow) {
      useStore.getState().setCartOpen(false);
      onNavigate('/checkout');
    }
  };

  const handleQuickAddBundle = () => {
    if (!selectedVariant || selectedVariant.stock <= 0) return;
    handleAddToBag(false);
    const partner = detail.frequentlyBoughtTogether[0];
    if (partner) {
      const pVar = getDefaultVariant(partner);
      if (pVar && pVar.stock > 0) {
        addToCart({
          productId: partner.id,
          variantId: pVar.id,
          name: partner.name,
          nameHi: partner.nameHi,
          slug: partner.slug,
          weightLabel: pVar.weightLabel,
          sku: pVar.sku,
          price: pVar.price,
          mrp: pVar.mrp,
          gstRate: partner.gstRate,
          image: partner.images[0] || images[0],
          maxStock: pVar.stock,
        });
      }
    }
  };

  const shareUrl =
    typeof window !== 'undefined' ? window.location.href : `${siteConfig.url}/product/${product.slug}`;
  const shareText = `Try ${product.name} from Rana Aachar — real sun-cured ghar jaisa swaad!`;

  const copyProductLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      pushToast('Product link copied to clipboard', 'info');
    } catch {
      pushToast('Copy the link from your browser address bar.', 'info');
    }
  };

  const handleNativeShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: product.name, text: shareText, url: shareUrl });
        return;
      } catch {
        // Fallback to copy
      }
    }
    await copyProductLink();
  };

  const detailTabs: Array<{ id: DetailTabId; label: string }> = [
    { id: 'description', label: 'Description' },
    { id: 'ingredients', label: 'Ingredients & Nutrition' },
    { id: 'storage', label: 'Shelf Life & Storage' },
    { id: 'usage', label: 'How to Use' },
    { id: 'shipping', label: 'Shipping & Returns' },
  ];

  const renderTabBody = (tabId: DetailTabId) => {
    switch (tabId) {
      case 'description':
        return (
          <div className="space-y-3 text-sm leading-relaxed text-[#4A435C]">
            <p>{product.description}</p>
            {product.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {product.tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded border border-[#D8C7FA] bg-[#FAF9F6] px-2.5 py-0.5 text-xs text-[#4A435C]"
                  >
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>
        );

      case 'ingredients':
        return (
          <div className="space-y-5 text-sm">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#0B0A0F]">
                Whole Spices &amp; Ingredients
              </h3>
              <p className="mt-1.5 leading-relaxed text-[#4A435C]">{product.ingredients}</p>
            </div>
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[#0B0A0F] mb-2">
                Nutrition Facts (Per {product.nutritionInfo.servingSize} Serving)
              </h3>
              <div className="overflow-hidden rounded-lg border border-[#D8C7FA]">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F4F1EB] text-[#0B0A0F]">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Nutrient</th>
                      <th className="px-3 py-2 text-right font-semibold">
                        Per {product.nutritionInfo.servingSize}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F4F1EB] bg-white font-mono tabular-nums">
                    <tr>
                      <td className="px-3 py-2 font-sans text-[#4A435C]">Energy</td>
                      <td className="px-3 py-2 text-right font-semibold text-[#0B0A0F]">
                        {product.nutritionInfo.calories}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-sans text-[#4A435C]">Protein</td>
                      <td className="px-3 py-2 text-right font-semibold text-[#0B0A0F]">
                        {product.nutritionInfo.protein}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-sans text-[#4A435C]">Carbohydrates</td>
                      <td className="px-3 py-2 text-right font-semibold text-[#0B0A0F]">
                        {product.nutritionInfo.carbs}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-sans text-[#4A435C]">Total Fat</td>
                      <td className="px-3 py-2 text-right font-semibold text-[#0B0A0F]">
                        {product.nutritionInfo.fat}
                      </td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-sans text-[#4A435C]">Sodium</td>
                      <td className="px-3 py-2 text-right font-semibold text-[#0B0A0F]">
                        {product.nutritionInfo.sodium}
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );

      case 'storage':
        return (
          <div className="space-y-3 text-sm leading-relaxed text-[#4A435C]">
            <p className="flex items-center gap-2 font-semibold text-[#0B0A0F]">
              <Clock className="h-4 w-4 text-[#B896FA]" />
              <span>Shelf Life: {product.shelfLife}</span>
            </p>
            <p>{product.storageTips}</p>
            <ul className="list-disc pl-5 text-xs space-y-1">
              <li>Always scoop with a completely dry, clean stainless-steel or wooden spoon.</li>
              <li>Close the induction-lined cap tightly after serving to preserve oil aroma.</li>
              <li>Zero synthetic preservatives, no Class II acidity regulators, no vinegar shortcuts.</li>
            </ul>
          </div>
        );

      case 'usage':
        return (
          <div className="space-y-3 text-sm leading-relaxed text-[#4A435C]">
            <p className="flex items-center gap-2 font-semibold text-[#0B0A0F]">
              <Utensils className="h-4 w-4 text-[#6C42B8]" />
              <span>Kitchen Serving Pairings</span>
            </p>
            <p>
              {product.servingSuggestions ||
                'Pairs effortlessly with hot ghee-brushed parathas, dal-chawal, poori-bhaji, mathri, and comforting khichdi bowls.'}
            </p>
          </div>
        );

      case 'shipping':
        return (
          <div className="space-y-3 text-sm leading-relaxed text-[#4A435C]">
            <p className="flex items-center gap-2 font-semibold text-[#0B0A0F]">
              <Truck className="h-4 w-4 text-[#6C42B8]" />
              <span>Dispatch &amp; NRI Travel-Safe Guarantee</span>
            </p>
            <p>
              Every jar is double-induction sealed, wrapped in recycled kraft honeycomb sleeves, and
              dispatched within 24–48 hours from our Jaipur kitchen. Free pan-India shipping on
              orders above ₹699.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('/policies/shipping')}
              className="text-xs font-semibold text-[#6C42B8] underline cursor-pointer"
            >
              Read Full Shipping &amp; Replacement Policy
            </button>
          </div>
        );
    }
  };

  const displayedReviews =
    reviewPage === 1 && !reviewRatingFilter
      ? [...pendingLocalReviews, ...reviews]
      : reviews;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 pb-36 sm:px-6 lg:px-8 lg:pb-20">
      <Breadcrumbs
        items={[
          { label: 'Shop', path: '/shop' },
          { label: product.categoryName || 'Pickles', path: catRoute },
          { label: product.name },
        ]}
        onNavigate={onNavigate}
      />

      {/* Main Above-the-Fold Split */}
      <div className="grid gap-10 lg:grid-cols-12">
        {/* Left: Gallery */}
        <div className="lg:col-span-6">
          <ImageGallery
            images={images}
            productName={lang === 'hi' ? product.nameHi : product.name}
            badgeText={
              product.isBestseller
                ? 'Jaipur Bestseller'
                : product.isOilFree
                  ? 'Zero-Oil Batch'
                  : undefined
            }
          />
        </div>

        {/* Right: Info, Variant Selector, CTAs, Pincode, Trust */}
        <div className="lg:col-span-6 space-y-6">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4A435C]">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate(catRoute)}
                  className="font-semibold uppercase tracking-wider text-[#6C42B8] hover:underline cursor-pointer"
                >
                  {product.categoryName}
                </button>
                <span>·</span>
                <span>{product.isOilFree ? 'Zero-Oil Recipe' : 'Cold-Pressed Mustard Oil'}</span>
                {product.isJainFriendly && (
                  <>
                    <span>·</span>
                    <span className="font-medium text-[#6C42B8]">Jain Friendly</span>
                  </>
                )}
              </div>

              <a
                href="#reviews-section"
                className="inline-flex items-center hover:opacity-80"
                aria-label="Jump to customer reviews"
              >
                <RatingStars
                  rating={detail.ratingBreakdown?.average || product.ratingAvg}
                  reviewCount={detail.ratingBreakdown?.total || product.reviewCount}
                  size="sm"
                />
              </a>
            </div>

            <h1 className="mt-2 font-serif text-3xl font-bold leading-tight text-[#0B0A0F] sm:text-4xl">
              {lang === 'hi' ? product.nameHi : product.name}
            </h1>
            <p className="mt-2 text-base leading-relaxed text-[#4A435C]">{product.shortDesc}</p>

            <div className="mt-3">
              <SpiceIndicator level={product.spiceLevel} lang={lang} />
            </div>
          </div>

          {/* Variant Selector + Notify Me */}
          <VariantSelector
            productId={product.id}
            variants={product.variants}
            selectedVariant={selectedVariant}
            gstRate={product.gstRate}
            onSelect={handleSelectVariant}
          />

          {/* Main Purchase CTA Block (observed by StickyAddToCart) */}
          <div ref={purchaseCtaRef} className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <QuantityStepper
                value={qty}
                min={1}
                max={Math.max(1, selectedVariant?.stock ?? 1)}
                itemName={product.name}
                onChange={setQty}
              />

              <button
                type="button"
                onClick={() => handleAddToBag(false)}
                disabled={!inStock}
                className="inline-flex h-12 flex-1 min-w-[160px] items-center justify-center gap-2 rounded-md bg-[#6C42B8] px-5 text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A] disabled:bg-[#B5A4DE] cursor-pointer disabled:cursor-not-allowed"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>{inStock ? t(lang, 'addToBag') : t(lang, 'outOfStock')}</span>
              </button>

              <button
                type="button"
                onClick={() => handleAddToBag(true)}
                disabled={!inStock}
                className="inline-flex h-12 items-center justify-center rounded-md border border-[#0B0A0F] bg-[#0B0A0F] px-5 text-sm font-semibold text-[#FAF9F6] hover:bg-[#272335] disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
              >
                {t(lang, 'buyNow')}
              </button>
            </div>

            {/* Wishlist + Share Row */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F4F1EB] pt-3 text-xs">
              <button
                type="button"
                onClick={() => void toggleWishlist(product.id, selectedVariant?.price)}
                className="inline-flex min-h-[36px] items-center gap-1.5 font-semibold text-[#4A435C] hover:text-[#6C42B8] cursor-pointer"
              >
                <motion.span
                  key={isWishlisted ? 'pdp-wish-on' : 'pdp-wish-off'}
                  initial={reduceMotion ? false : { scale: 0.72 }}
                  animate={{ scale: 1 }}
                  transition={{ type: 'spring', stiffness: 450, damping: 18 }}
                  className="inline-flex"
                >
                  <Heart
                    className={`h-4 w-4 ${isWishlisted ? 'fill-[#6C42B8] text-[#6C42B8]' : ''}`}
                  />
                </motion.span>
                <span>{isWishlisted ? 'Saved in Wishlist' : 'Add to Wishlist'}</span>
              </button>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[#6D6482]">Share:</span>
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded border border-[#D8C7FA] bg-white px-2.5 py-1 font-medium text-[#3E5C3A] hover:bg-[#F4F1EB]"
                >
                  WhatsApp
                </a>
                <a
                  href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded border border-[#D8C7FA] bg-white px-2.5 py-1 font-medium text-[#0B0A0F] hover:bg-[#F4F1EB]"
                >
                  Facebook
                </a>
                <a
                  href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(shareUrl)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded border border-[#D8C7FA] bg-white px-2.5 py-1 font-medium text-[#0B0A0F] hover:bg-[#F4F1EB]"
                >
                  X
                </a>
                <button
                  type="button"
                  onClick={copyProductLink}
                  aria-label="Copy product link"
                  className="inline-flex items-center gap-1 rounded border border-[#D8C7FA] bg-white px-2.5 py-1 font-medium text-[#0B0A0F] hover:bg-[#F4F1EB] cursor-pointer"
                >
                  <Copy className="h-3 w-3" />
                  <span>Copy</span>
                </button>
                <button
                  type="button"
                  onClick={handleNativeShare}
                  aria-label="More share options"
                  className="inline-flex items-center gap-1 rounded border border-[#D8C7FA] bg-white px-2 py-1 text-[#4A435C] hover:bg-[#F4F1EB] cursor-pointer"
                >
                  <Share2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Delivery Pincode Check */}
          <PincodeChecker />

          {/* 5-Icon Heritage Trust Row */}
          <div className="grid grid-cols-2 gap-2.5 rounded-xl border border-[#D8C7FA] bg-white p-3.5 text-center sm:grid-cols-5">
            <div className="flex flex-col items-center gap-1">
              <Sparkles className="h-4 w-4 text-[#6C42B8]" />
              <span className="text-[11px] font-semibold text-[#0B0A0F]">100% Homemade</span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <Award className="h-4 w-4 text-[#B896FA]" />
              <span className="text-[11px] font-semibold text-[#0B0A0F]">FSSAI Certified</span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <Leaf className="h-4 w-4 text-[#6C42B8]" />
              <span className="text-[11px] font-semibold text-[#0B0A0F]">No Preservatives</span>
            </div>
            <div className="flex flex-col items-center gap-1">
              <PackageCheck className="h-4 w-4 text-[#6C42B8]" />
              <span className="text-[11px] font-semibold text-[#0B0A0F]">Leak-Lock Packing</span>
            </div>
            <div className="col-span-2 flex flex-col items-center gap-1 sm:col-span-1">
              <Sun className="h-4 w-4 text-[#B896FA]" />
              <span className="text-[11px] font-semibold text-[#0B0A0F]">Sun-Cured 21 Days</span>
            </div>
          </div>
        </div>
      </div>

      {/* Product Specification Tabs (Responsive Glassmorphic Tablist) */}
      <section className="glass-surface mt-12 rounded-2xl border border-[#D8C7FA]/80 p-4 sm:p-7">
        <div
          role="tablist"
          aria-label="Product specification sections"
          className="glass-tablist flex w-full overflow-x-auto no-scrollbar gap-1.5 rounded-xl border border-[#D8C7FA]/70 p-1.5 sm:flex-wrap"
        >
          {detailTabs.map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-10 shrink-0 rounded-lg px-4 py-2 text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  selected
                    ? 'glass-tab-active border border-white/85 text-[#6C42B8]'
                    : 'border border-transparent text-[#4A435C] hover:bg-white/45 hover:text-[#0B0A0F]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <div className="pt-5" role="tabpanel">
          {renderTabBody(activeTab)}
        </div>
      </section>

      {/* Frequently Bought Together */}
      {detail.frequentlyBoughtTogether.length > 0 && (
        <section className="mt-14 border-t border-[#D8C7FA] pt-10">
          <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
                Complete Your Dining Table
              </p>
              <h2 className="mt-1 font-serif text-2xl font-bold text-[#0B0A0F]">
                Frequently Bought Together
              </h2>
            </div>
            {inStock && (
              <button
                type="button"
                onClick={handleQuickAddBundle}
                className="inline-flex h-10 items-center gap-2 rounded-md border border-[#0B0A0F] bg-[#0B0A0F] px-4 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335] cursor-pointer"
              >
                <ShieldCheck className="h-4 w-4 text-[#B896FA]" />
                <span>Add Jar + Top Pairing to Bag</span>
              </button>
            )}
          </div>
          <ProductCarousel
            products={detail.frequentlyBoughtTogether}
            onNavigate={onNavigate}
            ariaLabel="Frequently bought together jars"
          />
        </section>
      )}

      {/* Customer Reviews Section */}
      <section id="reviews-section" className="mt-14 border-t border-[#D8C7FA] pt-10">
        <div className="mb-6">
          <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
            Verified Pantry Feedback
          </p>
          <h2 className="mt-1 font-serif text-2xl font-bold text-[#0B0A0F] sm:text-3xl">
            Customer Reviews &amp; Ratings
          </h2>
        </div>

        <div className="grid gap-8 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-6">
            <RatingBreakdown
              breakdown={detail.ratingBreakdown}
              activeRating={reviewRatingFilter}
              onSelectRating={(star) => {
                setReviewRatingFilter(star);
                setReviewPage(1);
                void loadFilteredReviews(star, reviewSort, 1);
              }}
            />

            <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}>
              <ReviewForm
                productId={product.id}
                onSubmitted={(newRev) => {
                  setPendingLocalReviews((prev) => [newRev, ...prev]);
                }}
                onNavigate={onNavigate}
              />
            </Suspense>
          </div>

          <div className="lg:col-span-7">
            <ReviewList
              reviews={displayedReviews}
              productName={product.name}
              pagination={reviewPagination}
              sort={reviewSort}
              activeRating={reviewRatingFilter}
              loading={reviewsLoading}
              onSortChange={(nextSort) => {
                setReviewSort(nextSort);
                setReviewPage(1);
                void loadFilteredReviews(reviewRatingFilter, nextSort, 1);
              }}
              onPageChange={(nextPage) => {
                setReviewPage(nextPage);
                void loadFilteredReviews(reviewRatingFilter, reviewSort, nextPage);
              }}
              onHelpfulVoted={(reviewId, newCount) => {
                setReviews((prev) =>
                  prev.map((r) => (r.id === reviewId ? { ...r, helpfulCount: newCount } : r))
                );
              }}
            />
          </div>
        </div>
      </section>

      {/* Related Products Carousel */}
      {detail.related.length > 0 && (
        <section className="mt-14 border-t border-[#D8C7FA] pt-10">
          <div className="mb-6">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
              Similar Heritage Flavours
            </p>
            <h2 className="mt-1 font-serif text-2xl font-bold text-[#0B0A0F]">
              Pair With Related Pickles
            </h2>
          </div>
          <ProductCarousel
            products={detail.related}
            onNavigate={onNavigate}
            ariaLabel="Related homemade pickles"
          />
        </section>
      )}

      {/* Recently Viewed Products */}
      {recentlyViewedProducts.length > 0 && (
        <section className="mt-14 border-t border-[#D8C7FA] pt-10">
          <div className="mb-6">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#4A435C]">
              Continue Exploring
            </p>
            <h2 className="mt-1 font-serif text-2xl font-bold text-[#0B0A0F]">
              Recently Viewed Jars
            </h2>
          </div>
          <ProductCarousel
            products={recentlyViewedProducts}
            onNavigate={onNavigate}
            ariaLabel="Recently viewed pickles"
          />
        </section>
      )}

      {/* Sticky Add-to-Cart Bar */}
      <StickyAddToCart
        targetRef={purchaseCtaRef}
        productName={lang === 'hi' ? product.nameHi : product.name}
        weightLabel={selectedVariant?.weightLabel}
        price={selectedVariant?.price}
        inStock={inStock}
        lang={lang}
        onAddToBag={() => handleAddToBag(false)}
      />
    </div>
  );
};
