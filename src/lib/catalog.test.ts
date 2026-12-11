import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterAndSortProducts,
  getStartingPrice,
  type ProductDTO,
} from './catalog';

const mockProducts: ProductDTO[] = [
  {
    id: 1,
    name: 'Rajasthani Kacchi Kairi Aam Achar',
    nameHi: 'राजस्थानी कच्ची कैरी आम का अचार',
    slug: 'kacchi-kairi-aam-achar',
    categoryId: 1,
    categoryName: 'Mango Pickles',
    categorySlug: 'mango-pickles',
    shortDesc: 'Sun-cured raw mango in cold-pressed mustard oil',
    description: 'Traditional recipe',
    ingredients: 'Raw mango, mustard oil, fenugreek, turmeric',
    nutritionInfo: {
      servingSize: '15g',
      calories: '42 kcal',
      protein: '0.4g',
      carbs: '2.1g',
      fat: '3.5g',
      sodium: '410mg',
    },
    storageTips: 'Use a dry spoon',
    shelfLife: '12 months',
    spiceLevel: 3,
    isOilFree: false,
    isJainFriendly: true,
    isVegetarian: true,
    isBestseller: true,
    isNewArrival: false,
    isFeatured: true,
    gstRate: 12,
    tags: ['mango', 'homemade', 'bestseller'],
    images: ['/img1.jpg'],
    seoTitle: 'Mango Pickle',
    seoDescription: 'Desc',
    ratingAvg: '4.90',
    reviewCount: 120,
    active: true,
    variants: [
      { id: 11, productId: 1, weightLabel: '250g', sku: 'RA-MNG-250', price: 249, mrp: 299, stock: 20, active: true },
      { id: 12, productId: 1, weightLabel: '500g', sku: 'RA-MNG-500', price: 449, mrp: 499, stock: 15, active: true },
    ],
  },
  {
    id: 2,
    name: 'Oil-Free Nimbu Khatta Meetha',
    nameHi: 'बिना तेल नींबू खट्टा-मीठा अचार',
    slug: 'oil-free-nimbu',
    categoryId: 2,
    categoryName: 'Lemon & Citrus',
    categorySlug: 'lemon-citrus',
    shortDesc: 'Zero oil sweet and tangy jaggery lemon pickle',
    description: 'Digestive lemon pickle',
    ingredients: 'Kagzi lemon, jaggery, rock salt, cardamom',
    nutritionInfo: {
      servingSize: '15g',
      calories: '28 kcal',
      protein: '0.1g',
      carbs: '6.8g',
      fat: '0.0g',
      sodium: '290mg',
    },
    storageTips: 'Keep lid tight',
    shelfLife: '18 months',
    spiceLevel: 1,
    isOilFree: true,
    isJainFriendly: true,
    isVegetarian: true,
    isBestseller: false,
    isNewArrival: true,
    isFeatured: false,
    gstRate: 12,
    tags: ['lemon', 'oil-free'],
    images: ['/img2.jpg'],
    seoTitle: 'Lemon Pickle',
    seoDescription: 'Desc',
    ratingAvg: '4.70',
    reviewCount: 42,
    active: true,
    variants: [
      { id: 21, productId: 2, weightLabel: '250g', sku: 'RA-LIM-250', price: 199, mrp: 249, stock: 30, active: true },
    ],
  },
];

test('getStartingPrice returns lowest active variant price', () => {
  assert.equal(getStartingPrice(mockProducts[0]), 249);
  assert.equal(getStartingPrice(mockProducts[1]), 199);
});

test('filterAndSortProducts filters by oilFreeOnly, search, and sorts by price-asc', () => {
  const oilFree = filterAndSortProducts(mockProducts, { oilFreeOnly: true });
  assert.equal(oilFree.length, 1);
  assert.equal(oilFree[0].slug, 'oil-free-nimbu');

  const searched = filterAndSortProducts(mockProducts, { search: 'Kairi' });
  assert.equal(searched.length, 1);
  assert.equal(searched[0].id, 1);

  const sorted = filterAndSortProducts(mockProducts, { sort: 'price-asc' });
  assert.equal(sorted[0].id, 2);
  assert.equal(sorted[1].id, 1);
});
