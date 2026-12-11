import type { ShopSortValue } from './validations/catalog.ts';

export type SpiceBucketKey = 'mild' | 'medium' | 'hot' | 'extra-hot';

export interface ShopUrlState {
  categories: string[];
  minPrice?: number;
  maxPrice?: number;
  spiceBuckets: SpiceBucketKey[];
  weights: string[];
  oilFree: boolean;
  vegOnly: boolean;
  jainOnly: boolean;
  inStockOnly: boolean;
  minRating?: number;
  sort: ShopSortValue;
  page: number;
  q: string;
}

export const SPICE_BUCKET_DEFINITIONS: Array<{
  key: SpiceBucketKey;
  label: string;
  levels: number[];
}> = [
  { key: 'mild', label: 'Mild & Sweet', levels: [1, 2] },
  { key: 'medium', label: 'Balanced Medium', levels: [3] },
  { key: 'hot', label: 'Hot & Bold', levels: [4] },
  { key: 'extra-hot', label: 'Extra Hot', levels: [5] },
];

export const POPULAR_SEARCH_TERMS = [
  'Kacchi Kairi',
  'Banarasi Lal Mirch',
  'Garlic Pickle',
  'Oil-Free Nimbu',
  'Amla Murabba',
  'Ker Sangri',
  'Gift Box',
  'Jain Special',
];

const SEARCH_DICTIONARY = [
  'mango',
  'kairi',
  'ramkela',
  'aam',
  'chunda',
  'lemon',
  'nimbu',
  'khatta',
  'meetha',
  'amla',
  'murabba',
  'garlic',
  'lahsun',
  'lehsun',
  'chilli',
  'mirch',
  'banarasi',
  'ker sangri',
  'lasoda',
  'mixed veg',
  'gajar',
  'carrot',
  'gobhi',
  'hing',
  'jain',
  'oil-free',
  'mustard oil',
  'chutney',
  'gift',
  'hamper',
  'combo',
  'nri',
];

export function normalizeCategorySlugFromRoute(segment: string): string {
  const clean = segment.trim().toLowerCase();
  if (clean === 'combos') return 'gift-hampers';
  return clean;
}

export function normalizeSortValue(raw: string | null | undefined): ShopSortValue {
  if (!raw || raw === 'featured' || raw === 'bestsellers' || raw === 'popularity') {
    return 'popularity';
  }
  if (raw === 'newest' || raw === 'price-asc' || raw === 'price-desc' || raw === 'rating') {
    return raw;
  }
  return 'popularity';
}

export function parseSpiceBuckets(raw: string | null | undefined): SpiceBucketKey[] {
  if (!raw) return [];
  const tokens = raw
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  const result = new Set<SpiceBucketKey>();

  for (const token of tokens) {
    if (token === 'mild' || token === '1' || token === '2') result.add('mild');
    else if (token === 'medium' || token === '3') result.add('medium');
    else if (token === 'hot' || token === '4') result.add('hot');
    else if (token === 'extra-hot' || token === '5') result.add('extra-hot');
  }
  return Array.from(result);
}

export function spiceBucketsToLevels(buckets: SpiceBucketKey[]): number[] {
  const levels = new Set<number>();
  for (const b of buckets) {
    const def = SPICE_BUCKET_DEFINITIONS.find((d) => d.key === b);
    if (def) def.levels.forEach((l) => levels.add(l));
  }
  return Array.from(levels);
}

export function parseShopUrlState(
  pathname: string,
  searchParams: URLSearchParams
): { routeCategory: string | null; isSearchRoute: boolean; state: ShopUrlState } {
  const cleanPath = pathname.split('?')[0].replace(/\/+$/, '') || '/';
  const isSearchRoute = cleanPath === '/search';

  let routeCategory: string | null = null;
  if (cleanPath.startsWith('/shop/')) {
    const seg = decodeURIComponent(cleanPath.slice('/shop/'.length).split('/')[0] || '');
    if (seg && seg !== 'all') {
      routeCategory = normalizeCategorySlugFromRoute(seg);
    }
  }

  const queryCats = (searchParams.get('category') || '')
    .split(',')
    .map((c) => normalizeCategorySlugFromRoute(c))
    .filter((c) => Boolean(c) && c !== 'all');

  const categories = Array.from(
    new Set(routeCategory ? [routeCategory, ...queryCats] : queryCats)
  );

  const minPriceRaw = searchParams.get('minPrice');
  const maxPriceRaw = searchParams.get('maxPrice');
  const minPrice = minPriceRaw !== null && minPriceRaw !== '' && Number.isFinite(Number(minPriceRaw))
    ? Math.max(0, Math.floor(Number(minPriceRaw)))
    : undefined;
  const maxPrice = maxPriceRaw !== null && maxPriceRaw !== '' && Number.isFinite(Number(maxPriceRaw))
    ? Math.max(0, Math.floor(Number(maxPriceRaw)))
    : undefined;

  const spiceBuckets = parseSpiceBuckets(searchParams.get('spice'));
  const weights = Array.from(
    new Set(
      (searchParams.get('weight') || '')
        .split(',')
        .map((w) => w.trim())
        .filter(Boolean)
    )
  );

  const oilFree = searchParams.get('oilFree') === 'true';
  const vegOnly = searchParams.get('vegOnly') === 'true';
  const jainOnly = searchParams.get('jain') === 'true';
  const inStockOnly = searchParams.get('inStock') === 'true';

  const minRatingRaw = searchParams.get('minRating');
  const minRating =
    minRatingRaw !== null && minRatingRaw !== '' && Number.isFinite(Number(minRatingRaw))
      ? Number(minRatingRaw)
      : undefined;

  const sort = normalizeSortValue(searchParams.get('sort'));
  const pageRaw = Number(searchParams.get('page') || 1);
  const page = Number.isFinite(pageRaw) && pageRaw >= 1 ? Math.floor(pageRaw) : 1;
  const q = (searchParams.get('q') || searchParams.get('search') || '').trim();

  return {
    routeCategory,
    isSearchRoute,
    state: {
      categories,
      minPrice,
      maxPrice,
      spiceBuckets,
      weights,
      oilFree,
      vegOnly,
      jainOnly,
      inStockOnly,
      minRating,
      sort,
      page,
      q,
    },
  };
}

export function buildShopRouteUrl(
  state: ShopUrlState,
  options: { isSearchRoute?: boolean } = {}
): string {
  const qs = new URLSearchParams();
  let basePath = options.isSearchRoute ? '/search' : '/shop';

  if (!options.isSearchRoute && state.categories.length === 1) {
    const single = state.categories[0];
    basePath = single === 'gift-hampers' ? '/shop/combos' : `/shop/${encodeURIComponent(single)}`;
  } else if (state.categories.length > 0) {
    qs.set('category', state.categories.join(','));
  }

  if (state.q.trim()) qs.set('q', state.q.trim());
  if (typeof state.minPrice === 'number') qs.set('minPrice', String(state.minPrice));
  if (typeof state.maxPrice === 'number') qs.set('maxPrice', String(state.maxPrice));
  if (state.spiceBuckets.length > 0) qs.set('spice', state.spiceBuckets.join(','));
  if (state.weights.length > 0) qs.set('weight', state.weights.join(','));
  if (state.oilFree) qs.set('oilFree', 'true');
  if (state.vegOnly) qs.set('vegOnly', 'true');
  if (state.jainOnly) qs.set('jain', 'true');
  if (state.inStockOnly) qs.set('inStock', 'true');
  if (typeof state.minRating === 'number') qs.set('minRating', String(state.minRating));
  if (state.sort && state.sort !== 'popularity') qs.set('sort', state.sort);
  if (state.page > 1) qs.set('page', String(state.page));

  const query = qs.toString();
  return query ? `${basePath}?${query}` : basePath;
}

export function countActiveFilterDimensions(state: ShopUrlState): number {
  let count = 0;
  if (state.categories.length > 0) count++;
  if (typeof state.minPrice === 'number' || typeof state.maxPrice === 'number') count++;
  if (state.spiceBuckets.length > 0) count++;
  if (state.weights.length > 0) count++;
  if (state.oilFree) count++;
  if (state.vegOnly) count++;
  if (state.jainOnly) count++;
  if (state.inStockOnly) count++;
  if (typeof state.minRating === 'number') count++;
  return count;
}

export function getShopSeoMeta(params: {
  siteUrl: string;
  state: ShopUrlState;
  routeCategory: string | null;
  isSearchRoute: boolean;
  categoryName?: string;
  categoryDescription?: string;
  totalPages: number;
}): {
  title: string;
  description: string;
  canonicalUrl: string;
  noindex: boolean;
  prevUrl: string | null;
  nextUrl: string | null;
} {
  const { siteUrl, state, routeCategory, isSearchRoute, categoryName, categoryDescription, totalPages } = params;
  const baseOrigin = siteUrl.replace(/\/+$/, '');

  const canonicalPath = isSearchRoute
    ? '/search'
    : routeCategory
      ? routeCategory === 'gift-hampers'
        ? '/shop/combos'
        : `/shop/${routeCategory}`
      : '/shop';

  const canonicalUrl = `${baseOrigin}${canonicalPath}`;
  const filterDimensions = countActiveFilterDimensions(state);
  const nonCategoryFilters = routeCategory ? Math.max(0, filterDimensions - 1) : filterDimensions;
  const noindex = isSearchRoute || nonCategoryFilters >= 2 || state.page > 1 || Boolean(state.q);

  let title = 'Shop Homemade Indian Pickles & Chutneys | Rana Aachar';
  let description =
    'Browse small-batch Rajasthani pickles, oil-free nimbu & amla jars, Banarasi stuffed red chillies, and travel-safe gift combos.';

  if (isSearchRoute) {
    title = state.q
      ? `Search results for “${state.q}” | Rana Aachar`
      : 'Search Homemade Pickles & Gift Hampers | Rana Aachar';
  } else if (categoryName) {
    title = `${categoryName} — Handmade in Jaipur | Rana Aachar`;
    if (categoryDescription) description = categoryDescription;
  }

  const prevUrl =
    state.page > 1
      ? `${baseOrigin}${buildShopRouteUrl({ ...state, page: state.page - 1 }, { isSearchRoute })}`
      : null;
  const nextUrl =
    state.page < totalPages
      ? `${baseOrigin}${buildShopRouteUrl({ ...state, page: state.page + 1 }, { isSearchRoute })}`
      : null;

  return { title, description, canonicalUrl, noindex, prevUrl, nextUrl };
}

export function parseWeightToGrams(weightLabel: string): number | null {
  const clean = weightLabel.trim().toLowerCase();
  const parenMatch = clean.match(/\((\d+(?:\.\d+)?)\s*(kg|g)\)/);
  const target = parenMatch ? `${parenMatch[1]}${parenMatch[2]}` : clean;

  const kgMatch = target.match(/(\d+(?:\.\d+)?)\s*kg/);
  if (kgMatch) return Math.round(Number(kgMatch[1]) * 1000);

  const gMatch = target.match(/(\d+(?:\.\d+)?)\s*g/);
  if (gMatch) return Math.round(Number(gMatch[1]));

  return null;
}

export function computePer100gPrice(price: number, weightLabel: string): number | null {
  if (!price || price <= 0) return null;
  const grams = parseWeightToGrams(weightLabel);
  if (!grams || grams <= 0) return null;
  return Math.round((price / grams) * 100);
}

export interface RatingBreakdownResult {
  average: number;
  total: number;
  counts: Record<1 | 2 | 3 | 4 | 5, number>;
  percentages: Record<1 | 2 | 3 | 4 | 5, number>;
}

export function computeRatingBreakdown(ratings: number[]): RatingBreakdownResult {
  const counts: Record<1 | 2 | 3 | 4 | 5, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  let sum = 0;
  for (const r of ratings) {
    const rounded = Math.max(1, Math.min(5, Math.round(r))) as 1 | 2 | 3 | 4 | 5;
    counts[rounded]++;
    sum += rounded;
  }
  const total = ratings.length;
  const percentages: Record<1 | 2 | 3 | 4 | 5, number> = {
    5: total > 0 ? Math.round((counts[5] / total) * 100) : 0,
    4: total > 0 ? Math.round((counts[4] / total) * 100) : 0,
    3: total > 0 ? Math.round((counts[3] / total) * 100) : 0,
    2: total > 0 ? Math.round((counts[2] / total) * 100) : 0,
    1: total > 0 ? Math.round((counts[1] / total) * 100) : 0,
  };
  return {
    average: total > 0 ? Number((sum / total).toFixed(1)) : 0,
    total,
    counts,
    percentages,
  };
}

export function levenshteinDistance(a: string, b: string): number {
  const s1 = a.toLowerCase();
  const s2 = b.toLowerCase();
  const m = s1.length;
  const n = s2.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = s1[i - 1] === s2[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

export function findDidYouMeanTerm(
  query: string,
  extraTerms: string[] = []
): string | null {
  const clean = query.trim().toLowerCase();
  if (clean.length < 3) return null;

  const pool = Array.from(new Set([...SEARCH_DICTIONARY, ...extraTerms.map((t) => t.toLowerCase())]));
  if (pool.includes(clean)) return null;

  let bestTerm: string | null = null;
  let bestDist = Infinity;

  for (const term of pool) {
    const dist = levenshteinDistance(clean, term);
    const maxAllowed = term.length <= 5 ? 2 : 3;
    if (dist > 0 && dist <= maxAllowed && dist < bestDist) {
      bestDist = dist;
      bestTerm = term;
    }
  }

  return bestTerm;
}

export function formatEstimatedDeliveryDate(deliveryDays: number, baseDate = new Date()): string {
  const d = new Date(baseDate.getTime());
  let remaining = Math.max(1, Math.round(deliveryDays));
  while (remaining > 0) {
    d.setDate(d.getDate() + 1);
    if (d.getDay() !== 0) {
      remaining--;
    }
  }
  return d.toLocaleDateString('en-IN', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}
