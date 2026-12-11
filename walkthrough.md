# Security Summary

Following Phases 1–10 of the **Rana Aachar** build (Express 4 + React 19 + Vite 8 + Drizzle ORM + PostgreSQL), a full security re-audit and remediation pass verified every public, customer, admin, payment, upload, redirect, and scheduled endpoint against real repository code.

## Highlights
- **Authentication, Session Invalidation & Anti-Enumeration**:
  - Database-backed `ras_*` opaque sessions (`sessions.tokenHash`) and `ra.*` legacy HMAC tokens enforce `users.tokenVersion` checks (`src/middleware/auth.ts`) so password resets and sign-out-all immediately revoke prior tokens.
  - `POST /api/auth/login` executes constant-time scrypt comparison before checking lock/blocked status (`src/routes/auth-account.ts`), and `POST /api/auth/resend-verification` returns a uniform unauthenticated payload to prevent email enumeration.
  - Password complexity requirements are unified across registration, password reset, account password changes, and post-order guest registration (`src/lib/validations/checkout.ts`).
  - Passwords match in production without relying on hardcoded seeded credentials (`src/db/seed.ts`, `src/db/seed-phase8.ts`).
- **Authorization, Admin RBAC & Resource Scoping**:
  - Every admin route independently enforces `requireAdmin` / `requirePermission(...)`. Global admin search (`GET /api/admin/search`) now gates order, product, and customer queries using `can(req.authUser, ...)` (`src/routes/admin-core.ts`), and `GET /api/admin/settings` requires `settings.edit`.
  - Positive integer route parameter checks (`parsePositiveIntId`) prevent malformed `:id` coercion across staff, shipping, product, category (`+ reassignTo`), coupon, banner, blog, redirect, and return endpoints.
  - `POST /api/genie/session` (`server.ts`, `src/pages/KitchenWorldPage.tsx`) requires authenticated users (`requireAuth`) and masks upstream API errors.
  - `POST /api/newsletter/unsubscribe` (`src/routes/seo-content.ts`) is rate-limited and requires either a cryptographic unsubscribe token or authenticated ownership matching the target email.
- **Payments, Concurrency & Idempotency**:
  - `POST /api/orders/checkout` scopes `idempotencyKey` reuse to the matching owner (`409` on cross-owner key collision) and strips internal fields via `sanitizeOrderForCustomer` (`src/routes/orders.ts`, `src/lib/orders/order-service.ts`).
  - Manual admin orders (`POST /api/admin/orders/manual`) sanitize shipping addresses and enforce atomic conditional stock decrements (`stock >= qty`), while stock adjustments (`POST /api/admin/inventory/adjust`) acquire row-level `.for('update')` locks (`src/routes/admin-operations.ts`).
  - Razorpay webhook deduplication uses an atomic `INSERT ... ON CONFLICT DO NOTHING` claim in `razorpay_webhook_events`, and `/api/orders/verify-payment` + `/api/webhooks/razorpay` fail closed (`503`) if Razorpay secrets are missing in production.
- **XSS, URL, CSV & PDF Injection Defenses**:
  - `sanitizeRichHtml` (`src/lib/admin/html-sanitize.ts`) strips slash-separated/malformed closing tags and `<base>`, `<meta>`, `<link>`, `<template>`, `<svg>`, and `<math>` tags across multiple passes; `sanitizeImageUrl` rejects `javascript:`, `vbscript:`, and SVG data URIs across products, categories, banners, blogs, static pages, return photos, and user avatars.
  - CSV exports (`buildCsvDocument` in `src/lib/admin/reports.ts`) neutralize spreadsheet formula prefixes (`=`, `+`, `-`, `@`, tab, CR), and GST tax invoice PDF generation (`src/lib/orders/gst-invoice.ts`) strips control characters before rendering.

---

## PoC Verification

All checks below ran directly after the final code changes against the compiled TypeScript codebase, PostgreSQL database, and live server at `http://localhost:3000`:

1. **TypeScript, Build, Unit & SEO Checks**:
   - `npm run lint` (`tsc --noEmit`): passed with **0 TypeScript errors**.
   - `npm test` (`tsx --test src/lib/*.test.ts src/lib/**/*.test.ts`): **69 / 69 tests passed** (including `src/lib/security/security-audit.test.ts` covering malformed XSS/URL payload stripping, CSV formula escaping, PDF control char sanitization, password rules, `tokenVersion` claims, and `parsePositiveIntId`, alongside rate limiting, CSRF/CORS, Turnstile, Razorpay HMACs, pricing, catalog, search, and SEO helpers).
   - `npm run seo:validate`: **passed** (63 sitemap URLs, 19 products, 8 blog posts, 8 static pages, 9 JSON-LD schemas verified).
   - `npm run build` (`vite build`): completed cleanly in `2.12s` (`dist/` bundle + service worker).

2. **Live Integration Verification (`npm run test:integration`)**:
   - **7 / 7 integration checks passed** against `http://localhost:3000`:
     - `GET /api/health` returned `200`, `ok: true`, `database.ok: true`, numeric `latencyMs`, `X-Request-Id` header, and omitted `X-Powered-By`.
     - Unauthenticated access to `/api/account/orders`, `/api/admin/orders`, `POST /api/cron/reconcile-payments`, and `POST /api/genie/session` returned `401`.
     - Customer token attempting `GET /api/admin/orders` was denied with `403`.
     - `POST /api/enquiries` sanitized `<script>` and `<img>` markup before DB persistence; `/robots.txt` and `/sitemap.xml` returned `200`.
     - Cross-origin `GET /api/products` from an untrusted `Origin` returned `403`.
     - `POST /api/newsletter/unsubscribe` rejected unauthenticated email-only calls (`401`) and missing tokens (`400`), while token-based double opt-in confirmation and unsubscribe succeeded (`200`).
     - Cross-user checkout `idempotencyKey` reuse returned `409`, order summary omitted internal secret hashes (`guestAccessTokenHash`), `GET /api/orders/track` returned uniform `404` on mismatches, and malformed route `:id` params returned `400`.

3. **Live Browser Verification (Chromium via `playwright-cli`)**:
   - Audited `/`, `/shop`, `/admin`, and `/kitchen-world` at `1440x900` (`audit-r1-home.png`, `audit-r1-admin.png`).
   - Storefront rendered cleanly, `/admin` displayed the `"Rana Aachar · Store Console"` authentication gate without exposing protected data, and Chromium recorded **0 console errors and 0 console warnings**.
