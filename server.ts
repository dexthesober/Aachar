import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { GoogleGenAI } from '@google/genai';
import { and, desc, eq, ilike, inArray, lte, ne, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { createServer as createViteServer } from 'vite';
import { checkDatabaseConnection, db } from './src/db/index.ts';
import {
  addresses,
  banners,
  cartItems,
  carts,
  categories,
  coupons,
  couponUsages,
  orderItems,
  orders,
  productSlugRedirects,
  products,
  productVariants,
  reviews,
  settings,
  shippingRates,
  stockNotifications,
  users,
  wishlists,
} from './src/db/schema.ts';
import { ensureSeeded } from './src/db/seed.ts';
import {
  CART_COOKIE_NAME,
  couponRowToPricingInput,
  getOrCreateWishlistShareToken,
  getSharedWishlistPayload,
  getUserCouponMetrics,
  getUserHydratedWishlist,
  hydrateAndRevalidateDbCart,
  hydrateWishlistByProductIds,
  lookupShippingAddressByPincode,
  mergeGuestCartIntoUserCart,
  parseCookies,
  resolveOrCreateCartRow,
  revalidateClientCartSnapshot,
} from './src/lib/data/cart.ts';
import { getCachedHomeData, invalidateHomeCache } from './src/lib/data/home.ts';
import {
  checkPincodeServiceability,
  checkVerifiedPurchase,
  getProductDetailBySlug,
  queryShopProducts,
  recalculateProductRatings,
  suggestCatalog,
} from './src/lib/data/products.ts';
import {
  BUSINESS_STATE,
  calculateCart,
  calculateOrderTotals,
  DEFAULT_COD_MAX_LIMIT,
  DEFAULT_MAX_QTY_PER_ORDER,
  estimateShiprocketShipping,
  validateCoupon,
  validateCouponForSubtotal,
  type PricingSettingsInput,
} from './src/lib/pricing.ts';
import {
  applyCouponSchema,
  cartItemPayloadSchema,
  cartOptionsSchema,
  estimateShippingSchema,
  mergeCartSchema,
  updateCartQtySchema,
  validateCouponApiSchema,
  wishlistMergeSchema,
  wishlistToggleSchema,
} from './src/lib/validations/cart.ts';
import {
  normalizeCategorySlugFromRoute,
  normalizeSortValue,
  parseSpiceBuckets,
} from './src/lib/shop-url.ts';
import {
  notifyStockSchema,
  pincodeCheckSchema,
  reviewSubmitSchema,
  searchQuerySchema,
  shopQuerySchema,
  suggestQuerySchema,
} from './src/lib/validations/catalog.ts';
import {
  type AuthRequest,
  buildSessionCookieOptions,
  getClientIp,
  optionalAuth,
  requireAdmin,
  requireAuth,
} from './src/middleware/auth.ts';
import { createRateLimiter } from './src/lib/auth/rate-limiter.ts';
import { getServerEnv, validateProductionEnv } from './src/lib/env.ts';
import { logger, requestLoggerMiddleware } from './src/lib/logger.ts';
import { captureServerException, installGlobalErrorHandlers } from './src/lib/monitoring/sentry.ts';
import { apiCorsMiddleware } from './src/lib/security/cors.ts';
import { dispatchOrderStatusAlert, transitionOrderState } from './src/lib/orders/order-service.ts';
import { createAuthAndAccountRouter } from './src/routes/auth-account.ts';
import { createCronRouter } from './src/routes/cron.ts';
import { createOrdersRouter, registerRazorpayWebhookRoute } from './src/routes/orders.ts';
import { createAdminCoreRouter } from './src/routes/admin-core.ts';
import { createAdminCatalogRouter } from './src/routes/admin-catalog.ts';
import { createAdminOperationsRouter } from './src/routes/admin-operations.ts';
import {
  createSeoContentRouter,
  registerEarlySeoAndSecurityMiddleware,
} from './src/routes/seo-content.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

installGlobalErrorHandlers();

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.disable('x-powered-by');
app.set('trust proxy', 1);
app.use(requestLoggerMiddleware);
app.use('/api', apiCorsMiddleware);
registerRazorpayWebhookRoute(app);
app.use(express.json({ limit: '2mb' }));
registerEarlySeoAndSecurityMiddleware(app, { ensureSeeded, getStoreSettings });

// Shared bounded sliding-window rate limiter (Upstash Redis in prod when configured, bounded LRU fallback)
const sharedRateLimiter = createRateLimiter();
function rateLimit(maxHits: number, windowMs: number) {
  return async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    try {
      const key = `${getClientIp(req)}:${req.path}`;
      const result = await sharedRateLimiter.consume(key, maxHits, windowMs);
      if (!result.allowed) {
        res.set('Retry-After', String(result.retryAfterSeconds));
        res.status(429).json({
          error: `Too many requests. Please wait ${result.retryAfterSeconds}s and try again.`,
        });
        return;
      }
      next();
    } catch {
      next();
    }
  };
}

function sanitizeText(value: string): string {
  return value.replace(/[<>]/g, '').trim();
}

async function getStoreSettings(): Promise<Record<string, unknown> & PricingSettingsInput> {
  await ensureSeeded();
  const rows = await db.select().from(settings).where(eq(settings.key, 'store'));
  const raw = (rows[0]?.value ?? {}) as Record<string, unknown>;
  return {
    brandName: 'Rana Aachar',
    fssaiNumber: '12224027000814',
    gstin: '08AABCR4921M1Z5',
    freeShippingThreshold: Number(raw.freeShippingThreshold ?? 699),
    standardShippingFee: Number(raw.standardShippingFee ?? 60),
    expressShippingFee: Number(raw.expressShippingFee ?? 130),
    codFee: Number(raw.codFee ?? 40),
    codMaxLimit: Number(raw.codMaxLimit ?? DEFAULT_COD_MAX_LIMIT),
    gstInclusive: typeof raw.gstInclusive === 'boolean' ? raw.gstInclusive : true,
    businessState: typeof raw.businessState === 'string' ? raw.businessState : BUSINESS_STATE,
    whatsappNumber: '+919829044112',
    supportEmail: 'namaste@ranaaachar.in',
    kitchenAddress: 'B-42, Heritage Spice Courtyard, C-Scheme, Jaipur, Rajasthan 302001',
    announcements: [
      'Free Pan-India Shipping above ₹699 · Use code RANA10 for 10% off',
      'Fresh Sun-Cured Ramkela Mango & Stuffed Banarasi Mirch Batches Open',
      'NRI Travel-Safe Leak-Lock Gift Hampers — Packed for Domestic & International Flights',
    ],
    ...raw,
  };
}

function getGuestCartToken(req: express.Request): string | null {
  const cookies = parseCookies(req.headers.cookie);
  return cookies[CART_COOKIE_NAME] || null;
}

function setGuestCartCookie(res: express.Response, req: express.Request, token: string) {
  res.cookie(CART_COOKIE_NAME, token, buildSessionCookieOptions(req, 30 * 24 * 60 * 60 * 1000));
}

function clearGuestCartCookie(res: express.Response, req: express.Request) {
  const opts = buildSessionCookieOptions(req, 0);
  res.clearCookie(CART_COOKIE_NAME, {
    httpOnly: opts.httpOnly,
    secure: 'secure' in opts ? opts.secure : undefined,
    sameSite: opts.sameSite,
    path: opts.path,
  });
}

async function dispatchTransactionalEmail(to: string, subject: string, html: string) {
  const env = getServerEnv();
  const resendKey = env.RESEND_API_KEY;
  if (!resendKey) {
    console.info(`[TransactionalEmail:simulated] To=${to} Subject="${subject}"`);
    return;
  }
  try {
    await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.RESEND_FROM_EMAIL || 'Rana Aachar <orders@ranaaachar.in>',
        to: [to],
        subject,
        html,
      }),
    });
  } catch (err) {
    console.error('Resend dispatch failed:', err);
  }
}

async function loadCatalogWithVariants(includeInactive = false) {
  await ensureSeeded();
  const [catRows, prodRows, varRows] = await Promise.all([
    db.select().from(categories).orderBy(categories.sortOrder),
    includeInactive
      ? db.select().from(products).orderBy(products.id)
      : db.select().from(products).where(eq(products.active, true)).orderBy(products.id),
    db.select().from(productVariants).orderBy(productVariants.id),
  ]);

  const catMap = Object.fromEntries(catRows.map((c) => [c.id, c]));
  const varsByProduct: Record<number, typeof varRows> = {};
  for (const v of varRows) {
    if (!includeInactive && !v.active) continue;
    (varsByProduct[v.productId] ??= []).push(v);
  }

  return {
    categories: catRows,
    products: prodRows.map((p) => ({
      ...p,
      categoryName: catMap[p.categoryId]?.name ?? 'Pickles',
      categorySlug: catMap[p.categoryId]?.slug ?? 'pickles',
      variants: varsByProduct[p.id] ?? [],
    })),
  };
}

// ---------- Health & Home ----------
app.get('/api/health', async (_req, res) => {
  try {
    const dbCheck = await checkDatabaseConnection();
    const env = getServerEnv();
    res.set('Cache-Control', 'no-store');
    res.json({
      ok: true,
      service: 'rana-aachar-api',
      timestamp: new Date().toISOString(),
      uptimeSeconds: Math.round(process.uptime()),
      database: {
        ok: dbCheck.ok,
        latencyMs: dbCheck.latencyMs,
      },
      integrations: {
        razorpayConfigured: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
        webhookConfigured: Boolean(env.RAZORPAY_WEBHOOK_SECRET),
        resendConfigured: Boolean(env.RESEND_API_KEY),
        redisRateLimitConfigured: Boolean(env.UPSTASH_REDIS_REST_URL && env.UPSTASH_REDIS_REST_TOKEN),
        turnstileConfigured: Boolean(env.TURNSTILE_SECRET_KEY),
        sentryConfigured: Boolean(env.SENTRY_DSN),
      },
    });
  } catch (error) {
    await captureServerException(error, { path: '/api/health', method: 'GET' });
    res.status(503).json({
      ok: false,
      service: 'rana-aachar-api',
      database: { ok: false },
      error: 'Database unavailable',
    });
  }
});

app.get('/api/home', async (_req, res) => {
  try {
    const homePayload = await getCachedHomeData();
    res.set('Cache-Control', 'public, max-age=60, stale-while-revalidate=600');
    res.json(homePayload);
  } catch (error) {
    console.error('GET /api/home failed:', error);
    res.status(500).json({ error: 'Failed to load storefront data.' });
  }
});

// ---------- Catalog, Search, Suggest & Product Detail ----------
function parseQueryToShopInput(queryObj: Record<string, unknown>) {
  const parsed = shopQuerySchema.safeParse(queryObj);
  if (!parsed.success) {
    return null;
  }
  const d = parsed.data;
  const catList = d.category
    .split(',')
    .map((c) => normalizeCategorySlugFromRoute(c))
    .filter((c) => Boolean(c) && c !== 'all');

  const weightList = d.weight
    .split(',')
    .map((w) => w.trim())
    .filter(Boolean);

  return {
    categories: catList,
    minPrice: d.minPrice,
    maxPrice: d.maxPrice,
    spiceBuckets: parseSpiceBuckets(d.spice),
    weights: weightList,
    oilFree: d.oilFree === 'true' || d.oilFree === '1',
    vegOnly: d.vegOnly === 'true' || d.vegOnly === '1',
    jainOnly: d.jain === 'true' || d.jain === '1',
    inStockOnly: d.inStock === 'true' || d.inStock === '1',
    minRating: d.minRating,
    sort: normalizeSortValue(d.sort),
    page: d.page,
    limit: d.limit,
    q: d.q.trim(),
  };
}

app.get('/api/shop', async (req, res) => {
  try {
    const input = parseQueryToShopInput(req.query as Record<string, unknown>);
    if (!input) {
      res.status(400).json({ error: 'Invalid shop filter query parameters.' });
      return;
    }
    const result = await queryShopProducts(input);
    res.json(result);
  } catch (error) {
    console.error('GET /api/shop failed:', error);
    res.status(500).json({ error: 'Failed to load shop catalog.' });
  }
});

app.get('/api/search/suggest', rateLimit(60, 60_000), async (req, res) => {
  try {
    const parsed = suggestQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid search query.' });
      return;
    }
    const result = await suggestCatalog(parsed.data.q, parsed.data.limit);
    res.set('Cache-Control', 'public, max-age=15, stale-while-revalidate=60');
    res.json(result);
  } catch (error) {
    console.error('GET /api/search/suggest failed:', error);
    res.status(500).json({ error: 'Autosuggest failed.' });
  }
});

app.get('/api/search', rateLimit(45, 60_000), async (req, res) => {
  try {
    const parsed = searchQuerySchema.safeParse(req.query);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid search query parameters.' });
      return;
    }
    const input = parseQueryToShopInput(req.query as Record<string, unknown>);
    if (!input) {
      res.status(400).json({ error: 'Invalid search filters.' });
      return;
    }
    const result = await queryShopProducts(input);
    res.json({
      query: input.q,
      ...result,
    });
  } catch (error) {
    console.error('GET /api/search failed:', error);
    res.status(500).json({ error: 'Search failed.' });
  }
});

app.get('/api/products', async (_req, res) => {
  try {
    const data = await loadCatalogWithVariants(false);
    const storeCfg = await getStoreSettings();
    res.json({ ...data, settings: storeCfg });
  } catch (error) {
    console.error('GET /api/products failed:', error);
    res.status(500).json({ error: 'Failed to load catalog.' });
  }
});

app.get('/api/products/:slug', async (req, res) => {
  try {
    const reviewRating = req.query.reviewRating ? Number(req.query.reviewRating) : undefined;
    const reviewSortRaw = String(req.query.reviewSort || 'recent');
    const reviewSort =
      reviewSortRaw === 'rating' || reviewSortRaw === 'helpful' ? reviewSortRaw : 'recent';
    const reviewPage = Math.max(1, Number(req.query.reviewPage || 1));

    let detail = await getProductDetailBySlug(req.params.slug, {
      reviewRating,
      reviewSort,
      reviewPage,
      reviewLimit: 4,
    });
    let redirectedFrom: string | undefined;
    if (!detail) {
      const [redirect] = await db
        .select()
        .from(productSlugRedirects)
        .where(eq(productSlugRedirects.oldSlug, req.params.slug))
        .limit(1);
      if (redirect) {
        detail = await getProductDetailBySlug(redirect.newSlug, {
          reviewRating,
          reviewSort,
          reviewPage,
          reviewLimit: 4,
        });
        redirectedFrom = req.params.slug;
      }
    }
    if (!detail) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    res.json({ ...detail, ...(redirectedFrom ? { redirectedFrom } : {}) });
  } catch (error) {
    console.error('GET /api/products/:slug failed:', error);
    res.status(500).json({ error: 'Failed to load product details.' });
  }
});

app.get('/api/products/:slug/reviews', async (req, res) => {
  try {
    const reviewRating = req.query.rating ? Number(req.query.rating) : undefined;
    const reviewSortRaw = String(req.query.sort || 'recent');
    const reviewSort =
      reviewSortRaw === 'rating' || reviewSortRaw === 'helpful' ? reviewSortRaw : 'recent';
    const reviewPage = Math.max(1, Number(req.query.page || 1));

    const detail = await getProductDetailBySlug(req.params.slug, {
      reviewRating,
      reviewSort,
      reviewPage,
      reviewLimit: 4,
    });
    if (!detail) {
      res.status(404).json({ error: 'Product not found' });
      return;
    }
    res.json({
      reviews: detail.reviews,
      reviewPagination: detail.reviewPagination,
      ratingBreakdown: detail.ratingBreakdown,
    });
  } catch (error) {
    console.error('GET /api/products/:slug/reviews failed:', error);
    res.status(500).json({ error: 'Failed to load reviews.' });
  }
});

async function handleCreateReview(req: AuthRequest, res: express.Response, productId: number) {
  const parsed = reviewSubmitSchema.safeParse(req.body);
  if (!parsed.success || !Number.isFinite(productId) || productId <= 0) {
    res.status(400).json({
      error: parsed.success
        ? 'Invalid product ID.'
        : parsed.error.issues[0]?.message || 'Please complete all review fields accurately.',
    });
    return;
  }

  const [prodExists] = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.id, productId))
    .limit(1);
  if (!prodExists) {
    res.status(404).json({ error: 'Product not found.' });
    return;
  }

  const { authorName, rating, title, comment, photos, photoUrl } = parsed.data;
  const cleanPhotos = [...photos, ...(photoUrl ? [photoUrl] : [])]
    .filter((u) => Boolean(u && u.trim()))
    .slice(0, 3);

  const verifiedPurchase = await checkVerifiedPurchase(req.authUser?.id, productId);

  const [created] = await db
    .insert(reviews)
    .values({
      productId,
      userId: req.authUser?.id ?? null,
      authorName: sanitizeText(authorName),
      rating,
      title: sanitizeText(title),
      comment: sanitizeText(comment),
      photoUrl: cleanPhotos[0] ?? null,
      photos: cleanPhotos,
      helpfulCount: 0,
      verifiedPurchase,
      status: 'pending', // Saved as pending for admin moderation
    })
    .returning();

  res.status(201).json({
    review: {
      ...created,
      createdAt: created.createdAt instanceof Date ? created.createdAt.toISOString() : String(created.createdAt),
    },
    moderationMessage: 'Thank you! Your review has been submitted and is pending moderation.',
  });
}

app.post('/api/products/:id/reviews', requireAuth, rateLimit(8, 60_000), async (req: AuthRequest, res) => {
  try {
    await handleCreateReview(req, res, Number(req.params.id));
  } catch (error) {
    console.error('POST /api/products/:id/reviews failed:', error);
    res.status(500).json({ error: 'Failed to submit review.' });
  }
});

app.post('/api/reviews', requireAuth, rateLimit(8, 60_000), async (req: AuthRequest, res) => {
  try {
    await handleCreateReview(req, res, Number(req.body?.productId));
  } catch (error) {
    console.error('POST /api/reviews failed:', error);
    res.status(500).json({ error: 'Failed to submit review.' });
  }
});

app.post('/api/reviews/:id/helpful', rateLimit(25, 60_000), async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Invalid review ID.' });
      return;
    }
    const [updated] = await db
      .update(reviews)
      .set({ helpfulCount: sql`${reviews.helpfulCount} + 1` })
      .where(eq(reviews.id, id))
      .returning({ id: reviews.id, helpfulCount: reviews.helpfulCount });

    if (!updated) {
      res.status(404).json({ error: 'Review not found.' });
      return;
    }
    res.json({ reviewId: updated.id, helpfulCount: updated.helpfulCount });
  } catch (error) {
    console.error('POST /api/reviews/:id/helpful failed:', error);
    res.status(500).json({ error: 'Unable to record helpful vote.' });
  }
});

app.post('/api/notify-stock', rateLimit(12, 60_000), async (req, res) => {
  try {
    await ensureSeeded();
    const parsed = notifyStockSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter a valid email.' });
      return;
    }
    const { productId, variantId, email } = parsed.data;
    const normalizedEmail = email.toLowerCase();

    const existing = await db
      .select({ id: stockNotifications.id })
      .from(stockNotifications)
      .where(
        and(
          eq(stockNotifications.variantId, variantId),
          eq(stockNotifications.email, normalizedEmail),
          eq(stockNotifications.status, 'pending')
        )
      )
      .limit(1);

    if (existing.length > 0) {
      res.status(200).json({
        subscribed: true,
        message: `We already have ${normalizedEmail} on our restock alert list.`,
      });
      return;
    }

    await db.insert(stockNotifications).values({
      productId,
      variantId,
      email: normalizedEmail,
      status: 'pending',
    });

    res.status(201).json({
      subscribed: true,
      message: `We'll email ${normalizedEmail} as soon as this batch is jarred.`,
    });
  } catch (error) {
    console.error('POST /api/notify-stock failed:', error);
    res.status(500).json({ error: 'Unable to save restock alert.' });
  }
});

// ---------- Pincode Serviceability & Coupons ----------
app.post('/api/pincode/check', rateLimit(40, 60_000), async (req, res) => {
  try {
    const parsed = pincodeCheckSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter a valid 6-digit pincode.' });
      return;
    }
    const result = await checkPincodeServiceability(parsed.data.pincode);
    res.json(result);
  } catch (error) {
    console.error('POST /api/pincode/check failed:', error);
    res.status(500).json({ error: 'Pincode check failed.' });
  }
});

app.get('/api/pincode/:pincode', async (req, res) => {
  try {
    const parsed = pincodeCheckSchema.safeParse({ pincode: String(req.params.pincode || '') });
    if (!parsed.success) {
      res.status(400).json({ error: 'Enter a valid 6-digit Indian pincode.' });
      return;
    }
    const result = await checkPincodeServiceability(parsed.data.pincode);
    res.json(result);
  } catch (error) {
    console.error('GET /api/pincode/:pincode failed:', error);
    res.status(500).json({ error: 'Pincode check failed.' });
  }
});

app.get('/api/coupons/public', async (_req, res) => {
  try {
    await ensureSeeded();
    const now = new Date();
    const rows = await db
      .select()
      .from(coupons)
      .where(and(eq(coupons.active, true), eq(coupons.isPublic, true)))
      .orderBy(coupons.minCartValue);

    const validOffers = rows
      .filter((c) => {
        if (c.startsAt && new Date(c.startsAt) > now) return false;
        if (c.expiresAt && new Date(c.expiresAt) < now) return false;
        if (c.usageLimit > 0 && c.usedCount >= c.usageLimit) return false;
        return true;
      })
      .map((c) => ({
        code: c.code,
        description: c.description,
        type: c.type,
        value: c.value,
        minCartValue: c.minCartValue,
        maxDiscount: c.maxDiscount,
        firstOrderOnly: c.firstOrderOnly,
      }));

    res.json({ coupons: validOffers });
  } catch (error) {
    console.error('GET /api/coupons/public failed:', error);
    res.status(500).json({ error: 'Unable to fetch offers.' });
  }
});

app.post('/api/coupons/validate', optionalAuth, rateLimit(20, 60_000), async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const parsed = validateCouponApiSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        valid: false,
        reason: parsed.error.issues[0]?.message || 'Please enter a valid coupon code.',
      });
      return;
    }

    const code = parsed.data.code.trim().toUpperCase();
    const [couponRow] = await db.select().from(coupons).where(eq(coupons.code, code));
    if (!couponRow) {
      res.status(200).json({ valid: false, reason: 'Coupon code not found.' });
      return;
    }

    const metrics = await getUserCouponMetrics({
      couponId: couponRow.id,
      userId: req.authUser?.id,
      email: parsed.data.email || req.authUser?.email,
    });

    // Resolve live DB prices/categories if cart items were passed
    const lineInputs = [];
    if (parsed.data.items && parsed.data.items.length > 0) {
      const variantIds = parsed.data.items
        .map((i) => i.variantId)
        .filter((id): id is number => Boolean(id));
      const varRows =
        variantIds.length > 0
          ? await db.select().from(productVariants).where(inArray(productVariants.id, variantIds))
          : [];
      const varMap = new Map(varRows.map((v) => [v.id, v]));
      const prodIds = Array.from(
        new Set(varRows.map((v) => v.productId).concat(parsed.data.items.map((i) => i.productId || 0).filter(Boolean)))
      );
      const prodRows =
        prodIds.length > 0
          ? await db.select().from(products).where(inArray(products.id, prodIds))
          : [];
      const prodMap = new Map(prodRows.map((p) => [p.id, p]));

      for (const reqItem of parsed.data.items) {
        const v = reqItem.variantId ? varMap.get(reqItem.variantId) : undefined;
        const p = prodMap.get(v?.productId ?? reqItem.productId ?? 0);
        if (v && p) {
          lineInputs.push({
            productId: p.id,
            variantId: v.id,
            categoryId: p.categoryId,
            unitPrice: v.price,
            mrp: v.mrp,
            quantity: reqItem.quantity,
            gstRate: p.gstRate,
          });
        }
      }
    }

    const result = validateCoupon(couponRowToPricingInput(couponRow), {
      items: lineInputs.length > 0 ? lineInputs : undefined,
      subtotalRupees: lineInputs.length === 0 ? parsed.data.subtotal ?? 0 : undefined,
      userUsageCount: metrics.userUsageCount,
      hasPriorOrders: metrics.hasPriorOrders,
    });

    if (!result.valid) {
      res.status(200).json(result);
      return;
    }

    res.json({
      valid: true,
      discount: result.discount,
      freeShippingGranted: result.freeShippingGranted,
      coupon: {
        code: couponRow.code,
        description: couponRow.description,
        type: couponRow.type,
        value: couponRow.value,
        minCartValue: couponRow.minCartValue,
        maxDiscount: couponRow.maxDiscount,
        active: couponRow.active,
      },
    });
  } catch (error) {
    console.error('POST /api/coupons/validate failed:', error);
    res.status(500).json({ error: 'Unable to validate coupon.' });
  }
});

// ---------- Cart API Routes (DB-backed for signed-in users & cookie-backed for guests) ----------
app.get('/api/cart', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const storeCfg = await getStoreSettings();
    const guestToken = getGuestCartToken(req);
    const pincode = typeof req.query.pincode === 'string' ? req.query.pincode : undefined;
    const { cart } = await resolveOrCreateCartRow({
      userId: req.authUser?.id,
      userEmail: req.authUser?.email,
      guestToken,
      createIfMissing: false,
    });
    const payload = await hydrateAndRevalidateDbCart({
      cart,
      userId: req.authUser?.id,
      userEmail: req.authUser?.email,
      pincode,
      storeSettings: storeCfg,
    });
    res.json(payload);
  } catch (error) {
    console.error('GET /api/cart failed:', error);
    res.status(500).json({ error: 'Failed to load cart.' });
  }
});

app.post('/api/cart/revalidate', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const storeCfg = await getStoreSettings();
    if (req.authUser) {
      const { cart } = await resolveOrCreateCartRow({
        userId: req.authUser.id,
        userEmail: req.authUser.email,
        createIfMissing: false,
      });
      const payload = await hydrateAndRevalidateDbCart({
        cart,
        userId: req.authUser.id,
        userEmail: req.authUser.email,
        pincode: typeof req.body?.pincode === 'string' ? req.body.pincode : undefined,
        shippingMethod: req.body?.shippingMethod === 'express' ? 'express' : 'standard',
        paymentMethod: req.body?.paymentMethod === 'cod' ? 'cod' : 'razorpay',
        storeSettings: storeCfg,
      });
      res.json(payload);
      return;
    }

    const items = Array.isArray(req.body?.items) ? req.body.items : [];
    const payload = await revalidateClientCartSnapshot({
      items,
      couponCode: typeof req.body?.couponCode === 'string' ? req.body.couponCode : null,
      pincode: typeof req.body?.pincode === 'string' ? req.body.pincode : undefined,
      shippingMethod: req.body?.shippingMethod === 'express' ? 'express' : 'standard',
      paymentMethod: req.body?.paymentMethod === 'cod' ? 'cod' : 'razorpay',
      storeSettings: storeCfg,
    });
    res.json(payload);
  } catch (error) {
    console.error('POST /api/cart/revalidate failed:', error);
    res.status(500).json({ error: 'Failed to revalidate cart.' });
  }
});

app.post('/api/cart/items', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const parsed = cartItemPayloadSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid cart item.' });
      return;
    }

    const [variant] = await db
      .select()
      .from(productVariants)
      .where(eq(productVariants.id, parsed.data.variantId));
    const [prod] = await db
      .select()
      .from(products)
      .where(eq(products.id, parsed.data.productId));

    if (!variant || !prod || !prod.active || !variant.active || variant.productId !== prod.id) {
      res.status(404).json({ error: 'Product variant is unavailable.' });
      return;
    }
    if (variant.stock <= 0) {
      res.status(409).json({ error: `${prod.name} (${variant.weightLabel}) is out of stock.` });
      return;
    }

    const storeCfg = await getStoreSettings();
    const guestToken = getGuestCartToken(req);
    const { cart, newGuestToken } = await resolveOrCreateCartRow({
      userId: req.authUser?.id,
      userEmail: req.authUser?.email,
      guestToken,
      createIfMissing: true,
    });
    if (!cart) {
      res.status(500).json({ error: 'Unable to initialize cart.' });
      return;
    }
    if (newGuestToken) {
      setGuestCartCookie(res, req, newGuestToken);
    }

    const allowedMax = Math.min(variant.stock, DEFAULT_MAX_QTY_PER_ORDER);
    const [existing] = await db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.variantId, variant.id)));

    const notices: string[] = [];
    if (existing) {
      const targetQty = existing.quantity + parsed.data.quantity;
      const clampedQty = Math.min(allowedMax, targetQty);
      if (targetQty > allowedMax) {
        notices.push(
          variant.stock < targetQty
            ? `Only ${variant.stock} jars available for ${prod.name}.`
            : `Maximum ${DEFAULT_MAX_QTY_PER_ORDER} jars allowed per order.`
        );
      }
      await db
        .update(cartItems)
        .set({ quantity: clampedQty, priceSnapshot: variant.price, updatedAt: new Date() })
        .where(eq(cartItems.id, existing.id));
    } else {
      const clampedQty = Math.min(allowedMax, parsed.data.quantity);
      await db.insert(cartItems).values({
        cartId: cart.id,
        productId: prod.id,
        variantId: variant.id,
        quantity: clampedQty,
        priceSnapshot: variant.price,
      });
    }

    await db.update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, cart.id));

    const payload = await hydrateAndRevalidateDbCart({
      cart,
      userId: req.authUser?.id,
      userEmail: req.authUser?.email,
      storeSettings: storeCfg,
    });
    payload.notices.push(...notices);
    res.json(payload);
  } catch (error) {
    console.error('POST /api/cart/items failed:', error);
    res.status(500).json({ error: 'Failed to add item to cart.' });
  }
});

app.patch('/api/cart/items/:variantId', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const variantId = Number(req.params.variantId);
    const parsed = updateCartQtySchema.safeParse(req.body);
    if (!Number.isInteger(variantId) || variantId <= 0 || !parsed.success) {
      res.status(400).json({ error: parsed.success ? 'Invalid variant' : parsed.error.issues[0]?.message });
      return;
    }

    const storeCfg = await getStoreSettings();
    const guestToken = getGuestCartToken(req);
    const { cart } = await resolveOrCreateCartRow({
      userId: req.authUser?.id,
      userEmail: req.authUser?.email,
      guestToken,
      createIfMissing: false,
    });
    if (!cart) {
      res.status(404).json({ error: 'Cart not found.' });
      return;
    }

    const [existingItem] = await db
      .select()
      .from(cartItems)
      .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.variantId, variantId)));
    if (!existingItem) {
      res.status(404).json({ error: 'Item not found in bag.' });
      return;
    }

    // Handle variant switch cleanly
    if (parsed.data.nextVariantId && parsed.data.nextVariantId !== variantId) {
      const [nextVar] = await db
        .select()
        .from(productVariants)
        .where(eq(productVariants.id, parsed.data.nextVariantId));
      if (!nextVar || !nextVar.active || nextVar.productId !== existingItem.productId) {
        res.status(400).json({ error: 'Invalid pack variant selected.' });
        return;
      }
      if (nextVar.stock <= 0) {
        res.status(409).json({ error: `${nextVar.weightLabel} is currently out of stock.` });
        return;
      }
      const allowedMax = Math.min(nextVar.stock, DEFAULT_MAX_QTY_PER_ORDER);
      const [alreadyTarget] = await db
        .select()
        .from(cartItems)
        .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.variantId, nextVar.id)));

      if (alreadyTarget) {
        const mergedQty = Math.min(allowedMax, alreadyTarget.quantity + parsed.data.quantity);
        await db
          .update(cartItems)
          .set({ quantity: mergedQty, priceSnapshot: nextVar.price, updatedAt: new Date() })
          .where(eq(cartItems.id, alreadyTarget.id));
        await db.delete(cartItems).where(eq(cartItems.id, existingItem.id));
      } else {
        await db
          .update(cartItems)
          .set({
            variantId: nextVar.id,
            quantity: Math.min(allowedMax, Math.max(1, parsed.data.quantity)),
            priceSnapshot: nextVar.price,
            updatedAt: new Date(),
          })
          .where(eq(cartItems.id, existingItem.id));
      }
    } else if (parsed.data.quantity <= 0) {
      await db.delete(cartItems).where(eq(cartItems.id, existingItem.id));
    } else {
      const [variant] = await db
        .select()
        .from(productVariants)
        .where(eq(productVariants.id, variantId));
      const allowedMax = Math.min(variant?.stock ?? 0, DEFAULT_MAX_QTY_PER_ORDER);
      if (allowedMax <= 0) {
        await db.delete(cartItems).where(eq(cartItems.id, existingItem.id));
      } else {
        await db
          .update(cartItems)
          .set({
            quantity: Math.min(allowedMax, parsed.data.quantity),
            priceSnapshot: variant?.price ?? existingItem.priceSnapshot,
            updatedAt: new Date(),
          })
          .where(eq(cartItems.id, existingItem.id));
      }
    }

    await db.update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, cart.id));
    const payload = await hydrateAndRevalidateDbCart({
      cart,
      userId: req.authUser?.id,
      userEmail: req.authUser?.email,
      storeSettings: storeCfg,
    });
    res.json(payload);
  } catch (error) {
    console.error('PATCH /api/cart/items/:variantId failed:', error);
    res.status(500).json({ error: 'Failed to update cart item.' });
  }
});

app.delete('/api/cart/items/:variantId', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const variantId = Number(req.params.variantId);
    const storeCfg = await getStoreSettings();
    const guestToken = getGuestCartToken(req);
    const { cart } = await resolveOrCreateCartRow({
      userId: req.authUser?.id,
      userEmail: req.authUser?.email,
      guestToken,
      createIfMissing: false,
    });
    if (!cart) {
      res.json({ items: [], notices: [] });
      return;
    }
    await db
      .delete(cartItems)
      .where(and(eq(cartItems.cartId, cart.id), eq(cartItems.variantId, variantId)));
    await db.update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, cart.id));
    const payload = await hydrateAndRevalidateDbCart({
      cart,
      userId: req.authUser?.id,
      userEmail: req.authUser?.email,
      storeSettings: storeCfg,
    });
    res.json(payload);
  } catch (error) {
    console.error('DELETE /api/cart/items/:variantId failed:', error);
    res.status(500).json({ error: 'Failed to remove item.' });
  }
});

app.delete('/api/cart', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const storeCfg = await getStoreSettings();
    const guestToken = getGuestCartToken(req);
    const { cart } = await resolveOrCreateCartRow({
      userId: req.authUser?.id,
      userEmail: req.authUser?.email,
      guestToken,
      createIfMissing: false,
    });
    if (cart) {
      await db.delete(cartItems).where(eq(cartItems.cartId, cart.id));
      await db
        .update(carts)
        .set({ couponCode: null, giftWrap: false, giftMessage: null, orderNote: null, updatedAt: new Date() })
        .where(eq(carts.id, cart.id));
    }
    const payload = await hydrateAndRevalidateDbCart({
      cart: null,
      storeSettings: storeCfg,
    });
    res.json(payload);
  } catch (error) {
    console.error('DELETE /api/cart failed:', error);
    res.status(500).json({ error: 'Failed to clear cart.' });
  }
});

app.post('/api/cart/merge', requireAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const parsed = mergeCartSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid cart merge payload.' });
      return;
    }
    const storeCfg = await getStoreSettings();
    const guestToken = getGuestCartToken(req);
    const payload = await mergeGuestCartIntoUserCart({
      userId: req.authUser!.id,
      userEmail: req.authUser!.email,
      guestToken,
      clientItems: parsed.data.items,
      couponCode: parsed.data.couponCode ?? null,
      giftWrap: parsed.data.giftWrap,
      giftMessage: parsed.data.giftMessage ?? null,
      orderNote: parsed.data.orderNote ?? null,
      storeSettings: storeCfg,
    });
    if (guestToken) {
      clearGuestCartCookie(res, req);
    }
    res.json(payload);
  } catch (error) {
    console.error('POST /api/cart/merge failed:', error);
    res.status(500).json({ error: 'Failed to merge guest cart.' });
  }
});

app.post('/api/cart/coupon', optionalAuth, rateLimit(15, 60_000), async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const parsed = applyCouponSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter coupon code.' });
      return;
    }

    const code = parsed.data.code.trim().toUpperCase();
    const [couponRow] = await db.select().from(coupons).where(eq(coupons.code, code));
    if (!couponRow) {
      res.status(400).json({ error: 'Coupon code not found.' });
      return;
    }

    const storeCfg = await getStoreSettings();
    const guestToken = getGuestCartToken(req);
    const { cart } = await resolveOrCreateCartRow({
      userId: req.authUser?.id,
      userEmail: req.authUser?.email,
      guestToken,
      createIfMissing: false,
    });
    if (!cart) {
      res.status(400).json({ error: 'Add items to your bag before applying a coupon.' });
      return;
    }

    const hydrated = await hydrateAndRevalidateDbCart({
      cart: { ...cart, couponCode: null },
      userId: req.authUser?.id,
      userEmail: req.authUser?.email,
      storeSettings: storeCfg,
    });
    const metrics = await getUserCouponMetrics({
      couponId: couponRow.id,
      userId: req.authUser?.id,
      email: req.authUser?.email || cart.email,
    });

    const validation = validateCoupon(couponRowToPricingInput(couponRow), {
      items: hydrated.items.map((i) => ({
        productId: i.productId,
        variantId: i.variantId,
        categoryId: i.categoryId,
        unitPrice: i.price,
        mrp: i.mrp,
        quantity: i.quantity,
        gstRate: i.gstRate,
      })),
      userUsageCount: metrics.userUsageCount,
      hasPriorOrders: metrics.hasPriorOrders,
    });

    if (!validation.valid) {
      res.status(400).json({ error: validation.reason || 'Coupon cannot be applied.' });
      return;
    }

    // Single-coupon rule: replace any existing couponCode on the cart
    const [updatedCart] = await db
      .update(carts)
      .set({ couponCode: couponRow.code, updatedAt: new Date() })
      .where(eq(carts.id, cart.id))
      .returning();

    const finalPayload = await hydrateAndRevalidateDbCart({
      cart: updatedCart,
      userId: req.authUser?.id,
      userEmail: req.authUser?.email,
      storeSettings: storeCfg,
    });
    res.json(finalPayload);
  } catch (error) {
    console.error('POST /api/cart/coupon failed:', error);
    res.status(500).json({ error: 'Failed to apply coupon.' });
  }
});

app.delete('/api/cart/coupon', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const storeCfg = await getStoreSettings();
    const guestToken = getGuestCartToken(req);
    const { cart } = await resolveOrCreateCartRow({
      userId: req.authUser?.id,
      userEmail: req.authUser?.email,
      guestToken,
      createIfMissing: false,
    });
    if (!cart) {
      res.json({ coupon: null });
      return;
    }
    const [updatedCart] = await db
      .update(carts)
      .set({ couponCode: null, updatedAt: new Date() })
      .where(eq(carts.id, cart.id))
      .returning();

    const payload = await hydrateAndRevalidateDbCart({
      cart: updatedCart,
      userId: req.authUser?.id,
      userEmail: req.authUser?.email,
      storeSettings: storeCfg,
    });
    res.json(payload);
  } catch (error) {
    res.status(500).json({ error: 'Failed to remove coupon.' });
  }
});

app.patch('/api/cart/options', optionalAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = cartOptionsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid cart options.' });
      return;
    }
    const guestToken = getGuestCartToken(req);
    const { cart, newGuestToken } = await resolveOrCreateCartRow({
      userId: req.authUser?.id,
      userEmail: req.authUser?.email,
      guestToken,
      createIfMissing: true,
    });
    if (!cart) {
      res.status(500).json({ error: 'Cart unavailable.' });
      return;
    }
    if (newGuestToken) setGuestCartCookie(res, req, newGuestToken);

    const [updated] = await db
      .update(carts)
      .set({
        ...(typeof parsed.data.giftWrap === 'boolean' ? { giftWrap: parsed.data.giftWrap } : {}),
        ...(parsed.data.giftMessage !== undefined
          ? { giftMessage: parsed.data.giftMessage ? sanitizeText(parsed.data.giftMessage) : null }
          : {}),
        ...(parsed.data.orderNote !== undefined
          ? { orderNote: parsed.data.orderNote ? sanitizeText(parsed.data.orderNote) : null }
          : {}),
        ...(parsed.data.email !== undefined
          ? { email: parsed.data.email ? parsed.data.email.toLowerCase().trim() : null }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(carts.id, cart.id))
      .returning();

    res.json({
      giftWrap: updated.giftWrap,
      giftMessage: updated.giftMessage ?? '',
      orderNote: updated.orderNote ?? '',
    });
  } catch (error) {
    console.error('PATCH /api/cart/options failed:', error);
    res.status(500).json({ error: 'Failed to update cart preferences.' });
  }
});

app.post('/api/cart/estimate-shipping', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    const parsed = estimateShippingSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter a 6-digit pincode.' });
      return;
    }
    const storeCfg = await getStoreSettings();
    const address = await lookupShippingAddressByPincode(parsed.data.pincode);
    const shipEst = estimateShiprocketShipping({
      pincode: parsed.data.pincode,
      rateRow: address,
      settings: storeCfg,
    });

    if (!shipEst.serviceable) {
      res.status(400).json({
        serviceable: false,
        error: `Delivery is currently unavailable for pincode ${parsed.data.pincode}.`,
      });
      return;
    }

    let items = [] as Array<{
      productId: number;
      variantId: number;
      categoryId: number;
      unitPrice: number;
      mrp: number;
      quantity: number;
      gstRate: number;
    }>;

    if (parsed.data.items && parsed.data.items.length > 0) {
      const varIds = parsed.data.items.map((i) => i.variantId);
      const varRows = await db.select().from(productVariants).where(inArray(productVariants.id, varIds));
      const prodIds = Array.from(new Set(varRows.map((v) => v.productId)));
      const prodRows = await db.select().from(products).where(inArray(products.id, prodIds));
      const varMap = new Map(varRows.map((v) => [v.id, v]));
      const prodMap = new Map(prodRows.map((p) => [p.id, p]));
      for (const reqItem of parsed.data.items) {
        const v = varMap.get(reqItem.variantId);
        const p = v ? prodMap.get(v.productId) : undefined;
        if (v && p) {
          items.push({
            productId: p.id,
            variantId: v.id,
            categoryId: p.categoryId,
            unitPrice: v.price,
            mrp: v.mrp,
            quantity: reqItem.quantity,
            gstRate: p.gstRate,
          });
        }
      }
    }

    let couponInput: ReturnType<typeof couponRowToPricingInput> | null = null;
    if (parsed.data.couponCode) {
      const [c] = await db
        .select()
        .from(coupons)
        .where(eq(coupons.code, parsed.data.couponCode.trim().toUpperCase()));
      if (c) couponInput = couponRowToPricingInput(c);
    }

    const pricing = calculateCart(
      items,
      couponInput,
      address,
      parsed.data.paymentMethod,
      {
        shippingMethod: parsed.data.shippingMethod,
        settings: storeCfg,
      }
    );

    res.json({
      serviceable: true,
      pincode: parsed.data.pincode,
      city: address?.city || 'Pan-India Zone',
      state: address?.state || 'Rest of India',
      deliveryDays: shipEst.deliveryDays,
      codAvailable: shipEst.codAvailable && pricing.codAllowedByAmount,
      courierPartner: shipEst.courierPartner,
      pricing,
    });
  } catch (error) {
    console.error('POST /api/cart/estimate-shipping failed:', error);
    res.status(500).json({ error: 'Shipping estimate unavailable.' });
  }
});

// ---------- Wishlist API Routes (DB sync + guest hydration + share links) ----------
app.get('/api/wishlist', optionalAuth, async (req: AuthRequest, res) => {
  try {
    await ensureSeeded();
    if (req.authUser) {
      const data = await getUserHydratedWishlist(req.authUser.id);
      res.json(data);
      return;
    }

    const rawIds = typeof req.query.ids === 'string' ? req.query.ids : '';
    const ids = rawIds
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n > 0)
      .slice(0, 50);

    const items = await hydrateWishlistByProductIds(ids.map((productId) => ({ productId })));
    res.json({
      productIds: items.map((i) => i.productId),
      items,
      shareToken: null,
    });
  } catch (error) {
    console.error('GET /api/wishlist failed:', error);
    res.status(500).json({ error: 'Failed to load wishlist.' });
  }
});

app.post('/api/wishlist/toggle', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = wishlistToggleSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid product ID.' });
      return;
    }
    const { productId } = parsed.data;
    const existing = await db
      .select()
      .from(wishlists)
      .where(and(eq(wishlists.userId, req.authUser!.id), eq(wishlists.productId, productId)));

    let wishlisted = false;
    if (existing.length > 0) {
      await db
        .delete(wishlists)
        .where(and(eq(wishlists.userId, req.authUser!.id), eq(wishlists.productId, productId)));
      wishlisted = false;
    } else {
      const vars = await db
        .select()
        .from(productVariants)
        .where(and(eq(productVariants.productId, productId), eq(productVariants.active, true)))
        .orderBy(productVariants.price);
      const liveDefaultPrice = vars[0]?.price ?? parsed.data.addedPrice ?? null;
      await db
        .insert(wishlists)
        .values({
          userId: req.authUser!.id,
          productId,
          addedPrice: liveDefaultPrice,
        })
        .onConflictDoNothing();
      wishlisted = true;
    }

    const hydrated = await getUserHydratedWishlist(req.authUser!.id);
    res.json({ wishlisted, ...hydrated });
  } catch (error) {
    console.error('POST /api/wishlist/toggle failed:', error);
    res.status(500).json({ error: 'Failed to update wishlist.' });
  }
});

app.post('/api/wishlist/merge', requireAuth, async (req: AuthRequest, res) => {
  try {
    const parsed = wishlistMergeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid wishlist merge payload.' });
      return;
    }
    let added = 0;
    for (const entry of parsed.data.items) {
      const existing = await db
        .select({ id: wishlists.id })
        .from(wishlists)
        .where(and(eq(wishlists.userId, req.authUser!.id), eq(wishlists.productId, entry.productId)));
      if (existing.length === 0) {
        const vars = await db
          .select()
          .from(productVariants)
          .where(and(eq(productVariants.productId, entry.productId), eq(productVariants.active, true)))
          .orderBy(productVariants.price);
        if (vars.length > 0) {
          await db
            .insert(wishlists)
            .values({
              userId: req.authUser!.id,
              productId: entry.productId,
              addedPrice: entry.addedPrice ?? vars[0].price,
            })
            .onConflictDoNothing();
          added++;
        }
      }
    }
    const hydrated = await getUserHydratedWishlist(req.authUser!.id);
    res.json({ mergedCount: added, ...hydrated });
  } catch (error) {
    console.error('POST /api/wishlist/merge failed:', error);
    res.status(500).json({ error: 'Failed to merge wishlist.' });
  }
});

app.post('/api/wishlist/share', requireAuth, async (req: AuthRequest, res) => {
  try {
    const token = await getOrCreateWishlistShareToken(req.authUser!.id);
    res.json({
      token,
      sharePath: `/wishlist?share=${token}`,
    });
  } catch (error) {
    console.error('POST /api/wishlist/share failed:', error);
    res.status(500).json({ error: 'Failed to create shareable wishlist link.' });
  }
});

app.get('/api/wishlist/shared/:token', async (req, res) => {
  try {
    await ensureSeeded();
    const payload = await getSharedWishlistPayload(req.params.token);
    if (!payload) {
      res.status(404).json({ error: 'Shared wishlist not found.' });
      return;
    }
    res.json(payload);
  } catch (error) {
    console.error('GET /api/wishlist/shared/:token failed:', error);
    res.status(500).json({ error: 'Failed to load shared wishlist.' });
  }
});

// ---------- Checkout, Razorpay, Webhooks, Invoices & Order Tracking ----------
app.use('/api', createOrdersRouter({ rateLimit, getStoreSettings, getGuestCartToken }));

// ---------- Static CMS Pages, Categorized FAQs, Blog Journal, Enquiries & Newsletter ----------
app.use(
  '/api',
  createSeoContentRouter({
    ensureSeeded,
    getStoreSettings,
    dispatchTransactionalEmail,
    sanitizeText,
    rateLimit,
  })
);

// ---------- Auth & Account Dashboard Routes (Phase 6) ----------
app.use(
  '/api',
  createAuthAndAccountRouter({
    ensureSeeded,
    recalculateProductRatings,
    dispatchTransactionalEmail,
    sanitizeText,
  })
);

// ---------- Genie 4 Live Interactions Ephemeral Auth Token Route ----------
app.post('/api/genie/session', requireAuth, rateLimit(6, 60_000), async (_req, res) => {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    res.status(503).json({
      error: 'A paid Gemini API key is required in Settings -> Secrets to start a live Genie 4 world session.',
    });
    return;
  }

  try {
    const serverAi = new GoogleGenAI({
      apiKey,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });

    const interaction = await serverAi.interactions.create({
      model: 'models/genie-4',
      api_version: 'v1beta',
    });
    const tokenResp = await serverAi.interactions.authTokens.create(
      interaction.id,
      { api_version: 'v1beta' }
    );
    res.json({
      interactionId: interaction.id,
      authToken: tokenResp.auth_token,
    });
  } catch (error: unknown) {
    console.error('Genie 4 session creation failed:', error);
    res.status(500).json({ error: 'Unable to start Genie 4 world session.' });
  }
});

// ---------- Phase 8 Modular Admin Panel Routes (RBAC + Audit + Re-auth) ----------
const adminDeps = {
  ensureSeeded,
  getStoreSettings,
  dispatchTransactionalEmail,
  recalculateProductRatings,
  rateLimit,
};
app.use('/api', createAdminCoreRouter(adminDeps));
app.use('/api', createAdminCatalogRouter(adminDeps));
app.use('/api', createAdminOperationsRouter(adminDeps));
app.use('/api', createCronRouter({ ensureSeeded, dispatchTransactionalEmail }));

// Development-only project archive download guarded by a runtime token in /tmp
if (process.env.NODE_ENV !== 'production') {
  app.get('/api/dev-export-archive', (req, res) => {
    const tokenPath = '/tmp/rana-export-token.txt';
    const zipPath = path.resolve(__dirname, 'rana-aachar.zip');
    if (!fs.existsSync(tokenPath) || !fs.existsSync(zipPath)) {
      res.status(404).json({ error: 'Archive unavailable.' });
      return;
    }
    const expected = fs.readFileSync(tokenPath, 'utf8').trim();
    const provided = typeof req.query.token === 'string' ? req.query.token.trim() : '';
    const expectedBuf = Buffer.from(expected, 'utf8');
    const providedBuf = Buffer.from(provided, 'utf8');
    if (
      expectedBuf.length === 0 ||
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      res.status(403).json({ error: 'Invalid export token.' });
      return;
    }
    res.setHeader('Content-Type', 'application/zip');
    res.setHeader('Content-Disposition', 'attachment; filename="rana-aachar.zip"');
    res.setHeader('Cache-Control', 'no-store');
    res.sendFile(zipPath);
  });
}

// ---------- Vite Dev Middleware or Production Static Dist ----------
async function startServer() {
  const envCheck = validateProductionEnv();
  if (!envCheck.ok) {
    logger.error('production_env_invalid', { missing: envCheck.missing });
    throw new Error(`Missing required production secrets: ${envCheck.missing.join(', ')}`);
  }
  if (envCheck.warnings.length > 0) {
    logger.warn('production_env_warnings', { warnings: envCheck.warnings });
  }

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(
      express.static(distDir, {
        maxAge: '7d',
        setHeaders: (res, filePath) => {
          if (filePath.endsWith('.html') || filePath.endsWith('sw.js')) {
            res.setHeader('Cache-Control', 'no-cache');
          } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
          }
        },
      })
    );
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    logger.info('server_started', { url: `http://0.0.0.0:${PORT}`, env: process.env.NODE_ENV || 'development' });
  });
}

startServer().catch((err) => {
  void captureServerException(err, { extra: { source: 'startServer' } });
  console.error('Failed to start server:', err);
  process.exit(1);
});
