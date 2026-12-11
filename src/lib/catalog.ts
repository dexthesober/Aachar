export interface VariantDTO {
  id: number;
  productId: number;
  weightLabel: string;
  sku: string;
  price: number;
  mrp: number;
  stock: number;
  active: boolean;
}

export interface ProductDTO {
  id: number;
  name: string;
  nameHi: string;
  slug: string;
  categoryId: number;
  categoryName?: string;
  categorySlug?: string;
  shortDesc: string;
  description: string;
  ingredients: string;
  nutritionInfo: {
    servingSize: string;
    calories: string;
    protein: string;
    carbs: string;
    fat: string;
    sodium: string;
  };
  storageTips: string;
  servingSuggestions?: string;
  shelfLife: string;
  spiceLevel: number;
  isOilFree: boolean;
  isJainFriendly: boolean;
  isVegetarian: boolean;
  isBestseller: boolean;
  isNewArrival: boolean;
  isFeatured: boolean;
  gstRate: number;
  tags: string[];
  images: string[];
  seoTitle: string;
  seoDescription: string;
  ratingAvg: string;
  reviewCount: number;
  active: boolean;
  variants: VariantDTO[];
}

export interface CatalogFilterParams {
  categorySlug?: string;
  minPrice?: number;
  maxPrice?: number;
  spiceLevels?: number[];
  weights?: string[];
  oilFreeOnly?: boolean;
  jainOnly?: boolean;
  minRating?: number;
  search?: string;
  sort?: 'featured' | 'price-asc' | 'price-desc' | 'rating' | 'newest' | 'bestsellers';
}

export function getDefaultVariant(product: ProductDTO): VariantDTO | undefined {
  const activeVariants = product.variants.filter((v) => v.active);
  return activeVariants.find((v) => v.weightLabel === '500g') ?? activeVariants[0] ?? product.variants[0];
}

export function getStartingPrice(product: ProductDTO): number {
  const active = product.variants.filter((v) => v.active);
  const pool = active.length > 0 ? active : product.variants;
  if (pool.length === 0) return 0;
  return Math.min(...pool.map((v) => v.price));
}

export function filterAndSortProducts(
  products: ProductDTO[],
  filters: CatalogFilterParams
): ProductDTO[] {
  const q = (filters.search ?? '').trim().toLowerCase();

  const filtered = products.filter((p) => {
    if (!p.active) return false;

    if (filters.categorySlug && filters.categorySlug !== 'all') {
      if (p.categorySlug !== filters.categorySlug) return false;
    }

    const startPrice = getStartingPrice(p);
    if (typeof filters.minPrice === 'number' && startPrice < filters.minPrice) {
      return false;
    }
    if (typeof filters.maxPrice === 'number' && startPrice > filters.maxPrice) {
      return false;
    }

    if (filters.spiceLevels && filters.spiceLevels.length > 0) {
      if (!filters.spiceLevels.includes(p.spiceLevel)) return false;
    }

    if (filters.weights && filters.weights.length > 0) {
      const hasWeight = p.variants.some(
        (v) => v.active && filters.weights!.includes(v.weightLabel)
      );
      if (!hasWeight) return false;
    }

    if (filters.oilFreeOnly && !p.isOilFree) return false;
    if (filters.jainOnly && !p.isJainFriendly) return false;

    if (typeof filters.minRating === 'number' && Number(p.ratingAvg) < filters.minRating) {
      return false;
    }

    if (q.length > 0) {
      const haystack = [
        p.name,
        p.nameHi,
        p.shortDesc,
        p.ingredients,
        p.categoryName ?? '',
        ...p.tags,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(q)) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  switch (filters.sort) {
    case 'price-asc':
      sorted.sort((a, b) => getStartingPrice(a) - getStartingPrice(b));
      break;
    case 'price-desc':
      sorted.sort((a, b) => getStartingPrice(b) - getStartingPrice(a));
      break;
    case 'rating':
      sorted.sort((a, b) => Number(b.ratingAvg) - Number(a.ratingAvg));
      break;
    case 'newest':
      sorted.sort(
        (a, b) => Number(b.isNewArrival) - Number(a.isNewArrival) || b.id - a.id
      );
      break;
    case 'bestsellers':
      sorted.sort(
        (a, b) => Number(b.isBestseller) - Number(a.isBestseller) || b.reviewCount - a.reviewCount
      );
      break;
    default:
      sorted.sort(
        (a, b) =>
          Number(b.isFeatured) - Number(a.isFeatured) ||
          Number(b.isBestseller) - Number(a.isBestseller) ||
          a.id - b.id
      );
  }

  return sorted;
}

export function getSpiceLabel(level: number, lang: 'en' | 'hi' = 'en'): string {
  const labels = {
    en: ['Sweet & Mild', 'Gentle Tang', 'Classic Medium', 'Bold & Spiced', 'Fiery Rajasthani'],
    hi: ['मीठा व हल्का', 'हल्का चटपटा', 'पारंपरिक मध्यम', 'तीखा मसालेदार', 'तेज़ राजस्थानी'],
  };
  const idx = Math.max(0, Math.min(4, Math.round(level) - 1));
  return labels[lang][idx];
}
