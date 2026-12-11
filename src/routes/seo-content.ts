import crypto from 'node:crypto';
import type express from 'express';
import { Router } from 'express';
import { asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  blogCategories,
  blogPosts,
  blogTags,
  categories,
  enquiries,
  faqCategories,
  faqItems,
  productSlugRedirects,
  products,
  productVariants,
  redirects,
  staticPages,
  subscribers,
  type SubscriberPreferences,
} from '../db/schema.ts';
import { hashToken, timingSafeEqualStrings } from '../lib/auth/tokens.ts';
import { getAuthSecret, getPublicAppBaseUrl, getServerEnv } from '../lib/env.ts';
import {
  isNoIndexRoute,
  resolveRedirectChain,
} from '../lib/seo/canonical.ts';
import {
  buildGoogleMerchantFeedXml,
  buildMetaCatalogCsv,
  buildRssFeedXml,
  renderOgCardSvg,
  type MerchantFeedProduct,
} from '../lib/seo/feeds.ts';
import {
  SITEMAP_MAX_URLS,
  buildRobotsTxt,
  buildSitemapEntries,
  renderSitemapIndexXml,
  renderSitemapXml,
} from '../lib/seo/sitemap.ts';
import { siteConfig } from '../config/site.ts';
import { type AuthRequest, optionalAuth } from '../middleware/auth.ts';

function slugifySimple(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

function getRequestOrigin(req: express.Request): string {
  const host = req.get('x-forwarded-host') || req.get('host');
  const proto = (req.get('x-forwarded-proto') || req.protocol || 'http').split(',')[0].trim();
  if (host) return `${proto}://${host}`;
  return getPublicAppBaseUrl();
}

function hashClientIp(ip: string | undefined): string {
  const clean = (ip || '0.0.0.0').trim();
  return crypto
    .createHmac('sha256', getAuthSecret())
    .update(`ip:${clean}`)
    .digest('hex');
}

export function signBlogPreviewToken(slug: string, ttlMs = 24 * 60 * 60 * 1000): string {
  const exp = Date.now() + ttlMs;
  const sig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(`blog-preview:${slug}:${exp}`)
    .digest('hex');
  return `${exp}.${sig}`;
}

export function verifyBlogPreviewToken(slug: string, rawToken: string): boolean {
  const parts = String(rawToken || '').split('.');
  if (parts.length !== 2) return false;
  const exp = Number(parts[0]);
  const sig = parts[1];
  if (!Number.isFinite(exp) || exp < Date.now()) return false;
  const expected = crypto
    .createHmac('sha256', getAuthSecret())
    .update(`blog-preview:${slug}:${exp}`)
    .digest('hex');
  return timingSafeEqualStrings(sig, expected);
}

function isLiveBlogPost(
  post: { status: string; published: boolean; scheduledAt: Date | null },
  now = new Date()
): boolean {
  if (post.status === 'published') return true;
  if (post.status === 'scheduled' && post.scheduledAt && post.scheduledAt <= now) return true;
  if (post.published && post.status !== 'draft' && post.status !== 'scheduled') return true;
  return false;
}

async function loadActiveMerchantFeedProducts(): Promise<MerchantFeedProduct[]> {
  const [catRows, prodRows, varRows] = await Promise.all([
    db.select().from(categories),
    db.select().from(products).where(eq(products.active, true)).orderBy(asc(products.id)),
    db.select().from(productVariants).where(eq(productVariants.active, true)).orderBy(asc(productVariants.id)),
  ]);
  const catMap = Object.fromEntries(catRows.map((c) => [c.id, c.name]));
  const varsByProduct: Record<number, typeof varRows> = {};
  for (const v of varRows) {
    (varsByProduct[v.productId] ??= []).push(v);
  }
  return prodRows.map((p) => ({
    id: p.id,
    name: p.name,
    slug: p.slug,
    shortDesc: p.shortDesc,
    brand: siteConfig.brandName,
    categoryName: catMap[p.categoryId] || 'Indian Pickles',
    gstRate: p.gstRate,
    images: p.images || [],
    active: p.active,
    variants: (varsByProduct[p.id] || []).map((v) => ({
      sku: v.sku,
      weightLabel: v.weightLabel,
      price: v.price,
      mrp: v.mrp,
      stock: v.stock,
      active: v.active,
    })),
  }));
}

export interface SeoContentDeps {
  ensureSeeded: () => Promise<void>;
  getStoreSettings: () => Promise<Record<string, unknown>>;
  dispatchTransactionalEmail: (to: string, subject: string, html: string) => Promise<void>;
  sanitizeText: (value: string) => string;
  rateLimit: (maxHits: number, windowMs: number) => express.RequestHandler;
}

export function registerEarlySeoAndSecurityMiddleware(
  app: express.Express,
  deps: Pick<SeoContentDeps, 'ensureSeeded' | 'getStoreSettings'>
): void {
  const isProd = process.env.NODE_ENV === 'production';

  // 1. Security Headers + X-Robots-Tag for private routes
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    if (isProd) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }

    const scriptExtras = isProd ? '' : " 'unsafe-eval'";
    const csp = [
      "default-src 'self'",
      `script-src 'self' 'unsafe-inline'${scriptExtras} https://checkout.razorpay.com https://www.googletagmanager.com https://connect.facebook.net https://maps.googleapis.com https://challenges.cloudflare.com`,
      "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' data: https://fonts.gstatic.com",
      "img-src 'self' data: blob: https:",
      "connect-src 'self' ws: wss: https://api.razorpay.com https://lumberjack-cx.razorpay.com https://res.cloudinary.com https://www.google-analytics.com https://region1.google-analytics.com https://www.facebook.com https://maps.googleapis.com https://maps.gstatic.com https://challenges.cloudflare.com https://*.ingest.sentry.io",
      "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com https://challenges.cloudflare.com",
      "frame-ancestors 'self' https://aistudio.google.com https://*.google.com",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      ...(isProd ? ['upgrade-insecure-requests'] : []),
    ].join('; ');
    res.setHeader('Content-Security-Policy', csp);

    if (
      req.path.startsWith('/admin') ||
      req.path.startsWith('/account') ||
      req.path.startsWith('/checkout') ||
      req.path.startsWith('/cart') ||
      req.path.startsWith('/api/admin') ||
      isNoIndexRoute(req.path, req.originalUrl.split('?')[1] || '')
    ) {
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    }
    next();
  });

  // 2. Dynamic /robots.txt
  app.get('/robots.txt', async (req, res) => {
    try {
      await deps.ensureSeeded();
      const baseUrl = getPublicAppBaseUrl(getRequestOrigin(req));
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.type('text/plain; charset=utf-8').send(buildRobotsTxt(baseUrl));
    } catch {
      res.type('text/plain; charset=utf-8').send(buildRobotsTxt());
    }
  });

  // Helper to build all sitemap entries
  async function loadSitemapEntriesForReq(req: express.Request) {
    await deps.ensureSeeded();
    const baseUrl = getPublicAppBaseUrl(getRequestOrigin(req));
    const [catRows, prodRows, postRows, pageRows] = await Promise.all([
      db.select({ slug: categories.slug }).from(categories).orderBy(asc(categories.sortOrder)),
      db
        .select({
          slug: products.slug,
          active: products.active,
          updatedAt: products.createdAt,
        })
        .from(products),
      db
        .select({
          slug: blogPosts.slug,
          status: blogPosts.status,
          published: blogPosts.published,
          scheduledAt: blogPosts.scheduledAt,
          updatedAt: blogPosts.updatedAt,
          createdAt: blogPosts.createdAt,
          category: blogPosts.category,
          tags: blogPosts.tags,
        })
        .from(blogPosts),
      db
        .select({
          slug: staticPages.slug,
          updatedAt: staticPages.updatedAt,
        })
        .from(staticPages),
    ]);
    return {
      baseUrl,
      entries: buildSitemapEntries({
        baseUrl,
        categories: catRows,
        products: prodRows,
        posts: postRows,
        staticPages: pageRows,
      }),
    };
  }

  // 3. Dynamic /sitemap.xml (+ /sitemap-:chunk.xml when > 50,000 URLs)
  app.get('/sitemap.xml', async (req, res) => {
    try {
      const { baseUrl, entries } = await loadSitemapEntriesForReq(req);
      res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
      if (entries.length > SITEMAP_MAX_URLS) {
        const chunkCount = Math.ceil(entries.length / SITEMAP_MAX_URLS);
        res
          .type('application/xml; charset=utf-8')
          .send(renderSitemapIndexXml(chunkCount, baseUrl));
        return;
      }
      res.type('application/xml; charset=utf-8').send(renderSitemapXml(entries));
    } catch (error) {
      console.error('GET /sitemap.xml failed:', error);
      res.status(500).type('text/plain').send('Failed to generate sitemap.');
    }
  });

  app.get('/sitemap-:chunk.xml', async (req, res) => {
    try {
      const chunkNum = Number(req.params.chunk);
      if (!Number.isInteger(chunkNum) || chunkNum < 1) {
        res.status(404).type('text/plain').send('Sitemap chunk not found.');
        return;
      }
      const { entries } = await loadSitemapEntriesForReq(req);
      const start = (chunkNum - 1) * SITEMAP_MAX_URLS;
      const slice = entries.slice(start, start + SITEMAP_MAX_URLS);
      if (slice.length === 0) {
        res.status(404).type('text/plain').send('Sitemap chunk out of range.');
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
      res.type('application/xml; charset=utf-8').send(renderSitemapXml(slice));
    } catch {
      res.status(500).type('text/plain').send('Failed to generate sitemap chunk.');
    }
  });

  // 4. RSS Feed for Blog Journal (/blog/feed.xml)
  app.get('/blog/feed.xml', async (req, res) => {
    try {
      await deps.ensureSeeded();
      const baseUrl = getPublicAppBaseUrl(getRequestOrigin(req));
      const allPosts = await db.select().from(blogPosts).orderBy(desc(blogPosts.createdAt));
      const livePosts = allPosts.filter((p) => isLiveBlogPost(p));
      res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
      res.type('application/rss+xml; charset=utf-8').send(buildRssFeedXml(livePosts, baseUrl));
    } catch (error) {
      console.error('GET /blog/feed.xml failed:', error);
      res.status(500).type('text/plain').send('Failed to generate RSS feed.');
    }
  });

  // 5. Google Merchant XML & Meta Catalog CSV Feeds
  app.get('/feeds/google-merchant.xml', async (req, res) => {
    try {
      await deps.ensureSeeded();
      const baseUrl = getPublicAppBaseUrl(getRequestOrigin(req));
      const feedProducts = await loadActiveMerchantFeedProducts();
      res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
      res
        .type('application/xml; charset=utf-8')
        .send(buildGoogleMerchantFeedXml(feedProducts, baseUrl));
    } catch (error) {
      console.error('GET /feeds/google-merchant.xml failed:', error);
      res.status(500).type('text/plain').send('Failed to generate Google Merchant feed.');
    }
  });

  app.get('/feeds/meta-catalog.csv', async (req, res) => {
    try {
      await deps.ensureSeeded();
      const baseUrl = getPublicAppBaseUrl(getRequestOrigin(req));
      const feedProducts = await loadActiveMerchantFeedProducts();
      res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
      res.setHeader('Content-Disposition', 'inline; filename="rana-aachar-meta-catalog.csv"');
      res.type('text/csv; charset=utf-8').send(buildMetaCatalogCsv(feedProducts, baseUrl));
    } catch (error) {
      console.error('GET /feeds/meta-catalog.csv failed:', error);
      res.status(500).type('text/plain').send('Failed to generate Meta catalog feed.');
    }
  });

  // 6. Dynamic OG Image Card SVG Generator (/api/og/default.svg & /api/og/:type/:slug.svg)
  app.get('/api/og/default.svg', (_req, res) => {
    res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
    res.type('image/svg+xml').send(
      renderOgCardSvg({
        kicker: 'Est. 1984 · Jaipur Heritage Kitchen',
        title: 'Rana Aachar — Ghar Jaisa Swaad',
        subtitle:
          'Sun-cured Rajasthani & Banarasi pickles handcrafted in cold-pressed kacchi ghani mustard oil.',
        priceBadge: 'Pan-India Shipping · Free > ₹699',
      })
    );
  });

  app.get('/api/og/:type/:slug.svg', async (req, res) => {
    try {
      await deps.ensureSeeded();
      const type = String(req.params.type || '').toLowerCase();
      const slug = String(req.params.slug || '').replace(/\.svg$/i, '');

      let card = {
        kicker: 'Rana Aachar · Jaipur Kitchen',
        title: 'Sun-Cured Indian Pickles',
        subtitle: 'Small-batch artisanal jars crafted since 1984 with zero synthetic preservatives.',
        priceBadge: undefined as string | undefined,
      };

      if (type === 'product') {
        const [prod] = await db.select().from(products).where(eq(products.slug, slug));
        if (prod) {
          const vars = await db
            .select()
            .from(productVariants)
            .where(eq(productVariants.productId, prod.id));
          const minPrice = vars.length > 0 ? Math.min(...vars.map((v) => v.price)) : 249;
          card = {
            kicker: `${prod.spiceLevel <= 2 ? 'Mild-Medium' : 'Spiced'} · ${prod.isOilFree ? 'Zero-Oil' : 'Kacchi Ghani Oil'}`,
            title: prod.name,
            subtitle: prod.shortDesc,
            priceBadge: `From ₹${minPrice} · Fresh Batch`,
          };
        }
      } else if (type === 'blog') {
        const [post] = await db.select().from(blogPosts).where(eq(blogPosts.slug, slug));
        if (post) {
          card = {
            kicker: `${post.category} · ${post.readTime}`,
            title: post.title,
            subtitle: post.excerpt,
            priceBadge: `By ${post.author}`,
          };
        }
      } else if (type === 'category') {
        const [cat] = await db.select().from(categories).where(eq(categories.slug, slug));
        if (cat) {
          card = {
            kicker: 'Artisanal Pickle Collection',
            title: cat.name,
            subtitle: cat.description,
            priceBadge: 'Sun-Cured · Zero Preservatives',
          };
        }
      } else if (type === 'page') {
        const [page] = await db.select().from(staticPages).where(eq(staticPages.slug, slug));
        if (page) {
          card = {
            kicker: 'Rana Aachar · Official Store',
            title: page.title,
            subtitle: page.subtitle || page.seoDescription || siteConfig.description,
            priceBadge: undefined,
          };
        }
      }

      res.setHeader('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800');
      res.type('image/svg+xml').send(renderOgCardSvg(card));
    } catch {
      res.type('image/svg+xml').send(
        renderOgCardSvg({
          kicker: 'Rana Aachar',
          title: 'Sun-Cured Indian Pickles',
          subtitle: 'Ghar Jaisa Swaad — Est. 1984 in Jaipur.',
        })
      );
    }
  });

  // 7. DB-Backed Redirects + Product Slug Redirect Middleware (before Vite/Static)
  app.use(async (req, res, next) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      next();
      return;
    }
    const p = req.path;
    if (
      p === '/' ||
      p.startsWith('/api/') ||
      p.startsWith('/assets/') ||
      p.startsWith('/src/') ||
      p.startsWith('/@') ||
      p.startsWith('/node_modules/') ||
      p.startsWith('/feeds/') ||
      p === '/robots.txt' ||
      p === '/sitemap.xml' ||
      p === '/offline.html' ||
      /\.[a-z0-9]{2,6}$/i.test(p)
    ) {
      next();
      return;
    }

    try {
      await deps.ensureSeeded();
      if (p.startsWith('/product/')) {
        const oldSlug = p.slice('/product/'.length).replace(/\/+$/, '');
        if (oldSlug) {
          const [slugRedir] = await db
            .select()
            .from(productSlugRedirects)
            .where(eq(productSlugRedirects.oldSlug, oldSlug));
          if (slugRedir && slugRedir.newSlug !== oldSlug) {
            res.redirect(301, `/product/${slugRedir.newSlug}`);
            return;
          }
        }
      }

      const activeRules = await db
        .select()
        .from(redirects)
        .where(eq(redirects.active, true));

      if (activeRules.length > 0) {
        const resolved = resolveRedirectChain(p, activeRules);
        if (resolved && resolved.matched) {
          const firstMatch = activeRules.find(
            (r) =>
              r.sourcePath.replace(/\/+$/, '') === p.replace(/\/+$/, '')
          );
          if (firstMatch) {
            void db
              .update(redirects)
              .set({ hitCount: sql`${redirects.hitCount} + 1` })
              .where(eq(redirects.id, firstMatch.id))
              .catch(() => {});
          }
          res.redirect(resolved.statusCode, resolved.destination);
          return;
        }
      }
    } catch {
      // Never block storefront requests on redirect lookup error
    }
    next();
  });
}

export function createSeoContentRouter(deps: SeoContentDeps): Router {
  const router = Router();

  // Public Store Settings (Maintenance flag + contact/shipping info, never exposing secrets)
  router.get('/settings/public', async (_req, res) => {
    try {
      const store = await deps.getStoreSettings();
      res.json({
        maintenanceMode: Boolean(store.maintenanceMode),
        brandName: store.brandName || siteConfig.brandName,
        tagline: store.tagline || siteConfig.tagline,
        fssaiNumber: store.fssaiNumber || siteConfig.fssaiNumber,
        gstin: store.gstin || siteConfig.gstin,
        freeShippingThreshold: Number(store.freeShippingThreshold ?? siteConfig.freeShippingThreshold),
        standardShippingFee: Number(store.standardShippingFee ?? siteConfig.standardShippingFee),
        expressShippingFee: Number(store.expressShippingFee ?? siteConfig.expressShippingFee),
        codFee: Number(store.codFee ?? siteConfig.codFee),
        whatsappNumber: store.whatsappNumber || siteConfig.whatsappNumber,
        supportEmail: store.supportEmail || siteConfig.supportEmail,
        kitchenAddress: store.kitchenAddress || siteConfig.kitchenAddress,
        announcements: Array.isArray(store.announcements) ? store.announcements : [],
      });
    } catch {
      res.status(500).json({ error: 'Failed to load public store settings.' });
    }
  });

  // Static CMS Pages
  router.get('/pages/:slug', async (req, res) => {
    try {
      await deps.ensureSeeded();
      const slug = String(req.params.slug || '').toLowerCase();
      const [page] = await db
        .select()
        .from(staticPages)
        .where(eq(staticPages.slug, slug));
      if (!page) {
        res.status(404).json({ error: 'Page not found.' });
        return;
      }
      res.json({ page });
    } catch (error) {
      console.error('GET /api/pages/:slug failed:', error);
      res.status(500).json({ error: 'Failed to load page.' });
    }
  });

  // Categorized FAQs with search & category filtering
  router.get('/faqs', async (req, res) => {
    try {
      await deps.ensureSeeded();
      const categoryFilter = String(req.query.category || '').trim().toLowerCase();
      const q = String(req.query.q || '').trim().toLowerCase();

      const [cats, allItems] = await Promise.all([
        db.select().from(faqCategories).orderBy(asc(faqCategories.sortOrder)),
        db
          .select()
          .from(faqItems)
          .where(eq(faqItems.active, true))
          .orderBy(asc(faqItems.sortOrder), asc(faqItems.id)),
      ]);

      const filteredItems = allItems.filter((item) => {
        if (categoryFilter && categoryFilter !== 'all' && item.categorySlug !== categoryFilter) {
          return false;
        }
        if (q) {
          const hay = `${item.question} ${item.answer} ${item.categorySlug}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      res.json({ categories: cats, items: filteredItems });
    } catch (error) {
      console.error('GET /api/faqs failed:', error);
      res.status(500).json({ error: 'Failed to load FAQs.' });
    }
  });

  // Blog Index with Category, Tag, Search & Pagination
  router.get('/blog', async (req, res) => {
    try {
      await deps.ensureSeeded();
      const now = new Date();
      const catParam = String(req.query.category || '').trim().toLowerCase();
      const tagParam = String(req.query.tag || '').trim().toLowerCase();
      const qParam = String(req.query.q || '').trim().toLowerCase();
      const page = Math.max(1, Number(req.query.page || 1) || 1);
      const limit = Math.min(24, Math.max(1, Number(req.query.limit || 9) || 9));

      const [allPosts, cats, tags] = await Promise.all([
        db.select().from(blogPosts).orderBy(desc(blogPosts.isFeatured), desc(blogPosts.createdAt)),
        db.select().from(blogCategories).orderBy(asc(blogCategories.sortOrder)),
        db.select().from(blogTags).orderBy(asc(blogTags.name)),
      ]);

      const livePosts = allPosts.filter((p) => isLiveBlogPost(p, now));

      const filtered = livePosts.filter((p) => {
        if (catParam && catParam !== 'all') {
          const postCatSlug = slugifySimple(p.category);
          if (postCatSlug !== catParam && p.category.toLowerCase() !== catParam) {
            return false;
          }
        }
        if (tagParam) {
          const postTagSlugs = (p.tags || []).map((t) => slugifySimple(t));
          if (!postTagSlugs.includes(tagParam)) return false;
        }
        if (qParam) {
          const hay = `${p.title} ${p.excerpt} ${p.category} ${p.author} ${(p.tags || []).join(' ')}`.toLowerCase();
          if (!hay.includes(qParam)) return false;
        }
        return true;
      });

      const total = filtered.length;
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const safePage = Math.min(page, totalPages);
      const start = (safePage - 1) * limit;
      const paginated = filtered.slice(start, start + limit);
      const featured = livePosts.filter((p) => p.isFeatured).slice(0, 2);

      res.json({
        posts: paginated,
        featured,
        categories: cats,
        tags,
        pagination: {
          page: safePage,
          limit,
          total,
          totalPages,
        },
      });
    } catch (error) {
      console.error('GET /api/blog failed:', error);
      res.status(500).json({ error: 'Failed to load journal articles.' });
    }
  });

  // Blog Detail with HMAC Admin Draft Preview & Related Products/Posts
  router.get('/blog/:slug', async (req, res) => {
    try {
      await deps.ensureSeeded();
      const slug = String(req.params.slug || '');
      const previewToken = String(req.query.preview || '');
      const [post] = await db.select().from(blogPosts).where(eq(blogPosts.slug, slug));
      if (!post) {
        res.status(404).json({ error: 'Article not found.' });
        return;
      }

      const live = isLiveBlogPost(post);
      const isValidPreview = previewToken ? verifyBlogPreviewToken(slug, previewToken) : false;
      if (!live && !isValidPreview) {
        res.status(404).json({ error: 'Article not found.' });
        return;
      }

      // Load linked "Shop This Pickle" products
      let relatedProducts: Array<Record<string, unknown>> = [];
      const linkedSlugs = (post.relatedProductSlugs || []).filter(Boolean);
      if (linkedSlugs.length > 0) {
        const prodRows = await db
          .select()
          .from(products)
          .where(inArray(products.slug, linkedSlugs));
        const prodIds = prodRows.map((p) => p.id);
        const varRows =
          prodIds.length > 0
            ? await db
                .select()
                .from(productVariants)
                .where(inArray(productVariants.productId, prodIds))
            : [];
        relatedProducts = prodRows
          .filter((p) => p.active)
          .map((p) => ({
            ...p,
            variants: varRows.filter((v) => v.productId === p.id && v.active),
          }));
      }

      const allLive = (await db.select().from(blogPosts).orderBy(desc(blogPosts.createdAt))).filter(
        (p) => p.id !== post.id && isLiveBlogPost(p)
      );
      const relatedPosts = allLive
        .sort((a, b) => (a.category === post.category ? -1 : b.category === post.category ? 1 : 0))
        .slice(0, 3);

      res.json({
        post,
        relatedProducts,
        relatedPosts,
        isPreview: !live && isValidPreview,
      });
    } catch (error) {
      console.error('GET /api/blog/:slug failed:', error);
      res.status(500).json({ error: 'Failed to load article.' });
    }
  });

  // Upgraded Enquiries (Contact & Wholesale) with Admin Alert + Customer Auto-Reply
  const enquirySchema = z.object({
    type: z.enum(['contact', 'wholesale', 'newsletter']),
    name: z.string().trim().min(2, 'Name is required').max(100),
    email: z.string().trim().email('Valid email address required'),
    phone: z.string().trim().max(24).optional(),
    company: z.string().trim().max(120).optional(),
    subject: z.string().trim().max(140).optional(),
    gstin: z
      .string()
      .trim()
      .max(20)
      .optional()
      .refine(
        (val) => !val || /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/i.test(val),
        'Please enter a valid 15-character Indian GSTIN'
      ),
    city: z.string().trim().max(80).optional(),
    quantityKg: z.string().trim().max(60).optional(),
    message: z.string().trim().min(5, 'Please include a short message').max(1800),
    website: z.string().max(200).optional(), // Honeypot
  });

  router.post('/enquiries', deps.rateLimit(10, 60_000), async (req, res) => {
    try {
      await deps.ensureSeeded();
      const parsed = enquirySchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid form fields.' });
        return;
      }
      const d = parsed.data;
      if (d.website && d.website.trim().length > 0) {
        res.status(201).json({ ignored: true });
        return;
      }

      const { verifyTurnstileToken } = await import('../lib/security/turnstile.ts');
      const { escapeHtml } = await import('../lib/admin/html-sanitize.ts');
      const captchaCheck = await verifyTurnstileToken({
        token: typeof req.body?.captchaToken === 'string' ? req.body.captchaToken : '',
        remoteIp: req.ip,
      });
      if (!captchaCheck.ok) {
        res.status(400).json({ error: captchaCheck.error || 'Human verification failed.' });
        return;
      }

      const fullMessageParts = [
        d.subject ? `Subject: ${deps.sanitizeText(d.subject)}` : '',
        d.city ? `City: ${deps.sanitizeText(d.city)}` : '',
        d.gstin ? `GSTIN: ${deps.sanitizeText(d.gstin.toUpperCase())}` : '',
        deps.sanitizeText(d.message),
      ].filter(Boolean);

      const cleanName = deps.sanitizeText(d.name);
      const cleanEmail = d.email.toLowerCase().trim();
      const cleanCompany = deps.sanitizeText(d.company || '');

      const [created] = await db
        .insert(enquiries)
        .values({
          type: d.type,
          name: cleanName,
          email: cleanEmail,
          phone: deps.sanitizeText(d.phone || ''),
          company: cleanCompany,
          quantityKg: deps.sanitizeText(d.quantityKg || ''),
          message: fullMessageParts.join('\n'),
        })
        .returning();

      const env = getServerEnv();
      const adminEmail = env.ORDER_NOTIFICATION_EMAIL || 'kitchen@ranaaachar.in';

      if (d.type !== 'newsletter') {
        void deps.dispatchTransactionalEmail(
          adminEmail,
          `[Rana Aachar ${d.type.toUpperCase()}] New enquiry from ${cleanName}`,
          `
            <div style="font-family:sans-serif;max-width:600px;color:#0B0A0F">
              <h2>New ${d.type === 'wholesale' ? 'Wholesale / B2B' : 'Customer Contact'} Enquiry</h2>
              <p><strong>Name:</strong> ${escapeHtml(cleanName)}</p>
              <p><strong>Email:</strong> ${escapeHtml(cleanEmail)}</p>
              ${d.phone ? `<p><strong>Phone:</strong> ${escapeHtml(deps.sanitizeText(d.phone))}</p>` : ''}
              ${cleanCompany ? `<p><strong>Business:</strong> ${escapeHtml(cleanCompany)}</p>` : ''}
              ${d.quantityKg ? `<p><strong>Estimated Monthly Volume:</strong> ${escapeHtml(deps.sanitizeText(d.quantityKg))}</p>` : ''}
              <p><strong>Message:</strong><br/>${fullMessageParts.map(escapeHtml).join('<br/>')}</p>
            </div>
          `
        );

        void deps.dispatchTransactionalEmail(
          cleanEmail,
          `We received your message — Rana Aachar Jaipur`,
          `
            <div style="font-family:Georgia,serif;max-width:600px;color:#0B0A0F;background:#FAF9F6;padding:24px;border:1px solid #D8C7FA;border-radius:10px">
              <p style="font-size:12px;letter-spacing:2px;text-transform:uppercase;color:#6C42B8;font-family:sans-serif;font-weight:700">Rana Aachar · Heritage Kitchen</p>
              <h2>Namaste ${escapeHtml(cleanName)},</h2>
              <p style="font-family:sans-serif;line-height:1.6;color:#252130">
                Thank you for reaching out to our Jaipur kitchen. Your ${
                  d.type === 'wholesale' ? 'wholesale &amp; bulk supply enquiry' : 'message'
                } has been logged (#ENQ-${created.id}) and our team will reply within 1 working day.
              </p>
              <p style="font-family:sans-serif;font-size:13px;color:#4A435C">
                Need an urgent update? WhatsApp us at <strong>+91 98290 44112</strong> (Mon–Sat, 9 AM – 7 PM IST).
              </p>
            </div>
          `
        );
      }

      res.status(201).json({ enquiry: created });
    } catch (error) {
      console.error('POST /api/enquiries failed:', error);
      res.status(500).json({ error: 'Failed to save your request.' });
    }
  });

  // ---------- Double Opt-In Newsletter & Preference Center ----------
  const subscribeSchema = z.object({
    email: z.string().trim().email('Please enter a valid email address'),
    name: z.string().trim().max(100).optional().default(''),
    source: z.enum(['footer', 'popup', 'blog', 'checkout']).optional().default('footer'),
    website: z.string().max(200).optional(),
  });

  router.post('/newsletter/subscribe', deps.rateLimit(8, 60_000), async (req, res) => {
    try {
      await deps.ensureSeeded();
      const parsed = subscribeSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid email.' });
        return;
      }
      if (parsed.data.website && parsed.data.website.trim().length > 0) {
        res.status(201).json({ ok: true, status: 'pending', message: 'Please check your inbox.' });
        return;
      }

      const { verifyTurnstileToken } = await import('../lib/security/turnstile.ts');
      const { escapeHtml } = await import('../lib/admin/html-sanitize.ts');
      const captchaCheck = await verifyTurnstileToken({
        token: typeof req.body?.captchaToken === 'string' ? req.body.captchaToken : '',
        remoteIp: req.ip,
      });
      if (!captchaCheck.ok) {
        res.status(400).json({ error: captchaCheck.error || 'Human verification failed.' });
        return;
      }

      const email = parsed.data.email.toLowerCase();
      const cleanName = deps.sanitizeText(parsed.data.name || '');
      const ipHash = hashClientIp(req.ip);
      const rawConfirm = crypto.randomBytes(24).toString('hex');
      const rawUnsub = crypto.randomBytes(24).toString('hex');
      const confirmHash = hashToken(rawConfirm);
      const unsubHash = hashToken(rawUnsub);
      const now = new Date();

      const [existing] = await db
        .select()
        .from(subscribers)
        .where(eq(subscribers.email, email));

      if (existing && existing.status === 'confirmed') {
        res.json({
          ok: true,
          status: 'already_confirmed',
          message: 'You are already subscribed to seasonal batch announcements!',
        });
        return;
      }

      if (existing) {
        await db
          .update(subscribers)
          .set({
            name: cleanName || existing.name,
            status: 'pending',
            confirmTokenHash: confirmHash,
            unsubscribeTokenHash: existing.unsubscribeTokenHash || unsubHash,
            source: parsed.data.source,
            consentGiven: true,
            consentTimestamp: now,
            ipHash,
            unsubscribedAt: null,
            updatedAt: now,
          })
          .where(eq(subscribers.id, existing.id));
      } else {
        await db.insert(subscribers).values({
          email,
          name: cleanName,
          status: 'pending',
          confirmTokenHash: confirmHash,
          unsubscribeTokenHash: unsubHash,
          source: parsed.data.source,
          consentGiven: true,
          consentTimestamp: now,
          ipHash,
          preferences: { seasonalBatches: true, recipes: true, offers: true },
        });
      }

      const baseUrl = getPublicAppBaseUrl(getRequestOrigin(req));
      const confirmPath = `/newsletter/confirm?token=${encodeURIComponent(rawConfirm)}`;
      const confirmUrl = `${baseUrl}${confirmPath}`;
      const prefsUrl = `${baseUrl}/newsletter/preferences?token=${encodeURIComponent(rawUnsub)}`;

      await deps.dispatchTransactionalEmail(
        email,
        'Confirm your Rana Aachar seasonal batch subscription',
        `
          <div style="font-family:Georgia,serif;max-width:580px;color:#0B0A0F;background:#FAF9F6;padding:28px;border:1px solid #D8C7FA;border-radius:12px">
            <p style="font-size:11px;letter-spacing:2px;text-transform:uppercase;color:#6C42B8;font-family:sans-serif;font-weight:700">Rana Aachar · Jaipur</p>
            <h2 style="margin-top:8px">Confirm your kitchen subscription</h2>
            <p style="font-family:sans-serif;line-height:1.6;color:#252130">
              Namaste${cleanName ? ` ${escapeHtml(cleanName)}` : ''}, tap the button below to confirm your email and receive first access to seasonal Ramkela Mango &amp; winter Gajar-Gobhi batches plus heirloom recipes.
            </p>
            <p style="margin:24px 0">
              <a href="${escapeHtml(confirmUrl)}" style="display:inline-block;background:#6C42B8;color:#FAF9F6;padding:12px 24px;border-radius:8px;text-decoration:none;font-family:sans-serif;font-weight:700">Confirm Subscription</a>
            </p>
            <p style="font-family:sans-serif;font-size:12px;color:#4A435C">
              You can update preferences or unsubscribe anytime: <a href="${escapeHtml(prefsUrl)}">${escapeHtml(prefsUrl)}</a>
            </p>
          </div>
        `
      );

      const env = getServerEnv();
      res.status(201).json({
        ok: true,
        status: 'pending',
        message: 'Almost done! Please click the confirmation link sent to your email.',
        ...(env.RESEND_API_KEY ? {} : { devConfirmPath: confirmPath }),
      });
    } catch (error) {
      console.error('POST /api/newsletter/subscribe failed:', error);
      res.status(500).json({ error: 'Failed to process newsletter signup.' });
    }
  });

  router.post('/newsletter/confirm', async (req, res) => {
    try {
      await deps.ensureSeeded();
      const rawToken = String(req.body?.token || '').trim();
      if (!rawToken) {
        res.status(400).json({ error: 'Confirmation token is missing.' });
        return;
      }
      const tokenHash = hashToken(rawToken);
      const [sub] = await db
        .select()
        .from(subscribers)
        .where(eq(subscribers.confirmTokenHash, tokenHash));
      if (!sub) {
        res.status(400).json({ error: 'Invalid or already used confirmation link.' });
        return;
      }

      const rawPrefToken = crypto.randomBytes(24).toString('hex');
      const prefTokenHash = hashToken(rawPrefToken);
      const [updated] = await db
        .update(subscribers)
        .set({
          status: 'confirmed',
          confirmedAt: new Date(),
          confirmTokenHash: null,
          unsubscribeTokenHash: prefTokenHash,
          updatedAt: new Date(),
        })
        .where(eq(subscribers.id, sub.id))
        .returning();

      res.json({
        ok: true,
        email: updated.email,
        preferences: updated.preferences,
        preferencesPath: `/newsletter/preferences?token=${encodeURIComponent(rawPrefToken)}`,
      });
    } catch {
      res.status(500).json({ error: 'Failed to confirm subscription.' });
    }
  });

  router.get('/newsletter/preferences', async (req, res) => {
    try {
      await deps.ensureSeeded();
      const rawToken = String(req.query.token || '').trim();
      if (!rawToken) {
        res.status(400).json({ error: 'Preference token missing.' });
        return;
      }
      const [sub] = await db
        .select()
        .from(subscribers)
        .where(eq(subscribers.unsubscribeTokenHash, hashToken(rawToken)));
      if (!sub) {
        res.status(404).json({ error: 'Subscription record not found for this link.' });
        return;
      }
      res.json({
        email: sub.email,
        name: sub.name,
        status: sub.status,
        preferences: sub.preferences,
      });
    } catch {
      res.status(500).json({ error: 'Failed to load newsletter preferences.' });
    }
  });

  const prefUpdateSchema = z.object({
    token: z.string().min(8),
    preferences: z.object({
      seasonalBatches: z.boolean(),
      recipes: z.boolean(),
      offers: z.boolean(),
    }),
  });

  router.patch('/newsletter/preferences', async (req, res) => {
    try {
      await deps.ensureSeeded();
      const parsed = prefUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid preference settings.' });
        return;
      }
      const [sub] = await db
        .select()
        .from(subscribers)
        .where(eq(subscribers.unsubscribeTokenHash, hashToken(parsed.data.token)));
      if (!sub) {
        res.status(404).json({ error: 'Subscription link is invalid or expired.' });
        return;
      }
      const [updated] = await db
        .update(subscribers)
        .set({
          status: 'confirmed',
          preferences: parsed.data.preferences as SubscriberPreferences,
          unsubscribedAt: null,
          updatedAt: new Date(),
        })
        .where(eq(subscribers.id, sub.id))
        .returning();
      res.json({ ok: true, status: updated.status, preferences: updated.preferences });
    } catch {
      res.status(500).json({ error: 'Failed to update preferences.' });
    }
  });

  router.post(
    '/newsletter/unsubscribe',
    optionalAuth,
    deps.rateLimit(10, 60_000),
    async (req: AuthRequest, res) => {
      try {
        await deps.ensureSeeded();
        const rawToken = String(req.body?.token || '').trim();
        const emailInput = String(req.body?.email || '').trim().toLowerCase();
        let targetId: number | null = null;
        if (rawToken) {
          const [sub] = await db
            .select()
            .from(subscribers)
            .where(eq(subscribers.unsubscribeTokenHash, hashToken(rawToken)));
          targetId = sub?.id ?? null;
        } else if (emailInput) {
          if (!req.authUser || req.authUser.email.toLowerCase() !== emailInput) {
            res.status(401).json({
              error: 'Please use the unsubscribe link in your email or sign in with that account email.',
            });
            return;
          }
          const [sub] = await db.select().from(subscribers).where(eq(subscribers.email, emailInput));
          targetId = sub?.id ?? null;
        } else {
          res.status(400).json({ error: 'Unsubscribe token is required.' });
          return;
        }
        if (!targetId) {
          res.status(404).json({ error: 'Subscriber not found.' });
          return;
        }
        await db
          .update(subscribers)
          .set({
            status: 'unsubscribed',
            unsubscribedAt: new Date(),
            updatedAt: new Date(),
          })
          .where(eq(subscribers.id, targetId));
        res.json({ ok: true, status: 'unsubscribed' });
      } catch {
        res.status(500).json({ error: 'Failed to unsubscribe.' });
      }
    }
  );

  // Helper endpoint for SPA redirect lookups
  router.get('/redirects/resolve', async (req, res) => {
    try {
      await deps.ensureSeeded();
      const reqPath = String(req.query.path || '/');
      const rules = await db.select().from(redirects).where(eq(redirects.active, true));
      const matched = resolveRedirectChain(reqPath, rules);
      res.json({ redirect: matched });
    } catch {
      res.json({ redirect: null });
    }
  });

  return router;
}
