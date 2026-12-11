import { z } from 'zod';
import { strongPasswordSchema } from './auth.ts';

export function normalizeIndianPhone(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) {
    return digits.slice(2);
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    return digits.slice(1);
  }
  return digits;
}

export const indianPhoneSchema = z
  .string()
  .trim()
  .transform(normalizeIndianPhone)
  .refine((val) => /^[6-9]\d{9}$/.test(val), {
    message: 'Enter a valid 10-digit Indian mobile number starting with 6-9.',
  });

export const pincodeSchema = z
  .string()
  .trim()
  .regex(/^\d{6}$/, 'Enter a valid 6-digit Indian pincode.');

export const gstinSchema = z
  .string()
  .trim()
  .transform((val) => val.toUpperCase())
  .refine(
    (val) =>
      val === '' ||
      /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/.test(val),
    {
      message: 'Enter a valid 15-character GSTIN (e.g. 08AABCR4921M1Z5) or leave blank.',
    }
  );

export const checkoutAddressSchema = z.object({
  fullName: z.string().trim().min(2, 'Recipient name must be at least 2 characters.').max(100),
  phone: indianPhoneSchema,
  line1: z.string().trim().min(4, 'House / Flat / Street address is required.').max(200),
  line2: z.string().trim().max(200).optional().default(''),
  landmark: z.string().trim().max(150).optional().default(''),
  city: z.string().trim().min(2, 'City is required.').max(100),
  state: z.string().trim().min(2, 'State is required.').max(100),
  pincode: pincodeSchema,
  country: z.string().trim().min(2).max(60).optional().default('India'),
});

export const checkoutItemInputSchema = z.object({
  productId: z.coerce.number().int().positive(),
  variantId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().min(1).max(10),
});

export const checkoutRequestSchema = z
  .object({
    idempotencyKey: z
      .string()
      .trim()
      .min(8, 'Missing idempotency key.')
      .max(120),
    customerName: z.string().trim().min(2, 'Full name is required.').max(100),
    customerEmail: z.string().trim().email('Enter a valid email address.').max(160),
    customerPhone: indianPhoneSchema,
    whatsappOptIn: z.boolean().optional().default(false),
    shippingAddress: checkoutAddressSchema,
    billingSameAsShipping: z.boolean().default(true),
    billingAddress: checkoutAddressSchema.optional().nullable(),
    buyerGstin: gstinSchema.optional().default(''),
    shippingMethod: z.enum(['standard', 'express']).default('standard'),
    paymentMethod: z.enum(['razorpay', 'cod']).default('razorpay'),
    couponCode: z.string().trim().max(40).optional().nullable(),
    giftMessage: z.string().trim().max(240).optional().default(''),
    hidePricesOnPackingSlip: z.boolean().optional().default(false),
    orderNotes: z.string().trim().max(300).optional().default(''),
    saveAddress: z.boolean().optional().default(false),
    termsAccepted: z.literal(true, {
      error: 'Please accept the Terms & Refund Policy before placing your order.',
    }),
    items: z.array(checkoutItemInputSchema).max(50).optional().default([]),
  })
  .superRefine((data, ctx) => {
    if (!data.billingSameAsShipping && !data.billingAddress) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['billingAddress'],
        message: 'Billing address is required when different from delivery address.',
      });
    }
  });

export const verifyPaymentSchema = z.object({
  orderNumber: z.string().trim().min(4).max(40),
  razorpayOrderId: z.string().trim().min(4).max(100),
  razorpayPaymentId: z.string().trim().min(4).max(100),
  razorpaySignature: z.string().trim().min(10).max(200),
  method: z.string().trim().max(40).optional().default('upi'),
  guestToken: z.string().trim().optional(),
});

export const paymentFailedSchema = z.object({
  orderNumber: z.string().trim().min(4).max(40),
  failureCode: z.string().trim().max(80).optional().default('PAYMENT_FAILED'),
  failureReason: z.string().trim().max(300).optional().default('Payment cancelled or declined.'),
  guestToken: z.string().trim().optional(),
});

export const cancelOrderSchema = z.object({
  reason: z.string().trim().min(3, 'Please provide a brief reason.').max(300).optional().default('Customer requested cancellation'),
  guestToken: z.string().trim().optional(),
});

export const adminRefundSchema = z.object({
  amountRupees: z.coerce.number().positive().optional(),
  reason: z.string().trim().min(3).max(300).optional().default('Customer refund issued by Rana Aachar'),
});

export const guestRegisterAfterOrderSchema = z.object({
  password: strongPasswordSchema,
  guestToken: z.string().trim().min(10),
});
