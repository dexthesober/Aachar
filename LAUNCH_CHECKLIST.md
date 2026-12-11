# Production Launch Checklist — Rana Aachar

## 1. Secrets & Environment (`NODE_ENV=production`)
- [ ] `AUTH_SECRET` and `SESSION_SECRET` set to unique 32+ byte random strings
- [ ] `DATABASE_URL` (or `SQL_HOST` / `SQL_USER` / `SQL_PASSWORD` / `SQL_DB_NAME`) verified with `DATABASE_SSL=true` if required by managed Postgres
- [ ] `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` configured with Live credentials
- [ ] Razorpay Dashboard webhook pointing to `https://<domain>/api/webhooks/razorpay` subscribed to `payment.captured`, `payment.failed`, `refund.processed`
- [ ] `CRON_SECRET` set and scheduler configured for all 7 `/api/cron/*` jobs (`vercel.json`)
- [ ] `RESEND_API_KEY`, verified sender domain (`RESEND_FROM_EMAIL`), and `ORDER_NOTIFICATION_EMAIL` configured
- [ ] `SENTRY_DSN` / `VITE_SENTRY_DSN` and optional `TURNSTILE_SECRET_KEY` / `VITE_TURNSTILE_SITE_KEY` configured
- [ ] `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` configured for multi-instance rate limiting
- [ ] `APP_URL` and `VITE_SITE_URL` set to canonical HTTPS origin (`https://ranaaachar.in`)

## 2. Database & Content
- [ ] Schema indexes applied and verified (`pg_indexes`)
- [ ] Catalog, shipping zones, static legal policies (`shipping`, `returns`, `privacy`, `terms`, `cancellation`, `cookies`), and FAQs reviewed in `/admin/content`
- [ ] Admin & Staff accounts password-rotated from any seeded demo credentials (`npm run db:seed` defaults)

## 3. Quality, Security & Compliance Gates
- [ ] `npm run lint` (`tsc --noEmit`) passes with 0 errors
- [ ] `npm test` (unit suite) and `npm run test:integration` pass
- [ ] `npm run seo:validate` passes (`/robots.txt`, `/sitemap.xml`, JSON-LD, feeds)
- [ ] `npm run build` succeeds cleanly with separated vendor chunks
- [ ] `GET /api/health` returns `200 OK` (`database: "connected"`)
- [ ] Legal review completed for Privacy Policy, Terms of Service, GSTIN, and FSSAI license (`12224027000814`)
