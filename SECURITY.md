# Security Policy — Rana Aachar

## Overview
Rana Aachar enforces defense-in-depth security controls across authentication, checkout and Razorpay payments, role-based admin access control (RBAC), storefront content sanitization, privacy compliance, and automated scheduled jobs.

## Implemented Controls

### 1. Authentication & Session Hygiene
- **Database-Backed Sessions**: `ras_*` session tokens are stored SHA-256 hashed (`sessions.tokenHash`), supporting per-device revocation, sign-out everywhere (`POST /api/auth/logout-all`), and bounded TTL (`24h` standard / `30d` remember-me).
- **Token Version Revocation**: Password resets and sign-out-all actions increment `users.tokenVersion` so legacy HMAC tokens (`ra.*`) are invalidated immediately alongside database sessions.
- **Constant-Time Verification & Brute-Force Protection**: Login performs constant-time scrypt password verification before inspecting account lock/suspension status to prevent email enumeration, enforces per-account lockouts (`5` failed attempts -> `15m` lock), and rate-limits auth/OTP/reset routes via bounded `InMemoryRateLimiter` (`10,000` bucket cap) or distributed `UpstashRedisRateLimiter` (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`).
- **Sensitive Action Re-Authentication**: Refunds, staff invites/role updates/force-logout, store settings edits, and customer DPDP anonymization require `verifyActorReauthPassword` (current password proof or a fresh <= 15-minute session for passwordless OAuth/OTP accounts).
- **HTTPS-Aware Cookies**: `rana_session` and `rana_guest_cart` cookies set `httpOnly`, `SameSite=None; Secure; Partitioned` on HTTPS (`SameSite=Lax` on local HTTP).

### 2. Authorization & Cross-Account Protection (RBAC + Ownership)
- **Strict Permission Guards**: Every `/api/admin/*` route independently verifies authentication, role (`super_admin` / `staff`), and fine-grained permission (`requirePermission(...)`). Global admin search (`GET /api/admin/search`) filters orders, products, and customers by caller permissions, and `GET /api/admin/settings` requires `settings.edit`.
- **Route Parameter & Object Ownership Validation**: All numeric route/query IDs validate through `parsePositiveIntId` (`400` on malformed values). Customer orders, return claims, addresses, wishlists, reviews, and invoices enforce `userId` ownership (`404` for unauthorized orders).
- **Scoped Guest Order Access**: Guest order tracking, summary PDFs, cancellations, payment retries, and post-order account conversion require an expiring HMAC token bound to the order number (`X-Guest-Order-Token` / `verifyGuestOrderToken`).
- **Authenticated AI & Newsletter Controls**: `POST /api/genie/session` requires `requireAuth` and rate limiting; `POST /api/newsletter/unsubscribe` requires either a cryptographic unsubscribe token or matching signed-in user email.

### 3. Cross-Site, Origin & Redirect Protection
- **CSRF Origin Validation**: `passesCookieCsrfCheck` validates `Origin` and `Referer` against the request host on cookie-authenticated mutations.
- **Origin-Locked CORS**: `apiCorsMiddleware` allows only configured application origins (`APP_URL`, `VITE_SITE_URL`, request host, and `localhost:3000` outside production), never returning wildcard `*` on `/api/*`.
- **Safe Redirect & Image URL Validation**: Callback URLs (`validateCallbackUrl`), banners (`ctaHref`), and SEO redirect targets (`isSafeRedirectTarget`) reject protocol-relative `//`, carriage returns, and unsafe schemes. Product, category, banner, blog, static page, profile avatar, and return photo image URLs validate via `sanitizeImageUrl` (blocking `javascript:`, `vbscript:`, and SVG data URIs).

### 4. Input Validation, Output Sanitation & Query Safety
- **Schema Validation**: All storefront, checkout, customer account, admin settings, shipping zone, manual order, order notes, coupon, home-layout, and redirect mutations validate payloads through `zod` with length and numeric bounds.
- **Rich Text, Email, CSV & PDF Safety**:
  - `sanitizeRichHtml` neutralizes `<script>`, `<style>`, `<iframe>`, `<object>`, `<embed>`, `<svg>`, `<math>`, `<base>`, `<meta>`, `<link>`, `<template>`, and malformed slash/whitespace variants.
  - Email templates HTML-escape interpolated user fields via `escapeHtml`; structured data uses `serializeSafeJsonLd`.
  - CSV exports (`buildCsvDocument`) escape formula-triggering prefixes (`=`, `+`, `-`, `@`, tab, CR) inside `escapeCsvCell`; GST tax invoices strip PDF control characters (`sanitizePdfText`).
- **Parameterized Queries & Concurrency Locks**: All SQL queries run via Drizzle ORM bound parameters with row-level `FOR UPDATE` locks and conditional stock updates on checkout, inventory adjustments, manual orders, refunds, and coupon redemptions.

### 5. Payments, Webhooks & Fail-Closed Production Config
- **Fail-Closed Verification (`NODE_ENV=production`)**:
  - `POST /api/orders/verify-payment` returns `503` if `RAZORPAY_KEY_SECRET` is unset in production and verifies HMAC-SHA256 signatures, currency (`INR`), and integer paise totals.
  - `POST /api/webhooks/razorpay` and `POST /api/payments/razorpay/webhook` return `503` if `RAZORPAY_WEBHOOK_SECRET` is unset in production, verify `X-Razorpay-Signature` against raw request bytes (`express.raw`), and deduplicate events atomically in `razorpay_webhook_events`.
  - Checkout idempotency keys are scoped by authenticated `userId` or guest email (`409` on cross-owner reuse).

### 6. Security Headers, Telemetry & Cron Security
- `X-Powered-By` is disabled; responses enforce strict `Content-Security-Policy` (`object-src 'none'`, `base-uri 'self'`, `form-action 'self'`, `upgrade-insecure-requests` in production), `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `X-Robots-Tag: noindex, nofollow` on private routes.
- Optional Cloudflare Turnstile (`TURNSTILE_SECRET_KEY`) protects registration, password reset, enquiries, and newsletter subscriptions.
- Structured JSON logs (`src/lib/logger.ts`) and error reporting (`src/lib/monitoring/sentry.ts`) mask emails, phone numbers, passwords, secrets, and session/Bearer tokens.
- `/api/cron/:job` enforces constant-time secret validation (`CRON_SECRET` / `RECONCILE_CRON_SECRET`, returning `503` in production if unconfigured).

### 7. Dependency & Environment Hygiene
- Node.js runtime is pinned in `.nvmrc` (`22`), automated updates are configured in `.github/dependabot.yml`, and startup fails closed in production if required secrets (`AUTH_SECRET`/`SESSION_SECRET`, database credentials, `RAZORPAY_WEBHOOK_SECRET`, `CRON_SECRET`) are missing (`validateProductionEnv()`).

## Reporting a Security Issue
Please report suspected vulnerabilities privately to **namaste@ranaaachar.in** with clear reproduction steps. Do not disclose unpatched issues publicly before triage and remediation.
