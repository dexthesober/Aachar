import { z } from 'zod';
import { validatePasswordPolicy } from '../auth/password-policy.ts';

export function cleanIndianMobile(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
}

export const indianPhoneOptionalSchema = z
  .string()
  .trim()
  .optional()
  .default('')
  .transform((val) => (val ? cleanIndianMobile(val) : ''))
  .refine((val) => val === '' || /^[6-9]\d{9}$/.test(val), {
    message: 'Enter a valid 10-digit Indian mobile number starting with 6–9.',
  });

export const indianPhoneRequiredSchema = z
  .string()
  .trim()
  .transform((val) => cleanIndianMobile(val))
  .refine((val) => /^[6-9]\d{9}$/.test(val), {
    message: 'Enter a valid 10-digit Indian mobile number starting with 6–9.',
  });

export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(100, 'Password must not exceed 100 characters.')
  .superRefine((val, ctx) => {
    const check = validatePasswordPolicy(val);
    if (!check.ok && check.error) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: check.error,
      });
    }
  });

export const registerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Full name must be at least 2 characters.')
      .max(80, 'Full name must be under 80 characters.'),
    email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
    phone: indianPhoneOptionalSchema,
    password: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password.'),
    acceptTerms: z
      .boolean()
      .refine((v) => v === true, 'Please accept the Terms & Privacy Policy to continue.'),
  })
  .refine((data) => data.password === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
  password: z.string().min(1, 'Password is required.'),
  rememberMe: z.boolean().optional().default(false),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email address.'),
});

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(8, 'Reset token is missing or invalid.'),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export const sendPhoneOtpSchema = z.object({
  phone: indianPhoneRequiredSchema,
});

export const verifyPhoneOtpSchema = z.object({
  phone: indianPhoneRequiredSchema,
  otp: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter the 6-digit OTP code.'),
});

export const profileUpdateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters.')
    .max(80, 'Name must be under 80 characters.'),
  phone: indianPhoneOptionalSchema,
  birthday: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v ? v : null))
    .refine((v) => !v || /^\d{4}-\d{2}-\d{2}$/.test(v), {
      message: 'Birthday must follow YYYY-MM-DD format.',
    }),
  avatarUrl: z
    .string()
    .trim()
    .optional()
    .nullable()
    .transform((v) => (v ? v : null))
    .refine(
      (v) =>
        !v ||
        v.startsWith('https://') ||
        (v.startsWith('/') && !v.startsWith('//')),
      { message: 'Avatar must be a valid HTTPS image URL.' }
    ),
});

export const changeEmailSchema = z.object({
  newEmail: z.string().trim().toLowerCase().email('Enter a valid new email address.'),
  currentPassword: z.string().optional().default(''),
});

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Enter your current password.'),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password.'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    path: ['confirmPassword'],
    message: 'New passwords do not match.',
  });

export const notificationPrefsSchema = z.object({
  orderUpdates: z.boolean(),
  offers: z.boolean(),
  whatsappOptIn: z.boolean(),
});

export const indianAddressSchema = z.object({
  label: z.string().trim().min(2, 'Label is required').max(30).default('Home'),
  addressType: z.enum(['home', 'work', 'other']).default('home'),
  fullName: z.string().trim().min(2, 'Recipient full name is required').max(80),
  phone: indianPhoneRequiredSchema,
  line1: z.string().trim().min(5, 'House/flat & street address is required').max(180),
  line2: z.string().trim().max(140).optional().default(''),
  landmark: z.string().trim().max(100).optional().default(''),
  pincode: z
    .string()
    .trim()
    .regex(/^\d{6}$/, 'Enter a valid 6-digit Indian pincode.'),
  city: z.string().trim().min(2, 'City is required').max(80),
  state: z.string().trim().min(2, 'State is required').max(80),
  country: z.string().trim().min(2).max(60).default('India'),
  isDefault: z.boolean().optional().default(false),
});

export const accountReviewUpdateSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  title: z.string().trim().min(3, 'Review headline is required').max(120),
  comment: z.string().trim().min(10, 'Write at least 10 characters').max(1200),
});

export const orderReturnRequestSchema = z.object({
  reason: z.enum([
    'damaged_jar',
    'leakage_transit',
    'wrong_item',
    'quality_concern',
    'quality_issue',
    'missing_item',
  ]),
  details: z
    .string()
    .trim()
    .min(10, 'Please share a brief description so our Jaipur kitchen team can help.')
    .max(1000),
  photos: z
    .array(
      z
        .string()
        .trim()
        .max(2_000_000)
        .refine(
          (v) =>
            v.startsWith('https://') ||
            (v.startsWith('/') && !v.startsWith('//')) ||
            /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(v),
          {
            message: 'Invalid return photo URL (JPEG, PNG, WebP, or HTTPS URLs only).',
          }
        )
    )
    .max(3, 'Upload up to 3 photos.')
    .optional()
    .default([]),
});

export const deleteAccountSchema = z.object({
  confirmationText: z
    .string()
    .trim()
    .refine((v) => v === 'DELETE', 'Type DELETE to confirm account deletion.'),
  password: z.string().optional().default(''),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;
export type IndianAddressInput = z.infer<typeof indianAddressSchema>;
