import { Router, type Request, type Response } from 'express';
import { and, eq, gt, isNotNull, isNull, lt, lte, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  blogPosts,
  cartItems,
  carts,
  inventoryReservations,
  orders,
  products,
  productVariants,
  refunds,
  sessions,
  verificationTokens,
} from '../db/schema.ts';
import { escapeHtml } from '../lib/admin/html-sanitize.ts';
import { invalidateAdminAnalyticsCache } from '../lib/admin/dashboard-analytics.ts';
import { timingSafeEqualStrings } from '../lib/auth/tokens.ts';
import { invalidateHomeCache } from '../lib/data/home.ts';
import { getCronSecret, getPublicAppBaseUrl, getServerEnv } from '../lib/env.ts';
import { logger } from '../lib/logger.ts';
import { captureServerException } from '../lib/monitoring/sentry.ts';
import {
  expireStaleReservationsForVariants,
  reconcileStalePendingOrders,
} from '../lib/orders/order-service.ts';

export interface CronRouterDeps {
  ensureSeeded: () => Promise<void>;
  dispatchTransactionalEmail: (to: string, subject: string, html: string) => Promise<void>;
}

export function verifyCronRequestSecret(req: Request, configuredSecret: string): {
  authorized: boolean;
  status: number;
  error?: string;
} {
  if (!configuredSecret) {
    return {
      authorized: false,
      status: process.env.NODE_ENV === 'production' ? 503 : 401,
      error:
        process.env.NODE_ENV === 'production'
          ? 'Cron secret is not configured.'
          : 'Unauthorized cron invocation (missing CRON_SECRET).',
    };
  }

  const authHeader = String(req.headers.authorization || '');
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const headerSecret = String(req.headers['x-cron-secret'] || '').trim();
  const candidate = bearer || headerSecret;

  if (!candidate || !timingSafeEqualStrings(candidate, configuredSecret)) {
    return {
      authorized: false,
      status: 401,
      error: 'Invalid or missing cron authorization token.',
    };
  }

  return { authorized: true, status: 200 };
}

export function createCronRouter(deps: CronRouterDeps): Router {
  const router = Router();
  const { ensureSeeded, dispatchTransactionalEmail } = deps;

  async function runJob(job: string, req: Request) {
    await ensureSeeded();
    const now = new Date();
    const env = getServerEnv();
    const adminEmail = env.ORDER_NOTIFICATION_EMAIL || 'kitchen@ranaaachar.in';

    switch (job) {
      case 'release-reservations': {
        const expired = await db
          .select({ variantId: inventoryReservations.variantId })
          .from(inventoryReservations)
          .where(
            and(
              eq(inventoryReservations.status, 'active'),
              lt(inventoryReservations.expiresAt, now)
            )
          );
        const variantIds = Array.from(new Set(expired.map((r) => r.variantId)));
        if (variantIds.length > 0) {
          await db.transaction(async (tx) => {
            await expireStaleReservationsForVariants(tx, variantIds, now);
          });
        }
        return { job, expiredVariantsChecked: variantIds.length };
      }

      case 'reconcile-payments': {
        const result = await reconcileStalePendingOrders(20);
        return { job, ...result };
      }

      case 'abandoned-carts': {
        const twoHoursAgo = new Date(now.getTime() - 2 * 60 * 60 * 1000);
        const twentyFourHoursAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        const candidateCarts = await db
          .select({
            id: carts.id,
            email: carts.email,
            updatedAt: carts.updatedAt,
          })
          .from(carts)
          .where(
            and(
              isNotNull(carts.email),
              gt(carts.updatedAt, twentyFourHoursAgo),
              lt(carts.updatedAt, twoHoursAgo)
            )
          )
          .limit(50);

        let sent = 0;
        const baseUrl = getPublicAppBaseUrl();
        for (const c of candidateCarts) {
          if (!c.email || !c.email.includes('@')) continue;
          const items = await db
            .select({ id: cartItems.id })
            .from(cartItems)
            .where(eq(cartItems.cartId, c.id))
            .limit(1);
          if (items.length === 0) continue;

          await dispatchTransactionalEmail(
            c.email,
            'Your sun-cured jars are waiting in your Rana Aachar bag',
            `<div style="font-family:sans-serif;max-width:560px;color:#0B0A0F">
              <h2>Forgot your handmade pickle jars?</h2>
              <p>Your pantry bag at Rana Aachar still has fresh Jaipur batch jars reserved.</p>
              <p><a href="${escapeHtml(baseUrl)}/cart" style="display:inline-block;background:#6C42B8;color:#FAF9F6;padding:10px 20px;border-radius:6px;text-decoration:none;font-weight:700">Return to Your Bag</a></p>
            </div>`
          );
          sent += 1;
        }
        return { job, scanned: candidateCarts.length, emailsDispatched: sent };
      }

      case 'cleanup-tokens-carts': {
        const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

        const [deletedSessions, deletedTokens, deletedGuestCarts] = await Promise.all([
          db
            .delete(sessions)
            .where(or(lt(sessions.expiresAt, now), lt(sessions.revokedAt, sevenDaysAgo)))
            .returning({ id: sessions.id }),
          db
            .delete(verificationTokens)
            .where(or(lt(verificationTokens.expiresAt, sevenDaysAgo), lt(verificationTokens.usedAt, sevenDaysAgo)))
            .returning({ id: verificationTokens.id }),
          db
            .delete(carts)
            .where(and(isNull(carts.userId), lt(carts.updatedAt, thirtyDaysAgo)))
            .returning({ id: carts.id }),
        ]);

        return {
          job,
          purgedSessions: deletedSessions.length,
          purgedTokens: deletedTokens.length,
          purgedGuestCarts: deletedGuestCarts.length,
        };
      }

      case 'publish-scheduled-posts': {
        const promoted = await db
          .update(blogPosts)
          .set({ status: 'published', published: true, updatedAt: now })
          .where(and(eq(blogPosts.status, 'scheduled'), lte(blogPosts.scheduledAt, now)))
          .returning({ id: blogPosts.id, slug: blogPosts.slug });

        if (promoted.length > 0) {
          invalidateHomeCache();
          invalidateAdminAnalyticsCache();
        }
        return { job, publishedCount: promoted.length, slugs: promoted.map((p) => p.slug) };
      }

      case 'inventory-alerts': {
        const thirtyDaysOut = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
        const [lowStockVars, expiringVars, allProds] = await Promise.all([
          db
            .select()
            .from(productVariants)
            .where(
              and(
                eq(productVariants.active, true),
                sql`${productVariants.stock} <= ${productVariants.lowStockThreshold}`
              )
            ),
          db
            .select()
            .from(productVariants)
            .where(
              and(
                eq(productVariants.active, true),
                isNotNull(productVariants.expiryDate),
                lte(productVariants.expiryDate, thirtyDaysOut)
              )
            ),
          db.select({ id: products.id, name: products.name }).from(products),
        ]);

        const prodNames = new Map(allProds.map((p) => [p.id, p.name]));
        if (lowStockVars.length > 0 || expiringVars.length > 0) {
          const lowLines = lowStockVars
            .slice(0, 20)
            .map(
              (v) =>
                `<li>${escapeHtml(prodNames.get(v.productId) || 'SKU')} (${escapeHtml(v.weightLabel)} · ${escapeHtml(v.sku)}): <strong>${v.stock}</strong> left</li>`
            )
            .join('');
          const expLines = expiringVars
            .slice(0, 20)
            .map(
              (v) =>
                `<li>${escapeHtml(prodNames.get(v.productId) || 'SKU')} (${escapeHtml(v.batchNumber)}): expires ${v.expiryDate?.toISOString().slice(0, 10) || ''}</li>`
            )
            .join('');

          await dispatchTransactionalEmail(
            adminEmail,
            `[Rana Aachar Inventory] ${lowStockVars.length} low-stock, ${expiringVars.length} near-expiry SKUs`,
            `<div style="font-family:sans-serif;max-width:600px">
              <h2>Jaipur Kitchen Stock &amp; Batch Alert</h2>
              ${lowLines ? `<h3>Low Stock Variants (${lowStockVars.length})</h3><ul>${lowLines}</ul>` : ''}
              ${expLines ? `<h3>Batches Expiring Within 30 Days (${expiringVars.length})</h3><ul>${expLines}</ul>` : ''}
            </div>`
          );
        }
        return {
          job,
          lowStockCount: lowStockVars.length,
          nearExpiryCount: expiringVars.length,
        };
      }

      case 'daily-sales-summary': {
        const since = new Date(now.getTime() - 24 * 60 * 60 * 1000);
        const [salesAgg] = await db
          .select({
            orderCount: sql<number>`count(*)::int`,
            grossRevenue: sql<number>`coalesce(sum(${orders.totalAmount}), 0)::int`,
          })
          .from(orders)
          .where(
            and(
              gt(orders.createdAt, since),
              sql`${orders.orderStatus} NOT IN ('cancelled', 'pending_payment')`
            )
          );
        const [refundAgg] = await db
          .select({
            refundCount: sql<number>`count(*)::int`,
            refundPaise: sql<number>`coalesce(sum(${refunds.amountPaise}), 0)::int`,
          })
          .from(refunds)
          .where(and(gt(refunds.createdAt, since), eq(refunds.status, 'processed')));

        const ordersCount = Number(salesAgg?.orderCount ?? 0);
        const grossRevenue = Number(salesAgg?.grossRevenue ?? 0);
        const refundRupees = Math.round(Number(refundAgg?.refundPaise ?? 0) / 100);

        await dispatchTransactionalEmail(
          adminEmail,
          `[Rana Aachar Daily Summary] ${ordersCount} orders · ₹${grossRevenue}`,
          `<div style="font-family:sans-serif;max-width:560px">
            <h2>24-Hour Kitchen Sales Summary</h2>
            <p><strong>Valid Orders:</strong> ${ordersCount}</p>
            <p><strong>Gross Revenue:</strong> ₹${grossRevenue}</p>
            <p><strong>Processed Refunds:</strong> ₹${refundRupees} (${Number(refundAgg?.refundCount ?? 0)})</p>
            <p>Generated at ${escapeHtml(now.toISOString())}</p>
          </div>`
        );

        return { job, ordersCount, grossRevenue, refundRupees, requestHost: req.hostname };
      }

      default:
        return null;
    }
  }

  const handler = async (req: Request, res: Response) => {
    const auth = verifyCronRequestSecret(req, getCronSecret());
    if (!auth.authorized) {
      res.status(auth.status).json({ error: auth.error });
      return;
    }

    const job = String(req.params.job || '').trim().toLowerCase();
    try {
      const result = await runJob(job, req);
      if (!result) {
        res.status(404).json({ error: `Unknown cron job: ${job}` });
        return;
      }
      logger.info('cron_job_completed', result);
      res.json({ ok: true, ...result });
    } catch (error) {
      await captureServerException(error, { path: req.path, method: req.method, extra: { job } });
      res.status(500).json({ error: `Cron job ${job} failed.` });
    }
  };

  router.get('/cron/:job', handler);
  router.post('/cron/:job', handler);

  return router;
}
