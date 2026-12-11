# Rana Aachar — Artisanal Homemade Indian Pickles Storefront

Rana Aachar is a full-stack e-commerce platform for traditional Jaipur sun-cured pickles, murabbas, chutneys, and festive gift hampers.

## Highlights
- **Storefront**: Curated homepage, faceted catalog (`/shop`), instant search modal (`Cmd/Ctrl + K`), product pack selector (`250g`/`500g`/`1kg`), sliding pantry bag drawer, wishlist sharing, bilingual `EN / हिन्दी` support, and interactive 3D Courtyard (`/kitchen-world`).
- **Checkout & Orders**: Atomic 15-minute inventory reservations, COD eligibility rules, Razorpay checkout + verified webhook capture, GST tax invoice & packing slip PDF generation (`jsPDF`), and guest/account order tracking (`/track-order`).
- **Content & SEO**: Editable CMS pages, TipTap-powered recipe journal (`/blog`), dynamic XML sitemap & `robots.txt`, RSS & Merchant feeds, and escaped JSON-LD schema scripts.
- **Admin Console (`/admin`)**: Role- and permission-based access (`super_admin`, `staff`), order fulfillment & refunds with re-authentication, product/inventory/coupon CRUD, analytics dashboard, and immutable audit logs.
- **Production Hardening**: Strict CORS/CSRF checks, bounded/Redis rate limiting, PII-redacted JSON logging, Sentry error forwarding, composite PostgreSQL indexes, lazy bundle splitting, and WCAG 2.1 AA accessibility (`/accessibility`).

## Quick Start
```bash
npm install
npm run dev
```
Visit `http://localhost:3000`.

## Useful Commands
- `npm run lint` — Run TypeScript compiler check
- `npm test` — Run unit test suite
- `npm run test:integration` — Run live API integration suite (against running server)
- `npm run seo:validate` — Verify canonicals, sitemap, RSS/feeds, and JSON-LD builders
- `npm run build` — Build optimized Vite client + PWA service worker bundle
- `npm run test:e2e` — Run Playwright end-to-end tests

## Documentation
- [Architecture](./ARCHITECTURE.md)
- [Security Policy](./SECURITY.md)
- [Accessibility Statement](./ACCESSIBILITY.md)
- [Deployment Guide](./DEPLOYMENT.md)
- [Admin User Guide](./ADMIN_GUIDE.md)
- [Launch Checklist](./LAUNCH_CHECKLIST.md)
- [Contributing](./CONTRIBUTING.md)
