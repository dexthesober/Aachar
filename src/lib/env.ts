import crypto from 'node:crypto';
import { z } from 'zod';

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(3000),
  APP_URL: z.string().trim().optional().default(''),
  DATABASE_URL: z.string().trim().optional().default(''),
  AUTH_SECRET: z.string().trim().optional().default(''),
  SESSION_SECRET: z.string().trim().optional().default(''),
  RAZORPAY_KEY_ID: z.string().trim().optional().default(''),
  RAZORPAY_KEY_SECRET: z.string().trim().optional().default(''),
  RAZORPAY_WEBHOOK_SECRET: z.string().trim().optional().default(''),
  RECONCILE_CRON_SECRET: z.string().trim().optional().default(''),
  RESEND_API_KEY: z.string().trim().optional().default(''),
  RESEND_FROM_EMAIL: z
    .string()
    .trim()
    .optional()
    .default('Rana Aachar <orders@ranaaachar.in>'),
  REPLY_TO_EMAIL: z.string().trim().optional().default('namaste@ranaaachar.in'),
  ORDER_NOTIFICATION_EMAIL: z.string().trim().optional().default('kitchen@ranaaachar.in'),
  ATTACH_INVOICE_PDF: z
    .string()
    .trim()
    .optional()
    .default('true')
    .transform((v) => v !== 'false' && v !== '0'),
  BUSINESS_LEGAL_NAME: z
    .string()
    .trim()
    .optional()
    .default('Rana Aachar Foods Pvt. Ltd.'),
  BUSINESS_GSTIN: z
    .string()
    .trim()
    .optional()
    .default('08AABCR4921M1Z5'),
  BUSINESS_FSSAI: z.string().trim().optional().default('12224027000814'),
  BUSINESS_ADDRESS: z
    .string()
    .trim()
    .optional()
    .default('B-42, Heritage Spice Courtyard, C-Scheme, Jaipur, Rajasthan 302001'),
  BUSINESS_STATE: z.string().trim().optional().default('Rajasthan'),
  BUSINESS_STATE_CODE: z.string().trim().optional().default('08'),
  WHATSAPP_SUPPORT_NUMBER: z.string().trim().optional().default('+919829044112'),
  GOOGLE_CLIENT_ID: z.string().trim().optional().default(''),
  GOOGLE_CLIENT_SECRET: z.string().trim().optional().default(''),
  UPSTASH_REDIS_REST_URL: z.string().trim().optional().default(''),
  UPSTASH_REDIS_REST_TOKEN: z.string().trim().optional().default(''),
  SMS_PROVIDER_KEY: z.string().trim().optional().default(''),
  SMS_SENDER_ID: z.string().trim().optional().default('RANACH'),
  WHATSAPP_API_KEY: z.string().trim().optional().default(''),
  ADMIN_PASSCODE: z.string().trim().optional().default(''),
  CLOUDINARY_CLOUD_NAME: z.string().trim().optional().default(''),
  CLOUDINARY_API_KEY: z.string().trim().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().trim().optional().default(''),
  SHIPROCKET_EMAIL: z.string().trim().optional().default(''),
  SHIPROCKET_PASSWORD: z.string().trim().optional().default(''),
  VITE_SITE_URL: z.string().trim().optional().default(''),
  GOOGLE_SITE_VERIFICATION: z.string().trim().optional().default(''),
  BING_SITE_VERIFICATION: z.string().trim().optional().default(''),
  CRON_SECRET: z.string().trim().optional().default(''),
  SENTRY_DSN: z.string().trim().optional().default(''),
  VITE_SENTRY_DSN: z.string().trim().optional().default(''),
  TURNSTILE_SECRET_KEY: z.string().trim().optional().default(''),
  VITE_TURNSTILE_SITE_KEY: z.string().trim().optional().default(''),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

let cachedEnv: ServerEnv | null = null;
const ephemeralFallbackSecret = crypto.randomBytes(32).toString('hex');

export function getServerEnv(): ServerEnv {
  if (cachedEnv) return cachedEnv;
  const parsed = serverEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    console.warn('Server environment validation warning:', parsed.error.flatten().fieldErrors);
    cachedEnv = serverEnvSchema.parse({});
  } else {
    cachedEnv = parsed.data;
  }
  return cachedEnv;
}

export function resetServerEnvCache(): void {
  cachedEnv = null;
}

export function getAuthSecret(): string {
  const env = getServerEnv();
  return (
    env.AUTH_SECRET ||
    env.SESSION_SECRET ||
    env.RAZORPAY_KEY_SECRET ||
    ephemeralFallbackSecret
  );
}

export function getCronSecret(env: ServerEnv = getServerEnv()): string {
  return env.CRON_SECRET || env.RECONCILE_CRON_SECRET || '';
}

export function validateProductionEnv(rawEnv: NodeJS.ProcessEnv = process.env): {
  ok: boolean;
  missing: string[];
  warnings: string[];
} {
  const env = serverEnvSchema.safeParse(rawEnv);
  const parsed = env.success ? env.data : serverEnvSchema.parse({});
  const missing: string[] = [];
  const warnings: string[] = [];

  if (parsed.NODE_ENV === 'production') {
    if (!parsed.AUTH_SECRET && !parsed.SESSION_SECRET) {
      missing.push('AUTH_SECRET (or SESSION_SECRET)');
    }
    if (!parsed.DATABASE_URL && (!rawEnv.SQL_HOST || !rawEnv.SQL_USER || !rawEnv.SQL_DB_NAME)) {
      missing.push('DATABASE_URL (or SQL_HOST/SQL_USER/SQL_DB_NAME)');
    }
    if (!parsed.RAZORPAY_KEY_ID || !parsed.RAZORPAY_KEY_SECRET) {
      warnings.push('RAZORPAY_KEY_ID/RAZORPAY_KEY_SECRET not configured — online payments will reject live capture.');
    }
    if (!parsed.RAZORPAY_WEBHOOK_SECRET) {
      missing.push('RAZORPAY_WEBHOOK_SECRET');
    }
    if (!parsed.CRON_SECRET && !parsed.RECONCILE_CRON_SECRET) {
      missing.push('CRON_SECRET (or RECONCILE_CRON_SECRET)');
    }
    if (!parsed.RESEND_API_KEY) {
      warnings.push('RESEND_API_KEY unset — transactional emails will log rather than send.');
    }
    if (!parsed.SENTRY_DSN) {
      warnings.push('SENTRY_DSN unset — error monitoring falls back to structured JSON stdout logs.');
    }
  }

  return {
    ok: missing.length === 0,
    missing,
    warnings,
  };
}

export function getPublicAppBaseUrl(requestOrigin?: string): string {
  const env = getServerEnv();
  if (env.APP_URL) return env.APP_URL.replace(/\/+$/, '');
  if (requestOrigin) return requestOrigin.replace(/\/+$/, '');
  return `http://localhost:${env.PORT}`;
}
