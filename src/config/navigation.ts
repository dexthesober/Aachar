import type { ProductDTO } from '../lib/catalog';
import type { HomeCategory } from '../pages/HomePage';

export interface NavLinkItem {
  id: string;
  labelKey: string;
  fallbackLabel: string;
  path: string;
  hasMegaMenu?: boolean;
}

export interface MegaMenuCategoryItem {
  slug: string;
  name: string;
  nameHi: string;
  description: string;
  path: string;
}

export interface MegaMenuFilterItem {
  label: string;
  sublabel?: string;
  path: string;
}

export interface FeaturedMegaProduct {
  name: string;
  nameHi: string;
  slug: string;
  categoryName: string;
  price: number;
  image: string;
  badge: string;
}

export const HEADER_NAV_LINKS: NavLinkItem[] = [
  { id: 'shop', labelKey: 'navShop', fallbackLabel: 'Shop', path: '/shop', hasMegaMenu: true },
  {
    id: 'combos',
    labelKey: 'navCombos',
    fallbackLabel: 'Gift Packs',
    path: '/shop?category=gift-hampers',
  },
  { id: 'story', labelKey: 'navStory', fallbackLabel: 'Our Story', path: '/about' },
  { id: 'blog', labelKey: 'navBlog', fallbackLabel: 'Journal', path: '/blog' },
  { id: 'track', labelKey: 'navTrack', fallbackLabel: 'Track Order', path: '/track-order' },
  { id: 'contact', labelKey: 'navContact', fallbackLabel: 'Contact', path: '/contact' },
];

export const MEGA_MENU_CATEGORIES: MegaMenuCategoryItem[] = [
  {
    slug: 'mango-pickles',
    name: 'Mango Pickles',
    nameHi: 'आम का अचार',
    description: 'Heirloom Ramkela & sweet-tangy Chunda jars',
    path: '/shop?category=mango-pickles',
  },
  {
    slug: 'lemon-amla',
    name: 'Lemon & Amla',
    nameHi: 'नींबू व आंवला',
    description: 'Oil-free Nimbu Khatta Meetha & Murabba',
    path: '/shop?category=lemon-amla',
  },
  {
    slug: 'chilli-garlic',
    name: 'Chilli & Garlic',
    nameHi: 'मिर्च व लहसुन',
    description: 'Banarasi stuffed Lal Mirch & spiced Lahsun',
    path: '/shop?category=chilli-garlic',
  },
  {
    slug: 'mixed-veg',
    name: 'Mixed Veg & Carrot',
    nameHi: 'मिश्रित व गाजर-गोभी',
    description: 'Winter Gobhi Shalgam Gajar & Ker Sangri',
    path: '/shop?category=mixed-veg',
  },
  {
    slug: 'chutneys-murabba',
    name: 'Chutneys & Murabba',
    nameHi: 'चटनी व मुरब्बा',
    description: 'Traditional spiced sweet murabbas & chutneys',
    path: '/shop?category=chutneys-murabba',
  },
  {
    slug: 'gift-hampers',
    name: 'Combos & Gift Packs',
    nameHi: 'उपहार व कॉम्बो',
    description: 'NRI travel-safe hampers & festive boxes',
    path: '/shop?category=gift-hampers',
  },
];

export const SPICE_LEVEL_LINKS: MegaMenuFilterItem[] = [
  { label: 'Mild & Sweet (1–2)', sublabel: 'Kids & murabba lovers', path: '/shop?spice=mild' },
  { label: 'Classic Balanced (3)', sublabel: 'Daily dal-chawal pairing', path: '/shop?spice=medium' },
  { label: 'Fiery Rajasthani (4–5)', sublabel: 'Bold chilli & garlic kick', path: '/shop?spice=hot' },
  { label: 'Oil-Free Pickles', sublabel: 'Zero mustard oil batches', path: '/shop?oilFree=true' },
];

export const WEIGHT_LINKS: MegaMenuFilterItem[] = [
  { label: '250g Tasting Jar', sublabel: 'Starter & travel friendly', path: '/shop?weight=250g' },
  { label: '500g Family Jar', sublabel: 'Most popular kitchen size', path: '/shop?weight=500g' },
  { label: '1kg Pantry Saver', sublabel: 'Best value per 100g', path: '/shop?weight=1kg' },
  { label: 'Festive Gift Assortments', sublabel: 'Sealed brass-spoon hampers', path: '/shop?category=gift-hampers' },
];

export const FEATURED_MEGA_PICKLE_FALLBACK: FeaturedMegaProduct = {
  name: 'Rajasthani Kacchi Kairi Aam Achar',
  nameHi: 'राजस्थानी कच्ची कैरी आम का अचार',
  slug: 'rajasthani-kacchi-kairi-aam-achar',
  categoryName: 'Mango Pickles',
  price: 249,
  image: '/src/assets/images/product_mango_achar_1796205207440.jpg',
  badge: 'Jaipur Bestseller',
};

export function hydrateMegaMenuData(
  categories: HomeCategory[],
  products: ProductDTO[]
): {
  categories: MegaMenuCategoryItem[];
  featured: FeaturedMegaProduct;
} {
  const mergedCategories: MegaMenuCategoryItem[] =
    categories.length > 0
      ? categories.map((c) => ({
          slug: c.slug,
          name: c.name,
          nameHi: c.nameHi,
          description: c.description,
          path: `/shop?category=${encodeURIComponent(c.slug)}`,
        }))
      : MEGA_MENU_CATEGORIES;

  const featuredCandidate =
    products.find((p) => p.active && p.isFeatured) ||
    products.find((p) => p.active && p.isBestseller) ||
    products[0];

  if (!featuredCandidate) {
    return {
      categories: mergedCategories,
      featured: FEATURED_MEGA_PICKLE_FALLBACK,
    };
  }

  const activeVariants = featuredCandidate.variants.filter((v) => v.active);
  const pricePool = activeVariants.length > 0 ? activeVariants : featuredCandidate.variants;
  const minPrice = pricePool.length > 0 ? Math.min(...pricePool.map((v) => v.price)) : 299;

  return {
    categories: mergedCategories,
    featured: {
      name: featuredCandidate.name,
      nameHi: featuredCandidate.nameHi,
      slug: featuredCandidate.slug,
      categoryName: featuredCandidate.categoryName || 'Handmade Pickle',
      price: minPrice,
      image: featuredCandidate.images[0] || FEATURED_MEGA_PICKLE_FALLBACK.image,
      badge: featuredCandidate.isBestseller ? 'Jaipur Bestseller' : 'Seasonal Batch',
    },
  };
}

export const FOOTER_QUICK_LINKS = [
  { label: 'All Homemade Pickles', path: '/shop' },
  { label: 'Gift Packs & Combos', path: '/shop?category=gift-hampers' },
  { label: 'Our 1984 Story', path: '/about' },
  { label: 'Recipes & Journal', path: '/blog' },
  { label: '3D Courtyard Tour', path: '/kitchen-world' },
  { label: 'Wholesale & Bulk', path: '/wholesale' },
];

export const FOOTER_CUSTOMER_CARE_LINKS = [
  { label: 'Track Your Order', path: '/track-order' },
  { label: 'Shipping & Delivery', path: '/policies/shipping' },
  { label: 'Returns & Refunds', path: '/policies/returns' },
  { label: 'Cancellation Policy', path: '/policies/cancellation' },
  { label: 'Frequently Asked Questions', path: '/faq' },
  { label: 'Accessibility', path: '/accessibility' },
  { label: 'Contact Us', path: '/contact' },
];
