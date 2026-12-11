import type { NextFunction, Request, Response } from 'express';
import { getServerEnv } from '../env.ts';

export function resolveAllowedOrigins(req: Request): Set<string> {
  const env = getServerEnv();
  const allowed = new Set<string>();

  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').trim();
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http')
    .split(',')[0]
    .trim();
  if (host) {
    allowed.add(`${proto}://${host}`.toLowerCase());
    allowed.add(`https://${host}`.toLowerCase());
    allowed.add(`http://${host}`.toLowerCase());
  }

  for (const candidate of [env.APP_URL, env.VITE_SITE_URL]) {
    if (!candidate) continue;
    try {
      allowed.add(new URL(candidate).origin.toLowerCase());
    } catch {
      // Ignore malformed env origin
    }
  }

  if (env.NODE_ENV !== 'production') {
    allowed.add('http://localhost:3000');
    allowed.add('http://127.0.0.1:3000');
  }

  return allowed;
}

export function isOriginAllowed(origin: string | undefined, allowed: Set<string>): boolean {
  if (!origin) return true; // Same-origin/server-to-server requests without Origin header
  try {
    const parsed = new URL(origin);
    return allowed.has(parsed.origin.toLowerCase());
  } catch {
    return false;
  }
}

/**
 * Origin-locked CORS middleware for `/api/*` routes.
 * Never emits wildcard `Access-Control-Allow-Origin: *` and rejects untrusted browser origins.
 */
export function apiCorsMiddleware(req: Request, res: Response, next: NextFunction): void {
  const origin = req.headers.origin;
  if (!origin) {
    next();
    return;
  }

  const allowed = resolveAllowedOrigins(req);
  if (!isOriginAllowed(origin, allowed)) {
    res.status(403).json({ error: 'Cross-origin request denied.' });
    return;
  }

  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  res.setHeader(
    'Access-Control-Allow-Headers',
    'Content-Type, Authorization, X-Requested-With, X-Reauth-Password, X-Guest-Order-Token, X-Cron-Secret'
  );
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');

  if (req.method.toUpperCase() === 'OPTIONS') {
    res.status(204).end();
    return;
  }

  next();
}
