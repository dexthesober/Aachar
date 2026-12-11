import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildShopUrl,
  computeDiscountPercent,
  parseSpiceFilterParam,
  rankLocalSearchResults,
} from './search.ts';
import type { ProductDTO } from './catalog.ts';
import type { HomeCategory } from '../pages/HomePage.tsx';

const sampleCategories: HomeCategory[] = [
  {
    id: 1,
    name: 'Mango Pickles',
    nameHi: 'आम अचार',
    slug: 'mango-pickles',
    description: 'Ramkela Kairi & traditional mango recipes',
    image: '/img1.jpg',
  },
  {
    id: 2,
    name: 'Chilli & Garlic',
    nameHi: 'मिर्च लहसुन',
    slug: 'chilli-garlic',
    description: 'Spicy chilli and pickled garlic',
    image: '/img2.jpg',
  },
];

const sampleProducts: ProductDTO[] = [
  {
    id: 1,
    name: 'Royal Ramkela Mango Pickle',
    nameHi: 'रॉयल रामकेला आम अचार',
    slug: 'royal-ramkela-mango-pickle',
    categoryId: 1,
    categoryName: 'Mango Pickles',
    categorySlug: 'mango-pickles',
    shortDesc: 'Crisp sun-cured mango in mustard oil',
    description: 'Sun cured in Jaipur',
    ingredients: 'Raw mango, mustard oil, saunf, kalonji',
    nutritionInfo: {
      servingSize: '15g',
      calories: '40',
      protein: '0.4g',
      carbs: '2g',
      fat: '3g',
      sodium: '380mg',
    },
    storageTips: 'Dry spoon',
    shelfLife: '12 Months',
    spiceLevel: 3,
    isOilFree: false,
    isJainFriendly: true,
    isVegetarian: true,
    isBestseller: true,
    isNewArrival: false,
    isFeatured: true,
    gstRate: 12,
    tags: ['Homemade', 'Sun-Cured'],
    images: ['/mango.jpg'],
    seoTitle: 'Mango',
    seoDescription: 'Mango pickle',
    ratingAvg: '4.9',
    reviewCount: 42,
    active: true,
    variants: [
      { id: 10, productId: 1, weightLabel: '500g', sku: 'RA-MNG-500', price: 299, mrp: 350, stock: 25, active: true },
    ],
  },
  {
    id: 2,
    name: 'Spiced Lahsun Garlic Achar',
    nameHi: 'मसालेदार लहसुन अचार',
    slug: 'spiced-lahsun-garlic-achar',
    categoryId: 2,
    categoryName: 'Chilli & Garlic',
    categorySlug: 'chilli-garlic',
    shortDesc: 'Fiery garlic cloves',
    description: 'Rich garlic cloves',
    ingredients: 'Garlic, red chilli, mustard oil',
    nutritionInfo: {
      servingSize: '15g',
      calories: '42',
      protein: '0.5g',
      carbs: '2.5g',
      fat: '3.2g',
      sodium: '390mg',
    },
    storageTips: 'Dry spoon',
    shelfLife: '12 Months',
    spiceLevel: 5,
    isOilFree: false,
    isJainFriendly: false,
    isVegetarian: true,
    isBestseller: false,
    isNewArrival: true,
    isFeatured: false,
    gstRate: 12,
    tags: ['Fiery', 'Garlic'],
    images: ['/garlic.jpg'],
    seoTitle: 'Garlic',
    seoDescription: 'Garlic pickle',
    ratingAvg: '4.8',
    reviewCount: 19,
    active: true,
    variants: [
      { id: 20, productId: 2, weightLabel: '250g', sku: 'RA-GAR-250', price: 210, mrp: 249, stock: 12, active: true },
    ],
  },
];

test('buildShopUrl encodes category, spice, weight, oilFree, and search cleanly', () => {
  assert.equal(buildShopUrl({}), '/shop');
  assert.equal(
    buildShopUrl({ category: 'mango-pickles', spice: 'hot', weight: '500g' }),
    '/shop?category=mango-pickles&spice=hot&weight=500g'
  );
  assert.equal(buildShopUrl({ oilFree: true }), '/shop?oilFree=true');
});

test('parseSpiceFilterParam parses presets and CSV levels accurately', () => {
  assert.deepEqual(parseSpiceFilterParam('mild'), [1, 2]);
  assert.deepEqual(parseSpiceFilterParam('medium'), [3]);
  assert.deepEqual(parseSpiceFilterParam('hot'), [4, 5]);
  assert.deepEqual(parseSpiceFilterParam('2,4'), [2, 4]);
  assert.deepEqual(parseSpiceFilterParam(null), []);
});

test('computeDiscountPercent handles valid MRP discount & edge cases', () => {
  assert.equal(computeDiscountPercent(299, 399), 25);
  assert.equal(computeDiscountPercent(300, 300), 0);
  assert.equal(computeDiscountPercent(350, 299), 0);
});

test('rankLocalSearchResults prioritizes prefix product matches and category matches', () => {
  const mango = rankLocalSearchResults(sampleProducts, sampleCategories, 'mango');
  assert.equal(mango.categories.length, 1);
  assert.equal(mango.products[0].slug, 'royal-ramkela-mango-pickle');

  const garlic = rankLocalSearchResults(sampleProducts, sampleCategories, 'lahsun');
  assert.equal(garlic.products.length, 1);
  assert.equal(garlic.products[0].slug, 'spiced-lahsun-garlic-achar');
});
