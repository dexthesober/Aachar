import type { Request, Response, NextFunction, RequestHandler } from 'express';
import { invalidateHomeCache } from '../lib/data/home.ts';
import { invalidateAdminAnalyticsCache } from '../lib/admin/dashboard-analytics.ts';
import type { PricingSettingsInput } from '../lib/pricing.ts';

export interface AdminRouterDeps {
  ensureSeeded: () => Promise<void>;
  getStoreSettings: () => Promise<Record<string, unknown> & PricingSettingsInput>;
  dispatchTransactionalEmail: (to: string, subject: string, html: string) => Promise<void>;
  recalculateProductRatings: (productId: number) => Promise<void>;
  rateLimit: (maxHits: number, windowMs: number) => RequestHandler;
}

export function adminNoIndexMiddleware(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  next();
}

export function invalidateAllCaches() {
  invalidateHomeCache();
  invalidateAdminAnalyticsCache();
}
