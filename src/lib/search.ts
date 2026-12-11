import type { ProductDTO } from './catalog';
import type { HomeCategory } from '../pages/HomePage';

export interface SearchProductHit {
  id: number;
  name: string;
  nameHi: string;
  slug: string;
  categoryName?: string;
  categorySlug?: string;
  image: string;
  spiceLevel: number;
  startingPrice: number;
}

export function buildShopUrl(params: {
  category?: string;
  search?: string;
  spice?: string;
  weight?: string;
  oilFree?: boolean;
  sort?: string;
}): string {
  const qs = new URLSearchParams();
  if (params.category && params.category !== 'all') qs.set('category', params.category);
  if (params.search?.trim()) qs.set('search', params.search.trim());
  if (params.spice) qs.set('spice', params.spice);
  if (params.weight) qs.set('weight', params.weight);
  if (params.oilFree) qs.set('oilFree', 'true');
  if (params.sort && params.sort !== 'featured') qs.set('sort', params.sort);
  const queryString = qs.toString();
  return queryString ? `/shop?${queryString}` : '/shop';
}

export function parseSpiceFilterParam(param: string | null): number[] {
  if (!param) return [];
  if (param === 'mild') return [1, 2];
  if (param === 'medium') return [3];
  if (param === 'hot') return [4, 5];
  const parsed = param
    .split(',')
    .map((n) => Number(n.trim()))
    .filter((n) => Number.isInteger(n) && n >= 1 && n <= 5);
  return parsed;
}

export function computeDiscountPercent(price: number, mrp: number): number {
  if (!mrp || mrp <= price || price <= 0) return 0;
  return Math.round(((mrp - price) / mrp) * 100);
}

export function rankLocalSearchResults(
  products: ProductDTO[],
  categories: HomeCategory[],
  rawQuery: string,
  limit = 6
): { categories: HomeCategory[]; products: SearchProductHit[] } {
  const q = rawQuery.trim().toLowerCase();
  if (!q) {
    const best = products
      .filter((p) => p.active && (p.isBestseller || p.isFeatured))
      .slice(0, limit)
      .map((p) => {
        const activeVars = p.variants.filter((v) => v.active);
        const minPrice = activeVars.length ? Math.min(...activeVars.map((v) => v.price)) : 0;
        return {
          id: p.id,
          name: p.name,
          nameHi: p.nameHi,
          slug: p.slug,
          categoryName: p.categoryName,
          categorySlug: p.categorySlug,
          image: p.images[0] || '/src/assets/images/product_mango_achar_1796205207440.jpg',
          spiceLevel: p.spiceLevel,
          startingPrice: minPrice,
        };
      });
    return { categories: categories.slice(0, 4), products: best };
  }

  const matchedCats = categories
    .filter((c) => `${c.name} ${c.nameHi} ${c.description}`.toLowerCase().includes(q))
    .slice(0, 4);

  const scored = products
    .filter((p) => p.active)
    .map((p) => {
      let score = 0;
      const nameL = p.name.toLowerCase();
      const catL = (p.categoryName || '').toLowerCase();
      const tagsL = p.tags.join(' ').toLowerCase();
      const restL = `${p.nameHi} ${p.shortDesc} ${p.ingredients}`.toLowerCase();

      if (nameL.startsWith(q)) score += 10;
      else if (nameL.includes(q)) score += 6;
      if (catL.includes(q)) score += 4;
      if (tagsL.includes(q)) score += 3;
      if (restL.includes(q)) score += 1;

      return { product: p, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ product: p }) => {
      const activeVars = p.variants.filter((v) => v.active);
      const minPrice = activeVars.length ? Math.min(...activeVars.map((v) => v.price)) : 0;
      return {
        id: p.id,
        name: p.name,
        nameHi: p.nameHi,
        slug: p.slug,
        categoryName: p.categoryName,
        categorySlug: p.categorySlug,
        image: p.images[0] || '/src/assets/images/product_mango_achar_1796205207440.jpg',
        spiceLevel: p.spiceLevel,
        startingPrice: minPrice,
      };
    });

  return { categories: matchedCats, products: scored };
}
