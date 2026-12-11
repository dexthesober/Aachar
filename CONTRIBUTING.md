# Contributing Guide — Rana Aachar

## Development Setup
1. Ensure Node.js `22` is active (`nvm use`).
2. Copy `.env.example` to `.env` if running outside AI Studio and set PostgreSQL credentials.
3. Install packages with `npm install`.
4. Start the local dev server on port `3000`:
   ```bash
   npm run dev
   ```

## Coding Standards
- **TypeScript**: Strict type-checking via `npm run lint` (`tsc --noEmit`). Keep server routes modular under `src/routes/` and domain logic under `src/lib/`.
- **Validation & Security**: Validate every new API request payload with `zod`, check authentication and ownership/RBAC inside the route handler itself, escape user-supplied HTML in outbound emails, and validate redirect targets via `isSafeRedirectTarget`.
- **Database Changes**: Update `src/db/schema.ts`, apply schema changes cleanly (`UpdateSchema`), and verify applied columns/indexes in PostgreSQL.
- **Accessibility & Styling**: Use Tailwind CSS tokens matching the `#FAF7F2` / `#1F1915` / `#B8332A` palette, maintain >= 4.5:1 contrast, ensure keyboard focus states, and add Playwright E2E coverage for new interactive flows.

## Pre-Commit Verification Checklist
```bash
npm run lint
npm test
npm run seo:validate
npm run build
```
CI runs these checks automatically on every push and pull request to `main` (see `.github/workflows/ci.yml`).
