import { Router } from 'express';
import { and, asc, desc, eq, ilike, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  banners,
  blogPosts,
  categories,
  coupons,
  orderItems,
  productSlugRedirects,
  products,
  productVariants,
  redirects,
  settings,
  staticPages,
  stockMovements,
  subscribers,
} from '../db/schema.ts';
import { writeAuditLog } from '../lib/admin/audit.ts';
import {
  PRODUCT_CSV_TEMPLATE_SAMPLE,
  validateProductCsvBatch,
} from '../lib/admin/csv-products.ts';
import {
  isSafeRedirectTarget,
  sanitizeImageUrl,
  sanitizePlainText,
  sanitizeRichHtml,
} from '../lib/admin/html-sanitize.ts';
import { PERMISSIONS } from '../lib/admin/permissions.ts';
import { buildCsvDocument } from '../lib/admin/reports.ts';
import {
  type AuthRequest,
  parsePositiveIntId,
  requireAdmin,
  requirePermission,
} from '../middleware/auth.ts';
import { signBlogPreviewToken } from './seo-content.ts';
import {
  adminNoIndexMiddleware,
  invalidateAllCaches,
  type AdminRouterDeps,
} from './admin-shared.ts';

const nutritionSchema = z.object({
  servingSize: z.string().default('15g'),
  calories: z.string().default('42 kcal'),
  protein: z.string().default('0.5g'),
  carbs: z.string().default('2.4g'),
  fat: z.string().default('3.4g'),
  sodium: z.string().default('390mg'),
});

const variantInputSchema = z.object({
  id: z.number().int().positive().optional(),
  weightLabel: z.string().min(1).max(40),
  sku: z.string().min(2).max(50),
  price: z.coerce.number().int().positive(),
  mrp: z.coerce.number().int().positive(),
  costPrice: z.coerce.number().int().min(0).default(120),
  stock: z.coerce.number().int().min(0).default(25),
  lowStockThreshold: z.coerce.number().int().min(0).default(10),
  maxPerOrder: z.coerce.number().int().min(1).max(50).default(10),
  weightGrams: z.coerce.number().int().min(10).default(500),
  batchNumber: z.string().max(50).default('BATCH-2026-A'),
  expiryDate: z.string().nullable().optional(),
  active: z.boolean().default(true),
});

const productUpsertSchema = z.object({
  name: z.string().min(2).max(160),
  nameHi: z.string().max(160).default('अचार'),
  slug: z
    .string()
    .min(2)
    .max(180)
    .regex(/^[a-z0-9-]+$/, 'Slug may only contain lowercase letters, numbers, and hyphens.')
    .optional(),
  brand: z.string().max(80).default('Rana Aachar'),
  categoryId: z.coerce.number().int().positive(),
  shortDesc: z.string().min(5).max(500),
  description: z.string().min(10),
  ingredients: z.string().min(3),
  nutritionInfo: nutritionSchema.default({
    servingSize: '15g',
    calories: '42 kcal',
    protein: '0.5g',
    carbs: '2.4g',
    fat: '3.4g',
    sodium: '390mg',
  }),
  storageTips: z.string().default('Always use a clean, dry spoon. Keep jar sealed.'),
  howToUse: z.string().default('Serve alongside hot parathas, dal-chawal, or khichdi.'),
  servingSuggestions: z
    .string()
    .default('Pair with hot dal-chawal, stuffed parathas, khichdi, or crisp mathri.'),
  shelfLife: z.string().default('12 Months'),
  spiceLevel: z.coerce.number().int().min(1).max(5).default(3),
  isOilFree: z.boolean().default(false),
  isJainFriendly: z.boolean().default(false),
  isVegetarian: z.boolean().default(true),
  isBestseller: z.boolean().default(false),
  isNewArrival: z.boolean().default(false),
  isFeatured: z.boolean().default(true),
  active: z.boolean().default(true),
  gstRate: z.coerce.number().int().min(0).max(28).default(12),
  hsnCode: z.string().max(20).default('20019000'),
  tags: z.array(z.string()).default(['Homemade']),
  images: z.array(z.string()).min(1, 'At least one product image URL is required.'),
  seoTitle: z.string().max(160).optional(),
  seoDescription: z.string().max(320).optional(),
  ogImage: z.string().nullable().optional(),
  version: z.number().int().positive().optional(),
  variants: z.array(variantInputSchema).min(1, 'At least one SKU variant is required.'),
});

function slugify(value: string): string {
  return value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || `item-${Date.now()}`;
}

export function createAdminCatalogRouter(deps: AdminRouterDeps): Router {
  const router = Router();
  const { ensureSeeded, getStoreSettings } = deps;

  router.use('/admin', adminNoIndexMiddleware);

  // ---------- PRODUCTS CRUD, DUPLICATE, BULK & CSV IMPORT ----------
  router.get(
    '/admin/products',
    requirePermission(PERMISSIONS.PRODUCTS_VIEW),
    async (req, res) => {
      try {
        await ensureSeeded();
        const search = String(req.query.q || '').trim().toLowerCase();
        const categoryId = req.query.categoryId ? Number(req.query.categoryId) : null;
        const status = String(req.query.status || 'all'); // all | active | draft | low_stock
        const sortBy = String(req.query.sortBy || 'id');
        const sortDir = req.query.sortDir === 'desc' ? 'desc' : 'asc';
        const page = Math.max(1, Number(req.query.page || 1));
        const limit = Math.min(100, Math.max(5, Number(req.query.limit || 20)));

        const [allProds, allVars, allCats] = await Promise.all([
          db.select().from(products),
          db.select().from(productVariants).orderBy(asc(productVariants.id)),
          db.select().from(categories).orderBy(asc(categories.sortOrder)),
        ]);

        const catMap = new Map(allCats.map((c) => [c.id, c]));
        const varsByProd = new Map<number, typeof allVars>();
        for (const v of allVars) {
          const list = varsByProd.get(v.productId) ?? [];
          list.push(v);
          varsByProd.set(v.productId, list);
        }

        let hydrated = allProds.map((p) => {
          const pVars = varsByProd.get(p.id) ?? [];
          const totalStock = pVars.reduce((acc, v) => acc + v.stock, 0);
          const minPrice = pVars.length > 0 ? Math.min(...pVars.map((v) => v.price)) : 0;
          const isLowStock = pVars.some((v) => v.active && v.stock <= (v.lowStockThreshold || 10));
          return {
            ...p,
            categoryName: catMap.get(p.categoryId)?.name || 'Pickles',
            variants: pVars,
            totalStock,
            minPrice,
            isLowStock,
          };
        });

        if (search) {
          hydrated = hydrated.filter(
            (p) =>
              p.name.toLowerCase().includes(search) ||
              p.slug.toLowerCase().includes(search) ||
              p.variants.some((v) => v.sku.toLowerCase().includes(search))
          );
        }
        if (categoryId) {
          hydrated = hydrated.filter((p) => p.categoryId === categoryId);
        }
        if (status === 'active') hydrated = hydrated.filter((p) => p.active);
        else if (status === 'draft') hydrated = hydrated.filter((p) => !p.active);
        else if (status === 'low_stock') hydrated = hydrated.filter((p) => p.isLowStock);

        hydrated.sort((a, b) => {
          const mult = sortDir === 'desc' ? -1 : 1;
          if (sortBy === 'name') return a.name.localeCompare(b.name) * mult;
          if (sortBy === 'price') return (a.minPrice - b.minPrice) * mult;
          if (sortBy === 'stock') return (a.totalStock - b.totalStock) * mult;
          if (sortBy === 'updatedAt') {
            return (
              (new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()) * mult
            );
          }
          return (a.id - b.id) * mult;
        });

        const total = hydrated.length;
        const paged = hydrated.slice((page - 1) * limit, page * limit);

        res.json({
          rows: paged,
          categories: allCats,
          pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
        });
      } catch (error) {
        console.error('GET /api/admin/products failed:', error);
        res.status(500).json({ error: 'Failed to load products.' });
      }
    }
  );

  router.get(
    '/admin/products/csv-template',
    requirePermission(PERMISSIONS.PRODUCTS_VIEW),
    (_req, res) => {
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="rana-aachar-products-template.csv"'
      );
      res.send(PRODUCT_CSV_TEMPLATE_SAMPLE);
    }
  );

  router.post(
    '/admin/products',
    requirePermission(PERMISSIONS.PRODUCTS_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const parsed = productUpsertSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: parsed.error.issues[0]?.message || 'Invalid product payload.',
            fieldErrors: parsed.error.flatten().fieldErrors,
          });
          return;
        }
        const d = parsed.data;
        const cleanImages: string[] = [];
        for (const rawImg of d.images) {
          const safeImg = sanitizeImageUrl(rawImg, { allowDataImage: true });
          if (!safeImg) {
            res.status(400).json({ error: 'All product image URLs must be safe HTTPS, relative, or raster image data URIs.' });
            return;
          }
          cleanImages.push(safeImg);
        }
        let cleanOgImage: string | null = cleanImages[0] || null;
        if (d.ogImage && d.ogImage.trim()) {
          cleanOgImage = sanitizeImageUrl(d.ogImage, { allowDataImage: true });
          if (!cleanOgImage) {
            res.status(400).json({ error: 'Invalid OG image URL.' });
            return;
          }
        }

        const baseSlug = d.slug ? slugify(d.slug) : slugify(d.name);
        const [slugTaken] = await db
          .select({ id: products.id })
          .from(products)
          .where(eq(products.slug, baseSlug));
        const finalSlug = slugTaken ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

        const created = await db.transaction(async (tx) => {
          const [prod] = await tx
            .insert(products)
            .values({
              name: sanitizePlainText(d.name),
              nameHi: sanitizePlainText(d.nameHi),
              slug: finalSlug,
              brand: sanitizePlainText(d.brand),
              categoryId: d.categoryId,
              shortDesc: sanitizePlainText(d.shortDesc),
              description: sanitizeRichHtml(d.description) || sanitizePlainText(d.description),
              ingredients: sanitizePlainText(d.ingredients),
              nutritionInfo: d.nutritionInfo,
              storageTips: sanitizePlainText(d.storageTips),
              howToUse: sanitizePlainText(d.howToUse),
              servingSuggestions: sanitizePlainText(d.servingSuggestions),
              shelfLife: sanitizePlainText(d.shelfLife),
              spiceLevel: d.spiceLevel,
              isOilFree: d.isOilFree,
              isJainFriendly: d.isJainFriendly,
              isVegetarian: d.isVegetarian,
              isBestseller: d.isBestseller,
              isNewArrival: d.isNewArrival,
              isFeatured: d.isFeatured,
              active: d.active,
              gstRate: d.gstRate,
              hsnCode: sanitizePlainText(d.hsnCode),
              tags: d.tags.map(sanitizePlainText).filter(Boolean),
              images: cleanImages,
              seoTitle: sanitizePlainText(d.seoTitle || `${d.name} | Rana Aachar`),
              seoDescription: sanitizePlainText(d.seoDescription || d.shortDesc),
              ogImage: cleanOgImage,
            })
            .returning();

          const insertedVars = [];
          for (const v of d.variants) {
            const [createdVar] = await tx
              .insert(productVariants)
              .values({
                productId: prod.id,
                weightLabel: sanitizePlainText(v.weightLabel),
                sku: v.sku.toUpperCase().trim(),
                price: v.price,
                mrp: Math.max(v.price, v.mrp),
                costPrice: v.costPrice,
                stock: v.stock,
                lowStockThreshold: v.lowStockThreshold,
                maxPerOrder: v.maxPerOrder,
                weightGrams: v.weightGrams,
                batchNumber: sanitizePlainText(v.batchNumber || 'BATCH-2026-A'),
                expiryDate: v.expiryDate ? new Date(v.expiryDate) : null,
                active: v.active,
              })
              .returning();
            insertedVars.push(createdVar);

            await tx.insert(stockMovements).values({
              productId: prod.id,
              variantId: createdVar.id,
              type: 'restock',
              quantityDelta: createdVar.stock,
              stockBefore: 0,
              stockAfter: createdVar.stock,
              batchNumber: createdVar.batchNumber,
              expiryDate: createdVar.expiryDate,
              reason: 'Initial SKU stock on product creation',
              actorId: req.authUser?.id ?? null,
              actorEmail: req.authUser?.email || 'admin',
            });
          }

          return { ...prod, variants: insertedVars };
        });

        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'create',
          entityType: 'product',
          entityId: created.id,
          summary: `Created product "${created.name}" (${created.variants.length} variants)`,
          afterValues: { id: created.id, slug: created.slug, name: created.name },
        });

        res.status(201).json({ product: created });
      } catch (error) {
        console.error('POST /api/admin/products failed:', error);
        const msg = error instanceof Error ? error.message : '';
        const isUnique = msg.toLowerCase().includes('unique');
        res.status(isUnique ? 409 : 500).json({
          error: isUnique ? 'Duplicate SKU or slug already exists.' : 'Failed to create product.',
        });
      }
    }
  );

  router.put(
    '/admin/products/:id',
    requirePermission(PERMISSIONS.PRODUCTS_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid product ID.' });
          return;
        }
        const parsed = productUpsertSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({
            error: parsed.error.issues[0]?.message || 'Invalid product update fields.',
            fieldErrors: parsed.error.flatten().fieldErrors,
          });
          return;
        }
        const d = parsed.data;
        const cleanImages: string[] = [];
        for (const rawImg of d.images) {
          const safeImg = sanitizeImageUrl(rawImg, { allowDataImage: true });
          if (!safeImg) {
            res.status(400).json({ error: 'All product image URLs must be safe HTTPS, relative, or raster image data URIs.' });
            return;
          }
          cleanImages.push(safeImg);
        }
        let cleanOgImage: string | null = cleanImages[0] || null;
        if (d.ogImage && d.ogImage.trim()) {
          cleanOgImage = sanitizeImageUrl(d.ogImage, { allowDataImage: true });
          if (!cleanOgImage) {
            res.status(400).json({ error: 'Invalid OG image URL.' });
            return;
          }
        }

        const [existing] = await db.select().from(products).where(eq(products.id, id));
        if (!existing) {
          res.status(404).json({ error: 'Product not found.' });
          return;
        }

        // Optimistic concurrency lock check
        if (d.version !== undefined && existing.version !== d.version) {
          res.status(409).json({
            error:
              'This product was modified by another admin session. Reload the latest version before saving.',
            conflict: true,
          });
          return;
        }

        const nextSlug = d.slug ? slugify(d.slug) : existing.slug;

        const updatedProduct = await db.transaction(async (tx) => {
          if (nextSlug !== existing.slug) {
            await tx
              .insert(productSlugRedirects)
              .values({
                oldSlug: existing.slug,
                newSlug: nextSlug,
                productId: id,
              })
              .onConflictDoUpdate({
                target: productSlugRedirects.oldSlug,
                set: { newSlug: nextSlug, productId: id },
              });
          }

          const [prod] = await tx
            .update(products)
            .set({
              name: sanitizePlainText(d.name),
              nameHi: sanitizePlainText(d.nameHi),
              slug: nextSlug,
              brand: sanitizePlainText(d.brand),
              categoryId: d.categoryId,
              shortDesc: sanitizePlainText(d.shortDesc),
              description: sanitizeRichHtml(d.description) || sanitizePlainText(d.description),
              ingredients: sanitizePlainText(d.ingredients),
              nutritionInfo: d.nutritionInfo,
              storageTips: sanitizePlainText(d.storageTips),
              howToUse: sanitizePlainText(d.howToUse),
              servingSuggestions: sanitizePlainText(d.servingSuggestions),
              shelfLife: sanitizePlainText(d.shelfLife),
              spiceLevel: d.spiceLevel,
              isOilFree: d.isOilFree,
              isJainFriendly: d.isJainFriendly,
              isVegetarian: d.isVegetarian,
              isBestseller: d.isBestseller,
              isNewArrival: d.isNewArrival,
              isFeatured: d.isFeatured,
              active: d.active,
              gstRate: d.gstRate,
              hsnCode: sanitizePlainText(d.hsnCode),
              tags: d.tags.map(sanitizePlainText).filter(Boolean),
              images: cleanImages,
              seoTitle: sanitizePlainText(d.seoTitle || `${d.name} | Rana Aachar`),
              seoDescription: sanitizePlainText(d.seoDescription || d.shortDesc),
              ogImage: cleanOgImage,
              version: existing.version + 1,
              updatedAt: new Date(),
            })
            .where(eq(products.id, id))
            .returning();

          const existingVars = await tx
            .select()
            .from(productVariants)
            .where(eq(productVariants.productId, id));
          const existingVarMap = new Map(existingVars.map((v) => [v.id, v]));
          const retainedIds = new Set<number>();
          const savedVars = [];

          for (const v of d.variants) {
            if (v.id && existingVarMap.has(v.id)) {
              retainedIds.add(v.id);
              const prevVar = existingVarMap.get(v.id)!;
              const [updVar] = await tx
                .update(productVariants)
                .set({
                  weightLabel: sanitizePlainText(v.weightLabel),
                  sku: v.sku.toUpperCase().trim(),
                  price: v.price,
                  mrp: Math.max(v.price, v.mrp),
                  costPrice: v.costPrice,
                  stock: v.stock,
                  lowStockThreshold: v.lowStockThreshold,
                  maxPerOrder: v.maxPerOrder,
                  weightGrams: v.weightGrams,
                  batchNumber: sanitizePlainText(v.batchNumber),
                  expiryDate: v.expiryDate ? new Date(v.expiryDate) : null,
                  active: v.active,
                  version: prevVar.version + 1,
                })
                .where(eq(productVariants.id, v.id))
                .returning();
              savedVars.push(updVar);

              if (prevVar.stock !== v.stock) {
                await tx.insert(stockMovements).values({
                  productId: id,
                  variantId: v.id,
                  type: 'correction',
                  quantityDelta: v.stock - prevVar.stock,
                  stockBefore: prevVar.stock,
                  stockAfter: v.stock,
                  batchNumber: updVar.batchNumber,
                  expiryDate: updVar.expiryDate,
                  reason: 'Edited via Product Editor',
                  actorId: req.authUser?.id ?? null,
                  actorEmail: req.authUser?.email || 'admin',
                });
              }
            } else {
              const [insVar] = await tx
                .insert(productVariants)
                .values({
                  productId: id,
                  weightLabel: sanitizePlainText(v.weightLabel),
                  sku: v.sku.toUpperCase().trim(),
                  price: v.price,
                  mrp: Math.max(v.price, v.mrp),
                  costPrice: v.costPrice,
                  stock: v.stock,
                  lowStockThreshold: v.lowStockThreshold,
                  maxPerOrder: v.maxPerOrder,
                  weightGrams: v.weightGrams,
                  batchNumber: sanitizePlainText(v.batchNumber),
                  expiryDate: v.expiryDate ? new Date(v.expiryDate) : null,
                  active: v.active,
                })
                .returning();
              retainedIds.add(insVar.id);
              savedVars.push(insVar);
            }
          }

          // Soft-deactivate removed variants if referenced in orderItems; else remove
          for (const prev of existingVars) {
            if (!retainedIds.has(prev.id)) {
              const [ordRef] = await tx
                .select({ id: orderItems.id })
                .from(orderItems)
                .where(eq(orderItems.variantId, prev.id))
                .limit(1);
              if (ordRef) {
                await tx
                  .update(productVariants)
                  .set({ active: false })
                  .where(eq(productVariants.id, prev.id));
              } else {
                await tx.delete(productVariants).where(eq(productVariants.id, prev.id));
              }
            }
          }

          return { ...prod, variants: savedVars };
        });

        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'product',
          entityId: id,
          summary: `Updated product "${updatedProduct.name}"`,
          beforeValues: { name: existing.name, slug: existing.slug, active: existing.active },
          afterValues: {
            name: updatedProduct.name,
            slug: updatedProduct.slug,
            active: updatedProduct.active,
            version: updatedProduct.version,
          },
        });

        res.json({ product: updatedProduct });
      } catch (error) {
        console.error('PUT /api/admin/products/:id failed:', error);
        res.status(500).json({ error: 'Failed to update product.' });
      }
    }
  );

  router.post(
    '/admin/products/:id/duplicate',
    requirePermission(PERMISSIONS.PRODUCTS_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid product ID.' });
          return;
        }
        const [orig] = await db.select().from(products).where(eq(products.id, id));
        if (!orig) {
          res.status(404).json({ error: 'Source product not found.' });
          return;
        }
        const origVars = await db
          .select()
          .from(productVariants)
          .where(eq(productVariants.productId, id));

        const suffix = Date.now().toString().slice(-4);
        const cloned = await db.transaction(async (tx) => {
          const [prod] = await tx
            .insert(products)
            .values({
              name: `${orig.name} (Copy)`,
              nameHi: orig.nameHi,
              slug: `${orig.slug}-copy-${suffix}`,
              brand: orig.brand,
              categoryId: orig.categoryId,
              shortDesc: orig.shortDesc,
              description: orig.description,
              ingredients: orig.ingredients,
              nutritionInfo: orig.nutritionInfo,
              storageTips: orig.storageTips,
              howToUse: orig.howToUse,
              servingSuggestions: orig.servingSuggestions,
              shelfLife: orig.shelfLife,
              spiceLevel: orig.spiceLevel,
              isOilFree: orig.isOilFree,
              isJainFriendly: orig.isJainFriendly,
              isVegetarian: orig.isVegetarian,
              isBestseller: false,
              isNewArrival: false,
              isFeatured: false,
              gstRate: orig.gstRate,
              hsnCode: orig.hsnCode,
              tags: orig.tags,
              images: orig.images,
              seoTitle: `${orig.name} (Copy) | Rana Aachar`,
              seoDescription: orig.seoDescription,
              ogImage: orig.ogImage,
              active: false, // Duplicate starts as Draft
            })
            .returning();

          const clonedVars = [];
          for (let i = 0; i < origVars.length; i++) {
            const v = origVars[i];
            const [nv] = await tx
              .insert(productVariants)
              .values({
                productId: prod.id,
                weightLabel: v.weightLabel,
                sku: `${v.sku}-CP${suffix}${i}`,
                price: v.price,
                mrp: v.mrp,
                costPrice: v.costPrice,
                stock: v.stock,
                lowStockThreshold: v.lowStockThreshold,
                maxPerOrder: v.maxPerOrder,
                weightGrams: v.weightGrams,
                batchNumber: v.batchNumber,
                expiryDate: v.expiryDate,
                active: v.active,
              })
              .returning();
            clonedVars.push(nv);
          }
          return { ...prod, variants: clonedVars };
        });

        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'create',
          entityType: 'product',
          entityId: cloned.id,
          summary: `Duplicated product #${id} -> #${cloned.id} (${cloned.name})`,
        });

        res.status(201).json({ product: cloned });
      } catch (error) {
        console.error('POST /api/admin/products/:id/duplicate failed:', error);
        res.status(500).json({ error: 'Failed to duplicate product.' });
      }
    }
  );

  router.delete(
    '/admin/products/:id',
    requirePermission(PERMISSIONS.PRODUCTS_DELETE),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid product ID.' });
          return;
        }
        const [existing] = await db.select().from(products).where(eq(products.id, id));
        if (!existing) {
          res.status(404).json({ error: 'Product not found.' });
          return;
        }
        const [hasOrders] = await db
          .select({ id: orderItems.id })
          .from(orderItems)
          .where(eq(orderItems.productId, id))
          .limit(1);

        if (hasOrders || req.query.hard !== '1') {
          await db
            .update(products)
            .set({ active: false, updatedAt: new Date() })
            .where(eq(products.id, id));
          invalidateAllCaches();
          await writeAuditLog({
            req,
            action: 'delete',
            entityType: 'product',
            entityId: id,
            summary: `Soft-archived product "${existing.name}"`,
            beforeValues: { active: existing.active },
            afterValues: { active: false },
          });
          res.json({ mode: 'archived', id });
          return;
        }

        await db.delete(products).where(eq(products.id, id));
        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'delete',
          entityType: 'product',
          entityId: id,
          summary: `Hard-deleted product "${existing.name}" (never ordered)`,
          beforeValues: { id, name: existing.name, slug: existing.slug },
        });
        res.json({ mode: 'deleted', id });
      } catch (error) {
        console.error('DELETE /api/admin/products/:id failed:', error);
        res.status(500).json({ error: 'Failed to delete product.' });
      }
    }
  );

  router.post(
    '/admin/products/bulk-action',
    requirePermission(PERMISSIONS.PRODUCTS_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const schema = z.object({
          action: z.enum(['publish', 'unpublish', 'archive', 'reassign_category', 'export_csv']),
          ids: z.array(z.number().int().positive()).min(1),
          categoryId: z.number().int().positive().optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Invalid bulk product action.' });
          return;
        }
        const { action, ids, categoryId } = parsed.data;

        if (action === 'export_csv') {
          const prods = await db.select().from(products).where(inArray(products.id, ids));
          const vars = await db
            .select()
            .from(productVariants)
            .where(inArray(productVariants.productId, ids));
          const cats = await db.select().from(categories);
          const catSlugMap = new Map(cats.map((c) => [c.id, c.slug]));
          const prodMap = new Map(prods.map((p) => [p.id, p]));
          const csv = buildCsvDocument(
            ['sku', 'name', 'categorySlug', 'weightLabel', 'price', 'mrp', 'costPrice', 'stock', 'active'],
            vars.map((v) => {
              const p = prodMap.get(v.productId);
              return [
                v.sku,
                p?.name || '',
                p ? catSlugMap.get(p.categoryId) || '' : '',
                v.weightLabel,
                v.price,
                v.mrp,
                v.costPrice,
                v.stock,
                p?.active ? 'true' : 'false',
              ];
            })
          );
          res.json({ csv });
          return;
        }

        if (action === 'publish') {
          await db
            .update(products)
            .set({ active: true, updatedAt: new Date() })
            .where(inArray(products.id, ids));
        } else if (action === 'unpublish' || action === 'archive') {
          await db
            .update(products)
            .set({ active: false, updatedAt: new Date() })
            .where(inArray(products.id, ids));
        } else if (action === 'reassign_category') {
          if (!categoryId) {
            res.status(400).json({ error: 'Target categoryId is required.' });
            return;
          }
          await db
            .update(products)
            .set({ categoryId, updatedAt: new Date() })
            .where(inArray(products.id, ids));
        }

        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'product',
          entityId: ids.join(','),
          summary: `Bulk ${action} across ${ids.length} products`,
          afterValues: { action, ids, categoryId },
        });
        res.json({ affected: ids.length });
      } catch (error) {
        res.status(500).json({ error: 'Bulk product action failed.' });
      }
    }
  );

  router.post(
    '/admin/products/import-csv',
    requirePermission(PERMISSIONS.PRODUCTS_EDIT),
    async (req: AuthRequest, res) => {
      try {
        await ensureSeeded();
        const csvText = String(req.body?.csv || '').trim();
        const mode = req.body?.dryRun === true ? 'dry_run' : 'commit';
        if (!csvText || csvText.length > 512_000) {
          res.status(400).json({ error: 'CSV must be non-empty and under 500 KB.' });
          return;
        }

        const [existingVars, allCats] = await Promise.all([
          db.select().from(productVariants),
          db.select().from(categories),
        ]);
        const existingSkus = new Set(existingVars.map((v) => v.sku.toUpperCase()));
        const catBySlug = new Map(allCats.map((c) => [c.slug, c.id]));

        const validation = validateProductCsvBatch(
          csvText,
          existingSkus,
          new Set(catBySlug.keys())
        );

        if (validation.fatalError) {
          res.status(400).json({ error: validation.fatalError });
          return;
        }

        if (mode === 'dry_run' || validation.summary.errors > 0) {
          res.json({
            mode: 'dry_run',
            canCommit: validation.summary.errors === 0,
            ...validation,
          });
          return;
        }

        let createdCount = 0;
        let updatedCount = 0;

        await db.transaction(async (tx) => {
          for (const row of validation.rows) {
            if (!row.data) continue;
            const d = row.data;
            const existingVar = existingVars.find((v) => v.sku.toUpperCase() === d.sku);
            if (existingVar) {
              await tx
                .update(productVariants)
                .set({
                  price: d.price,
                  mrp: d.mrp,
                  costPrice: d.costPrice,
                  stock: d.stock,
                  weightLabel: d.weightLabel,
                })
                .where(eq(productVariants.id, existingVar.id));
              updatedCount++;
            } else {
              const catId = catBySlug.get(d.categorySlug) || allCats[0]?.id || 1;
              const [prod] = await tx
                .insert(products)
                .values({
                  name: sanitizePlainText(d.name),
                  nameHi: sanitizePlainText(d.nameHi),
                  slug: `${slugify(d.name)}-${Date.now().toString().slice(-4)}-${createdCount}`,
                  categoryId: catId,
                  shortDesc: sanitizePlainText(d.shortDesc),
                  description: sanitizePlainText(d.shortDesc),
                  ingredients:
                    'Seasonal harvest produce, cold-pressed mustard oil, whole spices, sea salt.',
                  nutritionInfo: {
                    servingSize: '15g',
                    calories: '42 kcal',
                    protein: '0.5g',
                    carbs: '2.4g',
                    fat: d.isOilFree ? '0.0g' : '3.2g',
                    sodium: '380mg',
                  },
                  storageTips: 'Use a clean dry spoon.',
                  shelfLife: '12 Months',
                  spiceLevel: d.spiceLevel,
                  isOilFree: d.isOilFree,
                  isJainFriendly: d.isJainFriendly,
                  gstRate: d.gstRate,
                  hsnCode: d.hsnCode,
                  tags: ['Homemade', 'CSV Import'],
                  images: ['/src/assets/images/product_mango_achar_1796205207440.jpg'],
                  seoTitle: `${d.name} | Rana Aachar`,
                  seoDescription: d.shortDesc,
                })
                .returning();
              await tx.insert(productVariants).values({
                productId: prod.id,
                weightLabel: d.weightLabel,
                sku: d.sku,
                price: d.price,
                mrp: d.mrp,
                costPrice: d.costPrice,
                stock: d.stock,
              });
              createdCount++;
            }
          }
        });

        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'product',
          entityId: 'csv-import',
          summary: `CSV product import committed: ${createdCount} created, ${updatedCount} updated`,
        });

        res.json({
          mode: 'committed',
          createdCount,
          updatedCount,
          ...validation,
        });
      } catch (error) {
        console.error('POST /api/admin/products/import-csv failed:', error);
        res.status(500).json({ error: 'CSV import failed.' });
      }
    }
  );

  // ---------- CATEGORIES ----------
  router.get('/admin/categories', requireAdmin, async (_req, res) => {
    try {
      await ensureSeeded();
      const [cats, prodCounts] = await Promise.all([
        db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id)),
        db
          .select({ categoryId: products.categoryId, count: sql<number>`count(*)::int` })
          .from(products)
          .groupBy(products.categoryId),
      ]);
      const countMap = new Map(prodCounts.map((c) => [c.categoryId, c.count]));
      res.json({
        categories: cats.map((c) => ({ ...c, productCount: countMap.get(c.id) ?? 0 })),
      });
    } catch (error) {
      res.status(500).json({ error: 'Failed to load categories.' });
    }
  });

  const categorySchema = z.object({
    name: z.string().min(2).max(100),
    nameHi: z.string().max(100).default('अचार'),
    slug: z.string().min(2).max(120).optional(),
    description: z.string().min(4).max(500),
    image: z.string().min(2),
    parentId: z.number().int().positive().nullable().optional(),
    seoTitle: z.string().max(160).optional().default(''),
    seoDescription: z.string().max(320).optional().default(''),
    showOnHome: z.boolean().default(true),
    sortOrder: z.coerce.number().int().min(0).default(10),
  });

  router.post(
    '/admin/categories',
    requirePermission(PERMISSIONS.CATEGORIES_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const parsed = categorySchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid category.' });
          return;
        }
        const safeImage = sanitizeImageUrl(parsed.data.image, { allowDataImage: true });
        if (!safeImage) {
          res.status(400).json({ error: 'Invalid category image URL.' });
          return;
        }
        const slug = parsed.data.slug ? slugify(parsed.data.slug) : slugify(parsed.data.name);
        const [created] = await db
          .insert(categories)
          .values({
            name: sanitizePlainText(parsed.data.name),
            nameHi: sanitizePlainText(parsed.data.nameHi),
            description: sanitizePlainText(parsed.data.description),
            image: safeImage,
            seoTitle: sanitizePlainText(parsed.data.seoTitle),
            seoDescription: sanitizePlainText(parsed.data.seoDescription),
            showOnHome: parsed.data.showOnHome,
            sortOrder: parsed.data.sortOrder,
            slug,
            parentId: parsed.data.parentId ?? null,
          })
          .returning();
        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'create',
          entityType: 'category',
          entityId: created.id,
          summary: `Created category "${created.name}"`,
          afterValues: created,
        });
        res.status(201).json({ category: created });
      } catch (error) {
        res.status(500).json({ error: 'Failed to create category.' });
      }
    }
  );

  router.put(
    '/admin/categories/:id',
    requirePermission(PERMISSIONS.CATEGORIES_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid category ID.' });
          return;
        }
        const parsed = categorySchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Invalid category payload.' });
          return;
        }
        const safeImage = sanitizeImageUrl(parsed.data.image, { allowDataImage: true });
        if (!safeImage) {
          res.status(400).json({ error: 'Invalid category image URL.' });
          return;
        }
        const [before] = await db.select().from(categories).where(eq(categories.id, id));
        if (!before) {
          res.status(404).json({ error: 'Category not found.' });
          return;
        }
        const [updated] = await db
          .update(categories)
          .set({
            name: sanitizePlainText(parsed.data.name),
            nameHi: sanitizePlainText(parsed.data.nameHi),
            description: sanitizePlainText(parsed.data.description),
            image: safeImage,
            seoTitle: sanitizePlainText(parsed.data.seoTitle),
            seoDescription: sanitizePlainText(parsed.data.seoDescription),
            showOnHome: parsed.data.showOnHome,
            sortOrder: parsed.data.sortOrder,
            slug: parsed.data.slug ? slugify(parsed.data.slug) : before.slug,
            parentId: parsed.data.parentId ?? null,
          })
          .where(eq(categories.id, id))
          .returning();
        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'category',
          entityId: id,
          summary: `Updated category "${updated.name}"`,
          beforeValues: before,
          afterValues: updated,
        });
        res.json({ category: updated });
      } catch (error) {
        res.status(500).json({ error: 'Failed to update category.' });
      }
    }
  );

  router.post(
    '/admin/categories/reorder',
    requirePermission(PERMISSIONS.CATEGORIES_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const orderedIds = z.array(z.number().int().positive()).parse(req.body?.orderedIds);
        await db.transaction(async (tx) => {
          for (let i = 0; i < orderedIds.length; i++) {
            await tx
              .update(categories)
              .set({ sortOrder: i + 1 })
              .where(eq(categories.id, orderedIds[i]));
          }
        });
        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'category',
          entityId: 'reorder',
          summary: `Reordered ${orderedIds.length} categories`,
        });
        res.json({ ok: true });
      } catch (error) {
        res.status(400).json({ error: 'Failed to reorder categories.' });
      }
    }
  );

  router.delete(
    '/admin/categories/:id',
    requirePermission(PERMISSIONS.CATEGORIES_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid category ID.' });
          return;
        }
        const rawReassign = req.query.reassignTo;
        const reassignTo = rawReassign !== undefined && String(rawReassign).trim() !== ''
          ? parsePositiveIntId(rawReassign)
          : null;
        if (rawReassign !== undefined && String(rawReassign).trim() !== '' && !reassignTo) {
          res.status(400).json({ error: 'Invalid target category ID for reassignment.' });
          return;
        }
        const attached = await db
          .select({ id: products.id })
          .from(products)
          .where(eq(products.categoryId, id));

        if (attached.length > 0) {
          if (!reassignTo || reassignTo === id) {
            res.status(400).json({
              error: `Cannot delete category with ${attached.length} attached product(s). Select a category to reassign them to.`,
              attachedCount: attached.length,
            });
            return;
          }
          await db
            .update(products)
            .set({ categoryId: reassignTo })
            .where(eq(products.categoryId, id));
        }

        await db.delete(categories).where(eq(categories.id, id));
        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'delete',
          entityType: 'category',
          entityId: id,
          summary: `Deleted category #${id}${reassignTo ? ` (reassigned ${attached.length} products to #${reassignTo})` : ''}`,
        });
        res.json({ deleted: true });
      } catch (error) {
        res.status(500).json({ error: 'Failed to delete category.' });
      }
    }
  );

  // ---------- COUPONS ----------
  router.get(
    '/admin/coupons',
    requirePermission(PERMISSIONS.COUPONS_EDIT),
    async (_req, res) => {
      try {
        await ensureSeeded();
        const rows = await db.select().from(coupons).orderBy(desc(coupons.id));
        res.json({ coupons: rows });
      } catch (error) {
        res.status(500).json({ error: 'Failed to load coupons.' });
      }
    }
  );

  const couponUpsertSchema = z.object({
    code: z.string().min(3).max(28),
    description: z.string().min(3).max(240),
    type: z.enum(['percentage', 'flat', 'free_shipping']),
    value: z.coerce.number().int().min(0),
    minCartValue: z.coerce.number().int().min(0).default(0),
    maxDiscount: z.coerce.number().int().positive().nullable().optional(),
    usageLimit: z.coerce.number().int().positive().default(500),
    perUserLimit: z.coerce.number().int().positive().default(1),
    firstOrderOnly: z.boolean().default(false),
    applicableCategoryIds: z.array(z.number().int().positive()).default([]),
    applicableProductIds: z.array(z.number().int().positive()).default([]),
    excludedProductIds: z.array(z.number().int().positive()).default([]),
    isPublic: z.boolean().default(true),
    startsAt: z.string().nullable().optional(),
    expiresAt: z.string().nullable().optional(),
    active: z.boolean().default(true),
  });

  router.post(
    '/admin/coupons',
    requirePermission(PERMISSIONS.COUPONS_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const parsed = couponUpsertSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid coupon.' });
          return;
        }
        const [created] = await db
          .insert(coupons)
          .values({
            ...parsed.data,
            code: parsed.data.code.toUpperCase().trim(),
            startsAt: parsed.data.startsAt ? new Date(parsed.data.startsAt) : null,
            expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
          })
          .returning();
        await writeAuditLog({
          req,
          action: 'create',
          entityType: 'coupon',
          entityId: created.id,
          summary: `Created coupon ${created.code}`,
          afterValues: created,
        });
        res.status(201).json({ coupon: created });
      } catch (error) {
        res.status(500).json({ error: 'Failed to create coupon (check unique code).' });
      }
    }
  );

  router.put(
    '/admin/coupons/:id',
    requirePermission(PERMISSIONS.COUPONS_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid coupon ID.' });
          return;
        }
        const [before] = await db.select().from(coupons).where(eq(coupons.id, id));
        if (!before) {
          res.status(404).json({ error: 'Coupon not found.' });
          return;
        }
        const parsed = couponUpsertSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Invalid coupon update.' });
          return;
        }
        const [updated] = await db
          .update(coupons)
          .set({
            ...parsed.data,
            code: parsed.data.code.toUpperCase().trim(),
            startsAt: parsed.data.startsAt ? new Date(parsed.data.startsAt) : null,
            expiresAt: parsed.data.expiresAt ? new Date(parsed.data.expiresAt) : null,
          })
          .where(eq(coupons.id, id))
          .returning();
        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'coupon',
          entityId: id,
          summary: `Updated coupon ${updated.code}`,
          beforeValues: before,
          afterValues: updated,
        });
        res.json({ coupon: updated });
      } catch (error) {
        res.status(500).json({ error: 'Failed to update coupon.' });
      }
    }
  );

  router.patch(
    '/admin/coupons/:id',
    requirePermission(PERMISSIONS.COUPONS_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid coupon ID.' });
          return;
        }
        const parsed = z.object({ active: z.boolean() }).safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Invalid coupon toggle payload.' });
          return;
        }
        const { active } = parsed.data;
        const [updated] = await db
          .update(coupons)
          .set({ active })
          .where(eq(coupons.id, id))
          .returning();
        if (!updated) {
          res.status(404).json({ error: 'Coupon not found.' });
          return;
        }
        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'coupon',
          entityId: id,
          summary: `${active ? 'Activated' : 'Paused'} coupon ${updated.code}`,
        });
        res.json({ coupon: updated });
      } catch (error) {
        res.status(500).json({ error: 'Failed to toggle coupon.' });
      }
    }
  );

  router.post(
    '/admin/coupons/:id/duplicate',
    requirePermission(PERMISSIONS.COUPONS_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid coupon ID.' });
          return;
        }
        const [src] = await db.select().from(coupons).where(eq(coupons.id, id));
        if (!src) {
          res.status(404).json({ error: 'Coupon not found.' });
          return;
        }
        const code = `${src.code}_${Date.now().toString().slice(-3)}`;
        const [created] = await db
          .insert(coupons)
          .values({
            code,
            description: `${src.description} (Copy)`,
            type: src.type,
            value: src.value,
            minCartValue: src.minCartValue,
            maxDiscount: src.maxDiscount,
            usageLimit: src.usageLimit,
            perUserLimit: src.perUserLimit,
            firstOrderOnly: src.firstOrderOnly,
            applicableCategoryIds: src.applicableCategoryIds,
            applicableProductIds: src.applicableProductIds,
            excludedProductIds: src.excludedProductIds,
            isPublic: src.isPublic,
            startsAt: src.startsAt,
            expiresAt: src.expiresAt,
            active: false,
          })
          .returning();
        res.status(201).json({ coupon: created });
      } catch (error) {
        res.status(500).json({ error: 'Failed to duplicate coupon.' });
      }
    }
  );

  router.post(
    '/admin/coupons/bulk-generate',
    requirePermission(PERMISSIONS.COUPONS_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const schema = z.object({
          prefix: z.string().min(2).max(10).default('RANA'),
          count: z.coerce.number().int().min(1).max(50).default(10),
          type: z.enum(['percentage', 'flat', 'free_shipping']).default('percentage'),
          value: z.coerce.number().int().min(1).default(15),
          minCartValue: z.coerce.number().int().min(0).default(499),
          expiresAt: z.string().nullable().optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Invalid bulk coupon specification.' });
          return;
        }
        const d = parsed.data;
        const generated = [];
        for (let i = 0; i < d.count; i++) {
          const rand = Math.random().toString(36).slice(2, 7).toUpperCase();
          const code = `${d.prefix.toUpperCase()}-${rand}`;
          const [created] = await db
            .insert(coupons)
            .values({
              code,
              description: `Bulk campaign code (${d.prefix})`,
              type: d.type,
              value: d.value,
              minCartValue: d.minCartValue,
              usageLimit: 1,
              perUserLimit: 1,
              isPublic: false,
              expiresAt: d.expiresAt ? new Date(d.expiresAt) : null,
              active: true,
            })
            .returning();
          generated.push(created);
        }
        await writeAuditLog({
          req,
          action: 'create',
          entityType: 'coupon',
          entityId: 'bulk-generate',
          summary: `Bulk-generated ${generated.length} single-use codes with prefix ${d.prefix}`,
        });
        res.status(201).json({ created: generated });
      } catch (error) {
        res.status(500).json({ error: 'Bulk coupon generation failed.' });
      }
    }
  );

  router.delete(
    '/admin/coupons/:id',
    requirePermission(PERMISSIONS.COUPONS_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid coupon ID.' });
          return;
        }
        await db.delete(coupons).where(eq(coupons.id, id));
        await writeAuditLog({
          req,
          action: 'delete',
          entityType: 'coupon',
          entityId: id,
          summary: `Deleted coupon #${id}`,
        });
        res.json({ deleted: true });
      } catch (error) {
        res.status(500).json({ error: 'Failed to delete coupon.' });
      }
    }
  );

  // ---------- CONTENT: BANNERS, HOME SECTIONS, BLOG & STATIC PAGES ----------
  router.get(
    '/admin/content',
    requirePermission(PERMISSIONS.CONTENT_EDIT),
    async (_req, res) => {
      try {
        await ensureSeeded();
        const [allBanners, allBlogs, allPages, storeCfg] = await Promise.all([
          db.select().from(banners).orderBy(asc(banners.sortOrder), asc(banners.id)),
          db.select().from(blogPosts).orderBy(desc(blogPosts.createdAt)),
          db.select().from(staticPages).orderBy(asc(staticPages.id)),
          getStoreSettings(),
        ]);
        res.json({
          banners: allBanners,
          blogs: allBlogs,
          staticPages: allPages,
          homeSections: storeCfg.homeSections ?? [],
          announcements: storeCfg.announcements ?? [],
        });
      } catch (error) {
        res.status(500).json({ error: 'Failed to load content CMS data.' });
      }
    }
  );

  const bannerSchema = z.object({
    title: z.string().min(2).max(160),
    subtitle: z.string().min(2).max(320),
    ctaLabel: z.string().min(1).max(60),
    ctaHref: z.string().min(1).max(200),
    image: z.string().min(2),
    startsAt: z.string().nullable().optional(),
    endsAt: z.string().nullable().optional(),
    active: z.boolean().default(true),
    sortOrder: z.coerce.number().int().min(0).default(1),
  });

  router.post(
    '/admin/banners',
    requirePermission(PERMISSIONS.CONTENT_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const parsed = bannerSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Invalid banner payload.' });
          return;
        }
        const safeImg = sanitizeImageUrl(parsed.data.image, { allowDataImage: true });
        if (!safeImg) {
          res.status(400).json({ error: 'Invalid banner image URL.' });
          return;
        }
        if (!isSafeRedirectTarget(parsed.data.ctaHref)) {
          res.status(400).json({ error: 'Unsafe banner CTA link target.' });
          return;
        }
        const [created] = await db
          .insert(banners)
          .values({
            title: sanitizePlainText(parsed.data.title),
            subtitle: sanitizePlainText(parsed.data.subtitle),
            ctaLabel: sanitizePlainText(parsed.data.ctaLabel),
            ctaHref: parsed.data.ctaHref.trim(),
            image: safeImg,
            active: parsed.data.active,
            sortOrder: parsed.data.sortOrder,
            startsAt: parsed.data.startsAt ? new Date(parsed.data.startsAt) : null,
            endsAt: parsed.data.endsAt ? new Date(parsed.data.endsAt) : null,
          })
          .returning();
        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'create',
          entityType: 'banner',
          entityId: created.id,
          summary: `Created hero banner "${created.title}"`,
        });
        res.status(201).json({ banner: created });
      } catch (error) {
        res.status(500).json({ error: 'Failed to create banner.' });
      }
    }
  );

  router.put(
    '/admin/banners/:id',
    requirePermission(PERMISSIONS.CONTENT_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid banner ID.' });
          return;
        }
        const parsed = bannerSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Invalid banner update.' });
          return;
        }
        const safeImg = sanitizeImageUrl(parsed.data.image, { allowDataImage: true });
        if (!safeImg) {
          res.status(400).json({ error: 'Invalid banner image URL.' });
          return;
        }
        if (!isSafeRedirectTarget(parsed.data.ctaHref)) {
          res.status(400).json({ error: 'Unsafe banner CTA link target.' });
          return;
        }
        const [updated] = await db
          .update(banners)
          .set({
            title: sanitizePlainText(parsed.data.title),
            subtitle: sanitizePlainText(parsed.data.subtitle),
            ctaLabel: sanitizePlainText(parsed.data.ctaLabel),
            ctaHref: parsed.data.ctaHref.trim(),
            image: safeImg,
            active: parsed.data.active,
            sortOrder: parsed.data.sortOrder,
            startsAt: parsed.data.startsAt ? new Date(parsed.data.startsAt) : null,
            endsAt: parsed.data.endsAt ? new Date(parsed.data.endsAt) : null,
          })
          .where(eq(banners.id, id))
          .returning();
        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'banner',
          entityId: id,
          summary: `Updated banner "${updated?.title || id}"`,
        });
        res.json({ banner: updated });
      } catch (error) {
        res.status(500).json({ error: 'Failed to update banner.' });
      }
    }
  );

  router.delete(
    '/admin/banners/:id',
    requirePermission(PERMISSIONS.CONTENT_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid banner ID.' });
          return;
        }
        await db.delete(banners).where(eq(banners.id, id));
        invalidateAllCaches();
        res.json({ deleted: true });
      } catch (error) {
        res.status(500).json({ error: 'Failed to delete banner.' });
      }
    }
  );

  router.put(
    '/admin/home-layout',
    requirePermission(PERMISSIONS.CONTENT_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const homeLayoutSchema = z.object({
          homeSections: z
            .array(
              z.object({
                id: z.string().trim().min(1).max(60),
                label: z.string().trim().min(1).max(120),
                enabled: z.boolean(),
                order: z.coerce.number().int().min(0).max(100),
              })
            )
            .max(30)
            .optional(),
          announcements: z.array(z.string().trim().min(1).max(240)).max(20).optional(),
        });
        const parsed = homeLayoutSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Invalid homepage layout payload.' });
          return;
        }
        const current = await getStoreSettings();
        const next = {
          ...current,
          ...(parsed.data.homeSections
            ? {
                homeSections: parsed.data.homeSections.map((s) => ({
                  ...s,
                  label: sanitizePlainText(s.label),
                })),
              }
            : {}),
          ...(parsed.data.announcements
            ? { announcements: parsed.data.announcements.map((a) => sanitizePlainText(a)) }
            : {}),
        };
        await db
          .insert(settings)
          .values({ key: 'store', value: next })
          .onConflictDoUpdate({
            target: settings.key,
            set: { value: next, updatedAt: new Date() },
          });
        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'settings',
          entityId: 'home-layout',
          summary: 'Updated homepage section order/toggles and announcement bar',
        });
        res.json({ ok: true });
      } catch (error) {
        res.status(500).json({ error: 'Failed to save homepage layout.' });
      }
    }
  );

  const recipeJsonSchema = z
    .object({
      prepTime: z.string().min(1),
      cookTime: z.string().min(1),
      totalTime: z.string().min(1),
      recipeYield: z.string().min(1),
      recipeCategory: z.string().min(1),
      recipeCuisine: z.string().min(1),
      ingredients: z.array(z.string()).default([]),
      instructions: z.array(z.string()).default([]),
      keywords: z.array(z.string()).optional(),
    })
    .nullable()
    .optional();

  const blogUpsertSchema = z.object({
    title: z.string().min(4).max(180),
    slug: z.string().max(200).optional(),
    excerpt: z.string().min(8).max(400),
    content: z.string().min(10),
    category: z.string().default('Craft & Heritage'),
    author: z.string().default('Rana Aachar Editorial'),
    readTime: z.string().default('4 min read'),
    coverImage: z.string().default('/src/assets/images/story_sun_curing_1796205210420.jpg'),
    ogImage: z.string().default(''),
    isFeatured: z.boolean().default(false),
    tags: z.array(z.string()).default([]),
    relatedProductSlugs: z.array(z.string()).default([]),
    recipeJson: recipeJsonSchema,
    seoTitle: z.string().max(160).default(''),
    seoDescription: z.string().max(320).default(''),
    status: z.enum(['draft', 'scheduled', 'published']).default('published'),
    scheduledAt: z.string().nullable().optional(),
  });

  router.post(
    '/admin/blog',
    requirePermission(PERMISSIONS.CONTENT_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const parsed = blogUpsertSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid blog post.' });
          return;
        }
        const d = parsed.data;
        const cleanCover = sanitizeImageUrl(d.coverImage, { allowDataImage: true });
        if (!cleanCover) {
          res.status(400).json({ error: 'Invalid blog cover image URL.' });
          return;
        }
        let cleanOg = '';
        if (d.ogImage && d.ogImage.trim()) {
          const validOg = sanitizeImageUrl(d.ogImage, { allowDataImage: true });
          if (!validOg) {
            res.status(400).json({ error: 'Invalid blog OG image URL.' });
            return;
          }
          cleanOg = validOg;
        }
        const slug = d.slug ? slugify(d.slug) : `${slugify(d.title)}-${Date.now().toString().slice(-4)}`;
        const [created] = await db
          .insert(blogPosts)
          .values({
            title: sanitizePlainText(d.title),
            slug,
            excerpt: sanitizePlainText(d.excerpt),
            content: sanitizeRichHtml(d.content),
            category: sanitizePlainText(d.category),
            author: sanitizePlainText(d.author),
            readTime: sanitizePlainText(d.readTime),
            coverImage: cleanCover,
            ogImage: cleanOg,
            isFeatured: d.isFeatured,
            tags: d.tags.map(sanitizePlainText).filter(Boolean),
            relatedProductSlugs: d.relatedProductSlugs.map(slugify).filter(Boolean),
            recipeJson: d.recipeJson ?? null,
            seoTitle: sanitizePlainText(d.seoTitle),
            seoDescription: sanitizePlainText(d.seoDescription),
            status: d.status,
            published: d.status === 'published',
            scheduledAt: d.scheduledAt ? new Date(d.scheduledAt) : null,
          })
          .returning();
        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'create',
          entityType: 'blog',
          entityId: created.id,
          summary: `Created blog post "${created.title}" (${created.status})`,
        });
        res.status(201).json({ post: created });
      } catch (error) {
        res.status(500).json({ error: 'Failed to create blog post.' });
      }
    }
  );

  router.put(
    '/admin/blog/:id',
    requirePermission(PERMISSIONS.CONTENT_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid blog post ID.' });
          return;
        }
        const parsed = blogUpsertSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Invalid blog post update.' });
          return;
        }
        const d = parsed.data;
        const cleanCover = sanitizeImageUrl(d.coverImage, { allowDataImage: true });
        if (!cleanCover) {
          res.status(400).json({ error: 'Invalid blog cover image URL.' });
          return;
        }
        let cleanOg = '';
        if (d.ogImage && d.ogImage.trim()) {
          const validOg = sanitizeImageUrl(d.ogImage, { allowDataImage: true });
          if (!validOg) {
            res.status(400).json({ error: 'Invalid blog OG image URL.' });
            return;
          }
          cleanOg = validOg;
        }
        const [updated] = await db
          .update(blogPosts)
          .set({
            title: sanitizePlainText(d.title),
            ...(d.slug ? { slug: slugify(d.slug) } : {}),
            excerpt: sanitizePlainText(d.excerpt),
            content: sanitizeRichHtml(d.content),
            category: sanitizePlainText(d.category),
            author: sanitizePlainText(d.author),
            readTime: sanitizePlainText(d.readTime),
            coverImage: cleanCover,
            ogImage: cleanOg,
            isFeatured: d.isFeatured,
            tags: d.tags.map(sanitizePlainText).filter(Boolean),
            relatedProductSlugs: d.relatedProductSlugs.map(slugify).filter(Boolean),
            recipeJson: d.recipeJson ?? null,
            seoTitle: sanitizePlainText(d.seoTitle),
            seoDescription: sanitizePlainText(d.seoDescription),
            status: d.status,
            published: d.status === 'published',
            scheduledAt: d.scheduledAt ? new Date(d.scheduledAt) : null,
            updatedAt: new Date(),
          })
          .where(eq(blogPosts.id, id))
          .returning();
        invalidateAllCaches();
        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'blog',
          entityId: id,
          summary: `Updated blog post "${updated?.title || id}"`,
        });
        res.json({ post: updated });
      } catch (error) {
        res.status(500).json({ error: 'Failed to update blog post.' });
      }
    }
  );

  router.post(
    '/admin/blog/:id/preview-token',
    requirePermission(PERMISSIONS.CONTENT_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid blog post ID.' });
          return;
        }
        const [post] = await db.select().from(blogPosts).where(eq(blogPosts.id, id));
        if (!post) {
          res.status(404).json({ error: 'Blog post not found.' });
          return;
        }
        const token = signBlogPreviewToken(post.slug);
        res.json({
          token,
          previewPath: `/blog/${post.slug}?preview=${encodeURIComponent(token)}`,
        });
      } catch {
        res.status(500).json({ error: 'Failed to issue draft preview token.' });
      }
    }
  );

  router.delete(
    '/admin/blog/:id',
    requirePermission(PERMISSIONS.CONTENT_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid blog post ID.' });
          return;
        }
        await db.delete(blogPosts).where(eq(blogPosts.id, id));
        invalidateAllCaches();
        res.json({ deleted: true });
      } catch (error) {
        res.status(500).json({ error: 'Failed to delete blog post.' });
      }
    }
  );

  router.put(
    '/admin/static-pages/:slug',
    requirePermission(PERMISSIONS.CONTENT_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const slug = String(req.params.slug);
        const schema = z.object({
          title: z.string().min(2).max(160),
          subtitle: z.string().max(320).default(''),
          heroImage: z.string().max(400).default(''),
          ogImage: z.string().max(400).default(''),
          contentHtml: z.string().default(''),
          faqItems: z
            .array(z.object({ q: z.string().min(2), a: z.string().min(2) }))
            .default([]),
          seoTitle: z.string().max(160).default(''),
          seoDescription: z.string().max(320).default(''),
          isLegalDraft: z.boolean().optional(),
          version: z.number().int().positive().optional(),
        });
        const parsed = schema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Invalid static page payload.' });
          return;
        }
        const [existing] = await db
          .select()
          .from(staticPages)
          .where(eq(staticPages.slug, slug));
        if (existing && parsed.data.version && existing.version !== parsed.data.version) {
          res.status(409).json({
            error: 'This page was modified by another admin. Reload to avoid overwriting.',
          });
          return;
        }

        const cleanHtml = sanitizeRichHtml(parsed.data.contentHtml);
        let cleanHeroImage = '';
        if (parsed.data.heroImage && parsed.data.heroImage.trim()) {
          const validHero = sanitizeImageUrl(parsed.data.heroImage, { allowDataImage: true });
          if (!validHero) {
            res.status(400).json({ error: 'Invalid static page hero image URL.' });
            return;
          }
          cleanHeroImage = validHero;
        }
        let cleanOgImage = '';
        if (parsed.data.ogImage && parsed.data.ogImage.trim()) {
          const validOg = sanitizeImageUrl(parsed.data.ogImage, { allowDataImage: true });
          if (!validOg) {
            res.status(400).json({ error: 'Invalid static page OG image URL.' });
            return;
          }
          cleanOgImage = validOg;
        }
        const nextVersion = (existing?.version ?? 0) + 1;
        const now = new Date();

        const [saved] = await db
          .insert(staticPages)
          .values({
            slug,
            title: sanitizePlainText(parsed.data.title),
            subtitle: sanitizePlainText(parsed.data.subtitle),
            heroImage: cleanHeroImage,
            ogImage: cleanOgImage,
            contentHtml: cleanHtml,
            faqItems: parsed.data.faqItems.map((f) => ({
              q: sanitizePlainText(f.q),
              a: sanitizePlainText(f.a),
            })),
            seoTitle: sanitizePlainText(parsed.data.seoTitle),
            seoDescription: sanitizePlainText(parsed.data.seoDescription),
            isLegalDraft: parsed.data.isLegalDraft ?? existing?.isLegalDraft ?? false,
            lastReviewedAt: now,
            updatedBy: req.authUser?.name || req.authUser?.email || 'Admin',
            version: nextVersion,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: staticPages.slug,
            set: {
              title: sanitizePlainText(parsed.data.title),
              subtitle: sanitizePlainText(parsed.data.subtitle),
              ...(cleanHeroImage ? { heroImage: cleanHeroImage } : {}),
              ...(cleanOgImage ? { ogImage: cleanOgImage } : {}),
              contentHtml: cleanHtml,
              faqItems: parsed.data.faqItems.map((f) => ({
                q: sanitizePlainText(f.q),
                a: sanitizePlainText(f.a),
              })),
              seoTitle: sanitizePlainText(parsed.data.seoTitle),
              seoDescription: sanitizePlainText(parsed.data.seoDescription),
              ...(typeof parsed.data.isLegalDraft === 'boolean'
                ? { isLegalDraft: parsed.data.isLegalDraft }
                : {}),
              lastReviewedAt: now,
              updatedBy: req.authUser?.name || req.authUser?.email || 'Admin',
              version: nextVersion,
              updatedAt: now,
            },
          })
          .returning();

        await writeAuditLog({
          req,
          action: 'update',
          entityType: 'static_page',
          entityId: slug,
          summary: `Updated CMS page "${slug}" (v${nextVersion})`,
        });

        res.json({ page: saved });
      } catch (error) {
        res.status(500).json({ error: 'Failed to update CMS page.' });
      }
    }
  );

  // ---------- Phase 9: URL Redirects Management ----------
  router.get(
    '/admin/redirects',
    requirePermission(PERMISSIONS.CONTENT_EDIT),
    async (_req, res) => {
      try {
        const list = await db.select().from(redirects).orderBy(desc(redirects.createdAt));
        res.json({ redirects: list });
      } catch {
        res.status(500).json({ error: 'Failed to load URL redirects.' });
      }
    }
  );

  const redirectCreateSchema = z.object({
    sourcePath: z.string().trim().min(1).max(240),
    destinationPath: z.string().trim().min(1).max(240),
    statusCode: z.coerce.number().int().refine((v) => v === 301 || v === 302).default(301),
    active: z.boolean().default(true),
    note: z.string().max(200).default(''),
  });

  router.post(
    '/admin/redirects',
    requirePermission(PERMISSIONS.CONTENT_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const parsed = redirectCreateSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid redirect rule.' });
          return;
        }
        const source = parsed.data.sourcePath.startsWith('/')
          ? parsed.data.sourcePath
          : `/${parsed.data.sourcePath}`;
        const rawDest = parsed.data.destinationPath;
        const dest =
          rawDest.startsWith('/') || /^https?:\/\//i.test(rawDest) ? rawDest : `/${rawDest}`;
        if (!isSafeRedirectTarget(source) || !isSafeRedirectTarget(dest)) {
          res.status(400).json({ error: 'Invalid redirect source or destination path.' });
          return;
        }
        if (source === dest) {
          res.status(400).json({ error: 'Source and destination paths cannot be identical.' });
          return;
        }
        const [created] = await db
          .insert(redirects)
          .values({
            sourcePath: source,
            destinationPath: dest,
            statusCode: parsed.data.statusCode,
            active: parsed.data.active,
            note: sanitizePlainText(parsed.data.note),
          })
          .returning();
        await writeAuditLog({
          req,
          action: 'create',
          entityType: 'settings',
          entityId: `redirect-${created.id}`,
          summary: `Added ${created.statusCode} redirect ${created.sourcePath} -> ${created.destinationPath}`,
        });
        res.status(201).json({ redirect: created });
      } catch (error) {
        res.status(400).json({ error: 'Redirect source path already exists or could not be saved.' });
      }
    }
  );

  router.patch(
    '/admin/redirects/:id',
    requirePermission(PERMISSIONS.CONTENT_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid redirect ID.' });
          return;
        }
        const patchSchema = z.object({
          active: z.boolean().optional(),
          destinationPath: z.string().trim().min(1).max(240).optional(),
        });
        const parsed = patchSchema.safeParse(req.body);
        if (!parsed.success) {
          res.status(400).json({ error: 'Invalid redirect update payload.' });
          return;
        }
        let cleanDest: string | undefined;
        if (parsed.data.destinationPath !== undefined) {
          const raw = parsed.data.destinationPath;
          cleanDest = raw.startsWith('/') || /^https?:\/\//i.test(raw) ? raw : `/${raw}`;
          if (!isSafeRedirectTarget(cleanDest)) {
            res.status(400).json({ error: 'Unsafe destination redirect URL.' });
            return;
          }
        }
        const [updated] = await db
          .update(redirects)
          .set({
            ...(typeof parsed.data.active === 'boolean' ? { active: parsed.data.active } : {}),
            ...(cleanDest !== undefined ? { destinationPath: cleanDest } : {}),
            updatedAt: new Date(),
          })
          .where(eq(redirects.id, id))
          .returning();
        if (!updated) {
          res.status(404).json({ error: 'Redirect not found.' });
          return;
        }
        res.json({ redirect: updated });
      } catch {
        res.status(500).json({ error: 'Failed to update redirect.' });
      }
    }
  );

  router.delete(
    '/admin/redirects/:id',
    requirePermission(PERMISSIONS.CONTENT_EDIT),
    async (req: AuthRequest, res) => {
      try {
        const id = parsePositiveIntId(req.params.id);
        if (!id) {
          res.status(400).json({ error: 'Invalid redirect ID.' });
          return;
        }
        await db.delete(redirects).where(eq(redirects.id, id));
        res.json({ deleted: true });
      } catch {
        res.status(500).json({ error: 'Failed to delete redirect.' });
      }
    }
  );

  // ---------- Phase 9: Newsletter Subscribers & CSV Export ----------
  router.get(
    '/admin/subscribers',
    requirePermission(PERMISSIONS.CONTENT_EDIT),
    async (req, res) => {
      try {
        const list = await db.select().from(subscribers).orderBy(desc(subscribers.createdAt));
        if (String(req.query.format || '').toLowerCase() === 'csv') {
          const csv = buildCsvDocument(
            ['ID', 'Email', 'Name', 'Status', 'Source', 'Consent Timestamp', 'Confirmed At', 'Preferences'],
            list.map((s) => [
              s.id,
              s.email,
              s.name,
              s.status,
              s.source,
              s.consentTimestamp.toISOString(),
              s.confirmedAt ? s.confirmedAt.toISOString() : '',
              JSON.stringify(s.preferences),
            ])
          );
          res.setHeader('Content-Disposition', 'attachment; filename="rana-aachar-subscribers.csv"');
          res.type('text/csv; charset=utf-8').send(csv);
          return;
        }
        res.json({
          subscribers: list.map((s) => ({
            id: s.id,
            email: s.email,
            name: s.name,
            status: s.status,
            source: s.source,
            consentGiven: s.consentGiven,
            consentTimestamp: s.consentTimestamp,
            confirmedAt: s.confirmedAt,
            unsubscribedAt: s.unsubscribedAt,
            preferences: s.preferences,
            createdAt: s.createdAt,
          })),
        });
      } catch {
        res.status(500).json({ error: 'Failed to load newsletter subscribers.' });
      }
    }
  );

  return router;
}
