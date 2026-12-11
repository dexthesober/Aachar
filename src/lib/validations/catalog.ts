import { z } from 'zod';

export const SHOP_SORT_VALUES = [
  'popularity',
  'newest',
  'price-asc',
  'price-desc',
  'rating',
] as const;

export type ShopSortValue = (typeof SHOP_SORT_VALUES)[number];

export const shopQuerySchema = z.object({
  category: z.string().max(240).optional().default(''),
  minPrice: z.coerce.number().int().min(0).max(50000).optional(),
  maxPrice: z.coerce.number().int().min(0).max(50000).optional(),
  spice: z.string().max(120).optional().default(''),
  weight: z.string().max(120).optional().default(''),
  oilFree: z.enum(['true', 'false', '1', '0']).optional(),
  vegOnly: z.enum(['true', 'false', '1', '0']).optional(),
  jain: z.enum(['true', 'false', '1', '0']).optional(),
  inStock: z.enum(['true', 'false', '1', '0']).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  sort: z
    .enum(['popularity', 'newest', 'price-asc', 'price-desc', 'rating', 'featured', 'bestsellers'])
    .optional()
    .default('popularity'),
  page: z.coerce.number().int().min(1).max(200).optional().default(1),
  limit: z.coerce.number().int().min(1).max(48).optional().default(12),
  q: z.string().max(120).optional().default(''),
});

export const searchQuerySchema = shopQuerySchema.extend({
  q: z.string().max(120).optional().default(''),
});

export const suggestQuerySchema = z.object({
  q: z.string().max(100).optional().default(''),
  limit: z.coerce.number().int().min(1).max(12).optional().default(6),
});

export const pincodeCheckSchema = z.object({
  pincode: z
    .string()
    .trim()
    .regex(/^[1-9]\d{5}$/, 'Please enter a valid 6-digit Indian pincode.'),
});

const safeImageUrlSchema = z
  .string()
  .trim()
  .max(600000)
  .refine(
    (val) =>
      val === '' ||
      val.startsWith('https://') ||
      val.startsWith('/') ||
      val.startsWith('data:image/jpeg;base64,') ||
      val.startsWith('data:image/png;base64,') ||
      val.startsWith('data:image/webp;base64,'),
    'Only HTTPS URLs or JPEG/PNG/WebP images are permitted.'
  );

export const reviewSubmitSchema = z.object({
  authorName: z.string().trim().min(2, 'Enter your name (2+ characters).').max(80),
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().min(3, 'Headline must be at least 3 characters.').max(120),
  comment: z.string().trim().min(10, 'Share at least 10 characters of feedback.').max(1200),
  photos: z.array(safeImageUrlSchema).max(3, 'Maximum 3 photos allowed.').optional().default([]),
  photoUrl: safeImageUrlSchema.optional().default(''),
});

export const notifyStockSchema = z.object({
  productId: z.coerce.number().int().positive(),
  variantId: z.coerce.number().int().positive(),
  email: z.string().trim().email('Please enter a valid email address.').max(160),
});
