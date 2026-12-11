import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, Search, SlidersHorizontal, Sparkles } from 'lucide-react';
import { siteConfig } from '../config/site';
import type { ProductDTO } from '../lib/catalog';
import type { ShopQueryResult } from '../lib/data/products';
import { trackStoreEvent } from '../lib/analytics/events';
import { applyDocumentSeo } from '../lib/seo';
import { useStore } from '../store/useStore';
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

interface SearchPageProps {
  currentUrl: string;
  categories: HomeCategory[];
  onNavigate: (path: string) => void;
}

const PAGE_SIZE = 12;

function buildSearchApiParams(state: ShopUrlState, pageOverride?: number): string {
  const qs = new URLSearchParams();
  if (state.q) qs.set('q', state.q);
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
  qs.set('page', String(pageOverride ?? state.page));
  qs.set('limit', String(PAGE_SIZE));
  return qs.toString();
}

export const SearchPage: React.FC<SearchPageProps> = ({
  currentUrl,
  categories: fallbackCategories,
  onNavigate,
}) => {
  const parsed = useMemo(() => {
    const u = new URL(currentUrl, siteConfig.url);
    return parseShopUrlState('/search', u.searchParams);
  }, [currentUrl]);

  const { state } = parsed;
  const [queryInput, setQueryInput] = useState(state.q);
  const [data, setData] = useState<ShopQueryResult | null>(null);
  const [mobileItems, setMobileItems] = useState<ProductDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    setQueryInput(state.q);
  }, [state.q]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg('');
    const qs = buildSearchApiParams(state);

    fetch(`/api/search?${qs}`)
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Search failed'))))
      .then((json: ShopQueryResult) => {
        if (!active) return;
        setData(json);
        setMobileItems(json.items);
      })
      .catch(() => {
        if (!active) return;
        setErrorMsg('Unable to complete search right now. Please retry.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [state, reloadNonce]);

  useEffect(() => {
    const term = state.q.trim();
    if (!term) return;
    trackStoreEvent(
      'search',
      { searchTerm: term, dedupeKey: `search:${term.toLowerCase()}` },
      useStore.getState().cookieConsent
    );
  }, [state.q]);

  const updateSearchState = useCallback(
    (patch: Partial<ShopUrlState>, scrollToTop = false) => {
      const next: ShopUrlState = { ...state, ...patch };
      onNavigate(buildShopRouteUrl(next, { isSearchRoute: true }));
      if (scrollToTop) window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [state, onNavigate]
  );

  const clearAll = useCallback(() => {
    onNavigate('/search');
  }, [onNavigate]);

  const handleLoadMoreMobile = async () => {
    if (!data || data.page >= data.totalPages || loadingMore) return;
    const nextPage = data.page + 1;
    setLoadingMore(true);
    try {
      const qs = buildSearchApiParams(state, nextPage);
      const res = await fetch(`/api/search?${qs}`);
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
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    const seo = getShopSeoMeta({
      siteUrl: siteConfig.url,
      state,
      routeCategory: null,
      isSearchRoute: true,
      totalPages: data?.totalPages ?? 1,
    });
    return applyDocumentSeo(
      {
        title: seo.title,
        description: seo.description,
        canonicalUrl: seo.canonicalUrl,
        robots: 'noindex, follow',
        prevUrl: seo.prevUrl,
        nextUrl: seo.nextUrl,
      },
      [
        {
          id: 'rana-search-breadcrumb-jsonld',
          data: {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
              { '@type': 'ListItem', position: 1, name: 'Home', item: siteConfig.url },
              { '@type': 'ListItem', position: 2, name: 'Search', item: `${siteConfig.url}/search` },
            ],
          },
        },
      ]
    );
  }, [state, data]);

  const facets = data?.facets ?? {
    categories: fallbackCategories.map((c) => ({ ...c, count: c.productCount ?? 0 })),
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

  const displayItems = mobileItems.length > 0 ? mobileItems : data?.items ?? [];
  const totalCount = data?.total ?? 0;
  const totalPages = data?.totalPages ?? 1;
  const activePage = data?.page ?? state.page;
  const popularTerms = data?.popularSearches ?? POPULAR_SEARCH_TERMS;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
      <Breadcrumbs
        items={[{ label: 'Shop', path: '/shop' }, { label: 'Search' }]}
        onNavigate={onNavigate}
      />

      {/* Search Hero Header */}
      <div className="rounded-2xl border border-[#D8C7FA] bg-white p-6 sm:p-8">
        <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
          Jaipur Pantry Search
        </p>
        <h1 className="mt-1 font-serif text-3xl font-bold text-[#0B0A0F] sm:text-4xl">
          {state.q ? `Search Results for “${state.q}”` : 'Search Homemade Pickles & Gift Boxes'}
        </h1>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateSearchState({ q: queryInput.trim(), page: 1 });
          }}
          className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-[#6D6482]" />
            <label htmlFor="search-page-input" className="sr-only">
              Search pickles, ingredients, or gift boxes
            </label>
            <input
              id="search-page-input"
              type="text"
              value={queryInput}
              onChange={(e) => setQueryInput(e.target.value)}
              placeholder="Search Kacchi Kairi, Lahsun, Ker Sangri, Oil-Free Nimbu, Amla..."
              className="h-11 w-full rounded-md border border-[#D8C7FA] bg-[#FAF9F6] pl-10 pr-4 text-sm text-[#0B0A0F]"
            />
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="submit"
              className="inline-flex h-11 items-center justify-center rounded-md bg-[#6C42B8] px-6 text-sm font-semibold text-[#FAF9F6] hover:bg-[#55309A] cursor-pointer"
            >
              Search Jars
            </button>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-11 items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-white px-4 text-xs font-semibold text-[#0B0A0F] lg:hidden cursor-pointer"
            >
              <SlidersHorizontal className="h-4 w-4 text-[#6C42B8]" />
              <span>Filters</span>
            </button>
            <SortSelect
              id="search-sort-select"
              value={state.sort}
              onChange={(nextSort) => updateSearchState({ sort: nextSort, page: 1 })}
            />
          </div>
        </form>

        {/* Popular Searches */}
        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-[#4A435C]">Popular searches:</span>
          {popularTerms.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => updateSearchState({ q: term, page: 1 })}
              className="rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-2.5 py-1 font-medium text-[#0B0A0F] hover:border-[#6C42B8] hover:text-[#6C42B8] cursor-pointer"
            >
              {term}
            </button>
          ))}
        </div>

        {/* Did You Mean Banner */}
        {data?.didYouMean && (
          <div
            role="status"
            className="mt-4 flex flex-wrap items-center gap-2 rounded-lg border border-[#B896FA]/40 bg-[#B896FA]/10 px-4 py-2.5 text-sm text-[#0B0A0F]"
          >
            <Sparkles className="h-4 w-4 shrink-0 text-[#B896FA]" />
            <span>
              No exact match for “{state.q}”. Showing close matches — did you mean{' '}
              <button
                type="button"
                onClick={() => updateSearchState({ q: data.didYouMean!, page: 1 })}
                className="font-bold text-[#6C42B8] underline hover:text-[#55309A] cursor-pointer"
              >
                {data.didYouMean}
              </button>
              ?
            </span>
          </div>
        )}
      </div>

      {/* Filters & Results Grid */}
      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        <aside className="hidden lg:block lg:col-span-3" aria-label="Search filters">
          <div className="sticky top-24 rounded-xl border border-[#D8C7FA] bg-white p-5">
            <FilterSidebar
              idPrefix="search-desktop"
              state={state}
              facets={facets}
              onChange={(patch) => updateSearchState(patch)}
              onReset={clearAll}
            />
          </div>
        </aside>

        <div className="lg:col-span-9 min-w-0">
          <ActiveFilters
            state={state}
            categories={facets.categories}
            onChange={(patch) => updateSearchState(patch)}
            onClearAll={clearAll}
          />

          <div aria-live="polite" className="mb-4 text-xs text-[#4A435C] tabular-nums">
            {loading
              ? 'Searching Jaipur kitchen recipes...'
              : `${totalCount} matching pickle jar${totalCount === 1 ? '' : 's'}`}
          </div>

          {errorMsg ? (
            <EmptyState
              icon={<AlertCircle className="h-10 w-10 text-[#6C42B8]" />}
              title="Search hit a snag"
              description={errorMsg}
              action={
                <button
                  type="button"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  className="rounded-md bg-[#6C42B8] px-5 py-2.5 text-sm font-semibold text-[#FAF9F6] cursor-pointer"
                >
                  Try Again
                </button>
              }
            />
          ) : loading ? (
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-80 w-full rounded-xl" />
              ))}
            </div>
          ) : displayItems.length === 0 ? (
            <EmptyState
              icon={<Search className="h-10 w-10 text-[#B5A4DE]" />}
              title={`No jars matched “${state.q || 'your filters'}”`}
              description="Try searching by ingredient (mango, lahsun, hing, nimbu, amla) or browse our popular kitchen picks."
              action={
                <div className="space-y-4">
                  <div className="flex flex-wrap justify-center gap-2">
                    {popularTerms.slice(0, 4).map((term) => (
                      <button
                        key={term}
                        type="button"
                        onClick={() => updateSearchState({ q: term, page: 1 })}
                        className="rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#0B0A0F] hover:border-[#6C42B8] cursor-pointer"
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('/shop')}
                    className="rounded-md bg-[#0B0A0F] px-5 py-2.5 text-sm font-semibold text-[#FAF9F6] cursor-pointer"
                  >
                    Browse Full Pantry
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
                    showComboSavings={product.categorySlug === 'gift-hampers'}
                  />
                ))}
              </div>

              <Pagination
                page={activePage}
                totalPages={totalPages}
                totalItems={totalCount}
                pageSize={PAGE_SIZE}
                shownCount={displayItems.length}
                onPageChange={(nextPage) => updateSearchState({ page: nextPage }, true)}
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
        onApply={(nextState) => updateSearchState({ ...nextState, page: 1 }, true)}
        onClearAll={clearAll}
      />
    </div>
  );
};
