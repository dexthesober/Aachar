import crypto from 'node:crypto';
import { Router } from 'express';
import { and, asc, desc, eq, ilike, inArray, isNull, lte, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  auditLogs,
  enquiries,
  orderItems,
  orderStatusHistory,
  orders,
  payments,
  products,
  productVariants,
  refunds,
  returnRequests,
  reviews,
  shipments,
  stockMovements,
  stockNotifications,
  users,
} from '../db/schema.ts';
import { writeAuditLog } from '../lib/admin/audit.ts';
import { escapeHtml, sanitizePlainText } from '../lib/admin/html-sanitize.ts';
import { PERMISSIONS } from '../lib/admin/permissions.ts';
import { parseCsvMatrix } from '../lib/admin/csv-products.ts';
import { buildCsvDocument } from '../lib/admin/reports.ts';
import { getAuthSecret } from '../lib/env.ts';
import { computeOrderItemsTaxSnapshot } from '../lib/orders/gst-invoice.ts';
import {
  allocateNextInvoiceNumber,
  dispatchOrderStatusAlert,
  InsufficientStockError,
  processRazorpayRefund,
  transitionOrderState,
} from '../lib/orders/order-service.ts';
import { signGuestOrderToken } from '../lib/orders/razorpay-crypto.ts';
import { calculateCart } from '../lib/pricing.ts';
import { shiprocketService } from '../lib/shipping/shiprocket.ts';
import {
  type AuthRequest,
  parsePositiveIntId,
  requirePermission,
  revokeAllUserSessions,
  verifyActorReauthPassword,
} from '../middleware/auth.ts';
import {
  adminNoIndexMiddleware,
  invalidateAllCaches,
  type AdminRouterDeps,
} from './admin-shared.ts';

export function createAdminOperationsRouter(deps: AdminRouterDeps): Router {
  const router = Router();
  const { ensureSeeded, getStoreSettings, dispatchTransactionalEmail, recalculateProductRatings } = deps;

  router.use('/admin', adminNoIndexMiddleware);

  // ==================== ORDERS & RETURNS ====================
  router.get(
    '/admin/orders',
    requirePermission(PERMISSIONS.ORDERS_VIEW),
    async (req, res) => {
      try {
        await ensureSeeded();
        const status = String(req.query.status || 'all');
        const paymentMethod = String(req.query.paymentMethod || 'all');
        const paymentStatus = String(req.query.paymentStatus || 'all');
        const search = String(req.query.q || '').trim();
        const page = Math.max(1, Number(req.query.page || 1));
        const limit = Math.min(100, Math.max(5, Number(req.query.limit || 20)));

        const filters = [];
        if (status !== 'all') filters.push(eq(orders.orderStatus, status));
        if (paymentMethod !== 'all') filters.push(eq(orders.paymentMethod, paymentMethod));
        if (paymentStatus !== 'all') filters.push(eq(orders.paymentStatus, paymentStatus));
        if (search) {
          const pattern = `%${search}%`;
          filters.push(
            or(
              ilike(orders.orderNumber, pattern),
              ilike(orders.customerName, pattern),
              ilike(orders.customerEmail, pattern),
              ilike(orders.customerPhone, pattern)
            )
          );
        }
        const whereExpr = filters.length > 0 ? and(...filters) : undefined;

        const [statusGroups, countRow, pagedOrders, allReturns] = await Promise.all([
          db
            .select({
              status: orders.orderStatus,
              count: sql<number>`count(*)::int`,
            })
            .from(orders)
            .groupBy(orders.orderStatus),
          db
            .select({ total: sql<number>`count(*)::int` })
            .from(orders)
            .where(whereExpr),
          db
            .select()
            .from(orders)
            .where(whereExpr)
            .orderBy(desc(orders.createdAt))
            .limit(limit)
            .offset((page - 1) * limit),
          db.select().from(returnRequests).orderBy(desc(returnRequests.createdAt)),
        ]);

        const countsByStatus: Record<string, number> = { all: 0 };
        for (const g of statusGroups) {
          const cnt = Number(g.count);
          countsByStatus[g.status] = cnt;
          countsByStatus.all += cnt;
        }

        const pagedIds = pagedOrders.map((o) => o.id);
        const returnOrderIds = Array.from(new Set(allReturns.map((r) => r.orderId)));
        const [scopedItems, returnOrderRows] = await Promise.all([
          pagedIds.length > 0
            ? db.select().from(orderItems).where(inArray(orderItems.orderId, pagedIds))
            : Promise.resolve([]),
          returnOrderIds.length > 0
            ? db
                .select({
                  id: orders.id,
                  orderNumber: orders.orderNumber,
                  customerName: orders.customerName,
                  orderStatus: orders.orderStatus,
                  paymentMethod: orders.paymentMethod,
                  paymentStatus: orders.paymentStatus,
                  totalAmount: orders.totalAmount,
                })
                .from(orders)
                .where(inArray(orders.id, returnOrderIds))
            : Promise.resolve([]),
        ]);

        const itemsByOrder = new Map<number, typeof scopedItems>();
        for (const it of scopedItems) {
          const list = itemsByOrder.get(it.orderId) ?? [];
          list.push(it);
          itemsByOrder.set(it.orderId, list);
        }

        const total = Number(countRow[0]?.total ?? 0);
        const rows = pagedOrders.map((o) => ({
          ...o,
          items: itemsByOrder.get(o.id) ?? [],
        }));

        const orderNumById = new Map(returnOrderRows.map((o) => [o.id, o]));

        res.json({
          rows,
          countsByStatus,
          returnRequests: allReturns.map((r) => ({
            ...r,
            orderNumber: orderNumById.get(r.orderId)?.orderNumber || `#${r.orderId}`,
            customerName: orderNumById.get(r.orderId)?.customerName || '',
            orderStatus: orderNumById.get(r.orderId)?.orderStatus || '',
            paymentMethod: orderNumById.get(r.orderId)?.paymentMethod || '',
            paymentStatus: orderNumById.get(r.orderId)?.paymentStatus || '',
            totalAmount: orderNumById.get(r.orderId)?.totalAmount || 0,
          })),
          pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
        });
      } catch (error) {
        console.error('GET /api/admin/orders failed:', error);
        res.status(500).json({ error: 'Failed to load orders.' });
      }
    }
  );

  router.get(
    '/admin/orders/:orderNumber',
    requirePermission(PERMISSIONS.ORDERS_VIEW),
    async (req, res) => {
      try {
        await ensureSeeded();
        const key = String(req.params.orderNumber).trim();
        const parsedOrderId = /^\d+$/.test(key) ? parsePositiveIntId(key) : null;
        const [ord] = parsedOrderId
          ? await db.select().from(orders).where(eq(orders.id, parsedOrderId))
          : await db.select().from(orders).where(eq(orders.orderNumber, key.toUpperCase()));

        if (!ord) {
          res.status(404).json({ error: 'Order not found.' });
          return;
        }

        const [items, orderPayments, orderShipments, history, orderRefunds, orderReturns, audit] =
          await Promise.all([
            db.select().from(orderItems).where(eq(orderItems.orderId, ord.id)),
            db.select().from(payments).where(eq(payments.orderId, ord.id)),
            db.select().from(shipments).where(eq(shipments.orderId, ord.id)),
            db
              .select()
              .from(orderStatusHistory)
              .where(eq(orderStatusHistory.orderId, ord.id))
              .orderBy(asc(orderStatusHistory.createdAt)),
            db.select().from(refunds).where(eq(refunds.orderId, ord.id)),
            db.select().from(returnRequests).where(eq(returnRequests.orderId, ord.id)),
            db
              .select()
              .from(auditLogs)
              .where(and(eq(auditLogs.entityType, 'order'), eq(auditLogs.entityId, String(ord.id))))
              .orderBy(desc(auditLogs.createdAt)),
          ]);

        const refundedPaise = orderRefunds
          .filter((r) => r.status === 'processed')
          .reduce((acc, r) => acc + r.amountPaise, 0);

        res.json({
          order: ord,
          items,
          payments: orderPayments,
          shipments: orderShipments,
          history,
          refunds: orderRefunds,
          refundedRupees: Math.round(refundedPaise / 100),
          returnRequests: orderReturns,
          auditTrail: audit,
        });
      } catch (error) {
        console.error('GET /api/admin/orders/:orderNumber failed:', error);
        res.status(500).json({ error: 'Failed to load order detail.' });
      }
    }
  );

  router.patch(
    '/admin/orders/:id',
    requirePermission(PERMISSIONS.ORDERS_UPDATE),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid order ID.' });
          return;
        }
        const orderPatchSchema = z.object({
          orderStatus: z.string().trim().max(40).optional(),
          paymentStatus: z.string().trim().max(40).optional(),
          trackingNumber: z.string().trim().max(120).nullable().optional(),
          courierName: z.string().trim().max(120).nullable().optional(),
          note: z.string().trim().max(500).optional(),
          notifyCustomer: z.boolean().optional().default(true),
          generateAwb: z.boolean().optional().default(false),
          version: z.coerce.number().int().optional(),
        });
        const parsedPatch = orderPatchSchema.safeParse(req.body || {});
        if (!parsedPatch.success) {
          res.status(400).json({ error: parsedPatch.error.issues[0]?.message || 'Invalid order update payload.' });
          return;
        }
        const {
          orderStatus,
          paymentStatus,
          trackingNumber,
          courierName,
          note,
          notifyCustomer,
          generateAwb,
          version,
        } = parsedPatch.data;

        const [existing] = await db.select().from(orders).where(eq(orders.id, id));
        if (!existing) {
          res.status(404).json({ error: 'Order not found.' });
          return;
        }
        if (version !== undefined && existing.version !== Number(version)) {
          res.status(409).json({
            error: 'Order was updated by another staff member. Refresh and retry.',
          });
          return;
        }

        let resolvedTracking = trackingNumber ?? existing.trackingNumber;
        let resolvedCourier = courierName ?? existing.courierName;
        if (generateAwb && !resolvedTracking) {
          const sr = await shiprocketService.createShipment({
            orderNumber: existing.orderNumber,
            weightGrams: 750,
            shippingMethod: existing.shippingMethod === 'express' ? 'express' : 'standard',
            paymentMethod: existing.paymentMethod === 'cod' ? 'cod' : 'razorpay',
            totalAmountRupees: existing.totalAmount,
            destinationPincode: existing.shippingAddress?.pincode || '302001',
            destinationCity: existing.shippingAddress?.city || 'Jaipur',
            destinationState: existing.shippingAddress?.state || 'Rajasthan',
          });
          resolvedTracking = sr.awbNumber;
          resolvedCourier = sr.courierName;
        }

        const targetStatus = orderStatus ? String(orderStatus) : existing.orderStatus;

        const updated = await db.transaction(async (tx) => {
          const nextOrd = await transitionOrderState(tx, {
            orderId: existing.id,
            toStatus: targetStatus,
            toPaymentStatus: paymentStatus ? String(paymentStatus) : undefined,
            actorType: 'admin',
            actorId: req.authUser?.id ?? null,
            actorLabel: req.authUser?.email || 'Admin',
            note: note ? String(note) : undefined,
            trackingNumber: resolvedTracking,
            courierName: resolvedCourier,
          });

          await tx
            .update(orders)
            .set({ version: existing.version + 1 })
            .where(eq(orders.id, existing.id));

          if (targetStatus === 'cancelled' && (existing.paymentStatus === 'paid' || existing.paymentStatus === 'authorized')) {
            await processRazorpayRefund(tx, {
              order: nextOrd,
              amountPaise: existing.totalAmount * 100,
              reason: note ? String(note) : 'Cancelled by store admin',
              initiatedBy: req.authUser?.email || 'admin',
            });
          }

          const [refreshed] = await tx.select().from(orders).where(eq(orders.id, existing.id));
          return refreshed;
        });

        if (
          notifyCustomer &&
          updated.orderStatus !== existing.orderStatus &&
          ['shipped', 'out_for_delivery', 'delivered', 'cancelled'].includes(
            updated.orderStatus
          )
        ) {
          await dispatchOrderStatusAlert(
            updated,
            updated.orderStatus as 'shipped' | 'out_for_delivery' | 'delivered' | 'cancelled'
          );
        }

        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'status_change',
          entityType: 'order',
          entityId: existing.id,
          summary: `Order ${existing.orderNumber}: ${existing.orderStatus} -> ${updated.orderStatus}`,
          beforeValues: {
            orderStatus: existing.orderStatus,
            paymentStatus: existing.paymentStatus,
            trackingNumber: existing.trackingNumber,
          },
          afterValues: {
            orderStatus: updated.orderStatus,
            paymentStatus: updated.paymentStatus,
            trackingNumber: updated.trackingNumber,
          },
        });

        res.json({ order: updated });
      } catch (error) {
        console.error('PATCH /api/admin/orders/:id failed:', error);
        if (error instanceof InsufficientStockError) {
          res.status(409).json({ error: error.message });
          return;
        }
        const msg = error instanceof Error ? error.message : '';
        if (msg.includes('Invalid order status') || msg.includes('Invalid status transition')) {
          res.status(400).json({ error: msg });
          return;
        }
        res.status(500).json({ error: 'Failed to update order.' });
      }
    }
  );

  router.patch(
    '/admin/orders/:id/notes',
    requirePermission(PERMISSIONS.ORDERS_UPDATE),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid order ID.' });
          return;
        }
        const notesSchema = z.object({
          internalNotes: z.string().max(2000).optional().default(''),
        });
        const parsedNotes = notesSchema.safeParse(req.body || {});
        if (!parsedNotes.success) {
          res.status(400).json({ error: parsedNotes.error.issues[0]?.message || 'Invalid internal notes payload.' });
          return;
        }
        const internalNotes = sanitizePlainText(parsedNotes.data.internalNotes);
        const [updated] = await db
          .update(orders)
          .set({ internalNotes, updatedAt: new Date() })
          .where(eq(orders.id, id))
          .returning();
        if (!updated) {
          res.status(404).json({ error: 'Order not found.' });
          return;
        }
        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'order',
          entityId: id,
          summary: `Updated internal notes on ${updated.orderNumber}`,
        });
        res.json({ order: updated });
      } catch (error) {
        res.status(500).json({ error: 'Failed to save internal note.' });
      }
    }
  );

  router.post(
    '/admin/orders/:id/mark-cod-collected',
    requirePermission(PERMISSIONS.ORDERS_UPDATE),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid order ID.' });
          return;
        }
        const [ord] = await db.select().from(orders).where(eq(orders.id, id));
        if (!ord || ord.paymentMethod !== 'cod') {
          res.status(400).json({ error: 'Only Cash on Delivery orders can be marked collected.' });
          return;
        }
        const updated = await db.transaction(async (tx) => {
          const [upd] = await tx
            .update(orders)
            .set({ paymentStatus: 'cod_collected', updatedAt: new Date() })
            .where(eq(orders.id, id))
            .returning();
          await tx
            .update(payments)
            .set({ status: 'cod_collected', verifiedAt: new Date(), updatedAt: new Date() })
            .where(eq(payments.orderId, id));
          await tx.insert(orderStatusHistory).values({
            orderId: id,
            fromStatus: ord.orderStatus,
            toStatus: ord.orderStatus,
            fromPaymentStatus: ord.paymentStatus,
            toPaymentStatus: 'cod_collected',
            actorType: 'admin',
            actorId: req.authUser?.id ?? null,
            actorLabel: req.authUser?.email || 'Admin',
            note: 'COD remittance confirmed by courier partner',
          });
          return upd;
        });
        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'order',
          entityId: id,
          summary: `Marked COD collected for ${ord.orderNumber}`,
        });
        res.json({ order: updated });
      } catch (error) {
        res.status(500).json({ error: 'Failed to mark COD collected.' });
      }
    }
  );

  router.post(
    '/admin/orders/:id/shiprocket',
    requirePermission(PERMISSIONS.ORDERS_UPDATE),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid order ID.' });
          return;
        }
        const action = String(req.body?.action || 'create_shipment');
        const [ord] = await db.select().from(orders).where(eq(orders.id, id));
        if (!ord) {
          res.status(404).json({ error: 'Order not found.' });
          return;
        }

        if (action === 'track' && ord.trackingNumber) {
          const track = await shiprocketService.track(ord.trackingNumber);
          res.json({ tracking: track });
          return;
        }

        const shipmentRes = await shiprocketService.createShipment({
          orderNumber: ord.orderNumber,
          weightGrams: 750,
          shippingMethod: ord.shippingMethod === 'express' ? 'express' : 'standard',
          paymentMethod: ord.paymentMethod === 'cod' ? 'cod' : 'razorpay',
          totalAmountRupees: ord.totalAmount,
          destinationPincode: ord.shippingAddress?.pincode || '302001',
          destinationCity: ord.shippingAddress?.city || 'Jaipur',
          destinationState: ord.shippingAddress?.state || 'Rajasthan',
        });

        await db.transaction(async (tx) => {
          await tx
            .update(orders)
            .set({
              trackingNumber: shipmentRes.awbNumber,
              courierName: shipmentRes.courierName,
              updatedAt: new Date(),
            })
            .where(eq(orders.id, ord.id));

          await tx.insert(shipments).values({
            orderId: ord.id,
            courierName: shipmentRes.courierName,
            awbNumber: shipmentRes.awbNumber,
            trackingUrl: shipmentRes.trackingUrl,
            shippingMethod: ord.shippingMethod,
            shippingCost: ord.shippingFee,
            weightGrams: 750,
            status: 'packed',
          });
        });

        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'order',
          entityId: ord.id,
          summary: `Generated Shiprocket AWB ${shipmentRes.awbNumber} (${shipmentRes.courierName})`,
        });

        res.json({ shipment: shipmentRes });
      } catch (error) {
        res.status(500).json({ error: 'Shiprocket dispatch action failed.' });
      }
    }
  );

  router.post(
    '/admin/orders/bulk-action',
    requirePermission(PERMISSIONS.ORDERS_UPDATE),
    async (req: AuthRequest, res) => {
      try {
        const schema = z.object({
          action: z.enum(['mark_packed', 'export_csv']),
          ids: z.array(z.number().int().positive()).min(1),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Invalid bulk order action.' });
          return;
        }
        const selected = await db
          .select()
          .from(orders)
          .where(inArray(orders.id, parsed.data.ids));

        if (parsed.data.action === 'export_csv') {
          const csv = buildCsvDocument(
            ['orderNumber', 'createdAt', 'customerName', 'customerPhone', 'city', 'state', 'pincode', 'paymentMethod', 'paymentStatus', 'orderStatus', 'totalAmount', 'trackingNumber'],
            selected.map((o) => [
              o.orderNumber,
              o.createdAt.toISOString(),
              o.customerName,
              o.customerPhone,
              o.shippingAddress?.city || '',
              o.shippingAddress?.state || '',
              o.shippingAddress?.pincode || '',
              o.paymentMethod,
              o.paymentStatus,
              o.orderStatus,
              o.totalAmount,
              o.trackingNumber || '',
            ])
          );
          res.json({ csv });
          return;
        }

        let updatedCount = 0;
        for (const ord of selected) {
          if (ord.orderStatus === 'placed' || ord.orderStatus === 'confirmed') {
            await db.transaction(async (tx) =>
              transitionOrderState(tx, {
                orderId: ord.id,
                toStatus: 'packed',
                actorType: 'admin',
                actorId: req.authUser?.id ?? null,
                actorLabel: req.authUser?.email || 'Admin',
                note: 'Bulk marked Packed',
              })
            );
            updatedCount++;
          }
        }
        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'status_change',
          entityType: 'order',
          entityId: parsed.data.ids.join(','),
          summary: `Bulk marked ${updatedCount} orders as packed`,
        });
        res.json({ updatedCount });
      } catch (error) {
        res.status(500).json({ error: 'Bulk order action failed.' });
      }
    }
  );

  // Manual phone / WhatsApp order creator
  router.post(
    '/admin/orders/manual',
    requirePermission(PERMISSIONS.ORDERS_CREATE),
    async (req: AuthRequest, res) => {
      try {
        const schema = z.object({
          customerName: z.string().min(2).max(100),
          customerEmail: z.string().email(),
          customerPhone: z.string().min(10).max(15),
          shippingAddress: z.object({
            fullName: z.string().min(2),
            phone: z.string().min(10),
            line1: z.string().min(4),
            line2: z.string().optional().default(''),
            city: z.string().min(2),
            state: z.string().min(2),
            pincode: z.string().regex(/^\d{6}$/, '6-digit pincode required'),
            country: z.string().default('India'),
          }),
          paymentMethod: z.enum(['cod', 'razorpay']).default('cod'),
          paymentStatus: z.enum(['cod_pending', 'cod_collected', 'paid']).default('cod_pending'),
          shippingMethod: z.enum(['standard', 'express']).default('standard'),
          orderNotes: z.string().max(400).optional().default('Phone / WhatsApp manual order'),
          items: z
            .array(
              z.object({
                variantId: z.number().int().positive(),
                quantity: z.number().int().min(1).max(20),
              })
            )
            .min(1),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid manual order.' });
          return;
        }
        const d = parsed.data;
        const storeCfg = await getStoreSettings();

        const varIds = d.items.map((i) => i.variantId);
        const varRows = await db
          .select()
          .from(productVariants)
          .where(inArray(productVariants.id, varIds));
        const prodIds = Array.from(new Set(varRows.map((v) => v.productId)));
        const prodRows = await db.select().from(products).where(inArray(products.id, prodIds));
        const varMap = new Map(varRows.map((v) => [v.id, v]));
        const prodMap = new Map(prodRows.map((p) => [p.id, p]));

        const resolved = d.items.map((item) => {
          const v = varMap.get(item.variantId);
          if (!v) throw new Error(`Variant #${item.variantId} not found.`);
          const p = prodMap.get(v.productId);
          if (!p) throw new Error(`Product for variant #${item.variantId} not found.`);
          if (v.stock < item.quantity) {
            throw new InsufficientStockError(`Insufficient stock for ${p.name} (${v.weightLabel}).`);
          }
          return {
            productId: p.id,
            variantId: v.id,
            categoryId: p.categoryId,
            productName: p.name,
            variantLabel: v.weightLabel,
            sku: v.sku,
            hsnCode: p.hsnCode || '20019000',
            quantity: item.quantity,
            unitPrice: v.price,
            mrp: v.mrp,
            gstRate: p.gstRate,
          };
        });

        const pricing = calculateCart(
          resolved,
          null,
          { pincode: d.shippingAddress.pincode, state: d.shippingAddress.state },
          d.paymentMethod,
          { shippingMethod: d.shippingMethod, settings: storeCfg }
        );
        const isIntraState = pricing.isIntraState === true;
        const taxLines = computeOrderItemsTaxSnapshot({
          items: resolved,
          discountRupees: pricing.couponDiscount,
          isIntraState,
          gstInclusive: storeCfg.gstInclusive !== false,
        });

        const cleanShippingAddress = {
          fullName: sanitizePlainText(d.shippingAddress.fullName),
          phone: d.shippingAddress.phone.replace(/\D/g, '').slice(-10) || sanitizePlainText(d.shippingAddress.phone),
          line1: sanitizePlainText(d.shippingAddress.line1),
          line2: sanitizePlainText(d.shippingAddress.line2 || ''),
          city: sanitizePlainText(d.shippingAddress.city),
          state: sanitizePlainText(d.shippingAddress.state),
          pincode: d.shippingAddress.pincode,
          country: sanitizePlainText(d.shippingAddress.country || 'India'),
        };

        const orderNumber = `RA-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 899999)}`;
        const created = await db.transaction(async (tx) => {
          const invoiceNumber = await allocateNextInvoiceNumber(tx);
          const guestToken = signGuestOrderToken({
            orderNumber,
            email: d.customerEmail.toLowerCase(),
            secret: getAuthSecret(),
          });
          const guestHash = crypto.createHash('sha256').update(guestToken).digest('hex');

          const [ord] = await tx
            .insert(orders)
            .values({
              orderNumber,
              customerName: sanitizePlainText(d.customerName),
              customerEmail: d.customerEmail.toLowerCase().trim(),
              customerPhone: d.customerPhone.replace(/\D/g, '').slice(-10),
              shippingAddress: cleanShippingAddress,
              shippingMethod: d.shippingMethod,
              paymentMethod: d.paymentMethod,
              paymentStatus: d.paymentStatus,
              orderStatus: 'placed',
              subtotal: pricing.subtotal,
              discountAmount: pricing.couponDiscount,
              taxableValue: pricing.taxableValue,
              gstAmount: pricing.gstAmount,
              cgstAmount: pricing.cgstAmount,
              sgstAmount: pricing.sgstAmount,
              igstAmount: pricing.igstAmount,
              isIntraState,
              gstInclusive: storeCfg.gstInclusive !== false,
              shippingFee: pricing.shippingFee,
              codFee: pricing.codFee,
              totalAmount: pricing.grandTotal,
              orderNotes: sanitizePlainText(d.orderNotes),
              isManualOrder: true,
              invoiceNumber,
              invoiceGeneratedAt: new Date(),
              estimatedDeliveryDate: new Date(Date.now() + 4 * 86400_000),
              guestAccessTokenHash: guestHash,
              timeline: [
                {
                  status: 'placed',
                  title: 'Manual Order Logged',
                  description: `Recorded by ${req.authUser?.email || 'Admin'} (Phone/WhatsApp)`,
                  timestamp: new Date().toISOString(),
                },
              ],
            })
            .returning();

          for (let i = 0; i < resolved.length; i++) {
            const it = resolved[i];
            const tax = taxLines[i];
            await tx.insert(orderItems).values({
              orderId: ord.id,
              productId: it.productId,
              variantId: it.variantId,
              productName: it.productName,
              variantLabel: it.variantLabel,
              sku: it.sku,
              hsnCode: it.hsnCode,
              gstRate: it.gstRate,
              mrp: it.mrp,
              quantity: it.quantity,
              unitPrice: it.unitPrice,
              discountAmount: tax?.discountAmount ?? 0,
              taxableValue: tax?.taxableValue ?? it.unitPrice * it.quantity,
              cgstAmount: tax?.cgstAmount ?? 0,
              sgstAmount: tax?.sgstAmount ?? 0,
              igstAmount: tax?.igstAmount ?? 0,
              gstAmount: tax?.gstAmount ?? 0,
              totalPrice: tax?.netLineAmount ?? it.unitPrice * it.quantity,
            });

            const [updatedVar] = await tx
              .update(productVariants)
              .set({ stock: sql`${productVariants.stock} - ${it.quantity}` })
              .where(
                and(
                  eq(productVariants.id, it.variantId),
                  sql`${productVariants.stock} >= ${it.quantity}`
                )
              )
              .returning();
            if (!updatedVar) {
              throw new InsufficientStockError(
                `Insufficient stock for ${it.productName} (${it.variantLabel}).`
              );
            }
            const stockAfter = updatedVar.stock;
            const stockBefore = stockAfter + it.quantity;
            await tx.insert(stockMovements).values({
              productId: it.productId,
              variantId: it.variantId,
              type: 'sale',
              quantityDelta: -it.quantity,
              stockBefore,
              stockAfter,
              batchNumber: updatedVar.batchNumber,
              reason: `Manual Order ${orderNumber}`,
              actorId: req.authUser?.id ?? null,
              actorEmail: req.authUser?.email || 'admin',
            });
          }

          await tx.insert(payments).values({
            orderId: ord.id,
            provider: d.paymentMethod,
            method: d.paymentMethod,
            amountPaise: pricing.grandTotal * 100,
            currency: 'INR',
            status: d.paymentStatus,
            verifiedAt: d.paymentStatus === 'paid' ? new Date() : null,
          });

          await tx.insert(orderStatusHistory).values({
            orderId: ord.id,
            fromStatus: null,
            toStatus: 'placed',
            toPaymentStatus: d.paymentStatus,
            actorType: 'admin',
            actorId: req.authUser?.id ?? null,
            actorLabel: req.authUser?.email || 'Admin',
            note: 'Manual phone/WhatsApp order created',
          });

          return ord;
        });

        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'create',
          entityType: 'order',
          entityId: created.id,
          summary: `Created manual order ${created.orderNumber} (₹${created.totalAmount})`,
        });
        res.status(201).json({ order: created });
      } catch (error) {
        if (error instanceof InsufficientStockError) {
          res.status(409).json({ error: error.message });
          return;
        }
        const msg = error instanceof Error ? error.message : '';
        if (msg.startsWith('Variant #') || msg.startsWith('Product for variant #')) {
          res.status(400).json({ error: msg });
          return;
        }
        console.error('POST /api/admin/orders/manual failed:', error);
        res.status(500).json({ error: 'Failed to create manual order.' });
      }
    }
  );

  // Return request review & optional resellable stock restoration
  router.patch(
    '/admin/returns/:id',
    requirePermission(PERMISSIONS.ORDERS_UPDATE),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid return request ID.' });
          return;
        }
        const schema = z.object({
          status: z.enum(['reviewing', 'approved', 'rejected', 'resolved']),
          resolutionNote: z.string().max(400).optional().default(''),
          restoreStock: z.boolean().optional().default(false),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Invalid return update.' });
          return;
        }
        const [ret] = await db.select().from(returnRequests).where(eq(returnRequests.id, id));
        if (!ret) {
          res.status(404).json({ error: 'Return request not found.' });
          return;
        }

        const updated = await db.transaction(async (tx) => {
          const shouldRestore =
            parsed.data.restoreStock && !ret.restockApproved && parsed.data.status !== 'rejected';

          if (shouldRestore) {
            const ordItems = await tx
              .select()
              .from(orderItems)
              .where(eq(orderItems.orderId, ret.orderId));
            for (const it of ordItems) {
              const [curVar] = await tx
                .select()
                .from(productVariants)
                .where(eq(productVariants.id, it.variantId));
              if (curVar) {
                const nextStock = curVar.stock + it.quantity;
                await tx
                  .update(productVariants)
                  .set({ stock: nextStock })
                  .where(eq(productVariants.id, curVar.id));
                await tx.insert(stockMovements).values({
                  productId: it.productId,
                  variantId: it.variantId,
                  type: 'return_restore',
                  quantityDelta: it.quantity,
                  stockBefore: curVar.stock,
                  stockAfter: nextStock,
                  batchNumber: curVar.batchNumber,
                  reason: `Resellable return #${id} stock restore`,
                  actorId: req.authUser?.id ?? null,
                  actorEmail: req.authUser?.email || 'admin',
                });
              }
            }
          }

          if (parsed.data.status === 'resolved' || parsed.data.status === 'approved') {
            await tx
              .update(orders)
              .set({ orderStatus: 'returned', updatedAt: new Date() })
              .where(eq(orders.id, ret.orderId));
          }

          const [upd] = await tx
            .update(returnRequests)
            .set({
              status: parsed.data.status,
              resolutionNote: sanitizePlainText(parsed.data.resolutionNote),
              restockApproved: ret.restockApproved || shouldRestore,
              updatedAt: new Date(),
            })
            .where(eq(returnRequests.id, id))
            .returning();
          return upd;
        });

        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'return_request',
          entityId: id,
          summary: `Return #${id} -> ${updated.status}${updated.restockApproved ? ' (stock restored)' : ''}`,
        });
        res.json({ returnRequest: updated });
      } catch (error) {
        res.status(500).json({ error: 'Failed to update return request.' });
      }
    }
  );

  // ==================== CUSTOMERS ====================
  router.get(
    '/admin/customers',
    requirePermission(PERMISSIONS.CUSTOMERS_VIEW),
    async (req, res) => {
      try {
        await ensureSeeded();
        const search = String(req.query.q || '').trim();
        const userConds = [eq(users.role, 'customer'), isNull(users.deletedAt)];
        if (search) {
          const pattern = `%${search}%`;
          userConds.push(
            or(
              ilike(users.name, pattern),
              ilike(users.email, pattern),
              ilike(users.phone, pattern)
            )!
          );
        }

        const [custRows, orderAggs] = await Promise.all([
          db
            .select({
              id: users.id,
              name: users.name,
              email: users.email,
              phone: users.phone,
              role: users.role,
              tags: users.tags,
              adminNotes: users.adminNotes,
              isBlocked: users.isBlocked,
              emailVerified: users.emailVerified,
              createdAt: users.createdAt,
            })
            .from(users)
            .where(and(...userConds))
            .orderBy(desc(users.createdAt)),
          db
            .select({
              emailLower: sql<string>`lower(${orders.customerEmail})`,
              ordersCount: sql<number>`count(*)::int`,
              ltv: sql<number>`coalesce(sum(${orders.totalAmount}), 0)::int`,
              lastOrderAt: sql<Date | string | null>`max(${orders.createdAt})`,
            })
            .from(orders)
            .where(sql`${orders.orderStatus} NOT IN ('cancelled', 'pending_payment')`)
            .groupBy(sql`lower(${orders.customerEmail})`),
        ]);

        const statsByEmail = new Map<
          string,
          { ordersCount: number; ltv: number; lastOrderAt: string | null }
        >();
        for (const row of orderAggs) {
          statsByEmail.set(row.emailLower, {
            ordersCount: Number(row.ordersCount),
            ltv: Number(row.ltv),
            lastOrderAt: row.lastOrderAt ? new Date(row.lastOrderAt).toISOString() : null,
          });
        }

        const rows = custRows.map((u) => {
          const st = statsByEmail.get(u.email.toLowerCase()) ?? {
            ordersCount: 0,
            ltv: 0,
            lastOrderAt: null,
          };
          return {
            ...u,
            ordersCount: st.ordersCount,
            ltv: st.ltv,
            aov: st.ordersCount > 0 ? Math.round(st.ltv / st.ordersCount) : 0,
            lastOrderAt: st.lastOrderAt,
          };
        });

        if (req.query.format === 'csv') {
          const csv = buildCsvDocument(
            ['id', 'name', 'email', 'phone', 'ordersCount', 'ltv', 'aov', 'isBlocked', 'joinedAt'],
            rows.map((c) => [
              c.id,
              c.name,
              c.email,
              c.phone || '',
              c.ordersCount,
              c.ltv,
              c.aov,
              c.isBlocked ? 'Blocked' : 'Active',
              c.createdAt.toISOString().slice(0, 10),
            ])
          );
          res.setHeader('Content-Type', 'text/csv; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="rana-aachar-customers.csv"');
          res.send(csv);
          return;
        }

        res.json({ customers: rows });
      } catch (error) {
        res.status(500).json({ error: 'Failed to load customers.' });
      }
    }
  );

  router.get(
    '/admin/customers/:id',
    requirePermission(PERMISSIONS.CUSTOMERS_VIEW),
    async (req, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid customer ID.' });
          return;
        }
        const [cust] = await db
          .select({
            id: users.id,
            name: users.name,
            email: users.email,
            phone: users.phone,
            role: users.role,
            tags: users.tags,
            adminNotes: users.adminNotes,
            isBlocked: users.isBlocked,
            emailVerified: users.emailVerified,
            createdAt: users.createdAt,
          })
          .from(users)
          .where(and(eq(users.id, id), isNull(users.deletedAt)));
        if (!cust) {
          res.status(404).json({ error: 'Customer not found.' });
          return;
        }
        const custOrders = await db
          .select()
          .from(orders)
          .where(or(eq(orders.userId, id), eq(orders.customerEmail, cust.email)))
          .orderBy(desc(orders.createdAt));
        res.json({ customer: cust, orders: custOrders });
      } catch (error) {
        res.status(500).json({ error: 'Failed to load customer detail.' });
      }
    }
  );

  router.patch(
    '/admin/customers/:id',
    requirePermission(PERMISSIONS.CUSTOMERS_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid customer ID.' });
          return;
        }
        const schema = z.object({
          adminNotes: z.string().max(1000).optional(),
          tags: z.array(z.string().max(40)).optional(),
          isBlocked: z.boolean().optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Invalid customer update payload.' });
          return;
        }
        const [before] = await db.select().from(users).where(eq(users.id, id));
        if (!before) {
          res.status(404).json({ error: 'Customer not found.' });
          return;
        }

        const [updated] = await db
          .update(users)
          .set({
            ...(parsed.data.adminNotes !== undefined
              ? { adminNotes: sanitizePlainText(parsed.data.adminNotes) }
              : {}),
            ...(parsed.data.tags !== undefined
              ? { tags: parsed.data.tags.map(sanitizePlainText).filter(Boolean) }
              : {}),
            ...(parsed.data.isBlocked !== undefined ? { isBlocked: parsed.data.isBlocked } : {}),
          })
          .where(eq(users.id, id))
          .returning();

        if (parsed.data.isBlocked) {
          await revokeAllUserSessions(id);
        }

        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'customer',
          entityId: id,
          summary: `Updated customer ${before.email}${parsed.data.isBlocked !== undefined ? ` (blocked=${parsed.data.isBlocked})` : ''}`,
          beforeValues: { isBlocked: before.isBlocked, tags: before.tags },
          afterValues: { isBlocked: updated.isBlocked, tags: updated.tags },
        });
        res.json({ customer: updated });
      } catch (error) {
        res.status(500).json({ error: 'Failed to update customer.' });
      }
    }
  );

  router.post(
    '/admin/customers/:id/anonymize',
    requirePermission(PERMISSIONS.CUSTOMERS_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const reauth = await verifyActorReauthPassword(req);
        if (!reauth.ok) {
          res.status(403).json({ error: reauth.error, reauthRequired: true });
          return;
        }
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid customer ID.' });
          return;
        }
        const [cust] = await db.select().from(users).where(eq(users.id, id));
        if (!cust || cust.role !== 'customer') {
          res.status(404).json({ error: 'Customer account not found.' });
          return;
        }
        await db.transaction(async (tx) => {
          await tx
            .update(users)
            .set({
              name: 'Deleted Customer',
              email: `deleted-${id}-${Date.now()}@anonymized.local`,
              phone: '',
              passwordHash: null,
              isBlocked: true,
              deletedAt: new Date(),
            })
            .where(eq(users.id, id));
        });
        await revokeAllUserSessions(id);
        await writeAuditLog({
          req,
          action: 'security',
          entityType: 'customer',
          entityId: id,
          summary: `Anonymized customer #${id} under DPDP deletion request`,
        });
        res.json({ anonymized: true });
      } catch (error) {
        res.status(500).json({ error: 'Failed to anonymize customer.' });
      }
    }
  );

  // ==================== REVIEWS MODERATION ====================
  router.get(
    '/admin/reviews',
    requirePermission(PERMISSIONS.REVIEWS_MODERATE),
    async (req, res) => {
      try {
        await ensureSeeded();
        const status = String(req.query.status || 'all');
        const [allRevs, allProds] = await Promise.all([
          db.select().from(reviews).orderBy(desc(reviews.createdAt)),
          db.select({ id: products.id, name: products.name, slug: products.slug }).from(products),
        ]);
        const prodMap = new Map(allProds.map((p) => [p.id, p]));
        const filtered =
          status === 'all' ? allRevs : allRevs.filter((r) => r.status === status);
        res.json({
          reviews: filtered.map((r) => ({
            ...r,
            productName: prodMap.get(r.productId)?.name || 'Pickle Jar',
            productSlug: prodMap.get(r.productId)?.slug || '',
          })),
        });
      } catch (error) {
        res.status(500).json({ error: 'Failed to load reviews.' });
      }
    }
  );

  router.patch(
    '/admin/reviews/:id',
    requirePermission(PERMISSIONS.REVIEWS_MODERATE),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid review ID.' });
          return;
        }
        const schema = z.object({
          status: z.enum(['pending', 'approved', 'rejected']).optional(),
          adminReply: z.string().max(600).nullable().optional(),
          isFeatured: z.boolean().optional(),
          isSuspicious: z.boolean().optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Invalid review moderation update.' });
          return;
        }
        const [updated] = await db
          .update(reviews)
          .set({
            ...(parsed.data.status ? { status: parsed.data.status } : {}),
            ...(parsed.data.adminReply !== undefined
              ? {
                  adminReply: parsed.data.adminReply
                    ? sanitizePlainText(parsed.data.adminReply)
                    : null,
                  repliedAt: parsed.data.adminReply ? new Date() : null,
                }
              : {}),
            ...(parsed.data.isFeatured !== undefined
              ? { isFeatured: parsed.data.isFeatured }
              : {}),
            ...(parsed.data.isSuspicious !== undefined
              ? { isSuspicious: parsed.data.isSuspicious }
              : {}),
          })
          .where(eq(reviews.id, id))
          .returning();

        if (updated) {
          await recalculateProductRatings(updated.productId);
          invalidateAllCaches();
          await writeAuditLog({
            req,
            action: 'update',
            entityType: 'review',
            entityId: id,
            summary: `Moderated review #${id} (status=${updated.status})`,
          });
        }
        res.json({ review: updated });
      } catch (error) {
        res.status(500).json({ error: 'Failed to moderate review.' });
      }
    }
  );

  router.delete(
    '/admin/reviews/:id',
    requirePermission(PERMISSIONS.REVIEWS_MODERATE),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid review ID.' });
          return;
        }
        const [deleted] = await db.delete(reviews).where(eq(reviews.id, id)).returning();
        if (deleted) {
          await recalculateProductRatings(deleted.productId);
          invalidateAllCaches();
          await writeAuditLog({
            req,
            action: 'delete',
            entityType: 'review',
            entityId: id,
            summary: `Deleted review #${id} by ${deleted.authorName}`,
          });
        }
        res.json({ deleted: true });
      } catch (error) {
        res.status(500).json({ error: 'Failed to delete review.' });
      }
    }
  );

  // ==================== INVENTORY & BATCH EXPIRY LEDGER ====================
  router.get(
    '/admin/inventory',
    requirePermission(PERMISSIONS.PRODUCTS_VIEW),
    async (_req, res) => {
      try {
        await ensureSeeded();
        const [allVars, allProds, movements, pendingNotifs] = await Promise.all([
          db.select().from(productVariants).orderBy(asc(productVariants.stock), asc(productVariants.id)),
          db.select({ id: products.id, name: products.name, active: products.active }).from(products),
          db.select().from(stockMovements).orderBy(desc(stockMovements.createdAt)).limit(60),
          db
            .select()
            .from(stockNotifications)
            .where(eq(stockNotifications.status, 'pending')),
        ]);
        const prodMap = new Map(allProds.map((p) => [p.id, p]));
        const notifyCountByVar = new Map<number, number>();
        for (const n of pendingNotifs) {
          notifyCountByVar.set(n.variantId, (notifyCountByVar.get(n.variantId) || 0) + 1);
        }

        res.json({
          variants: allVars.map((v) => ({
            ...v,
            productName: prodMap.get(v.productId)?.name || 'Product',
            productActive: prodMap.get(v.productId)?.active ?? true,
            pendingNotifyCount: notifyCountByVar.get(v.id) || 0,
            daysUntilExpiry: v.expiryDate
              ? Math.ceil((v.expiryDate.getTime() - Date.now()) / 86400_000)
              : null,
          })),
          movements,
        });
      } catch (error) {
        res.status(500).json({ error: 'Failed to load inventory ledger.' });
      }
    }
  );

  router.post(
    '/admin/inventory/adjust',
    requirePermission(PERMISSIONS.INVENTORY_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const schema = z.object({
          variantId: z.coerce.number().int().positive(),
          type: z.enum(['restock', 'damage', 'correction']),
          quantityDelta: z.coerce.number().int(),
          batchNumber: z.string().max(50).optional(),
          expiryDate: z.string().nullable().optional(),
          lowStockThreshold: z.coerce.number().int().min(0).optional(),
          reason: z.string().min(2).max(240),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid stock adjustment.' });
          return;
        }
        const d = parsed.data;
        const result = await db.transaction(async (tx) => {
          const [curVar] = await tx
            .select()
            .from(productVariants)
            .where(eq(productVariants.id, d.variantId))
            .for('update');
          if (!curVar) throw new Error('Variant not found.');

          const signedDelta =
            d.type === 'damage' ? -Math.abs(d.quantityDelta) : d.quantityDelta;
          const nextStock = Math.max(0, curVar.stock + signedDelta);
          const nextBatch = d.batchNumber ? sanitizePlainText(d.batchNumber) : curVar.batchNumber;
          const nextExpiry =
            d.expiryDate !== undefined
              ? d.expiryDate
                ? new Date(d.expiryDate)
                : null
              : curVar.expiryDate;

          const [updVar] = await tx
            .update(productVariants)
            .set({
              stock: nextStock,
              batchNumber: nextBatch,
              expiryDate: nextExpiry,
              ...(d.lowStockThreshold !== undefined
                ? { lowStockThreshold: d.lowStockThreshold }
                : {}),
              version: curVar.version + 1,
            })
            .where(eq(productVariants.id, curVar.id))
            .returning();

          const [movement] = await tx
            .insert(stockMovements)
            .values({
              productId: curVar.productId,
              variantId: curVar.id,
              type: d.type,
              quantityDelta: nextStock - curVar.stock,
              stockBefore: curVar.stock,
              stockAfter: nextStock,
              batchNumber: nextBatch,
              expiryDate: nextExpiry,
              reason: sanitizePlainText(d.reason),
              actorId: req.authUser?.id ?? null,
              actorEmail: req.authUser?.email || 'admin',
            })
            .returning();

          return { prevStock: curVar.stock, updVar, movement };
        });

        // Notify subscribers if SKU moved from 0 -> > 0
        let notifiedEmails = 0;
        if (result.prevStock <= 0 && result.updVar.stock > 0) {
          const pendingSubscribers = await db
            .select()
            .from(stockNotifications)
            .where(
              and(
                eq(stockNotifications.variantId, result.updVar.id),
                eq(stockNotifications.status, 'pending')
              )
            );
          if (pendingSubscribers.length > 0) {
            const [prod] = await db
              .select({ name: products.name, slug: products.slug })
              .from(products)
              .where(eq(products.id, result.updVar.productId));
            for (const sub of pendingSubscribers) {
              await dispatchTransactionalEmail(
                sub.email,
                `Back in stock: ${prod?.name || 'Rana Aachar Jar'} (${result.updVar.weightLabel})`,
                `<p>Good news! A fresh batch of <strong>${escapeHtml(prod?.name || 'your favourite pickle')} (${escapeHtml(result.updVar.weightLabel)})</strong> is now back in stock at Rana Aachar Jaipur.</p>`
              );
              await db
                .update(stockNotifications)
                .set({ status: 'notified' })
                .where(eq(stockNotifications.id, sub.id));
              notifiedEmails++;
            }
          }
        }

        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'inventory',
          entityId: result.updVar.id,
          summary: `Stock ${d.type} on ${result.updVar.sku}: ${result.prevStock} -> ${result.updVar.stock}`,
          beforeValues: { stock: result.prevStock },
          afterValues: { stock: result.updVar.stock, batchNumber: result.updVar.batchNumber },
        });

        res.json({
          variant: result.updVar,
          movement: result.movement,
          notifiedSubscribers: notifiedEmails,
        });
      } catch (error) {
        const msg = error instanceof Error ? error.message : '';
        if (msg === 'Variant not found.') {
          res.status(404).json({ error: msg });
          return;
        }
        console.error('POST /api/admin/inventory/adjust failed:', error);
        res.status(500).json({ error: 'Stock adjustment failed.' });
      }
    }
  );

  router.get(
    '/admin/inventory/export-csv',
    requirePermission(PERMISSIONS.PRODUCTS_VIEW),
    async (_req, res) => {
      try {
        const [allVars, allProds] = await Promise.all([
          db.select().from(productVariants).orderBy(asc(productVariants.id)),
          db.select({ id: products.id, name: products.name }).from(products),
        ]);
        const prodMap = new Map(allProds.map((p) => [p.id, p.name]));
        const csv = buildCsvDocument(
          ['sku', 'productName', 'weightLabel', 'stock', 'lowStockThreshold', 'costPrice', 'price', 'batchNumber', 'expiryDate'],
          allVars.map((v) => [
            v.sku,
            prodMap.get(v.productId) || '',
            v.weightLabel,
            v.stock,
            v.lowStockThreshold,
            v.costPrice,
            v.price,
            v.batchNumber,
            v.expiryDate ? v.expiryDate.toISOString().slice(0, 10) : '',
          ])
        );
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', 'attachment; filename="rana-aachar-inventory.csv"');
        res.send(csv);
      } catch (error) {
        res.status(500).json({ error: 'Inventory CSV export failed.' });
      }
    }
  );

  router.post(
    '/admin/inventory/import-csv',
    requirePermission(PERMISSIONS.INVENTORY_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const matrix = parseCsvMatrix(String(req.body?.csv || ''));
        if (matrix.length < 2) {
          res.status(400).json({ error: 'CSV requires a header row and at least 1 stock row.' });
          return;
        }
        const headers = matrix[0].map((h) => h.trim());
        let updatedCount = 0;
        for (let i = 1; i < matrix.length; i++) {
          const obj: Record<string, string> = {};
          headers.forEach((h, idx) => {
            obj[h] = matrix[i][idx] ?? '';
          });
          const sku = String(obj.sku || '').toUpperCase().trim();
          const stockNum = Number(obj.stock);
          if (!sku || !Number.isFinite(stockNum) || stockNum < 0) continue;
          const [curVar] = await db
            .select()
            .from(productVariants)
            .where(eq(productVariants.sku, sku));
          if (!curVar) continue;
          const nextStock = Math.round(stockNum);
          await db
            .update(productVariants)
            .set({
              stock: nextStock,
              ...(obj.batchNumber ? { batchNumber: sanitizePlainText(obj.batchNumber) } : {}),
            })
            .where(eq(productVariants.id, curVar.id));
          await db.insert(stockMovements).values({
            productId: curVar.productId,
            variantId: curVar.id,
            type: 'correction',
            quantityDelta: nextStock - curVar.stock,
            stockBefore: curVar.stock,
            stockAfter: nextStock,
            batchNumber: obj.batchNumber || curVar.batchNumber,
            reason: 'Bulk inventory CSV update',
            actorId: req.authUser?.id ?? null,
            actorEmail: req.authUser?.email || 'admin',
          });
          updatedCount++;
        }
        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'inventory',
          entityId: 'csv-import',
          summary: `Imported inventory updates for ${updatedCount} SKUs`,
        });
        res.json({ updatedCount });
      } catch (error) {
        res.status(500).json({ error: 'Inventory CSV import failed.' });
      }
    }
  );

  // ==================== ENQUIRIES ====================
  router.get(
    '/admin/enquiries',
    requirePermission(PERMISSIONS.ENQUIRIES_MANAGE),
    async (req, res) => {
      try {
        await ensureSeeded();
        const rows = await db.select().from(enquiries).orderBy(desc(enquiries.createdAt));
        if (req.query.format === 'csv') {
          const csv = buildCsvDocument(
            ['id', 'type', 'name', 'email', 'phone', 'company', 'quantityKg', 'status', 'assignedTo', 'message', 'createdAt'],
            rows.map((e) => [
              e.id,
              e.type,
              e.name,
              e.email,
              e.phone || '',
              e.company || '',
              e.quantityKg || '',
              e.status,
              e.assignedTo,
              e.message,
              e.createdAt.toISOString(),
            ])
          );
          res.setHeader('Content-Type', 'text/csv; charset=utf-8');
          res.setHeader('Content-Disposition', 'attachment; filename="rana-aachar-enquiries.csv"');
          res.send(csv);
          return;
        }
        res.json({ enquiries: rows });
      } catch (error) {
        res.status(500).json({ error: 'Failed to load enquiries.' });
      }
    }
  );

  router.patch(
    '/admin/enquiries/:id',
    requirePermission(PERMISSIONS.ENQUIRIES_MANAGE),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid enquiry ID.' });
          return;
        }
        const schema = z.object({
          status: z.enum(['new', 'contacted', 'closed']).optional(),
          assignedTo: z.string().max(120).optional(),
          internalNotes: z.string().max(1000).optional(),
          replyMessage: z.string().max(2000).optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Invalid enquiry update.' });
          return;
        }
        const [existing] = await db.select().from(enquiries).where(eq(enquiries.id, id));
        if (!existing) {
          res.status(404).json({ error: 'Enquiry not found.' });
          return;
        }

        const hasReply = Boolean(parsed.data.replyMessage && parsed.data.replyMessage.trim());
        const [updated] = await db
          .update(enquiries)
          .set({
            ...(parsed.data.status
              ? { status: parsed.data.status }
              : hasReply
                ? { status: 'contacted' }
                : {}),
            ...(parsed.data.assignedTo !== undefined
              ? { assignedTo: sanitizePlainText(parsed.data.assignedTo) }
              : {}),
            ...(parsed.data.internalNotes !== undefined
              ? { internalNotes: sanitizePlainText(parsed.data.internalNotes) }
              : {}),
            ...(hasReply
              ? {
                  replyMessage: sanitizePlainText(parsed.data.replyMessage!),
                  repliedAt: new Date(),
                }
              : {}),
          })
          .where(eq(enquiries.id, id))
          .returning();

        if (hasReply) {
          await dispatchTransactionalEmail(
            existing.email,
            `Re: Your ${existing.type === 'wholesale' ? 'Wholesale' : 'Kitchen'} Enquiry — Rana Aachar`,
            `<p>Namaste ${escapeHtml(existing.name)},</p><p>${escapeHtml(sanitizePlainText(parsed.data.replyMessage!))}</p><p>Warm regards,<br/>Rana Aachar Courtyard Kitchen, Jaipur</p>`
          );
        }

        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'enquiry',
          entityId: id,
          summary: `Updated enquiry #${id} (${updated.status})${hasReply ? ' & sent reply email' : ''}`,
        });

        res.json({ enquiry: updated });
      } catch (error) {
        res.status(500).json({ error: 'Failed to update enquiry.' });
      }
    }
  );

  return router;
}
