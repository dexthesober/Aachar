# Deployment Guide — Rana Aachar

## Prerequisites
- **Node.js**: Version `22` (see `.nvmrc`)
- **Database**: PostgreSQL 16 (Cloud SQL or standalone Postgres via `DATABASE_URL` or `SQL_HOST` / `SQL_USER` / `SQL_PASSWORD` / `SQL_DB_NAME`)
- **Optional Integrations**:
  - Razorpay (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`)
  - Resend (`RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `REPLY_TO_EMAIL`)
  - Upstash Redis (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`)
  - Cloudflare Turnstile (`TURNSTILE_SECRET_KEY`, `VITE_TURNSTILE_SITE_KEY`)
  - Sentry (`SENTRY_DSN`, `VITE_SENTRY_DSN`)

## Production Environment Validation
When `NODE_ENV=production`, `validateProductionEnv()` in `src/lib/env.ts` blocks unsafe startup if required production credentials are absent (`AUTH_SECRET`/`SESSION_SECRET`, database connection config, `RAZORPAY_WEBHOOK_SECRET`, and `CRON_SECRET`/`RECONCILE_CRON_SECRET`). Refer to `.env.example` for the complete list of supported variables.

## Build & Start Commands
```bash
# 1. Install dependencies
npm install

# 2. Push database schema & seed baseline catalog
# (In AI Studio Cloud SQL, apply schema changes via the Cloud SQL UpdateSchema tool)
npm run db:seed

# 3. Verify types, unit tests, SEO, and production bundle
npm run lint
npm test
npm run seo:validate
npm run build

# 4. Run production server on port 3000
NODE_ENV=production npm start
```

## Docker Deployment
A multi-stage non-root Alpine image (`Dockerfile`) and full-stack compose file (`docker-compose.yml`) are provided:
```bash
docker compose up --build
```
The container exposes port `3000` and includes a `HEALTHCHECK` polling `GET /api/health`.

## Scheduled Cron Automation
`vercel.json` and `/api/cron/:job` define 7 scheduled maintenance jobs protected by `Authorization: Bearer $CRON_SECRET` (or `X-Cron-Secret`):
- `POST /api/cron/release-reservations` (every 5m) — expires stale unpaid reservations and restores variant stock
- `POST /api/cron/reconcile-payments` (every 10m) — reconciles stuck pending online orders
- `POST /api/cron/abandoned-carts` (hourly) — sends abandoned-cart recovery reminders
- `POST /api/cron/cleanup-tokens-carts` (daily 02:00 UTC) — prunes expired sessions, verification tokens, and old empty carts
- `POST /api/cron/publish-scheduled-posts` (every 15m) — publishes scheduled journal posts
- `POST /api/cron/inventory-alerts` (daily 04:00 UTC) — alerts kitchen ops on low/out-of-stock SKUs
- `POST /api/cron/daily-sales-summary` (daily 18:30 UTC) — emails daily revenue and pending-refund summary

## Health Monitoring
Configure uptime monitors to poll `GET /api/health`, which returns database connectivity, query latency (`latencyMs`), uptime, and integration configuration status flags without exposing secrets.
