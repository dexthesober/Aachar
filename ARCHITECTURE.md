# Architecture — Rana Aachar E-Commerce Platform

## System Overview
Rana Aachar runs as a unified TypeScript full-stack application served by Express (`server.ts`) on Node.js 22, paired with a React 19 + Vite 8 + Tailwind CSS frontend (`src/`) and PostgreSQL via Drizzle ORM (`src/db/schema.ts`), plus Firebase Authentication for optional Google Sign-In.

```mermaid
flowchart LR
  Browser["Storefront & Admin SPA<br/>(React 19, Vite 8, Zustand)"] -->|HTTPS / REST /api/*| Express["Express Server (server.ts)<br/>CORS, CSP, X-Request-Id, Rate Limiter"]
  Express --> Auth["Auth & RBAC<br/>DB Sessions + Firebase Admin"]
  Express --> Orders["Order & Payment Service<br/>State Machine, GST Invoices, Refunds"]
  Express --> CatalogSEO["Catalog, Blog & SEO Routes<br/>JSON-LD, Sitemap, RSS, Feeds"]
  Express --> Cron["Cron Router (/api/cron/:job)<br/>Secret Bearer Guard"]
  Express -->|Drizzle ORM Pool| Postgres[("Cloud SQL PostgreSQL<br/>24 Tables + Indexed Lookups")]
  Orders -->|Checkout / Webhooks / Refunds| Razorpay["Razorpay API"]
  Express -->|Transactional Mail| Resend["Resend Email API"]
  Express -->|Optional Error Telemetry| Sentry["Sentry Envelope Ingest"]
```

## Order, Payment & Inventory Reservation Lifecycle

```mermaid
stateDiagram-v2
  [*] --> pending_payment : Checkout initiated (online)\nAtomic stock reservation (15m TTL)
  [*] --> placed : Checkout confirmed (COD)\nStock committed + Invoice issued

  pending_payment --> placed : Razorpay verify-payment OR webhook.captured\nCommit stock + GST Invoice + Email
  pending_payment --> expired : Cron release-reservations / stale timeout\nStock released back to product_variants
  pending_payment --> cancelled : Customer/Admin cancellation
  pending_payment --> placed : Switch unpaid order to COD

  placed --> confirmed --> packed --> shipped --> out_for_delivery --> delivered
  placed --> cancelled : Pre-pack cancel + Razorpay refund if paid
  delivered --> refunded : Admin refund (with password re-auth)
```

## Directory Layout
- `server.ts` — Express server entry point, security headers, CORS, request logging, `/api/health`, API route mounting, Vite dev middleware / static `dist/` hosting.
- `src/db/` — Drizzle schema (`schema.ts`), connection pool (`index.ts`), seeding (`seed.ts`, `seed-phase9.ts`), and user persistence (`users.ts`).
- `src/routes/` — Express routers:
  - `auth-account.ts` (auth, sessions, customer account CRUD)
  - `orders.ts` (checkout, Razorpay verification, webhooks, GST PDF invoices, tracking)
  - `admin-core.ts`, `admin-catalog.ts`, `admin-operations.ts` (RBAC admin APIs, audit logs, reports)
  - `seo-content.ts` (CMS pages, blog, enquiries, newsletter, `/robots.txt`, `/sitemap.xml`, RSS/feeds)
  - `cron.ts` (7 authenticated scheduled jobs under `/api/cron/:job`)
- `src/lib/` — Domain logic (pricing engine, order state machine, Razorpay HMAC crypto, HTML/redirect sanitization, structured logger, Sentry forwarder, Web Vitals observer, rate limiter, SEO schema/sitemap helpers).
- `src/pages/` & `src/components/` — Storefront pages, lazy-loaded Checkout/KitchenWorld/Accessibility/Admin pages, and accessible UI primitives.

## Performance & Caching Architecture
- **Route Code Splitting (`src/App.tsx`)**: All 15 admin pages, `CheckoutPage`, `KitchenWorldPage`, `AccessibilityPage`, `BlogPage`, `AccountPage`, and secondary pages load dynamically via `React.lazy` + `<Suspense>`.
- **Vendor Chunk Isolation (`vite.config.ts`)**: `vendor-react`, `vendor-motion`, `vendor-charts`, `vendor-editor`, and `vendor-pdf` isolate heavy libraries (`recharts`, `@tiptap/*`, `jspdf`) from initial storefront JS.
- **PostgreSQL Pool & Composite Indexes**: `pg.Pool` (`max: 15`, `idleTimeoutMillis: 30000`) backed by composite indexes on `products`, `product_variants`, `orders`, `order_items`, `reviews`, and `enquiries`, with SQL-side filtering and aggregation in admin analytics/orders/customers routes.
