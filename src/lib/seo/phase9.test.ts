import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCanonicalUrl,
  buildHreflangAlternates,
  isNoIndexRoute,
  normalizeTrailingSlash,
  resolveRedirectChain,
} from './canonical.ts';
import {
  buildRobotsTxt,
  buildSitemapEntries,
  renderSitemapIndexXml,
  renderSitemapXml,
  SITEMAP_MAX_URLS,
} from './sitemap.ts';
import {
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
  buildFaqPageJsonLd,
  buildItemListJsonLd,
  buildLocalBusinessJsonLd,
  buildOrganizationJsonLd,
  buildProductJsonLd,
  buildRecipeJsonLd,
  buildWebSiteJsonLd,
  validateJsonLdSchema,
} from './jsonld.ts';
import {
  buildGoogleMerchantFeedXml,
  buildMetaCatalogCsv,
  buildRssFeedXml,
  renderOgCardSvg,
} from './feeds.ts';
import { extractHeadingsAndInjectIds } from './toc.ts';
import {
  resetAnalyticsSessionDedupe,
  trackEcommercePurchaseOnce,
  trackStoreEvent,
  type AnalyticsWindow,
} from '../analytics/events.ts';

test('canonical URL normalization and hreflang alternates', () => {
  assert.equal(normalizeTrailingSlash('/about/'), '/about');
  assert.equal(normalizeTrailingSlash('/'), '/');
  assert.equal(
    buildCanonicalUrl('/product/aam-achar/', 'https://ranaaachar.in/'),
    'https://ranaaachar.in/product/aam-achar'
  );

  const alts = buildHreflangAlternates('/about/', 'https://ranaaachar.in');
  assert.equal(alts.length, 3);
  assert.deepEqual(alts, [
    { hreflang: 'en-IN', href: 'https://ranaaachar.in/about' },
    { hreflang: 'hi-IN', href: 'https://ranaaachar.in/about?lang=hi' },
    { hreflang: 'x-default', href: 'https://ranaaachar.in/about' },
  ]);
});

test('isNoIndexRoute flags transactional, admin, search, and multi-filtered shop routes', () => {
  assert.equal(isNoIndexRoute('/admin/orders'), true);
  assert.equal(isNoIndexRoute('/cart'), true);
  assert.equal(isNoIndexRoute('/checkout'), true);
  assert.equal(isNoIndexRoute('/account/profile'), true);
  assert.equal(isNoIndexRoute('/search', '?q=mango'), true);
  assert.equal(isNoIndexRoute('/shop', '?sort=price-asc'), true);
  assert.equal(isNoIndexRoute('/shop'), false);
  assert.equal(isNoIndexRoute('/about'), false);
  assert.equal(isNoIndexRoute('/product/ramkela-mango-achar'), false);
});

test('resolveRedirectChain follows hops and guards against redirect loops', () => {
  const rules = [
    { sourcePath: '/about-us', destinationPath: '/heritage', statusCode: 301, active: true },
    { sourcePath: '/heritage', destinationPath: '/about', statusCode: 301, active: true },
    { sourcePath: '/loop-a', destinationPath: '/loop-b', statusCode: 302, active: true },
    { sourcePath: '/loop-b', destinationPath: '/loop-a', statusCode: 302, active: true },
    { sourcePath: '/paused', destinationPath: '/shop', statusCode: 301, active: false },
  ];

  const multiHop = resolveRedirectChain('/about-us/', rules);
  assert.deepEqual(multiHop, {
    destination: '/about',
    statusCode: 301,
    matched: true,
  });

  const loop = resolveRedirectChain('/loop-a', rules);
  assert.ok(loop && loop.matched);
  assert.equal(loop?.destination, '/loop-b');

  assert.equal(resolveRedirectChain('/paused', rules), null);
});

test('robots.txt and sitemap generation exclude drafts and noindex routes and chunk at 50k', () => {
  const robots = buildRobotsTxt('https://ranaaachar.in');
  assert.ok(robots.includes('Disallow: /admin'));
  assert.ok(robots.includes('Disallow: /checkout'));
  assert.ok(robots.includes('Sitemap: https://ranaaachar.in/sitemap.xml'));

  const now = new Date('2026-06-01T10:00:00Z');
  const entries = buildSitemapEntries({
    baseUrl: 'https://ranaaachar.in',
    now,
    categories: [{ slug: 'mango-pickles' }, { slug: 'gift-hampers' }],
    products: [
      { slug: 'active-jar', active: true, updatedAt: now },
      { slug: 'archived-jar', active: false, updatedAt: now },
    ],
    posts: [
      {
        slug: 'published-post',
        status: 'published',
        published: true,
        category: 'Recipes & Pairings',
        tags: ['Summer Mango'],
        createdAt: now,
      },
      {
        slug: 'draft-post',
        status: 'draft',
        published: false,
        createdAt: now,
      },
      {
        slug: 'future-post',
        status: 'scheduled',
        published: false,
        scheduledAt: new Date('2027-01-01T00:00:00Z'),
        createdAt: now,
      },
    ],
    staticPages: [{ slug: 'about', updatedAt: now }],
  });

  const locs = entries.map((e) => e.loc);
  assert.ok(locs.includes('https://ranaaachar.in/'));
  assert.ok(locs.includes('https://ranaaachar.in/shop/combos'));
  assert.ok(locs.includes('https://ranaaachar.in/product/active-jar'));
  assert.ok(!locs.includes('https://ranaaachar.in/product/archived-jar'));
  assert.ok(locs.includes('https://ranaaachar.in/blog/published-post'));
  assert.ok(!locs.includes('https://ranaaachar.in/blog/draft-post'));
  assert.ok(!locs.includes('https://ranaaachar.in/blog/future-post'));

  const xml = renderSitemapXml(entries);
  assert.ok(xml.includes('<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'));

  assert.equal(SITEMAP_MAX_URLS, 50000);
  const indexXml = renderSitemapIndexXml(2, 'https://ranaaachar.in', now);
  assert.ok(indexXml.includes('https://ranaaachar.in/sitemap-1.xml'));
  assert.ok(indexXml.includes('https://ranaaachar.in/sitemap-2.xml'));
});

test('all 9 JSON-LD schema builders validate cleanly', () => {
  const schemas = [
    buildOrganizationJsonLd('https://ranaaachar.in'),
    buildWebSiteJsonLd('https://ranaaachar.in'),
    buildLocalBusinessJsonLd('https://ranaaachar.in'),
    buildBreadcrumbJsonLd([
      { name: 'Home', url: 'https://ranaaachar.in' },
      { name: 'Blog', url: 'https://ranaaachar.in/blog' },
    ]),
    buildFaqPageJsonLd([{ q: 'Shelf life?', a: '12 months with a dry spoon.' }]),
    buildItemListJsonLd({
      name: 'Mango Pickles',
      url: 'https://ranaaachar.in/shop/mango-pickles',
      items: [{ name: 'Kacchi Kairi', url: 'https://ranaaachar.in/product/kacchi-kairi' }],
    }),
    buildProductJsonLd({
      name: 'Rajasthani Kacchi Kairi',
      description: 'Sun-cured green mango pickle.',
      images: ['/src/assets/images/product_mango_achar_1796205207440.jpg'],
      sku: 'RANA-MNG-500',
      price: 299,
      inStock: true,
      canonicalUrl: 'https://ranaaachar.in/product/kacchi-kairi',
      ratingValue: 4.9,
      reviewCount: 12,
    }),
    buildArticleJsonLd({
      headline: 'Sun-Curing in Jaipur',
      description: 'Fourteen days on sandstone terraces.',
      image: '/src/assets/images/story_sun_curing_1796205210420.jpg',
      authorName: 'Rana Aachar Editorial',
      datePublished: '2026-06-01T10:00:00Z',
      url: 'https://ranaaachar.in/blog/sun-curing',
    }),
    buildRecipeJsonLd({
      name: 'Dry-Spice Hing Aachar Recipe',
      description: 'Traditional Rajasthani recipe.',
      image: '/src/assets/images/product_garlic_chilli_1796205208067.jpg',
      authorName: 'Dadi Kitchen Notes',
      datePublished: '2026-06-01T10:00:00Z',
      recipe: {
        prepTime: 'PT30M',
        cookTime: 'PT15M',
        totalTime: 'PT45M',
        recipeYield: '1 kg',
        recipeCategory: 'Condiment',
        recipeCuisine: 'Indian',
        ingredients: ['1 kg Ramkela mango', '120 g sea salt'],
        instructions: ['Dry the mango cubes under morning sun.', 'Toss with roasted spices.'],
        keywords: ['aam achar', 'rajasthani pickle'],
      },
    }),
  ];

  for (const schema of schemas) {
    const res = validateJsonLdSchema(schema);
    assert.equal(res.valid, true, `${res.type} failed: ${res.errors.join(', ')}`);
  }
});

test('RSS feed, Google Merchant XML, Meta Catalog CSV, OG SVG, and TOC heading injection', () => {
  const rss = buildRssFeedXml([
    {
      title: 'How We Sun-Cure',
      slug: 'how-we-sun-cure',
      excerpt: 'Mustard oil & sunshine.',
      author: 'Rana Editorial',
      category: 'Craft',
      createdAt: '2026-06-01T10:00:00Z',
    },
  ]);
  assert.ok(rss.includes('<rss version="2.0"'));
  assert.ok(rss.includes('how-we-sun-cure'));

  const feedProducts = [
    {
      id: 1,
      name: 'Kacchi Kairi Aachar',
      slug: 'kacchi-kairi',
      shortDesc: 'Sun-cured mango pickle',
      brand: 'Rana Aachar',
      categoryName: 'Mango Pickles',
      gstRate: 12,
      images: ['/src/assets/images/product_mango_achar_1796205207440.jpg'],
      active: true,
      variants: [
        { sku: 'RA-500', weightLabel: '500g', price: 299, mrp: 349, stock: 25, active: true },
      ],
    },
  ];

  const merchantXml = buildGoogleMerchantFeedXml(feedProducts, 'https://ranaaachar.in');
  assert.ok(merchantXml.includes('<g:id>RA-500</g:id>'));
  assert.ok(merchantXml.includes('299.00 INR'));

  const metaCsv = buildMetaCatalogCsv(feedProducts, 'https://ranaaachar.in');
  assert.ok(metaCsv.includes('RA-500'));
  assert.ok(metaCsv.includes('in stock'));

  const svg = renderOgCardSvg({
    kicker: 'Test & Craft',
    title: 'Aam <Special>',
    subtitle: 'Sun-cured in Jaipur',
    priceBadge: '₹299',
  });
  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes('TEST &amp; CRAFT'));
  assert.ok(svg.includes('Aam &lt;Special&gt;'));

  const toc = extractHeadingsAndInjectIds(
    '<h2>Step One</h2><p>Body</p><h3>Sirka &amp; Sun Curing</h3><h2>Step One</h2>'
  );
  assert.equal(toc.headings.length, 3);
  assert.equal(toc.headings[1].text, 'Sirka & Sun Curing');
  assert.deepEqual(
    toc.headings.map((h) => h.id),
    ['step-one', 'sirka-sun-curing', 'step-one-2']
  );
  assert.ok(toc.htmlWithIds.includes('id="step-one-2"'));
});

test('analytics helpers strictly respect cookie consent and deduplicate purchase events', () => {
  resetAnalyticsSessionDedupe();
  const calls: Array<{ fn: string; args: unknown[] }> = [];
  const storageMap = new Map<string, string>();
  const mockWin: AnalyticsWindow = {
    gtag: (...args) => calls.push({ fn: 'gtag', args }),
    fbq: (...args) => calls.push({ fn: 'fbq', args }),
    sessionStorage: {
      length: 0,
      clear: () => storageMap.clear(),
      getItem: (k) => storageMap.get(k) ?? null,
      key: () => null,
      removeItem: (k) => {
        storageMap.delete(k);
      },
      setItem: (k, v) => {
        storageMap.set(k, v);
      },
    },
  };

  // Denied when both analytics & marketing are false
  const denied = trackStoreEvent(
    'view_item',
    { currency: 'INR', value: 299, items: [{ sku: 'A1', name: 'Mango', price: 299 }] },
    { analytics: false, marketing: false },
    mockWin
  );
  assert.equal(denied, false);
  assert.equal(calls.length, 0);

  // Fires gtag + fbq when both flags enabled
  const allowed = trackStoreEvent(
    'add_to_cart',
    { currency: 'INR', value: 299, items: [{ sku: 'A1', name: 'Mango', price: 299 }] },
    { analytics: true, marketing: true },
    mockWin
  );
  assert.equal(allowed, true);
  assert.equal(calls.length, 2);

  // Purchase dedupe only fires once per orderNumber
  const prevWin = globalThis.window;
  (globalThis as unknown as { window: AnalyticsWindow }).window = mockWin;
  try {
    const beforeCalls = calls.length;
    const purchaseOrder = {
      orderNumber: 'RA-2026-999',
      totalAmount: 599,
      gstAmount: 64,
      shippingFee: 0,
      items: [
        {
          sku: 'A1',
          productName: 'Mango',
          variantLabel: '500g',
          unitPrice: 599,
          quantity: 1,
        },
      ],
    };
    trackEcommercePurchaseOnce(purchaseOrder, { analytics: true, marketing: true });
    assert.equal(calls.length, beforeCalls + 2);
    trackEcommercePurchaseOnce(purchaseOrder, { analytics: true, marketing: true });
    assert.equal(calls.length, beforeCalls + 2);
  } finally {
    (globalThis as unknown as { window: unknown }).window = prevWin;
  }
});
