import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { and, eq, gt, isNull, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { securityEvents, sessions, users } from '../db/schema.ts';
import {
  UnverifiedOAuthEmailError,
  getOrCreateFirebaseUser,
  getUserById,
  sanitizeUserForClient,
} from '../db/users.ts';
import { hasRequiredRole, type UserRole } from '../lib/auth/guards.ts';
import { can, type AdminPermission } from '../lib/admin/permissions.ts';
import { hashPassword, verifyPassword } from '../lib/auth/password.ts';
import { generateOpaqueToken, hashToken, timingSafeEqualStrings } from '../lib/auth/tokens.ts';
import { parseCookies } from '../lib/data/cart.ts';
import { getAuthSecret } from '../lib/env.ts';
import { adminAuth } from '../lib/firebase-admin.ts';

export { hashPassword, verifyPassword };

export const SESSION_COOKIE_NAME = 'rana_session';
const SHORT_SESSION_MS = 24 * 60 * 60 * 1000; // 24 hours
const REMEMBER_ME_SESSION_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

export interface AuthenticatedUser {
  id: number;
  uid: string;
  email: string;
  name: string;
  phone: string | null;
  phoneVerified: boolean;
  birthday: string | null;
  avatarUrl: string | null;
  pendingEmail: string | null;
  role: string;
  permissions: string[];
  isBlocked: boolean;
  emailVerified: boolean;
  notificationPrefs: {
    orderUpdates: boolean;
    offers: boolean;
    whatsappOptIn: boolean;
  };
  authProviders: string[];
  hasPassword: boolean;
  createdAt: Date;
}

export interface AuthRequest extends Request {
  authUser?: AuthenticatedUser;
  authSessionId?: number;
  authViaCookie?: boolean;
}

export function getClientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) {
    return fwd.split(',')[0].trim();
  }
  return req.ip || '127.0.0.1';
}

export function isHttpsRequest(req: Request): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') {
    return true;
  }
  return Boolean(req.secure);
}

export function buildSessionCookieOptions(req: Request, maxAgeMs: number) {
  if (isHttpsRequest(req)) {
    return {
      httpOnly: true,
      secure: true,
      sameSite: 'none' as const,
      partitioned: true,
      path: '/',
      maxAge: maxAgeMs,
    };
  }
  return {
    httpOnly: true,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: maxAgeMs,
  };
}

export function setSessionCookie(
  res: Response,
  req: Request,
  rawToken: string,
  rememberMe = false
): void {
  const maxAgeMs = rememberMe ? REMEMBER_ME_SESSION_MS : SHORT_SESSION_MS;
  res.cookie(SESSION_COOKIE_NAME, rawToken, buildSessionCookieOptions(req, maxAgeMs));
}

export function clearSessionCookie(res: Response, req: Request): void {
  const opts = buildSessionCookieOptions(req, 0);
  res.clearCookie(SESSION_COOKIE_NAME, {
    httpOnly: opts.httpOnly,
    secure: 'secure' in opts ? opts.secure : undefined,
    sameSite: opts.sameSite,
    path: opts.path,
  });
}

export async function createDbSession(params: {
  userId: number;
  req: Request;
  rememberMe?: boolean;
}): Promise<{ rawToken: string; sessionId: number; expiresAt: Date }> {
  const { raw, hash } = generateOpaqueToken(32);
  const rawToken = `ras_${raw}`;
  const tokenHash = hashToken(rawToken);
  const ttlMs = params.rememberMe ? REMEMBER_ME_SESSION_MS : SHORT_SESSION_MS;
  const expiresAt = new Date(Date.now() + ttlMs);

  const [created] = await db
    .insert(sessions)
    .values({
      userId: params.userId,
      tokenHash,
      userAgent: String(params.req.headers['user-agent'] || '').slice(0, 240),
      ipAddress: getClientIp(params.req).slice(0, 64),
      rememberMe: Boolean(params.rememberMe),
      expiresAt,
    })
    .returning({ id: sessions.id });

  return { rawToken, sessionId: created.id, expiresAt };
}

export async function revokeDbSessionByToken(rawToken: string): Promise<void> {
  if (!rawToken.startsWith('ras_')) return;
  const tokenHash = hashToken(rawToken);
  await db
    .update(sessions)
    .set({ revokedAt: new Date() })
    .where(and(eq(sessions.tokenHash, tokenHash), isNull(sessions.revokedAt)));
}

export function parsePositiveIntId(raw: unknown): number | null {
  const str = String(raw ?? '').trim();
  if (!/^\d+$/.test(str)) return null;
  const num = Number(str);
  return Number.isSafeInteger(num) && num > 0 ? num : null;
}

export async function revokeAllUserSessions(
  userId: number,
  exceptSessionId?: number
): Promise<void> {
  const activeRows = await db
    .select({ id: sessions.id })
    .from(sessions)
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt)));

  for (const row of activeRows) {
    if (exceptSessionId && row.id === exceptSessionId) continue;
    await db
      .update(sessions)
      .set({ revokedAt: new Date() })
      .where(eq(sessions.id, row.id));
  }

  await db
    .update(users)
    .set({ tokenVersion: sql`${users.tokenVersion} + 1` })
    .where(eq(users.id, userId));
}

export async function recordSecurityEvent(params: {
  userId?: number | null;
  email?: string | null;
  eventType: string;
  req?: Request;
  metadata?: Record<string, unknown>;
}): Promise<void> {
  try {
    await db.insert(securityEvents).values({
      userId: params.userId ?? null,
      email: params.email ?? null,
      eventType: params.eventType,
      ipAddress: params.req ? getClientIp(params.req).slice(0, 64) : '',
      userAgent: params.req ? String(params.req.headers['user-agent'] || '').slice(0, 240) : '',
      metadata: params.metadata ?? {},
    });
  } catch (err) {
    console.error('Failed to record security event:', err);
  }
}

export function signSessionToken(
  userId: number,
  email: string,
  tokenVersion = 0
): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      email,
      tv: tokenVersion,
      exp: Date.now() + 1000 * 60 * 60 * 24 * 7,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(payload)
    .digest('base64url');
  return `ra.${payload}.${sig}`;
}

export function verifySessionToken(
  token: string
): { sub: number; email: string; tv: number } | null {
  if (!token.startsWith('ra.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getAuthSecret())
    .update(payload)
    .digest('base64url');
  if (!timingSafeEqualStrings(sig, expectedSig)) {
    return null;
  }
  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!parsed.sub || !parsed.exp || Date.now() > parsed.exp) return null;
    return {
      sub: Number(parsed.sub),
      email: String(parsed.email),
      tv: typeof parsed.tv === 'number' ? parsed.tv : 0,
    };
  } catch {
    return null;
  }
}

async function resolveUserFromToken(token: string): Promise<{
  user: AuthenticatedUser;
  sessionId?: number;
} | null> {
  // 1. Primary DB-backed opaque session token
  if (token.startsWith('ras_')) {
    const tokenHash = hashToken(token);
    const now = new Date();
    const rows = await db
      .select({
        session: sessions,
        user: users,
      })
      .from(sessions)
      .innerJoin(users, eq(sessions.userId, users.id))
      .where(
        and(
          eq(sessions.tokenHash, tokenHash),
          isNull(sessions.revokedAt),
          gt(sessions.expiresAt, now),
          isNull(users.deletedAt)
        )
      )
      .limit(1);

    if (rows.length === 0) return null;
    const { session, user } = rows[0];
    if (user.isBlocked) return null;

    if (Date.now() - session.lastActiveAt.getTime() > 60_000) {
      db.update(sessions)
        .set({ lastActiveAt: now })
        .where(eq(sessions.id, session.id))
        .catch(() => {});
    }

    return {
      user: sanitizeUserForClient(user),
      sessionId: session.id,
    };
  }

  // 2. Legacy HMAC token fallback (enforcing tokenVersion match)
  if (token.startsWith('ra.')) {
    const claims = verifySessionToken(token);
    if (!claims) return null;
    const dbUser = await getUserById(claims.sub);
    if (!dbUser || dbUser.isBlocked || claims.tv !== dbUser.tokenVersion) return null;
    return { user: sanitizeUserForClient(dbUser) };
  }

  // 3. Firebase ID token (Google Sign-In)
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const picture = typeof decoded.picture === 'string' ? decoded.picture : null;
    const { user: dbUser } = await getOrCreateFirebaseUser(
      decoded.uid,
      decoded.email || `${decoded.uid}@firebase.local`,
      decoded.name,
      Boolean(decoded.email_verified),
      picture
    );
    if (dbUser.isBlocked) return null;
    return { user: sanitizeUserForClient(dbUser) };
  } catch (err) {
    if (err instanceof UnverifiedOAuthEmailError) {
      throw err;
    }
    return null;
  }
}

export function passesCookieCsrfCheck(req: Request): boolean {
  const method = req.method.toUpperCase();
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return true;

  const expectedHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  if (!expectedHost) return true;

  const originHeader = req.headers.origin;
  if (originHeader) {
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      return originHost === expectedHost;
    } catch {
      return false;
    }
  }

  const refererHeader = req.headers.referer;
  if (refererHeader) {
    try {
      const refHost = new URL(refererHeader).host.toLowerCase();
      return refHost === expectedHost;
    } catch {
      return false;
    }
  }

  if (req.headers['x-requested-with'] === 'XMLHttpRequest') return true;

  // Same-origin non-browser clients without Origin/Referer must use Bearer token
  return false;
}

export function extractRequestToken(req: Request): {
  token: string | null;
  viaCookie: boolean;
} {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return { token, viaCookie: false };
  }
  const cookies = parseCookies(req.headers.cookie);
  const cookieToken = cookies[SESSION_COOKIE_NAME];
  if (cookieToken) {
    return { token: cookieToken, viaCookie: true };
  }
  return { token: null, viaCookie: false };
}

export function getCurrentUser(req: AuthRequest): AuthenticatedUser | null {
  return req.authUser ?? null;
}

export async function optionalAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const { token, viaCookie } = extractRequestToken(req);
    if (token) {
      if (viaCookie && !passesCookieCsrfCheck(req)) {
        res.status(403).json({ error: 'Cross-site request blocked.' });
        return;
      }
      const resolved = await resolveUserFromToken(token);
      if (resolved) {
        req.authUser = resolved.user;
        req.authSessionId = resolved.sessionId;
        req.authViaCookie = viaCookie;
      }
    }
    next();
  } catch (err) {
    if (err instanceof UnverifiedOAuthEmailError) {
      res.status(403).json({ error: err.message });
      return;
    }
    next();
  }
}

export async function requireAuth(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  try {
    const { token, viaCookie } = extractRequestToken(req);
    if (!token) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    if (viaCookie && !passesCookieCsrfCheck(req)) {
      res.status(403).json({ error: 'Cross-site request blocked.' });
      return;
    }
    const resolved = await resolveUserFromToken(token);
    if (!resolved) {
      res.status(401).json({ error: 'Invalid or expired session token' });
      return;
    }
    req.authUser = resolved.user;
    req.authSessionId = resolved.sessionId;
    req.authViaCookie = viaCookie;
    next();
  } catch (err) {
    if (err instanceof UnverifiedOAuthEmailError) {
      res.status(403).json({ error: err.message });
      return;
    }
    res.status(401).json({ error: 'Authentication check failed' });
  }
}

export const requireUser = requireAuth;

export function requireRole(...allowedRoles: UserRole[]) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    await requireAuth(req, res, () => {
      if (!hasRequiredRole(req.authUser?.role, allowedRoles)) {
        res.status(403).json({ error: 'Insufficient permissions for this resource.' });
        return;
      }
      next();
    });
  };
}

export const requireAdmin = requireRole('super_admin', 'staff');

export function requirePermission(...requiredPermissions: AdminPermission[]) {
  return async (req: AuthRequest, res: Response, next: NextFunction) => {
    await requireAdmin(req, res, () => {
      const actor = req.authUser;
      const allowed = requiredPermissions.every((perm) => can(actor, perm));
      if (!allowed) {
        res.status(403).json({
          error: `Permission denied (${requiredPermissions.join(', ')} required).`,
          requiredPermissions,
        });
        return;
      }
      next();
    });
  };
}

export async function verifyActorReauthPassword(
  req: AuthRequest,
  providedPassword?: string
): Promise<{ ok: boolean; error?: string }> {
  if (!req.authUser) {
    return { ok: false, error: 'Authentication required.' };
  }
  const dbUser = await getUserById(req.authUser.id);
  if (!dbUser) {
    return { ok: false, error: 'Account not found.' };
  }
  if (!dbUser.passwordHash) {
    // Passwordless OAuth/OTP-only admin: require a freshly established DB session (<= 15 minutes)
    if (!req.authSessionId) {
      return {
        ok: false,
        error: 'Set an account password or sign in again recently before performing this sensitive action.',
      };
    }
    const [sessRow] = await db
      .select({ createdAt: sessions.createdAt })
      .from(sessions)
      .where(
        and(
          eq(sessions.id, req.authSessionId),
          eq(sessions.userId, dbUser.id),
          isNull(sessions.revokedAt)
        )
      )
      .limit(1);
    const sessionAgeMs = sessRow ? Date.now() - sessRow.createdAt.getTime() : Number.POSITIVE_INFINITY;
    if (sessionAgeMs > 15 * 60_000) {
      return {
        ok: false,
        error: 'Session confirmation expired (15 min limit for passwordless accounts). Please sign in again.',
      };
    }
    return { ok: true };
  }
  const candidate =
    String(
      providedPassword ||
        req.headers['x-reauth-password'] ||
        (req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>).reauthPassword : '') ||
        ''
    );
  if (!candidate) {
    return {
      ok: false,
      error: 'Password re-authentication is required for this sensitive action.',
    };
  }
  if (!verifyPassword(candidate, dbUser.passwordHash)) {
    return { ok: false, error: 'Incorrect account password for re-authentication.' };
  }
  return { ok: true };
}
