import type { ProductDTO } from './catalog';

export type HomeSectionKey =
  | 'hero'
  | 'usp'
  | 'categories'
  | 'bestsellers'
  | 'story'
  | 'how_its_made'
  | 'new_arrivals'
  | 'combos'
  | 'trust_stats'
  | 'testimonials'
  | 'instagram'
  | 'faq'
  | 'newsletter';

export interface HomeSectionConfig {
  key: HomeSectionKey;
  enabled: boolean;
  order: number;
  label?: string;
}

export interface HomeBanner {
  id: number;
  title: string;
  titleHi?: string;
  kicker?: string;
  subtitle: string;
  subtitleHi?: string;
  ctaLabel: string;
  ctaHref: string;
  secondaryCtaLabel?: string;
  secondaryCtaHref?: string;
  image: string;
  mobileImage?: string;
  active: boolean;
  sortOrder: number;
}

export interface HomeCategory {
  id: number;
  name: string;
  nameHi: string;
  slug: string;
  description: string;
  image: string;
  sortOrder?: number;
  productCount?: number;
}

export interface HomeReview {
  id: number;
  productId: number;
  authorName: string;
  city?: string;
  rating: number;
  title: string;
  comment: string;
  verifiedPurchase: boolean;
}

export interface HomeBlog {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  category: string;
  readTime: string;
  coverImage: string;
}

export interface HomeTrustStats {
  households: number;
  jarsShipped: number;
  citiesServed: number;
  foundedYear: number;
}

export interface InstagramTile {
  id: string;
  image: string;
  alt: string;
  caption: string;
  handle: string;
  likes: number;
  href: string;
}

export interface HomeSettingsData {
  freeShippingThreshold: number;
  fssaiNumber: string;
  announcements: string[];
  homeSections: HomeSectionConfig[];
  stats: HomeTrustStats;
}

export interface HomeData {
  banners: HomeBanner[];
  categories: HomeCategory[];
  bestsellers: ProductDTO[];
  newArrivals: ProductDTO[];
  giftCombos: ProductDTO[];
  blogs: HomeBlog[];
  reviews: HomeReview[];
  instagramFeed: InstagramTile[];
  settings: HomeSettingsData;
}

export const DEFAULT_HOME_SECTIONS: HomeSectionConfig[] = [
  { key: 'hero', enabled: true, order: 1, label: 'Hero Slider' },
  { key: 'usp', enabled: true, order: 2, label: 'USP Trust Strip' },
  { key: 'categories', enabled: true, order: 3, label: 'Featured Categories' },
  { key: 'bestsellers', enabled: true, order: 4, label: 'Bestsellers' },
  { key: 'story', enabled: true, order: 5, label: 'Our Story Teaser' },
  { key: 'how_its_made', enabled: true, order: 6, label: "How It's Made" },
  { key: 'new_arrivals', enabled: true, order: 7, label: 'New Arrivals' },
  { key: 'combos', enabled: true, order: 8, label: 'Combos & Gifting' },
  { key: 'trust_stats', enabled: true, order: 9, label: 'Social Proof Stats' },
  { key: 'testimonials', enabled: true, order: 10, label: 'Customer Testimonials' },
  { key: 'instagram', enabled: true, order: 11, label: 'Instagram Kitchen Feed' },
  { key: 'faq', enabled: true, order: 12, label: 'FAQ Teaser' },
  { key: 'newsletter', enabled: true, order: 13, label: 'Newsletter Signup' },
];

export const DEFAULT_HOME_STATS: HomeTrustStats = {
  households: 12400,
  jarsShipped: 48600,
  citiesServed: 420,
  foundedYear: 1984,
};

/**
 * NOTE (Future Integration): Replace this static showcase list with a scheduled fetch
 * from the Meta Instagram Basic Display / Graph API (`/me/media?fields=id,caption,media_url,permalink`)
 * cached on the server in `src/lib/data/home.ts`.
 */
export const STATIC_INSTAGRAM_FEED: InstagramTile[] = [
  {
    id: 'ig-1',
    image: '/src/assets/images/story_sun_curing_1796205210420.jpg',
    alt: 'Glazed ceramic barni pickle jars curing under morning sunlight in Jaipur',
    caption: 'Day 14 of sun-curing our summer Ramkela kairi batch under cotton muslin.',
    handle: '@ranaaachar',
    likes: 412,
    href: 'https://instagram.com/ranaaachar',
  },
  {
    id: 'ig-2',
    image: '/src/assets/images/product_mango_achar_1796205207440.jpg',
    alt: 'Freshly mixed Rajasthani raw mango pickle with fenugreek and cold-pressed mustard oil',
    caption: 'Cold-pressed yellow mustard oil meeting hand-pounded rai and saunf.',
    handle: '@ranaaachar',
    likes: 368,
    href: 'https://instagram.com/ranaaachar',
  },
  {
    id: 'ig-3',
    image: '/src/assets/images/product_garlic_chilli_1796205208067.jpg',
    alt: 'Banarasi stuffed red chillies and mountain garlic cloves in clay bowl',
    caption: 'January Varanasi Lal Mirch stuffed carefully with roasted amchur masala.',
    handle: '@ranaaachar',
    likes: 529,
    href: 'https://instagram.com/ranaaachar',
  },
  {
    id: 'ig-4',
    image: '/src/assets/images/product_nimbu_amla_1796205208921.jpg',
    alt: 'Zero-oil khatta-meetha kagzi lemon pickle and saffron amla murabba',
    caption: 'Zero-oil kagzi nimbu resting in Kolhapuri jaggery, black pepper & cardamom.',
    handle: '@ranaaachar',
    likes: 294,
    href: 'https://instagram.com/ranaaachar',
  },
  {
    id: 'ig-5',
    image: '/src/assets/images/product_gift_hamper_1796205208562.jpg',
    alt: 'Artisanal cotton-paper pickle gift hamper box with brass tasting spoon',
    caption: 'Tied with jute twine and a brass tasting spoon — ready for Diwali & flights.',
    handle: '@ranaaachar',
    likes: 477,
    href: 'https://instagram.com/ranaaachar',
  },
  {
    id: 'ig-6',
    image: '/src/assets/images/hero_rana_aachar_1796205206534.jpg',
    alt: 'Warm thali pairing with homemade pickles and whole Rajasthan spices',
    caption: 'Ghar jaisa swaad: hot ajwain parathas, fresh dahi, and a spoon of Hing Aam.',
    handle: '@ranaaachar',
    likes: 615,
    href: 'https://instagram.com/ranaaachar',
  },
];

export const HOME_FAQ_ITEMS = [
  {
    q: 'Are Rana Aachar jars genuinely free from Class II preservatives?',
    a: 'Yes. Every batch is preserved naturally through 21 days of Rajasthan sunlight, sea salt, cold-pressed kachi ghani mustard oil, and whole spices—never sodium benzoate, acetic acid, or synthetic colour.',
  },
  {
    q: 'How are jars packed for pan-India shipping and NRI air luggage?',
    a: 'All jars receive an inner heat-induction foil seal, an outer leak-lock cap, and shock-absorbing corrugated sleeves so oil never seeps during surface shipping or international flight transit.',
  },
  {
    q: 'What is the shelf life and how should I store my pickle jar?',
    a: 'Mustard-oil and jaggery pickles stay fresh for 12 to 18 months at room temperature. Store away from stove steam, keep spices submerged in oil where applicable, and always use a dry spoon.',
  },
  {
    q: 'Do you offer Cash on Delivery (COD) and how much does shipping cost?',
    a: 'Prepaid shipping is free across India above ₹699 (otherwise ₹60 standard). Cash on Delivery is available on most serviceable pincodes for a flat ₹40 courier collection fee.',
  },
  {
    q: 'What if a glass jar arrives cracked or damaged in transit?',
    a: 'Share an unboxing photo within 48 hours of delivery on WhatsApp or email. We dispatch an immediate free replacement jar or issue a full refund with zero hassle.',
  },
  {
    q: 'Which pickles are oil-free or suitable for Jain households?',
    a: 'Our Oil-Free Nimbu Khatta-Meetha, Gujarati Mango Chhunda, Imli Khajoor Chutney, and Kesar Amla Murabba contain zero added oil, and 13+ varieties are prepared 100% without onion or garlic.',
  },
];

const VALID_SECTION_KEYS = new Set<HomeSectionKey>(
  DEFAULT_HOME_SECTIONS.map((s) => s.key)
);

/**
 * Normalizes, deduplicates, and sorts admin-configured homepage section order.
 * Any missing canonical sections are appended cleanly in default order.
 */
export function sortAndFilterHomeSections(
  configured?: Partial<HomeSectionConfig>[] | null
): HomeSectionConfig[] {
  if (!Array.isArray(configured) || configured.length === 0) {
    return [...DEFAULT_HOME_SECTIONS];
  }

  const seen = new Set<HomeSectionKey>();
  const normalized: HomeSectionConfig[] = [];

  for (const raw of configured) {
    if (!raw || !raw.key || !VALID_SECTION_KEYS.has(raw.key)) continue;
    if (seen.has(raw.key)) continue;
    seen.add(raw.key);
    const fallback = DEFAULT_HOME_SECTIONS.find((d) => d.key === raw.key)!;
    normalized.push({
      key: raw.key,
      enabled: typeof raw.enabled === 'boolean' ? raw.enabled : fallback.enabled,
      order: typeof raw.order === 'number' && Number.isFinite(raw.order) ? raw.order : fallback.order,
      label: raw.label || fallback.label,
    });
  }

  for (const fallback of DEFAULT_HOME_SECTIONS) {
    if (!seen.has(fallback.key)) {
      normalized.push({
        ...fallback,
        order: fallback.order + 100,
      });
    }
  }

  return normalized
    .sort((a, b) => a.order - b.order)
    .filter((section) => section.enabled);
}

/**
 * Extracts "Meera Rathore" and "Jaipur" from "Meera Rathore, Jaipur".
 */
export function extractReviewerCity(
  authorName: string,
  explicitCity?: string
): { name: string; city: string } {
  if (explicitCity && explicitCity.trim().length > 0) {
    return { name: authorName.trim(), city: explicitCity.trim() };
  }
  const parts = authorName.split(',');
  if (parts.length >= 2) {
    const city = parts.pop()!.trim();
    const name = parts.join(',').trim();
    return { name: name || authorName.trim(), city: city || 'India' };
  }
  return { name: authorName.trim(), city: 'Verified Home Kitchen' };
}

export function deriveInitials(name: string): string {
  const tokens = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return 'RA';
  if (tokens.length === 1) return tokens[0].slice(0, 2).toUpperCase();
  return `${tokens[0][0]}${tokens[tokens.length - 1][0]}`.toUpperCase();
}

export function calculateComboSavings(product: ProductDTO): number {
  const activeVariants = product.variants.filter((v) => v.active);
  const pool = activeVariants.length > 0 ? activeVariants : product.variants;
  if (pool.length === 0) return 0;
  const primary = pool[0];
  return Math.max(0, primary.mrp - primary.price);
}
