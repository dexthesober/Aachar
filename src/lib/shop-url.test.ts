import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildShopRouteUrl,
  computePer100gPrice,
  computeRatingBreakdown,
  findDidYouMeanTerm,
  formatEstimatedDeliveryDate,
  getShopSeoMeta,
  parseShopUrlState,
  spiceBucketsToLevels,
} from './shop-url.ts';

test('parseShopUrlState handles /shop/[category], /shop/combos, filters, sort, and page', () => {
  const combosParsed = parseShopUrlState('/shop/combos', new URLSearchParams('sort=price-asc&page=2'));
  assert.equal(combosParsed.routeCategory, 'gift-hampers');
  assert.deepEqual(combosParsed.state.categories, ['gift-hampers']);
  assert.equal(combosParsed.state.sort, 'price-asc');
  assert.equal(combosParsed.state.page, 2);

  const multiParsed = parseShopUrlState(
    '/shop',
    new URLSearchParams('category=mango-pickles,chilli-garlic&spice=mild,hot&weight=500g&oilFree=true&inStock=true&minPrice=200&maxPrice=900')
  );
  assert.deepEqual(multiParsed.state.categories, ['mango-pickles', 'chilli-garlic']);
  assert.deepEqual(spiceBucketsToLevels(multiParsed.state.spiceBuckets), [1, 2, 4]);
  assert.deepEqual(multiParsed.state.weights, ['500g']);
  assert.equal(multiParsed.state.oilFree, true);
  assert.equal(multiParsed.state.inStockOnly, true);
  assert.equal(multiParsed.state.minPrice, 200);
  assert.equal(multiParsed.state.maxPrice, 900);
});

test('buildShopRouteUrl & getShopSeoMeta produce clean canonicals and noindex for deep filters', () => {
  const { routeCategory, state } = parseShopUrlState(
    '/shop/mango-pickles',
    new URLSearchParams('spice=hot&weight=500g')
  );
  const url = buildShopRouteUrl(state);
  assert.equal(url, '/shop/mango-pickles?spice=hot&weight=500g');

  const seo = getShopSeoMeta({
    siteUrl: 'https://ranaaachar.in',
    state,
    routeCategory,
    isSearchRoute: false,
    categoryName: 'Mango Pickles',
    totalPages: 3,
  });
  assert.equal(seo.canonicalUrl, 'https://ranaaachar.in/shop/mango-pickles');
  assert.equal(seo.noindex, true);
  assert.equal(seo.prevUrl, null);
  assert.equal(seo.nextUrl, 'https://ranaaachar.in/shop/mango-pickles?spice=hot&weight=500g&page=2');
});

test('computePer100gPrice handles grams, kilograms, and bundle labels', () => {
  assert.equal(computePer100gPrice(249, '250g'), 100);
  assert.equal(computePer100gPrice(449, '500g'), 90);
  assert.equal(computePer100gPrice(829, '1kg'), 83);
  assert.equal(computePer100gPrice(1199, 'Set of 5 (1.25kg)'), 96);
});

test('computeRatingBreakdown aggregates 1-5 star counts and percentages accurately', () => {
  const res = computeRatingBreakdown([5, 5, 5, 4, 2]);
  assert.equal(res.total, 5);
  assert.equal(res.average, 4.2);
  assert.equal(res.counts[5], 3);
  assert.equal(res.counts[4], 1);
  assert.equal(res.counts[2], 1);
  assert.equal(res.percentages[5], 60);
});

test('findDidYouMeanTerm catches common pickle typos and formatEstimatedDeliveryDate skips Sundays', () => {
  assert.equal(findDidYouMeanTerm('kaeri'), 'kairi');
  assert.equal(findDidYouMeanTerm('lehsn'), 'lehsun');
  assert.equal(findDidYouMeanTerm('garlc'), 'garlic');
  assert.equal(findDidYouMeanTerm('mango'), null);

  // Friday Dec 4, 2026 + 3 business days (skipping Sunday Dec 6) => Tue, 8 Dec
  const formatted = formatEstimatedDeliveryDate(3, new Date('2026-12-04T10:00:00Z'));
  assert.ok(formatted.includes('8'));
});
