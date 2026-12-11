import { z } from 'zod';
import { DEFAULT_MAX_QTY_PER_ORDER } from '../pricing/engine';

export const cartItemPayloadSchema = z.object({
  productId: z.number().int().positive(),
  variantId: z.number().int().positive(),
  quantity: z.number().int().min(1).max(DEFAULT_MAX_QTY_PER_ORDER).default(1),
});

export const updateCartQtySchema = z.object({
  quantity: z.number().int().min(0).max(DEFAULT_MAX_QTY_PER_ORDER),
  nextVariantId: z.number().int().positive().optional(),
});

export const mergeCartSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        variantId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(50),
      })
    )
    .max(50)
    .default([]),
  couponCode: z.string().max(40).nullable().optional(),
  giftWrap: z.boolean().optional(),
  giftMessage: z.string().max(300).nullable().optional(),
  orderNote: z.string().max(400).nullable().optional(),
});

export const applyCouponSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, 'Please enter a coupon code.')
    .max(32, 'Coupon code is too long.'),
});

export const validateCouponApiSchema = z.object({
  code: z.string().trim().min(1, 'Please enter a coupon code.').max(32),
  subtotal: z.number().nonnegative().optional(),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive().optional(),
        variantId: z.number().int().positive().optional(),
        quantity: z.number().int().min(1).max(50),
      })
    )
    .optional(),
  email: z.string().email().optional(),
});

export const cartOptionsSchema = z.object({
  giftWrap: z.boolean().optional(),
  giftMessage: z.string().max(300).nullable().optional(),
  orderNote: z.string().max(400).nullable().optional(),
  email: z.string().email().nullable().optional(),
});

export const estimateShippingSchema = z.object({
  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter a valid 6-digit Indian pincode'),
  shippingMethod: z.enum(['standard', 'express']).default('standard'),
  paymentMethod: z.enum(['razorpay', 'cod']).default('razorpay'),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        variantId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(50),
      })
    )
    .optional(),
  couponCode: z.string().max(32).nullable().optional(),
});

export const wishlistToggleSchema = z.object({
  productId: z.number().int().positive(),
  addedPrice: z.number().int().positive().optional(),
});

export const wishlistMergeSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        addedPrice: z.number().int().positive().optional(),
      })
    )
    .max(100)
    .default([]),
});
