import { desc, eq, sql } from 'drizzle-orm';
import { db } from '../../db/index.ts';
import {
  banners,
  blogPosts,
  categories,
  orderItems,
  products,
  productVariants,
  reviews,
  settings,
} from '../../db/schema.ts';
import { ensureSeeded } from '../../db/seed.ts';
import type { ProductDTO } from '../catalog.ts';
import {
  DEFAULT_HOME_SECTIONS,
  DEFAULT_HOME_STATS,
  extractReviewerCity,
  STATIC_INSTAGRAM_FEED,
  type HomeBanner,
  type HomeCategory,
  type HomeData,
  type HomeSectionConfig,
  type HomeTrustStats,
} from '../home-config.ts';

const CACHE_TTL_MS = 60_000;
let cachedHome: { data: HomeData; expiresAt: number } | null = null;

export function invalidateHomeCache(): void {
  cachedHome = null;
}

export async function getCachedHomeData(): Promise<HomeData> {
  if (cachedHome && Date.now() < cachedHome.expiresAt) {
    return cachedHome.data;
  }
  const data = await getHomeData();
  cachedHome = {
    data,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };
  return data;
}

const BANNER_META_BY_SORT: Record<
  number,
  { kicker: string; titleHi: string; subtitleHi: string; secondaryCtaLabel?: string; secondaryCtaHref?: string }
> = {
  1: {
    kicker: 'Jaipur Heritage Kitchen · Since 1984',
    titleHi: 'धूप में पका असली घर जैसा स्वाद',
    subtitleHi: 'ताज़ी कच्ची कैरी व कच्ची घानी सरसों तेल में छोटे बैच में बना पारंपरिक अचार।',
    secondaryCtaLabel: 'Explore Our Courtyard',
    secondaryCtaHref: '/kitchen-world',
  },
  2: {
    kicker: 'Gifting & NRI Pantry Care',
    titleHi: 'त्यौहार और यात्रा के लिए विशेष उपहार बॉक्स',
    subtitleHi: 'लीक-प्रूफ सील और पीतल की चम्मच के साथ, दिवाली या विदेश यात्रा के लिए बिल्कुल उपयुक्त।',
    secondaryCtaLabel: 'Corporate Bulk Enquiries',
    secondaryCtaHref: '/wholesale',
  },
  3: {
    kicker: 'Zero-Oil Digestive Classics',
    titleHi: 'बिना तेल के पाचन वर्धक नींबू व आंवला अचार',
    subtitleHi: 'कोल्हापुरी गुड़, सेंधा नमक और भुने जीरे में पके हल्के, रोज़ाना खाने योग्य अचार।',
    secondaryCtaLabel: 'Shop Jain Specials',
    secondaryCtaHref: '/shop?category=jain-specials',
  },
  4: {
    kicker: 'Seasonal Mandis · Limited Small Batches',
    titleHi: 'राजस्थान की विशेष केर सांगरी और सर्दियों का गाजर अचार',
    subtitleHi: 'मारवाड़ी डेजर्ट हार्वेस्ट और दिल्ली की लाल गाजर से तैयार ताज़ा बैच।',
    secondaryCtaLabel: 'Read Craft Journal',
    secondaryCtaHref: '/blog',
  },
};

export async function getHomeData(): Promise<HomeData> {
  await ensureSeeded();

  const [
    catRows,
    prodRows,
    varRows,
    bannerRows,
    blogRows,
    reviewRows,
    settingsRows,
    salesAggRows,
  ] = await Promise.all([
    db.select().from(categories).orderBy(categories.sortOrder),
    db.select().from(products).where(eq(products.active, true)).orderBy(products.id),
    db.select().from(productVariants).where(eq(productVariants.active, true)).orderBy(productVariants.id),
    db.select().from(banners).where(eq(banners.active, true)).orderBy(banners.sortOrder),
    db
      .select()
      .from(blogPosts)
      .where(eq(blogPosts.published, true))
      .orderBy(desc(blogPosts.createdAt))
      .limit(4),
    db
      .select()
      .from(reviews)
      .where(eq(reviews.status, 'approved'))
      .orderBy(desc(reviews.createdAt))
      .limit(8),
    db.select().from(settings).where(eq(settings.key, 'store')),
    db
      .select({
        productId: orderItems.productId,
        unitsSold: sql<number>`coalesce(sum(${orderItems.quantity}), 0)`,
      })
      .from(orderItems)
      .groupBy(orderItems.productId),
  ]);

  const catMap = Object.fromEntries(catRows.map((c) => [c.id, c]));
  const countByCatId: Record<number, number> = {};
  for (const p of prodRows) {
    countByCatId[p.categoryId] = (countByCatId[p.categoryId] ?? 0) + 1;
  }

  const varsByProduct: Record<number, typeof varRows> = {};
  for (const v of varRows) {
    (varsByProduct[v.productId] ??= []).push(v);
  }

  const salesByProduct: Record<number, number> = {};
  for (const s of salesAggRows) {
    salesByProduct[s.productId] = Number(s.unitsSold ?? 0);
  }

  const hydratedProducts: ProductDTO[] = prodRows.map((p) => ({
    ...p,
    categoryName: catMap[p.categoryId]?.name ?? 'Pickles',
    categorySlug: catMap[p.categoryId]?.slug ?? 'pickles',
    variants: varsByProduct[p.id] ?? [],
  }));

  const hydratedCategories: HomeCategory[] = catRows.map((c) => ({
    ...c,
    productCount: countByCatId[c.id] ?? 0,
  }));

  const bestsellers = [...hydratedProducts]
    .filter((p) => p.isBestseller || (salesByProduct[p.id] ?? 0) > 0)
    .sort(
      (a, b) =>
        (salesByProduct[b.id] ?? 0) - (salesByProduct[a.id] ?? 0) ||
        Number(b.isBestseller) - Number(a.isBestseller) ||
        b.reviewCount - a.reviewCount
    )
    .slice(0, 8);

  const newArrivals = [...hydratedProducts]
    .filter((p) => p.isNewArrival)
    .sort((a, b) => b.id - a.id)
    .slice(0, 4);

  const giftCombos = hydratedProducts.filter(
    (p) => p.categorySlug === 'gift-hampers' || p.tags.some((tag) => /gift|combo|nri/i.test(tag))
  );

  const hydratedBanners: HomeBanner[] = bannerRows.map((b, idx) => {
    const meta = BANNER_META_BY_SORT[b.sortOrder] ?? BANNER_META_BY_SORT[idx + 1];
    return {
      ...b,
      kicker: meta?.kicker,
      titleHi: meta?.titleHi,
      subtitleHi: meta?.subtitleHi,
      secondaryCtaLabel: meta?.secondaryCtaLabel,
      secondaryCtaHref: meta?.secondaryCtaHref,
      mobileImage: b.image,
    };
  });

  const hydratedReviews = reviewRows.map((rev) => {
    const { name, city } = extractReviewerCity(rev.authorName);
    return {
      id: rev.id,
      productId: rev.productId,
      authorName: name,
      city,
      rating: rev.rating,
      title: rev.title,
      comment: rev.comment,
      verifiedPurchase: rev.verifiedPurchase,
    };
  });

  const rawSettings = (settingsRows[0]?.value ?? {}) as Record<string, unknown>;
  const rawAnnouncements = Array.isArray(rawSettings.announcements)
    ? (rawSettings.announcements as string[])
    : typeof rawSettings.announcementText === 'string' && rawSettings.announcementText
      ? [rawSettings.announcementText]
      : [
          'Free Pan-India Shipping above ₹699 · Use code RANA10 for 10% off',
          'Summer Ramkela Mango & Banarasi Lal Mirch Batches Freshly Sun-Cured',
          'NRI Travel-Safe Leak-Lock Gift Hampers — Ready for Domestic & International Flights',
        ];

  const homeSections = Array.isArray(rawSettings.homeSections)
    ? (rawSettings.homeSections as HomeSectionConfig[])
    : DEFAULT_HOME_SECTIONS;

  const rawStats = (rawSettings.stats ?? {}) as Partial<HomeTrustStats>;
  const stats: HomeTrustStats = {
    households: Number(rawStats.households) || DEFAULT_HOME_STATS.households,
    jarsShipped: Number(rawStats.jarsShipped) || DEFAULT_HOME_STATS.jarsShipped,
    citiesServed: Number(rawStats.citiesServed) || DEFAULT_HOME_STATS.citiesServed,
    foundedYear: Number(rawStats.foundedYear) || DEFAULT_HOME_STATS.foundedYear,
  };

  return {
    banners: hydratedBanners,
    categories: hydratedCategories,
    bestsellers,
    newArrivals,
    giftCombos,
    blogs: blogRows,
    reviews: hydratedReviews,
    instagramFeed: STATIC_INSTAGRAM_FEED,
    settings: {
      freeShippingThreshold: Number(rawSettings.freeShippingThreshold) || 699,
      fssaiNumber: String(rawSettings.fssaiNumber || '12224027000814'),
      announcements: rawAnnouncements,
      homeSections,
      stats,
    },
  };
}
