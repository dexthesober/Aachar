import crypto from 'node:crypto';
import { Router } from 'express';
import { and, desc, eq, gte, ilike, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  auditLogs,
  carts,
  categories,
  coupons,
  enquiries,
  orderItems,
  orders,
  payments,
  products,
  productVariants,
  refunds,
  returnRequests,
  reviews,
  settings,
  shippingRates,
  staffInvites,
  users,
} from '../db/schema.ts';
import { sanitizeUserForClient } from '../db/users.ts';
import { writeAuditLog } from '../lib/admin/audit.ts';
import {
  computeDashboardAnalytics,
  getCachedDashboardPayload,
  setCachedDashboardPayload,
} from '../lib/admin/dashboard-analytics.ts';
import { parseCsvMatrix } from '../lib/admin/csv-products.ts';
import {
  ALL_PERMISSIONS,
  can,
  DEFAULT_STAFF_PERMISSIONS,
  PERMISSIONS,
} from '../lib/admin/permissions.ts';
import {
  aggregateGstReportByRate,
  aggregateSalesByPeriod,
  buildCsvDocument,
} from '../lib/admin/reports.ts';
import { generateOpaqueToken } from '../lib/auth/tokens.ts';
import { getPublicAppBaseUrl, getServerEnv } from '../lib/env.ts';
import {
  type AuthRequest,
  parsePositiveIntId,
  requireAdmin,
  requirePermission,
  revokeAllUserSessions,
  verifyActorReauthPassword,
} from '../middleware/auth.ts';
import {
  adminNoIndexMiddleware,
  invalidateAllCaches,
  type AdminRouterDeps,
} from './admin-shared.ts';

function parseDateWindow(
  preset: string,
  fromRaw?: string,
  toRaw?: string
): { dateFrom: Date; dateTo: Date } {
  const now = new Date();
  const endOfToday = new Date(now);
  endOfToday.setHours(23, 59, 59, 999);

  if (preset === 'today') {
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    return { dateFrom: start, dateTo: endOfToday };
  }
  if (preset === '7d') {
    return { dateFrom: new Date(now.getTime() - 7 * 86400_000), dateTo: endOfToday };
  }
  if (preset === 'month') {
    const start = new Date(now.getFullYear(), now.getMonth(), 1);
    return { dateFrom: start, dateTo: endOfToday };
  }
  if (preset === '90d') {
    return { dateFrom: new Date(now.getTime() - 90 * 86400_000), dateTo: endOfToday };
  }
  if (preset === 'custom' && fromRaw && toRaw) {
    const f = new Date(fromRaw);
    const t = new Date(toRaw);
    if (!Number.isNaN(f.getTime()) && !Number.isNaN(t.getTime())) {
      t.setHours(23, 59, 59, 999);
      return { dateFrom: f, dateTo: t };
    }
  }
  return { dateFrom: new Date(now.getTime() - 30 * 86400_000), dateTo: endOfToday };
}

function detectImageMimeFromBytes(buf: Buffer): string | null {
  if (buf.length < 12) return null;
  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  // WEBP: RIFF....WEBP
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

export function createAdminCoreRouter(deps: AdminRouterDeps): Router {
  const router = Router();
  const { ensureSeeded, getStoreSettings, dispatchTransactionalEmail, rateLimit } = deps;

  router.use('/admin', adminNoIndexMiddleware);

  // ---------- Global Admin Topbar Search ----------
  router.get('/admin/search', requireAdmin, async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      const q = String(req.query.q || '').trim();
      if (q.length < 2) {
        res.json({ orders: [], products: [], customers: [] });
        return;
      }
      const pattern = `%${q}%`;
      const canOrders = can(req.authUser, PERMISSIONS.ORDERS_VIEW);
      const canProducts = can(req.authUser, PERMISSIONS.PRODUCTS_VIEW);
      const canCustomers = can(req.authUser, PERMISSIONS.CUSTOMERS_VIEW);

      const [foundOrders, foundProducts, foundCustomers] = await Promise.all([
        canOrders
          ? db
              .select({
                id: orders.id,
                orderNumber: orders.orderNumber,
                customerName: orders.customerName,
                orderStatus: orders.orderStatus,
                totalAmount: orders.totalAmount,
              })
              .from(orders)
              .where(
                or(
                  ilike(orders.orderNumber, pattern),
                  ilike(orders.customerName, pattern),
                  ilike(orders.customerEmail, pattern),
                  ilike(orders.customerPhone, pattern)
                )
              )
              .orderBy(desc(orders.createdAt))
              .limit(5)
          : Promise.resolve([]),
        canProducts
          ? db
              .select({
                id: products.id,
                name: products.name,
                slug: products.slug,
                active: products.active,
              })
              .from(products)
              .where(or(ilike(products.name, pattern), ilike(products.slug, pattern)))
              .limit(5)
          : Promise.resolve([]),
        canCustomers
          ? db
              .select({
                id: users.id,
                name: users.name,
                email: users.email,
                role: users.role,
              })
              .from(users)
              .where(
                and(
                  isNull(users.deletedAt),
                  or(ilike(users.name, pattern), ilike(users.email, pattern))
                )
              )
              .limit(5)
          : Promise.resolve([]),
      ]);

      res.json({ orders: foundOrders, products: foundProducts, customers: foundCustomers });
    } catch (error) {
      console.error('GET /api/admin/search failed:', error);
      res.status(500).json({ error: 'Admin search failed.' });
    }
  });

  // ---------- Executive Dashboard Analytics ----------
  router.get(
    '/admin/dashboard',
    requirePermission(PERMISSIONS.DASHBOARD_VIEW),
    async (req, res) => {
      try {
        await ensureSeeded();
        const preset = String(req.query.preset || '30d');
        const fromRaw = req.query.from ? String(req.query.from) : undefined;
        const toRaw = req.query.to ? String(req.query.to) : undefined;
        const cacheKey = `${preset}:${fromRaw || ''}:${toRaw || ''}`;

        const cached = getCachedDashboardPayload(cacheKey);
        if (cached) {
          res.json(cached);
          return;
        }

        const { dateFrom, dateTo } = parseDateWindow(preset, fromRaw, toRaw);

        const [
          allOrders,
          allOrderItems,
          allProducts,
          allVariants,
          allCategories,
          allUsers,
          allRefunds,
          pendingRevs,
          pendingRets,
          openEnqs,
          allCarts,
        ] = await Promise.all([
          db.select().from(orders).orderBy(desc(orders.createdAt)),
          db.select().from(orderItems),
          db.select().from(products),
          db.select().from(productVariants),
          db.select().from(categories),
          db
            .select({ id: users.id, role: users.role, createdAt: users.createdAt })
            .from(users)
            .where(isNull(users.deletedAt)),
          db.select().from(refunds),
          db.select({ id: reviews.id }).from(reviews).where(eq(reviews.status, 'pending')),
          db
            .select({ id: returnRequests.id })
            .from(returnRequests)
            .where(or(eq(returnRequests.status, 'requested'), eq(returnRequests.status, 'reviewing'))),
          db
            .select({ id: enquiries.id })
            .from(enquiries)
            .where(neOrOpen(enquiries.status)),
          db.select({ id: carts.id }).from(carts),
        ]);

        const payload = computeDashboardAnalytics({
          orders: allOrders,
          orderItems: allOrderItems,
          products: allProducts,
          variants: allVariants,
          categories: allCategories,
          users: allUsers,
          refunds: allRefunds,
          pendingReviewsCount: pendingRevs.length,
          pendingReturnsCount: pendingRets.length,
          openEnquiriesCount: openEnqs.length,
          dateFrom,
          dateTo,
          activeCartCount: allCarts.length,
        });

        setCachedDashboardPayload(cacheKey, payload);
        res.json(payload);
      } catch (error) {
        console.error('GET /api/admin/dashboard failed:', error);
        res.status(500).json({ error: 'Failed to load dashboard analytics.' });
      }
    }
  );

  // ---------- Detailed Reports + CSV Export ----------
  router.get(
    '/admin/reports',
    requirePermission(PERMISSIONS.REPORTS_VIEW),
    async (req, res) => {
      try {
        await ensureSeeded();
        const type = String(req.query.type || 'sales');
        const granularity =
          req.query.granularity === 'week' || req.query.granularity === 'month'
            ? req.query.granularity
            : 'day';
        const format = req.query.format === 'csv' ? 'csv' : 'json';
        const preset = String(req.query.preset || '30d');
        const { dateFrom, dateTo } = parseDateWindow(
          preset,
          req.query.from ? String(req.query.from) : undefined,
          req.query.to ? String(req.query.to) : undefined
        );

        const [
          allOrders,
          allProducts,
          allVariants,
          allCats,
          allCoupons,
          allRefunds,
          allUsers,
        ] = await Promise.all([
          db
            .select()
            .from(orders)
            .where(and(gte(orders.createdAt, dateFrom), lte(orders.createdAt, dateTo)))
            .orderBy(desc(orders.createdAt)),
          db.select().from(products),
          db.select().from(productVariants),
          db.select().from(categories),
          db.select().from(coupons),
          db
            .select()
            .from(refunds)
            .where(and(gte(refunds.createdAt, dateFrom), lte(refunds.createdAt, dateTo)))
            .orderBy(desc(refunds.createdAt)),
          db.select().from(users).where(isNull(users.deletedAt)),
        ]);

        const orderIdsInRange = new Set(
          allOrders
            .filter((o) => o.orderStatus !== 'cancelled' && o.orderStatus !== 'pending_payment')
            .map((o) => o.id)
        );
        const scopedOrderIds = Array.from(orderIdsInRange);
        const itemsInRange =
          scopedOrderIds.length > 0
            ? await db.select().from(orderItems).where(inArray(orderItems.orderId, scopedOrderIds))
            : [];
        const prodMap = new Map(allProducts.map((p) => [p.id, p]));
        const varMap = new Map(allVariants.map((v) => [v.id, v]));
        const catMap = new Map(allCats.map((c) => [c.id, c]));

        let columns: string[] = [];
        let rows: Array<Record<string, unknown>> = [];

        if (type === 'sales') {
          columns = ['period', 'orders', 'grossSales', 'discounts', 'shipping', 'gstCollected', 'netRevenue'];
          rows = aggregateSalesByPeriod(allOrders, granularity);
        } else if (type === 'products') {
          columns = ['productId', 'productName', 'category', 'unitsSold', 'revenue', 'estCost', 'estMargin'];
          const acc = new Map<
            number,
            {
              productId: number;
              productName: string;
              category: string;
              unitsSold: number;
              revenue: number;
              estCost: number;
            }
          >();
          for (const it of itemsInRange) {
            const p = prodMap.get(it.productId);
            const v = varMap.get(it.variantId);
            const cat = p ? catMap.get(p.categoryId)?.name || 'Pickles' : 'Pickles';
            const row = acc.get(it.productId) ?? {
              productId: it.productId,
              productName: it.productName,
              category: cat,
              unitsSold: 0,
              revenue: 0,
              estCost: 0,
            };
            row.unitsSold += it.quantity;
            row.revenue += it.totalPrice;
            row.estCost += (v?.costPrice ?? Math.round(it.unitPrice * 0.48)) * it.quantity;
            acc.set(it.productId, row);
          }
          rows = Array.from(acc.values())
            .map((r) => ({ ...r, estMargin: r.revenue - r.estCost }))
            .sort((a, b) => b.revenue - a.revenue);
        } else if (type === 'categories') {
          columns = ['category', 'unitsSold', 'revenue'];
          const acc = new Map<string, { category: string; unitsSold: number; revenue: number }>();
          for (const it of itemsInRange) {
            const p = prodMap.get(it.productId);
            const cat = p ? catMap.get(p.categoryId)?.name || 'Pickles' : 'Pickles';
            const row = acc.get(cat) ?? { category: cat, unitsSold: 0, revenue: 0 };
            row.unitsSold += it.quantity;
            row.revenue += it.totalPrice;
            acc.set(cat, row);
          }
          rows = Array.from(acc.values()).sort((a, b) => b.revenue - a.revenue);
        } else if (type === 'coupons') {
          columns = ['code', 'type', 'ordersUsed', 'discountGiven', 'attributedRevenue', 'active'];
          const couponAcc = new Map<
            string,
            { code: string; ordersUsed: number; discountGiven: number; attributedRevenue: number }
          >();
          for (const o of allOrders) {
            if (!o.couponCode || !orderIdsInRange.has(o.id)) continue;
            const c = couponAcc.get(o.couponCode) ?? {
              code: o.couponCode,
              ordersUsed: 0,
              discountGiven: 0,
              attributedRevenue: 0,
            };
            c.ordersUsed += 1;
            c.discountGiven += o.discountAmount;
            c.attributedRevenue += o.totalAmount;
            couponAcc.set(o.couponCode, c);
          }
          rows = allCoupons.map((cp) => {
            const stats = couponAcc.get(cp.code);
            return {
              code: cp.code,
              type: cp.type,
              ordersUsed: stats?.ordersUsed ?? cp.usedCount,
              discountGiven: stats?.discountGiven ?? 0,
              attributedRevenue: stats?.attributedRevenue ?? 0,
              active: cp.active ? 'Active' : 'Inactive',
            };
          });
        } else if (type === 'gst') {
          columns = ['gstRate', 'itemLines', 'taxableValue', 'cgstAmount', 'sgstAmount', 'igstAmount', 'totalGst', 'invoiceValue'];
          rows = aggregateGstReportByRate(itemsInRange);
        } else if (type === 'payments') {
          columns = ['paymentMethod', 'paymentStatus', 'orders', 'totalAmount'];
          const acc = new Map<string, { paymentMethod: string; paymentStatus: string; orders: number; totalAmount: number }>();
          for (const o of allOrders) {
            const k = `${o.paymentMethod}:${o.paymentStatus}`;
            const r = acc.get(k) ?? {
              paymentMethod: o.paymentMethod,
              paymentStatus: o.paymentStatus,
              orders: 0,
              totalAmount: 0,
            };
            r.orders += 1;
            r.totalAmount += o.totalAmount;
            acc.set(k, r);
          }
          rows = Array.from(acc.values());
        } else if (type === 'refunds') {
          columns = ['refundId', 'orderId', 'razorpayRefundId', 'amountRupees', 'status', 'reason', 'initiatedBy', 'createdAt'];
          rows = allRefunds.map((r) => ({
            refundId: r.id,
            orderId: r.orderId,
            razorpayRefundId: r.razorpayRefundId || '—',
            amountRupees: Math.round(r.amountPaise / 100),
            status: r.status,
            reason: r.reason,
            initiatedBy: r.initiatedBy,
            createdAt: r.createdAt.toISOString(),
          }));
        } else if (type === 'customers') {
          columns = ['customerName', 'email', 'ordersCount', 'totalSpent', 'joinedAt'];
          const custOrders = new Map<string, { name: string; email: string; ordersCount: number; totalSpent: number }>();
          for (const o of allOrders) {
            if (!orderIdsInRange.has(o.id)) continue;
            const em = o.customerEmail.toLowerCase();
            const entry = custOrders.get(em) ?? {
              name: o.customerName,
              email: em,
              ordersCount: 0,
              totalSpent: 0,
            };
            entry.ordersCount += 1;
            entry.totalSpent += o.totalAmount;
            custOrders.set(em, entry);
          }
          rows = allUsers
            .filter((u) => u.role === 'customer')
            .map((u) => {
              const s = custOrders.get(u.email.toLowerCase());
              return {
                customerName: u.name,
                email: u.email,
                ordersCount: s?.ordersCount ?? 0,
                totalSpent: s?.totalSpent ?? 0,
                joinedAt: u.createdAt.toISOString().slice(0, 10),
              };
            })
            .sort((a, b) => Number(b.totalSpent) - Number(a.totalSpent));
        } else if (type === 'inventory') {
          columns = [
            'sku',
            'productName',
            'weightLabel',
            'batchNumber',
            'stock',
            'costPrice',
            'sellingPrice',
            'costValuation',
            'retailValuation',
            'expiryDate',
          ];
          rows = allVariants.map((v) => ({
            sku: v.sku,
            productName: prodMap.get(v.productId)?.name || 'Product',
            weightLabel: v.weightLabel,
            batchNumber: v.batchNumber,
            stock: v.stock,
            costPrice: v.costPrice,
            sellingPrice: v.price,
            costValuation: v.stock * v.costPrice,
            retailValuation: v.stock * v.price,
            expiryDate: v.expiryDate ? v.expiryDate.toISOString().slice(0, 10) : '—',
          }));
        }

        if (format === 'csv') {
          const csvRows = rows.map((r) => columns.map((col) => r[col]));
          const csv = buildCsvDocument(columns, csvRows);
          res.setHeader('Content-Type', 'text/csv; charset=utf-8');
          res.setHeader(
            'Content-Disposition',
            `attachment; filename="rana-aachar-${type}-report.csv"`
          );
          res.send(csv);
          return;
        }

        res.json({ type, columns, rows, range: { from: dateFrom, to: dateTo } });
      } catch (error) {
        console.error('GET /api/admin/reports failed:', error);
        res.status(500).json({ error: 'Failed to generate report.' });
      }
    }
  );

  // ---------- Audit Log ----------
  router.get(
    '/admin/audit-log',
    requirePermission(PERMISSIONS.AUDIT_VIEW),
    async (req, res) => {
      try {
        await ensureSeeded();
        const page = Math.max(1, Number(req.query.page || 1));
        const limit = Math.min(100, Math.max(10, Number(req.query.limit || 25)));
        const actor = String(req.query.actor || '').trim();
        const entityType = String(req.query.entityType || '').trim();
        const action = String(req.query.action || '').trim();

        const conds = [];
        if (actor) conds.push(ilike(auditLogs.actorEmail, `%${actor}%`));
        if (entityType) conds.push(eq(auditLogs.entityType, entityType));
        if (action) conds.push(eq(auditLogs.action, action));

        const whereClause = conds.length > 0 ? and(...conds) : undefined;
        const rows = await db
          .select()
          .from(auditLogs)
          .where(whereClause)
          .orderBy(desc(auditLogs.createdAt))
          .limit(limit)
          .offset((page - 1) * limit);

        const [{ count }] = await db
          .select({ count: sql<number>`count(*)::int` })
          .from(auditLogs)
          .where(whereClause);

        res.json({
          rows,
          pagination: { page, limit, total: count, totalPages: Math.max(1, Math.ceil(count / limit)) },
        });
      } catch (error) {
        console.error('GET /api/admin/audit-log failed:', error);
        res.status(500).json({ error: 'Failed to fetch audit log.' });
      }
    }
  );

  // ---------- Validated Media Upload (Cloudinary when configured + Safe Dev Data-URI fallback) ----------
  router.post(
    '/admin/upload',
    requireAdmin,
    rateLimit(30, 60_000),
    async (req: AuthRequest, res) => {
      try {
        const schema = z.object({
          fileName: z.string().min(1).max(180),
          dataUrl: z.string().min(20).max(5_000_000),
          folder: z.string().max(60).optional().default('rana-aachar'),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Invalid upload payload (max 3MB image).' });
          return;
        }

        const match = parsed.data.dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
        if (!match) {
          res.status(400).json({ error: 'Only JPEG, PNG, or WEBP image uploads are permitted.' });
          return;
        }

        const buffer = Buffer.from(match[2], 'base64');
        if (buffer.length > 3 * 1024 * 1024) {
          res.status(400).json({ error: 'Image size must be 3 MB or smaller.' });
          return;
        }
        const detectedMime = detectImageMimeFromBytes(buffer);
        if (!detectedMime) {
          res.status(400).json({ error: 'Image binary header check failed. Please use valid JPG/PNG/WEBP.' });
          return;
        }

        const env = getServerEnv();
        if (env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET) {
          const timestamp = Math.floor(Date.now() / 1000);
          const folder = parsed.data.folder.replace(/[^a-zA-Z0-9_-]/g, '');
          const sigPayload = `folder=${folder}&timestamp=${timestamp}${env.CLOUDINARY_API_SECRET}`;
          const signature = crypto.createHash('sha1').update(sigPayload).digest('hex');

          const body = new URLSearchParams({
            file: `data:${detectedMime};base64,${match[2]}`,
            folder,
            timestamp: String(timestamp),
            api_key: env.CLOUDINARY_API_KEY,
            signature,
          });
          const cloudRes = await fetch(
            `https://api.cloudinary.com/v1_1/${encodeURIComponent(env.CLOUDINARY_CLOUD_NAME)}/image/upload`,
            { method: 'POST', body }
          );
          const cloudJson = (await cloudRes.json()) as { secure_url?: string; error?: { message?: string } };
          if (!cloudRes.ok || !cloudJson.secure_url) {
            res.status(502).json({ error: cloudJson.error?.message || 'Cloudinary upload failed.' });
            return;
          }
          res.json({ url: cloudJson.secure_url, provider: 'cloudinary' });
          return;
        }

        res.json({
          url: `data:${detectedMime};base64,${match[2]}`,
          provider: 'dev-inline',
        });
      } catch (error) {
        console.error('POST /api/admin/upload failed:', error);
        res.status(500).json({ error: 'Upload processing failed.' });
      }
    }
  );

  // ---------- Staff & Roles Management (SUPER_ADMIN / staff.manage + Re-auth) ----------
  router.get(
    '/admin/staff',
    requirePermission(PERMISSIONS.STAFF_MANAGE),
    async (_req, res) => {
      try {
        await ensureSeeded();
        const [staffUsers, pendingInvites] = await Promise.all([
          db
            .select()
            .from(users)
            .where(and(isNull(users.deletedAt), or(eq(users.role, 'super_admin'), eq(users.role, 'staff'))))
            .orderBy(users.id),
          db.select().from(staffInvites).orderBy(desc(staffInvites.createdAt)),
        ]);

        res.json({
          staff: staffUsers.map(sanitizeUserForClient),
          invites: pendingInvites.map((inv) => ({
            id: inv.id,
            email: inv.email,
            name: inv.name,
            role: inv.role,
            permissions: inv.permissions,
            expiresAt: inv.expiresAt,
            acceptedAt: inv.acceptedAt,
            createdAt: inv.createdAt,
          })),
          availablePermissions: ALL_PERMISSIONS,
        });
      } catch (error) {
        console.error('GET /api/admin/staff failed:', error);
        res.status(500).json({ error: 'Failed to load staff roster.' });
      }
    }
  );

  router.post(
    '/admin/staff/invite',
    requirePermission(PERMISSIONS.STAFF_MANAGE),
    async (req: AuthRequest, res) => {
      try {
        const reauth = await verifyActorReauthPassword(req);
        if (!reauth.ok) {
          res.status(403).json({ error: reauth.error, reauthRequired: true });
          return;
        }

        const schema = z.object({
          name: z.string().min(2).max(100),
          email: z.string().email(),
          role: z.enum(['staff', 'super_admin']).default('staff'),
          permissions: z.array(z.string()).default(DEFAULT_STAFF_PERMISSIONS),
          tempPassword: z.string().min(8).max(72).optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid staff details.' });
          return;
        }

        const normalizedEmail = parsed.data.email.toLowerCase().trim();
        const [existing] = await db
          .select()
          .from(users)
          .where(and(eq(users.email, normalizedEmail), isNull(users.deletedAt)));

        const { raw: inviteToken, hash: tokenHash } = generateOpaqueToken(24);
        const expiresAt = new Date(Date.now() + 72 * 3600_000);

        const [invite] = await db
          .insert(staffInvites)
          .values({
            email: normalizedEmail,
            name: parsed.data.name.trim(),
            role: parsed.data.role,
            permissions: parsed.data.permissions,
            tokenHash,
            invitedById: req.authUser?.id ?? null,
            expiresAt,
            acceptedAt: existing ? new Date() : null,
          })
          .returning();

        let staffUser;
        if (existing) {
          const [updated] = await db
            .update(users)
            .set({
              role: parsed.data.role,
              permissions: parsed.data.permissions,
              isBlocked: false,
            })
            .where(eq(users.id, existing.id))
            .returning();
          staffUser = updated;
        } else if (parsed.data.tempPassword) {
          const { hashPassword } = await import('../lib/auth/password.ts');
          const [created] = await db
            .insert(users)
            .values({
              uid: `staff_${crypto.randomUUID()}`,
              email: normalizedEmail,
              name: parsed.data.name.trim(),
              passwordHash: hashPassword(parsed.data.tempPassword),
              role: parsed.data.role,
              permissions: parsed.data.permissions,
              emailVerified: true,
              authProviders: ['password'],
            })
            .returning();
          staffUser = created;
        }

        const origin = getPublicAppBaseUrl(
          `${req.protocol}://${req.get('host') || 'localhost:3000'}`
        );
        await dispatchTransactionalEmail(
          normalizedEmail,
          'You have been invited to Rana Aachar Admin Console',
          `<p>Namaste ${parsed.data.name},</p><p>You have been granted <strong>${parsed.data.role}</strong> access on Rana Aachar Store Console.</p><p>Invite reference: ${origin}/login (Token: ${inviteToken.slice(0, 8)}...)</p>`
        );

        await writeAuditLog({
          req,
          action: 'create',
          entityType: 'staff',
          entityId: staffUser?.id || invite.id,
          summary: `Invited/promoted ${normalizedEmail} as ${parsed.data.role}`,
          afterValues: {
            email: normalizedEmail,
            role: parsed.data.role,
            permissions: parsed.data.permissions,
          },
        });

        res.status(201).json({
          invite,
          staff: staffUser ? sanitizeUserForClient(staffUser) : null,
        });
      } catch (error) {
        console.error('POST /api/admin/staff/invite failed:', error);
        res.status(500).json({ error: 'Failed to create staff invite.' });
      }
    }
  );

  router.patch(
    '/admin/staff/:id',
    requirePermission(PERMISSIONS.STAFF_MANAGE),
    async (req: AuthRequest, res) => {
      try {
        const reauth = await verifyActorReauthPassword(req);
        if (!reauth.ok) {
          res.status(403).json({ error: reauth.error, reauthRequired: true });
          return;
        }

        const targetId = parsePositiveIntId(req.params.id);
        if (!targetId) {
          res.status(400).json({ error: 'Invalid staff ID.' });
          return;
        }
        const [existing] = await db.select().from(users).where(eq(users.id, targetId));
        if (!existing) {
          res.status(404).json({ error: 'Staff member not found.' });
          return;
        }
        if (req.authUser?.id === targetId && req.body?.role && req.body.role !== 'super_admin') {
          res.status(400).json({ error: 'You cannot demote your own Super Admin account.' });
          return;
        }

        const schema = z.object({
          role: z.enum(['customer', 'staff', 'super_admin']).optional(),
          permissions: z.array(z.string()).optional(),
          isBlocked: z.boolean().optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Invalid staff update payload.' });
          return;
        }

        const [updated] = await db
          .update(users)
          .set({
            ...(parsed.data.role ? { role: parsed.data.role } : {}),
            ...(parsed.data.permissions ? { permissions: parsed.data.permissions } : {}),
            ...(typeof parsed.data.isBlocked === 'boolean'
              ? { isBlocked: parsed.data.isBlocked }
              : {}),
          })
          .where(eq(users.id, targetId))
          .returning();

        if (parsed.data.isBlocked || parsed.data.role === 'customer') {
          await revokeAllUserSessions(targetId);
        }

        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'staff',
          entityId: targetId,
          summary: `Updated staff role/permissions for ${existing.email}`,
          beforeValues: {
            role: existing.role,
            permissions: existing.permissions,
            isBlocked: existing.isBlocked,
          },
          afterValues: {
            role: updated.role,
            permissions: updated.permissions,
            isBlocked: updated.isBlocked,
          },
        });

        res.json({ staff: sanitizeUserForClient(updated) });
      } catch (error) {
        console.error('PATCH /api/admin/staff/:id failed:', error);
        res.status(500).json({ error: 'Failed to update staff account.' });
      }
    }
  );

  router.post(
    '/admin/staff/:id/force-logout',
    requirePermission(PERMISSIONS.STAFF_MANAGE),
    async (req: AuthRequest, res) => {
      try {
        const reauth = await verifyActorReauthPassword(req);
        if (!reauth.ok) {
          res.status(403).json({ error: reauth.error, reauthRequired: true });
          return;
        }
        const targetId = parsePositiveIntId(req.params.id);
        if (!targetId) {
          res.status(400).json({ error: 'Invalid staff ID.' });
          return;
        }
        await revokeAllUserSessions(targetId);
        await writeAuditLog({
          req,
          action: 'security',
          entityType: 'staff',
          entityId: targetId,
          summary: `Force-logged out all active sessions for user #${targetId}`,
        });
        res.json({ loggedOut: true });
      } catch (error) {
        res.status(500).json({ error: 'Failed to revoke sessions.' });
      }
    }
  );

  // ---------- Settings & Pincode / Shipping Zone Manager ----------
  router.get('/admin/settings', requirePermission(PERMISSIONS.SETTINGS_EDIT), async (_req, res) => {
    try {
      const [storeCfg, rates] = await Promise.all([
        getStoreSettings(),
        db.select().from(shippingRates).orderBy(shippingRates.pincodePrefix),
      ]);
      const env = getServerEnv();
      res.json({
        settings: storeCfg,
        shippingRates: rates,
        integrations: {
          razorpayConfigured: Boolean(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET),
          razorpayMode: env.RAZORPAY_KEY_ID?.startsWith('rzp_live') ? 'Live' : 'Test / Sandbox',
          resendConfigured: Boolean(env.RESEND_API_KEY),
          cloudinaryConfigured: Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY),
          shiprocketConfigured: Boolean(env.SHIPROCKET_EMAIL && env.SHIPROCKET_PASSWORD),
        },
      });
    } catch (error) {
      res.status(500).json({ error: 'Failed to fetch settings.' });
    }
  });

  router.put(
    '/admin/settings',
    requirePermission(PERMISSIONS.SETTINGS_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const reauth = await verifyActorReauthPassword(req);
        if (!reauth.ok) {
          res.status(403).json({ error: reauth.error, reauthRequired: true });
          return;
        }

        const settingsUpdateSchema = z.object({
          brandName: z.string().trim().min(2).max(100).optional(),
          fssaiNumber: z.string().trim().max(32).optional(),
          gstin: z.string().trim().max(24).optional(),
          freeShippingThreshold: z.coerce.number().int().min(0).max(50000).optional(),
          standardShippingFee: z.coerce.number().int().min(0).max(5000).optional(),
          expressShippingFee: z.coerce.number().int().min(0).max(10000).optional(),
          codFee: z.coerce.number().int().min(0).max(1000).optional(),
          codMaxLimit: z.coerce.number().int().min(0).max(100000).optional(),
          codConfirmationThreshold: z.coerce.number().int().min(0).max(100000).optional(),
          blockedCodPincodes: z.array(z.string().trim().regex(/^\d{6}$/)).max(200).optional(),
          returnWindowDays: z.coerce.number().int().min(1).max(60).optional(),
          gstInclusive: z.boolean().optional(),
          businessState: z.string().trim().min(2).max(80).optional(),
          whatsappNumber: z.string().trim().max(24).optional(),
          supportEmail: z.string().trim().email().max(120).optional(),
          kitchenAddress: z.string().trim().max(300).optional(),
          announcements: z.array(z.string().trim().max(200)).max(12).optional(),
          maintenanceMode: z.boolean().optional(),
          maintenanceMessage: z.string().trim().max(400).optional(),
          razorpayEnabled: z.boolean().optional(),
          codEnabled: z.boolean().optional(),
          gaMeasurementId: z.string().trim().max(64).optional(),
          metaPixelId: z.string().trim().max(64).optional(),
        });

        const parsed = settingsUpdateSchema.safeParse(req.body?.value);
        if (!parsed.success) {
          res.status(400).json({
            error: parsed.error.issues[0]?.message || 'Valid store settings payload required.',
          });
          return;
        }

        const current = await getStoreSettings();
        const merged = { ...current, ...parsed.data };

        const [updated] = await db
          .insert(settings)
          .values({ key: 'store', value: merged })
          .onConflictDoUpdate({
            target: settings.key,
            set: { value: merged, updatedAt: new Date() },
          })
          .returning();

        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'settings',
          entityId: 'store',
          summary: 'Updated store configuration settings',
          beforeValues: current as Record<string, unknown>,
          afterValues: merged as Record<string, unknown>,
        });

        res.json({ settings: updated.value });
      } catch (error) {
        console.error('PUT /api/admin/settings failed:', error);
        res.status(500).json({ error: 'Failed to update settings.' });
      }
    }
  );

  router.post(
    '/admin/shipping',
    requirePermission(PERMISSIONS.SETTINGS_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const schema = z.object({
          pincodePrefix: z.string().min(2).max(6),
          regionName: z.string().min(2).max(80),
          city: z.string().min(2).max(80),
          state: z.string().min(2).max(80),
          deliveryDays: z.coerce.number().int().min(1).max(20).default(4),
          serviceable: z.boolean().default(true),
          codAvailable: z.boolean().default(true),
          standardRate: z.coerce.number().int().min(0).default(60),
          expressRate: z.coerce.number().int().min(0).default(130),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid shipping zone.' });
          return;
        }
        const [created] = await db
          .insert(shippingRates)
          .values(parsed.data)
          .onConflictDoUpdate({
            target: shippingRates.pincodePrefix,
            set: parsed.data,
          })
          .returning();

        await writeAuditLog({
          req,
          action: 'create',
          entityType: 'shipping_rate',
          entityId: created.id,
          summary: `Upserted pincode prefix ${created.pincodePrefix} (${created.city})`,
          afterValues: created,
        });

        res.status(201).json({ rate: created });
      } catch (error) {
        res.status(500).json({ error: 'Failed to save shipping zone.' });
      }
    }
  );

  router.patch(
    '/admin/shipping/:id',
    requirePermission(PERMISSIONS.SETTINGS_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid shipping rate ID.' });
          return;
        }
        const [before] = await db.select().from(shippingRates).where(eq(shippingRates.id, id));
        if (!before) {
          res.status(404).json({ error: 'Shipping rate not found.' });
          return;
        }
        const patchShippingSchema = z.object({
          serviceable: z.boolean().optional(),
          codAvailable: z.boolean().optional(),
          standardRate: z.coerce.number().int().min(0).max(5000).optional(),
          expressRate: z.coerce.number().int().min(0).max(10000).optional(),
          deliveryDays: z.coerce.number().int().min(1).max(30).optional(),
        });
        const parsedPatch = patchShippingSchema.safeParse(req.body || {});
        if (!parsedPatch.success) {
          res.status(400).json({ error: parsedPatch.error.issues[0]?.message || 'Invalid shipping rate update.' });
          return;
        }
        const { serviceable, codAvailable, standardRate, expressRate, deliveryDays } = parsedPatch.data;
        const [updated] = await db
          .update(shippingRates)
          .set({
            ...(serviceable !== undefined ? { serviceable } : {}),
            ...(codAvailable !== undefined ? { codAvailable } : {}),
            ...(standardRate !== undefined ? { standardRate } : {}),
            ...(expressRate !== undefined ? { expressRate } : {}),
            ...(deliveryDays !== undefined ? { deliveryDays } : {}),
          })
          .where(eq(shippingRates.id, id))
          .returning();

        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'shipping_rate',
          entityId: id,
          summary: `Updated pincode ${updated.pincodePrefix} rate/serviceability`,
          beforeValues: before,
          afterValues: updated,
        });
        res.json({ rate: updated });
      } catch (error) {
        res.status(500).json({ error: 'Failed to update shipping rate.' });
      }
    }
  );

  router.post(
    '/admin/shipping/import-csv',
    requirePermission(PERMISSIONS.SETTINGS_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const csvText = String(req.body?.csv || '').trim();
        const matrix = parseCsvMatrix(csvText);
        if (matrix.length < 2) {
          res.status(400).json({ error: 'CSV requires a header row and at least 1 zone row.' });
          return;
        }
        const headers = matrix[0];
        let countUpserted = 0;
        for (let i = 1; i < matrix.length; i++) {
          const obj: Record<string, string> = {};
          headers.forEach((h, idx) => {
            obj[h.trim()] = matrix[i][idx] ?? '';
          });
          const prefix = String(obj.pincodePrefix || obj.prefix || '').trim();
          if (!prefix || prefix.length < 2) continue;
          const payload = {
            pincodePrefix: prefix,
            regionName: obj.regionName || obj.city || 'India Zone',
            city: obj.city || 'City',
            state: obj.state || 'Rajasthan',
            deliveryDays: Math.max(1, Number(obj.deliveryDays || 4)),
            serviceable: obj.serviceable !== 'false' && obj.serviceable !== '0',
            codAvailable: obj.codAvailable !== 'false' && obj.codAvailable !== '0',
            standardRate: Math.max(0, Number(obj.standardRate || 60)),
            expressRate: Math.max(0, Number(obj.expressRate || 130)),
          };
          await db
            .insert(shippingRates)
            .values(payload)
            .onConflictDoUpdate({ target: shippingRates.pincodePrefix, set: payload });
          countUpserted++;
        }
        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'shipping_rate',
          entityId: 'bulk-csv',
          summary: `Imported/updated ${countUpserted} pincode shipping zones via CSV`,
        });
        res.json({ imported: countUpserted });
      } catch (error) {
        res.status(500).json({ error: 'Failed to import shipping CSV.' });
      }
    }
  );

  return router;
}

function neOrOpen(col: typeof enquiries.status) {
  return or(eq(col, 'new'), eq(col, 'contacted'));
}
