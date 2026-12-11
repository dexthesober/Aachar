import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, Filter, Search, SlidersHorizontal } from 'lucide-react';
import { siteConfig } from '../config/site';
import type { ProductDTO } from '../lib/catalog';
import type { ShopQueryResult } from '../lib/data/products';
import { applyDocumentSeo } from '../lib/seo';
import { isNoIndexRoute } from '../lib/seo/canonical';
import {
  buildShopRouteUrl,
  getShopSeoMeta,
  parseShopUrlState,
  POPULAR_SEARCH_TERMS,
  type ShopUrlState,
} from '../lib/shop-url';
import { Breadcrumbs } from '../components/shared/Breadcrumbs';
import { ProductCard } from '../components/ProductCard';
import { ActiveFilters } from '../components/shop/ActiveFilters';
import { FilterDrawer } from '../components/shop/FilterDrawer';
import { FilterSidebar } from '../components/shop/FilterSidebar';
import { Pagination } from '../components/shop/Pagination';
import { SortSelect } from '../components/shop/SortSelect';
import { EmptyState, Skeleton } from '../components/ui/index';
import type { HomeCategory } from './HomePage';

interface ShopPageProps {
  currentUrl: string;
  categories: HomeCategory[];
  onNavigate: (path: string) => void;
}

const PAGE_SIZE = 12;

function buildShopApiParams(state: ShopUrlState, pageOverride?: number): string {
  const qs = new URLSearchParams();
  if (state.categories.length > 0) qs.set('category', state.categories.join(','));
  if (typeof state.minPrice === 'number') qs.set('minPrice', String(state.minPrice));
  if (typeof state.maxPrice === 'number') qs.set('maxPrice', String(state.maxPrice));
  if (state.spiceBuckets.length > 0) qs.set('spice', state.spiceBuckets.join(','));
  if (state.weights.length > 0) qs.set('weight', state.weights.join(','));
  if (state.oilFree) qs.set('oilFree', 'true');
  if (state.vegOnly) qs.set('vegOnly', 'true');
  if (state.jainOnly) qs.set('jain', 'true');
  if (state.inStockOnly) qs.set('inStock', 'true');
  if (typeof state.minRating === 'number') qs.set('minRating', String(state.minRating));
  if (state.sort) qs.set('sort', state.sort);
  if (state.q) qs.set('q', state.q);
  qs.set('page', String(pageOverride ?? state.page));
  qs.set('limit', String(PAGE_SIZE));
  return qs.toString();
}

export const ShopPage: React.FC<ShopPageProps> = ({
  currentUrl,
  categories: fallbackCategories,
  onNavigate,
}) => {
  const parsed = useMemo(() => {
    const u = new URL(currentUrl, siteConfig.url);
    return parseShopUrlState(u.pathname, u.searchParams);
  }, [currentUrl]);

  const { routeCategory, state } = parsed;
  const [searchDraft, setSearchDraft] = useState(state.q);
  const [data, setData] = useState<ShopQueryResult | null>(null);
  const [mobileItems, setMobileItems] = useState<ProductDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  const filterSignature = useMemo(
    () =>
      JSON.stringify({
        categories: state.categories,
        minPrice: state.minPrice,
        maxPrice: state.maxPrice,
        spiceBuckets: state.spiceBuckets,
        weights: state.weights,
        oilFree: state.oilFree,
        vegOnly: state.vegOnly,
        jainOnly: state.jainOnly,
        inStockOnly: state.inStockOnly,
        minRating: state.minRating,
        sort: state.sort,
        q: state.q,
      }),
    [state]
  );

  const prevSigRef = useRef(filterSignature);
  const skipNextFetchRef = useRef(false);

  useEffect(() => {
    setSearchDraft(state.q);
  }, [state.q]);

  useEffect(() => {
    if (skipNextFetchRef.current) {
      skipNextFetchRef.current = false;
      return;
    }

    let active = true;
    const isFilterChange = prevSigRef.current !== filterSignature;
    prevSigRef.current = filterSignature;
    if (isFilterChange) {
      setMobileItems([]);
    }

    setLoading(true);
    setErrorMsg('');
    const qs = buildShopApiParams(state);

    fetch(`/api/shop?${qs}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Failed to load catalog'))))
      .then((json: ShopQueryResult) => {
        if (!active) return;
        setData(json);
        setMobileItems(json.items);
      })
      .catch(() => {
        if (!active) return;
        setErrorMsg('Could not load jars from our Jaipur pantry right now.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [state, filterSignature, reloadNonce]);

  const updateUrlState = useCallback(
    (patch: Partial<ShopUrlState>, scrollToTop = false) => {
      const nextState: ShopUrlState = {
        ...state,
        ...patch,
      };
      const target = buildShopRouteUrl(nextState, { isSearchRoute: false });
      onNavigate(target);
      if (scrollToTop) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [state, onNavigate]
  );

  const clearAllFilters = useCallback(() => {
    onNavigate('/shop');
  }, [onNavigate]);

  const handleLoadMoreMobile = async () => {
    if (!data || data.page >= data.totalPages || loadingMore) return;
    const nextPage = data.page + 1;
    setLoadingMore(true);
    try {
      const qs = buildShopApiParams(state, nextPage);
      const res = await fetch(`/api/shop?${qs}`);
      if (!res.ok) return;
      const json: ShopQueryResult = await res.json();
      setData(json);
      setMobileItems((prev) => {
        const seen = new Set(prev.map((p) => p.id));
        const merged = [...prev];
        for (const item of json.items) {
          if (!seen.has(item.id)) merged.push(item);
        }
        return merged;
      });
      skipNextFetchRef.current = true;
      window.history.replaceState(
        {},
        '',
        buildShopRouteUrl({ ...state, page: nextPage }, { isSearchRoute: false })
      );
    } finally {
      setLoadingMore(false);
    }
  };

  // Document SEO, canonical, noindex for deep filters, prev/next, BreadcrumbList & ItemList JSON-LD
  useEffect(() => {
    const activeCat =
      data?.categoryMeta ??
      (routeCategory
        ? fallbackCategories.find((c) => c.slug === routeCategory) ?? null
        : null);
    const totalPages = data?.totalPages ?? 1;
    const seo = getShopSeoMeta({
      siteUrl: siteConfig.url,
      state,
      routeCategory,
      isSearchRoute: false,
      categoryName: activeCat?.name,
      categoryDescription: activeCat?.description,
      totalPages,
    });

    const breadcrumbItems = [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Home',
        item: siteConfig.url,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: 'Shop',
        item: `${siteConfig.url}/shop`,
      },
      ...(activeCat
        ? [
            {
              '@type': 'ListItem',
              position: 3,
              name: activeCat.name,
              item: `${siteConfig.url}/shop/${activeCat.slug === 'gift-hampers' ? 'combos' : activeCat.slug}`,
            },
          ]
        : []),
    ];

    const listItems = (data?.items ?? []).map((p, idx) => ({
      '@type': 'ListItem',
      position: (data ? (data.page - 1) * data.pageSize : 0) + idx + 1,
      url: `${siteConfig.url}/product/${p.slug}`,
      name: p.name,
    }));

    const parsedCurrent = new URL(currentUrl, siteConfig.url);
    const shouldNoIndex =
      seo.noindex || isNoIndexRoute(parsedCurrent.pathname, parsedCurrent.search);
    const canonicalPath = routeCategory
      ? routeCategory === 'gift-hampers'
        ? '/shop/combos'
        : `/shop/${routeCategory}`
      : '/shop';
    const fallbackOg = activeCat
      ? `/api/og/category/${activeCat.slug}.svg`
      : '/api/og/default.svg';

    return applyDocumentSeo(
      {
        title: seo.title,
        description: seo.description,
        canonicalUrl: seo.canonicalUrl,
        robots: shouldNoIndex ? 'noindex, follow' : 'index, follow',
        ogImage: activeCat?.image || fallbackOg,
        hreflangPath: canonicalPath,
        prevUrl: seo.prevUrl,
        nextUrl: seo.nextUrl,
      },
      [
        {
          id: 'rana-shop-breadcrumb-jsonld',
          data: {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: breadcrumbItems,
          },
        },
        {
          id: 'rana-shop-itemlist-jsonld',
          data: {
            '@context': 'https://schema.org',
            '@type': 'ItemList',
            name: activeCat?.name || 'Rana Aachar Pantry Collection',
            numberOfItems: data?.total ?? listItems.length,
            itemListElement: listItems,
          },
        },
      ]
    );
  }, [data, state, routeCategory, fallbackCategories]);

  const facets = data?.facets ?? {
    categories: fallbackCategories.map((c) => ({
      ...c,
      count: c.productCount ?? 0,
    })),
    spiceBuckets: [
      { key: 'mild' as const, label: 'Mild & Sweet (1–2)', count: 0 },
      { key: 'medium' as const, label: 'Classic Medium (3)', count: 0 },
      { key: 'hot' as const, label: 'Hot & Bold (4)', count: 0 },
      { key: 'extra-hot' as const, label: 'Extra Hot (5)', count: 0 },
    ],
    weights: ['250g', '500g', '1kg'].map((label) => ({ label, count: 0 })),
    oilFreeCount: 0,
    jainCount: 0,
    inStockCount: 0,
    priceBounds: { min: 150, max: 2500 },
  };

  const categoryMeta =
    data?.categoryMeta ??
    (state.categories.length === 1
      ? facets.categories.find((c) => c.slug === state.categories[0]) ?? null
      : null);

  const displayItems = mobileItems.length > 0 ? mobileItems : data?.items ?? [];
  const totalCount = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const activePage = data?.page ?? state.page;
  const isCombosView = state.categories.includes('gift-hampers');

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs
        items={
          categoryMeta
            ? [{ label: 'Shop', path: '/shop' }, { label: categoryMeta.name }]
            : [{ label: 'Shop' }]
        }
        onNavigate={onNavigate}
      />

      {/* Category / Shop Header Banner */}
      <div className="overflow-hidden rounded-2xl border border-[#D8C7FA] bg-white">
        <div
          className={`grid items-center gap-6 p-6 sm:p-8 ${
            categoryMeta?.image ? 'lg:grid-cols-12' : ''
          }`}
        >
          <div className={categoryMeta?.image ? 'lg:col-span-8' : ''}>
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
              {categoryMeta ? 'Jaipur Batch Category' : 'Jaipur Heritage Pantry'}
            </p>
            <h1 className="mt-1.5 font-serif text-3xl font-bold text-[#0B0A0F] sm:text-4xl">
              {categoryMeta?.name || 'Homemade Pickles, Chutneys & Gift Boxes'}
            </h1>
            <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-[#4A435C]">
              {categoryMeta?.description ||
                'Small-batch Rajasthani and North Indian pickles hand-cut from seasonal harvests, cured under the sun in ceramic barnis with stone-ground spices and cold-pressed mustard oil.'}
            </p>
          </div>

          {categoryMeta?.image && (
            <div className="aspect-[16/9] overflow-hidden rounded-xl border border-[#D8C7FA] bg-[#F4F1EB] lg:col-span-4">
              <img
                src={categoryMeta.image}
                alt={categoryMeta.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            </div>
          )}
        </div>

        {/* Inline Catalog Search + Sort Controls */}
        <div className="flex flex-col gap-3 border-t border-[#D8C7FA] bg-[#FAF9F6] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateUrlState({ q: searchDraft.trim(), page: 1 });
            }}
            className="relative flex flex-1 max-w-md items-center gap-2"
          >
            <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#6D6482]" />
            <label htmlFor="shop-inline-search" className="sr-only">
              Filter catalog by keyword
            </label>
            <input
              id="shop-inline-search"
              type="text"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Filter by mango, lahsun, ker sangri, oil-free..."
              className="h-10 w-full rounded-md border border-[#D8C7FA] bg-white pl-9 pr-3 text-sm text-[#0B0A0F]"
            />
            <button
              type="submit"
              className="h-10 shrink-0 rounded-md bg-[#0B0A0F] px-4 text-xs font-semibold text-[#FAF9F6] hover:bg-[#272335] cursor-pointer"
            >
              Find
            </button>
          </form>

          <div className="flex items-center justify-between gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-11 items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-white px-4 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB] lg:hidden cursor-pointer"
            >
              <SlidersHorizontal className="h-4 w-4 text-[#6C42B8]" />
              <span>Filter &amp; Sort</span>
            </button>

            <SortSelect
              value={state.sort}
              onChange={(nextSort) => updateUrlState({ sort: nextSort, page: 1 })}
            />
          </div>
        </div>
      </div>

      {/* Main Split: Sticky Desktop Sidebar + Product Grid */}
      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <aside className="hidden lg:block lg:col-span-3" aria-label="Product filters">
          <div className="sticky top-24 rounded-xl border border-[#D8C7FA] bg-white p-5">
            <div className="mb-4 flex items-center gap-2 border-b border-[#F4F1EB] pb-3">
              <Filter className="h-4 w-4 text-[#6C42B8]" />
              <h2 className="font-serif text-base font-bold text-[#0B0A0F]">Filter Pantry</h2>
            </div>
            <FilterSidebar
              state={state}
              facets={facets}
              onChange={(patch) => updateUrlState(patch)}
              onReset={clearAllFilters}
            />
          </div>
        </aside>

        <div className="lg:col-span-9 min-w-0">
          <ActiveFilters
            state={state}
            categories={facets.categories}
            onChange={(patch) => updateUrlState(patch)}
            onClearAll={clearAllFilters}
          />

          <div
            aria-live="polite"
            className="mb-4 flex items-center justify-between text-xs text-[#4A435C] tabular-nums"
          >
            {loading ? (
              <span>Updating pantry selection...</span>
            ) : totalCount > 0 ? (
              <span>
                Showing{' '}
                <strong className="text-[#0B0A0F]">
                  {(activePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(totalCount, (activePage - 1) * PAGE_SIZE + displayItems.length)}
                </strong>{' '}
                of <strong className="text-[#0B0A0F]">{totalCount}</strong> artisanal jars
              </span>
            ) : (
              <span>0 jars matched</span>
            )}
          </div>

          {errorMsg ? (
            <EmptyState
              icon={<AlertCircle className="h-10 w-10 text-[#6C42B8]" />}
              title="Unable to load our pickle shelves"
              description={errorMsg}
              action={
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  className="rounded-md bg-[#6C42B8] px-5 py-2.5 text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A] cursor-pointer"
                >
                  Retry Loading
                </button>
              }
            />
          ) : loading ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }, (_, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[#D8C7FA] bg-white p-4 space-y-3"
                >
                  <Skeleton className="aspect-[4/3] w-full rounded-lg" />
                  <Skeleton className="h-4 w-1/3" />
                  <Skeleton className="h-5 w-3/4" />
                  <Skeleton className="h-9 w-full" />
                </div>
              ))}
            </div>
          ) : displayItems.length === 0 ? (
            <EmptyState
              icon={<Search className="h-10 w-10 text-[#B5A4DE]" />}
              title="No pickles matched these filters"
              description="Try removing a spice, weight, or price filter—or explore one of our popular Jaipur kitchen favourites below."
              action={
                <div className="space-y-4">
                  <div className="flex flex-wrap justify-center gap-2">
                    {POPULAR_SEARCH_TERMS.slice(0, 5).map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => onNavigate(`/search?q=${encodeURIComponent(term)}`)}
                        className="rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#0B0A0F] hover:border-[#6C42B8] cursor-pointer"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="rounded-md bg-[#6C42B8] px-5 py-2.5 text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A] cursor-pointer"
                  >
                    Clear all filters
                  </button>
                </div>
              }
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
                {displayItems.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onNavigate={onNavigate}
                    showComboSavings={isCombosView || product.categorySlug === 'gift-hampers'}
                  />
                ))}
              </div>

              <Pagination
                page={activePage}
                totalPages={totalPages}
                totalItems={totalCount}
                pageSize={PAGE_SIZE}
                shownCount={displayItems.length}
                onPageChange={(nextPage) => updateUrlState({ page: nextPage }, true)}
                onLoadMoreMobile={handleLoadMoreMobile}
                loadingMore={loadingMore}
              />
            </>
          )}
        </div>
      </div>

      <FilterDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        state={state}
        facets={facets}
        resultCount={totalCount}
        onApply={(nextState) => updateUrlState({ ...nextState, page: 1 }, true)}
        onClearAll={clearAllFilters}
      />
    </div>
  );
};
