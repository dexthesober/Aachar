import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  categories,
  orderItems,
  products,
  productVariants,
  reviews,
  settings,
  shippingRates,
} from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import { getStartingPrice, type ProductDTO } from '../catalog.ts';
import {
  computeRatingBreakdown,
  findDidYouMeanTerm,
  formatEstimatedDeliveryDate,
  POPULAR_SEARCH_TERMS,
  spiceBucketsToLevels,
  type RatingBreakdownResult,
  type SpiceBucketKey,
} from '../shop-url.ts';
import type { ShopSortValue } from '../validations/catalog.ts';

export interface ShopFacetCategory {
  id: number;
  name: string;
  nameHi: string;
  slug: string;
  description: string;
  image: string;
  count: number;
}

export interface ShopFacetData {
  categories: ShopFacetCategory[];
  spiceBuckets: Array<{ key: SpiceBucketKey; label: string; count: number }>;
  weights: Array<{ label: string; count: number }>;
  oilFreeCount: number;
  jainCount: number;
  inStockCount: number;
  priceBounds: { min: number; max: number };
}

export interface ShopQueryInput {
  categories?: string[];
  minPrice?: number;
  maxPrice?: number;
  spiceBuckets?: SpiceBucketKey[];
  weights?: string[];
  oilFree?: boolean;
  vegOnly?: boolean;
  jainOnly?: boolean;
  inStockOnly?: boolean;
  minRating?: number;
  sort?: ShopSortValue;
  page?: number;
  limit?: number;
  q?: string;
}

export interface ShopQueryResult {
  items: ProductDTO[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  facets: ShopFacetData;
  categoryMeta: ShopFacetCategory | null;
  didYouMean: string | null;
  popularSearches: string[];
}

export interface SuggestResult {
  categories: Array<{
    id: number;
    name: string;
    nameHi: string;
    slug: string;
    description: string;
    image: string;
    productCount: number;
  }>;
  products: Array<{
    id: number;
    name: string;
    nameHi: string;
    slug: string;
    categoryName: string;
    categorySlug: string;
    image: string;
    spiceLevel: number;
    startingPrice: number;
  }>;
}

export interface ProductReviewDTO {
  id: number;
  productId: number;
  authorName: string;
  rating: number;
  title: string;
  comment: string;
  photoUrl: string | null;
  photos: string[];
  helpfulCount: number;
  verifiedPurchase: boolean;
  status: string;
  createdAt: string;
}

export interface ProductDetailPayload {
  product: ProductDTO;
  related: ProductDTO[];
  frequentlyBoughtTogether: ProductDTO[];
  reviews: ProductReviewDTO[];
  reviewPagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
  ratingBreakdown: RatingBreakdownResult;
}

async function loadAllActiveCatalog(): Promise<{
  catRows: Array<typeof categories.$inferSelect>;
  products: ProductDTO[];
  salesMap: Record<number, number>;
}> {
  await ensureSeeded();
  const [catRows, prodRows, varRows, salesAgg] = await Promise.all([
    db.select().from(categories).orderBy(categories.sortOrder),
    db.select().from(products).where(eq(products.active, true)).orderBy(products.id),
    db
      .select()
      .from(productVariants)
      .where(eq(productVariants.active, true))
      .orderBy(productVariants.id),
    db
      .select({
        productId: orderItems.productId,
        unitsSold: sql<number>`coalesce(sum(${orderItems.quantity}), 0)`,
      })
      .from(orderItems)
      .groupBy(orderItems.productId),
  ]);

  const catMap = Object.fromEntries(catRows.map((c) => [c.id, c]));
  const varsByProduct: Record<number, typeof varRows> = {};
  for (const v of varRows) {
    (varsByProduct[v.productId] ??= []).push(v);
  }
  const salesMap: Record<number, number> = {};
  for (const row of salesAgg) {
    salesMap[row.productId] = Number(row.unitsSold ?? 0);
  }

  const hydrated: ProductDTO[] = prodRows.map((p) => ({
    ...p,
    categoryName: catMap[p.categoryId]?.name ?? 'Pickles',
    categorySlug: catMap[p.categoryId]?.slug ?? 'pickles',
    variants: varsByProduct[p.id] ?? [],
  }));

  return { catRows, products: hydrated, salesMap };
}

async function runPostgresSearchIds(rawQuery: string): Promise<Map<number, number>> {
  const clean = rawQuery.trim();
  const scores = new Map<number, number>();
  if (!clean) return scores;

  const likePattern = `%${clean}%`;
  try {
    const ftsRows = await db
      .select({
        id: products.id,
        rank: sql<number>`
          (
            ts_rank(
              to_tsvector(
                'english',
                coalesce(${products.name}, '') || ' ' ||
                coalesce(${products.shortDesc}, '') || ' ' ||
                coalesce(${products.description}, '') || ' ' ||
                coalesce(${products.ingredients}, '') || ' ' ||
                coalesce(${products.tags}::text, '') || ' ' ||
                coalesce(${categories.name}, '')
              ),
              websearch_to_tsquery('english', ${clean})
            ) * 10
          )
          + greatest(similarity(${products.name}, ${clean}), similarity(coalesce(${categories.name}, ''), ${clean})) * 5
          + CASE
              WHEN ${products.name} ILIKE ${likePattern} THEN 6
              WHEN ${products.shortDesc} ILIKE ${likePattern} THEN 3
              WHEN ${products.ingredients} ILIKE ${likePattern} THEN 2
              WHEN ${products.tags}::text ILIKE ${likePattern} THEN 2
              WHEN ${categories.name} ILIKE ${likePattern} THEN 3
              ELSE 0
            END
        `,
      })
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .where(
        and(
          eq(products.active, true),
          sql`(
            to_tsvector(
              'english',
              coalesce(${products.name}, '') || ' ' ||
              coalesce(${products.shortDesc}, '') || ' ' ||
              coalesce(${products.description}, '') || ' ' ||
              coalesce(${products.ingredients}, '') || ' ' ||
              coalesce(${products.tags}::text, '') || ' ' ||
              coalesce(${categories.name}, '')
            ) @@ websearch_to_tsquery('english', ${clean})
            OR similarity(${products.name}, ${clean}) >= 0.18
            OR ${products.name} ILIKE ${likePattern}
            OR ${products.nameHi} ILIKE ${likePattern}
            OR ${products.shortDesc} ILIKE ${likePattern}
            OR ${products.ingredients} ILIKE ${likePattern}
            OR ${products.tags}::text ILIKE ${likePattern}
            OR ${categories.name} ILIKE ${likePattern}
          )`
        )
      );

    for (const row of ftsRows) {
      scores.set(row.id, Number(row.rank || 1));
    }
  } catch (err) {
    // Fallback parameterized ILIKE if pg_trgm/websearch fails on unusual query characters
    console.warn('FTS search fallback activated:', err);
    const fallbackRows = await db
      .select({ id: products.id })
      .from(products)
      .leftJoin(categories, eq(products.categoryId, categories.id))
      .where(
        and(
          eq(products.active, true),
          sql`(
            ${products.name} ILIKE ${likePattern}
            OR ${products.nameHi} ILIKE ${likePattern}
            OR ${products.shortDesc} ILIKE ${likePattern}
            OR ${products.ingredients} ILIKE ${likePattern}
            OR ${products.tags}::text ILIKE ${likePattern}
            OR ${categories.name} ILIKE ${likePattern}
          )`
        )
      );
    for (const row of fallbackRows) {
      scores.set(row.id, 1);
    }
  }

  return scores;
}

function buildFacets(
  catRows: Array<typeof categories.$inferSelect>,
  catalog: ProductDTO[]
): ShopFacetData {
  const catCounts: Record<string, number> = {};
  const weightCounts: Record<string, number> = { '250g': 0, '500g': 0, '1kg': 0 };
  const spiceCounts: Record<SpiceBucketKey, number> = {
    mild: 0,
    medium: 0,
    hot: 0,
    'extra-hot': 0,
  };
  let oilFreeCount = 0;
  let jainCount = 0;
  let inStockCount = 0;
  let minPrice = Infinity;
  let maxPrice = 0;

  for (const p of catalog) {
    const cSlug = p.categorySlug || '';
    catCounts[cSlug] = (catCounts[cSlug] ?? 0) + 1;

    if (p.spiceLevel <= 2) spiceCounts.mild++;
    else if (p.spiceLevel === 3) spiceCounts.medium++;
    else if (p.spiceLevel === 4) spiceCounts.hot++;
    else spiceCounts['extra-hot']++;

    if (p.isOilFree) oilFreeCount++;
    if (p.isJainFriendly) jainCount++;

    const hasStock = p.variants.some((v) => v.active && v.stock > 0);
    if (hasStock) inStockCount++;

    const weightsSeen = new Set<string>();
    for (const v of p.variants) {
      if (!v.active) continue;
      if (v.price < minPrice) minPrice = v.price;
      if (v.price > maxPrice) maxPrice = v.price;
      if (['250g', '500g', '1kg'].includes(v.weightLabel) && !weightsSeen.has(v.weightLabel)) {
        weightsSeen.add(v.weightLabel);
        weightCounts[v.weightLabel] = (weightCounts[v.weightLabel] ?? 0) + 1;
      }
    }
  }

  return {
    categories: catRows.map((c) => ({
      id: c.id,
      name: c.name,
      nameHi: c.nameHi,
      slug: c.slug,
      description: c.description,
      image: c.image,
      count: catCounts[c.slug] ?? 0,
    })),
    spiceBuckets: [
      { key: 'mild', label: 'Mild & Sweet (1–2)', count: spiceCounts.mild },
      { key: 'medium', label: 'Classic Medium (3)', count: spiceCounts.medium },
      { key: 'hot', label: 'Hot & Bold (4)', count: spiceCounts.hot },
      { key: 'extra-hot', label: 'Extra Hot (5)', count: spiceCounts['extra-hot'] },
    ],
    weights: ['250g', '500g', '1kg'].map((label) => ({
      label,
      count: weightCounts[label] ?? 0,
    })),
    oilFreeCount,
    jainCount,
    inStockCount,
    priceBounds: {
      min: Number.isFinite(minPrice) ? minPrice : 150,
      max: maxPrice > 0 ? maxPrice : 2500,
    },
  };
}

export async function queryShopProducts(input: ShopQueryInput): Promise<ShopQueryResult> {
  const { catRows, products: allProducts, salesMap } = await loadAllActiveCatalog();
  const q = (input.q || '').trim();
  const pageSize = Math.min(48, Math.max(1, input.limit ?? 12));
  const requestedPage = Math.max(1, input.page ?? 1);

  let searchScoreMap: Map<number, number> | null = null;
  let didYouMean: string | null = null;

  if (q.length > 0) {
    searchScoreMap = await runPostgresSearchIds(q);
    if (searchScoreMap.size === 0) {
      const suggestion = findDidYouMeanTerm(
        q,
        allProducts.flatMap((p) => p.name.split(/\s+/))
      );
      if (suggestion) {
        didYouMean = suggestion;
        // Provide helpful fuzzy fallback items for the suggested term
        searchScoreMap = await runPostgresSearchIds(suggestion);
      }
    }
  }

  const baseForFacets =
    searchScoreMap && q.length > 0
      ? allProducts.filter((p) => searchScoreMap!.has(p.id))
      : allProducts;
  const facets = buildFacets(catRows, baseForFacets.length > 0 ? baseForFacets : allProducts);

  const spiceLevels = input.spiceBuckets?.length
    ? spiceBucketsToLevels(input.spiceBuckets)
    : [];
  const selectedCats = input.categories?.filter((c) => c && c !== 'all') ?? [];
  const selectedWeights = input.weights?.filter(Boolean) ?? [];

  const filtered = allProducts.filter((p) => {
    if (searchScoreMap && !searchScoreMap.has(p.id)) return false;
    if (selectedCats.length > 0 && !selectedCats.includes(p.categorySlug || '')) return false;

    const minVariantPrice = getStartingPrice(p);
    if (typeof input.minPrice === 'number' && minVariantPrice < input.minPrice) return false;
    if (typeof input.maxPrice === 'number' && minVariantPrice > input.maxPrice) return false;

    if (spiceLevels.length > 0 && !spiceLevels.includes(p.spiceLevel)) return false;

    if (selectedWeights.length > 0) {
      const hasWeight = p.variants.some(
        (v) => v.active && selectedWeights.includes(v.weightLabel)
      );
      if (!hasWeight) return false;
    }

    if (input.oilFree && !p.isOilFree) return false;
    if (input.vegOnly && !p.isVegetarian) return false;
    if (input.jainOnly && !p.isJainFriendly) return false;

    if (input.inStockOnly) {
      const hasStock = p.variants.some((v) => v.active && v.stock > 0);
      if (!hasStock) return false;
    }

    if (typeof input.minRating === 'number' && Number(p.ratingAvg) < input.minRating) {
      return false;
    }

    return true;
  });

  const sort = input.sort ?? 'popularity';
  filtered.sort((a, b) => {
    if (q.length > 0 && searchScoreMap && sort === 'popularity') {
      const scoreDiff = (searchScoreMap.get(b.id) ?? 0) - (searchScoreMap.get(a.id) ?? 0);
      if (Math.abs(scoreDiff) > 0.05) return scoreDiff;
    }
    switch (sort) {
      case 'price-asc':
        return getStartingPrice(a) - getStartingPrice(b);
      case 'price-desc':
        return getStartingPrice(b) - getStartingPrice(a);
      case 'rating':
        return Number(b.ratingAvg) - Number(a.ratingAvg) || b.reviewCount - a.reviewCount;
      case 'newest':
        return Number(b.isNewArrival) - Number(a.isNewArrival) || b.id - a.id;
      case 'popularity':
      default:
        return (
          (salesMap[b.id] ?? 0) - (salesMap[a.id] ?? 0) ||
          Number(b.isBestseller) - Number(a.isBestseller) ||
          Number(b.isFeatured) - Number(a.isFeatured) ||
          b.reviewCount - a.reviewCount
        );
    }
  });

  const total = filtered.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(requestedPage, totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const items = filtered.slice(startIdx, startIdx + pageSize);

  const singleCatSlug = selectedCats.length === 1 ? selectedCats[0] : null;
  const categoryMeta = singleCatSlug
    ? facets.categories.find((c) => c.slug === singleCatSlug) ?? null
    : null;

  return {
    items,
    total,
    page: safePage,
    pageSize,
    totalPages,
    facets,
    categoryMeta,
    didYouMean,
    popularSearches: POPULAR_SEARCH_TERMS,
  };
}

export async function suggestCatalog(rawQuery: string, limit = 6): Promise<SuggestResult> {
  const { catRows, products: allProducts } = await loadAllActiveCatalog();
  const clean = rawQuery.trim();
  const safeLimit = Math.min(12, Math.max(1, limit));

  const countByCatId: Record<number, number> = {};
  for (const p of allProducts) {
    countByCatId[p.categoryId] = (countByCatId[p.categoryId] ?? 0) + 1;
  }

  if (!clean) {
    return {
      categories: catRows.slice(0, 4).map((c) => ({
        ...c,
        productCount: countByCatId[c.id] ?? 0,
      })),
      products: allProducts
        .filter((p) => p.isBestseller || p.isFeatured)
        .slice(0, safeLimit)
        .map((p) => ({
          id: p.id,
          name: p.name,
          nameHi: p.nameHi,
          slug: p.slug,
          categoryName: p.categoryName ?? 'Pickles',
          categorySlug: p.categorySlug ?? 'pickles',
          image: p.images[0] || '/src/assets/images/product_mango_achar_1796205207440.jpg',
          spiceLevel: p.spiceLevel,
          startingPrice: getStartingPrice(p),
        })),
    };
  }

  const lower = clean.toLowerCase();
  const matchedCategories = catRows
    .filter((c) => `${c.name} ${c.nameHi} ${c.description}`.toLowerCase().includes(lower))
    .slice(0, 4)
    .map((c) => ({
      ...c,
      productCount: countByCatId[c.id] ?? 0,
    }));

  const scoreMap = await runPostgresSearchIds(clean);
  const rankedProducts = allProducts
    .filter((p) => scoreMap.has(p.id))
    .sort((a, b) => (scoreMap.get(b.id) ?? 0) - (scoreMap.get(a.id) ?? 0))
    .slice(0, safeLimit)
    .map((p) => ({
      id: p.id,
      name: p.name,
      nameHi: p.nameHi,
      slug: p.slug,
      categoryName: p.categoryName ?? 'Pickles',
      categorySlug: p.categorySlug ?? 'pickles',
      image: p.images[0] || '/src/assets/images/product_mango_achar_1796205207440.jpg',
      spiceLevel: p.spiceLevel,
      startingPrice: getStartingPrice(p),
    }));

  return {
    categories: matchedCategories,
    products: rankedProducts,
  };
}

export async function getProductDetailBySlug(
  slug: string,
  options: {
    reviewRating?: number;
    reviewSort?: 'recent' | 'rating' | 'helpful';
    reviewPage?: number;
    reviewLimit?: number;
  } = {}
): Promise<ProductDetailPayload | null> {
  const { products: allProducts } = await loadAllActiveCatalog();
  const product = allProducts.find((p) => p.slug === slug);
  if (!product) return null;

  const allApprovedReviews = await db
    .select()
    .from(reviews)
    .where(and(eq(reviews.productId, product.id), eq(reviews.status, 'approved')))
    .orderBy(desc(reviews.createdAt));

  const ratingBreakdown = computeRatingBreakdown(allApprovedReviews.map((r) => r.rating));

  let filteredReviews = allApprovedReviews;
  if (options.reviewRating && options.reviewRating >= 1 && options.reviewRating <= 5) {
    filteredReviews = filteredReviews.filter((r) => r.rating === options.reviewRating);
  }

  const sortMode = options.reviewSort ?? 'recent';
  const sortedReviews = [...filteredReviews].sort((a, b) => {
    if (sortMode === 'rating') {
      return b.rating - a.rating || b.helpfulCount - a.helpfulCount;
    }
    if (sortMode === 'helpful') {
      return b.helpfulCount - a.helpfulCount || Number(b.verifiedPurchase) - Number(a.verifiedPurchase);
    }
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  const limit = Math.min(20, Math.max(1, options.reviewLimit ?? 4));
  const total = sortedReviews.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const page = Math.min(Math.max(1, options.reviewPage ?? 1), totalPages);
  const pagedReviews = sortedReviews.slice((page - 1) * limit, page * limit).map((r) => ({
    id: r.id,
    productId: r.productId,
    authorName: r.authorName,
    rating: r.rating,
    title: r.title,
    comment: r.comment,
    photoUrl: r.photoUrl,
    photos:
      Array.isArray(r.photos) && r.photos.length > 0
        ? r.photos
        : r.photoUrl
          ? [r.photoUrl]
          : [],
    helpfulCount: r.helpfulCount,
    verifiedPurchase: r.verifiedPurchase,
    status: r.status,
    createdAt: r.createdAt instanceof Date ? r.createdAt.toISOString() : String(r.createdAt),
  }));

  // Related products: same category first, then overlapping tags, fallback to bestsellers
  const tagSet = new Set(product.tags.map((t) => t.toLowerCase()));
  const related = allProducts
    .filter((p) => p.id !== product.id)
    .map((p) => {
      let score = 0;
      if (p.categoryId === product.categoryId) score += 10;
      for (const t of p.tags) {
        if (tagSet.has(t.toLowerCase())) score += 2;
      }
      if (p.isBestseller) score += 1;
      return { product: p, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 8)
    .map((x) => x.product);

  // Frequently bought together: distinct categories / complementary pairings
  const frequentlyBoughtTogether = allProducts
    .filter(
      (p) =>
        p.id !== product.id &&
        p.categoryId !== product.categoryId &&
        p.variants.some((v) => v.active && v.stock > 0)
    )
    .sort((a, b) => Number(b.isBestseller) - Number(a.isBestseller))
    .slice(0, 3);

  return {
    product,
    related,
    frequentlyBoughtTogether,
    reviews: pagedReviews,
    reviewPagination: { page, limit, total, totalPages },
    ratingBreakdown,
  };
}

export async function checkPincodeServiceability(rawPincode: string) {
  await ensureSeeded();
  const pincode = rawPincode.replace(/\D/g, '');
  const prefix = pincode.slice(0, 3);

  const [rateRows, settingsRows] = await Promise.all([
    db.select().from(shippingRates).where(eq(shippingRates.pincodePrefix, prefix)),
    db.select().from(settings).where(eq(settings.key, 'store')),
  ]);

  const rawSettings = (settingsRows[0]?.value ?? {}) as Record<string, unknown>;
  const freeShippingThreshold = Number(rawSettings.freeShippingThreshold ?? 699);

  if (rateRows.length > 0) {
    const r = rateRows[0];
    return {
      pincode,
      pincodePrefix: r.pincodePrefix,
      regionName: r.regionName,
      city: r.city,
      state: r.state,
      deliveryDays: r.deliveryDays,
      estimatedDeliveryDate: formatEstimatedDeliveryDate(r.deliveryDays),
      serviceable: r.serviceable,
      codAvailable: r.codAvailable,
      standardRate: r.standardRate,
      expressRate: r.expressRate,
      freeShippingThreshold,
    };
  }

  const firstDigit = Number(pincode[0]);
  const zoneMap: Record<number, { city: string; state: string; days: number }> = {
    1: { city: 'New Delhi / North Zone', state: 'Delhi NCR', days: 4 },
    2: { city: 'Lucknow / UP Zone', state: 'Uttar Pradesh', days: 4 },
    3: { city: 'Jaipur / West Zone', state: 'Rajasthan', days: 3 },
    4: { city: 'Mumbai / West Zone', state: 'Maharashtra', days: 4 },
    5: { city: 'Bengaluru / South Zone', state: 'Karnataka', days: 5 },
    6: { city: 'Chennai / South Zone', state: 'Tamil Nadu', days: 5 },
    7: { city: 'Kolkata / East Zone', state: 'West Bengal', days: 5 },
    8: { city: 'Patna / East Zone', state: 'Bihar', days: 5 },
  };
  const fallback = zoneMap[firstDigit];
  const serviceable = Boolean(fallback) && prefix !== '999';

  return {
    pincode,
    pincodePrefix: prefix,
    regionName: fallback ? fallback.city : 'Unserviceable Postal Zone',
    city: fallback ? fallback.city.split(' / ')[0] : 'Remote Area',
    state: fallback ? fallback.state : 'India',
    deliveryDays: fallback ? fallback.days : 0,
    estimatedDeliveryDate: fallback ? formatEstimatedDeliveryDate(fallback.days) : '',
    serviceable,
    codAvailable: serviceable && firstDigit !== 7,
    standardRate: Number(rawSettings.standardShippingFee ?? 60),
    expressRate: Number(rawSettings.expressShippingFee ?? 130),
    freeShippingThreshold,
  };
}

export async function recalculateProductRatings(productId: number): Promise<void> {
  const approved = await db
    .select({ rating: reviews.rating })
    .from(reviews)
    .where(and(eq(reviews.productId, productId), eq(reviews.status, 'approved')));

  if (approved.length > 0) {
    const avg = (approved.reduce((acc, r) => acc + r.rating, 0) / approved.length).toFixed(2);
    await db
      .update(products)
      .set({ ratingAvg: avg, reviewCount: approved.length })
      .where(eq(products.id, productId));
  }
}

export async function checkVerifiedPurchase(userId: number | undefined, productId: number): Promise<boolean> {
  if (!userId) return false;
  const matches = await db
    .select({ id: orderItems.id })
    .from(orderItems)
    .where(
      and(
        eq(orderItems.productId, productId),
        inArray(
          orderItems.orderId,
          sql`(SELECT id FROM orders WHERE user_id = ${userId} AND order_status <> 'cancelled')`
        )
      )
    )
    .limit(1);
  return matches.length > 0;
}
