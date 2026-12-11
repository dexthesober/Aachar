import crypto from 'node:crypto';
import fs from 'node:fs';
import { Router, type Request, type Response } from 'express';
import { and, desc, eq, gte, ilike, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  addresses,
  carts,
  orderItems,
  orderStatusHistory,
  orders,
  payments,
  products,
  returnRequests,
  reviews,
  securityEvents,
  sessions,
  settings,
  users,
  verificationTokens,
  wishlists,
} from '../db/schema.ts';
import { canCustomerRequestReturn } from '../lib/orders/state-machine.ts';
import {
  UnverifiedOAuthEmailError,
  getOrCreateFirebaseUser,
  sanitizeUserForClient,
} from '../db/users.ts';
import {
  cleanIndianMobile,
  accountReviewUpdateSchema,
  changeEmailSchema,
  changePasswordSchema,
  deleteAccountSchema,
  forgotPasswordSchema,
  indianAddressSchema,
  loginSchema,
  notificationPrefsSchema,
  orderReturnRequestSchema,
  profileUpdateSchema,
  registerSchema,
  resetPasswordSchema,
  sendPhoneOtpSchema,
  verifyPhoneOtpSchema,
} from '../lib/validations/auth.ts';
import {
  computeNextLockoutState,
  createRateLimiter,
  isAccountLocked,
} from '../lib/auth/rate-limiter.ts';
import {
  generateNumericOtp,
  generateOpaqueToken,
  hashToken,
  verifyHashedToken,
} from '../lib/auth/tokens.ts';
import {
  normalizeIndianPhone,
  phoneOtpProvider,
} from '../lib/auth/phone-otp.ts';
import {
  renderEmailChangeVerificationEmail,
  renderPasswordChangedEmail,
  renderPasswordResetEmail,
  renderVerificationEmail,
  renderWelcomeEmail,
} from '../lib/email/templates.ts';
import { getPublicAppBaseUrl, getServerEnv } from '../lib/env.ts';
import { adminAuth } from '../lib/firebase-admin.ts';
import { invalidateHomeCache } from '../lib/data/home.ts';
import {
  type AuthRequest,
  clearSessionCookie,
  createDbSession,
  extractRequestToken,
  getClientIp,
  hashPassword,
  optionalAuth,
  parsePositiveIntId,
  recordSecurityEvent,
  requireAuth,
  revokeAllUserSessions,
  revokeDbSessionByToken,
  setSessionCookie,
  verifyPassword,
} from '../middleware/auth.ts';
import { can, PERMISSIONS } from '../lib/admin/permissions.ts';
import {
  sanitizeOrderForCustomer,
  sanitizePaymentForCustomer,
} from '../lib/orders/order-service.ts';

export interface AuthRouterDeps {
  ensureSeeded: () => Promise<void>;
  recalculateProductRatings: (productId: number) => Promise<void>;
  dispatchTransactionalEmail: (to: string, subject: string, html: string) => Promise<void>;
  sanitizeText: (value: string) => string;
}

const VERIFICATION_COOLDOWN_MS = 60_000;
const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 30 * 60 * 1000;
const PHONE_OTP_TTL_MS = 10 * 60 * 1000;
const MAX_ADDRESSES_PER_USER = 10;
const DUMMY_PASSWORD_HASH = hashPassword(crypto.randomBytes(24).toString('hex'));

const limiter = createRateLimiter();

function getRequestOrigin(req: Request): string {
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000');
  return getPublicAppBaseUrl(`${proto}://${host}`);
}

function logDevEmailPreview(entry: {
  type: string;
  to: string;
  token?: string;
  url?: string;
  otp?: string;
}) {
  if (getServerEnv().NODE_ENV === 'production') return;
  try {
    const line = JSON.stringify({ ...entry, ts: new Date().toISOString() });
    fs.appendFileSync('/tmp/rana-dev-emails.log', `${line}\n`);
  } catch {
    // Non-blocking dev helper
  }
}

export function createAuthAndAccountRouter(deps: AuthRouterDeps): Router {
  const router = Router();
  const { ensureSeeded, recalculateProductRatings, dispatchTransactionalEmail, sanitizeText } = deps;

  const enforceLimit = async (
    req: Request,
    res: Response,
    bucket: string,
    maxHits: number,
    windowMs: number
  ): Promise<boolean> => {
    const resCheck = await limiter.consume(`${bucket}:${getClientIp(req)}`, maxHits, windowMs);
    if (!resCheck.allowed) {
      res.set('Retry-After', String(resCheck.retryAfterSeconds));
      res.status(429).json({
        error: `Too many attempts. Please wait ${resCheck.retryAfterSeconds}s and try again.`,
      });
      return false;
    }
    return true;
  };

  // ==================== AUTH ROUTES ====================

  router.get('/auth/me', optionalAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      const adminRows = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.role, 'super_admin'), isNull(users.deletedAt)));

      res.json({
        user: req.authUser ?? null,
        adminBootstrapAvailable: adminRows.length === 0 && !process.env.ADMIN_PASSCODE,
        hasEnvPasscode: Boolean(process.env.ADMIN_PASSCODE),
      });
    } catch (error) {
      console.error('GET /api/auth/me failed:', error);
      res.status(500).json({ error: 'Failed to resolve user session.' });
    }
  });

  router.post('/auth/register', async (req, res) => {
    try {
      await ensureSeeded();
      if (!(await enforceLimit(req, res, 'register', 8, 60_000))) return;

      const { verifyTurnstileToken } = await import('../lib/security/turnstile.ts');
      const captchaCheck = await verifyTurnstileToken({
        token: typeof req.body?.captchaToken === 'string' ? req.body.captchaToken : '',
        remoteIp: getClientIp(req),
      });
      if (!captchaCheck.ok) {
        res.status(400).json({ error: captchaCheck.error || 'Verification failed.' });
        return;
      }

      const parsed = registerSchema.safeParse(req.body);
      if (!parsed.success) {
        const firstIssue = parsed.error.issues[0];
        res.status(400).json({
          error: firstIssue?.message || 'Please check your registration details.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const { name, email, phone, password } = parsed.data;
      const existing = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.email, email), isNull(users.deletedAt)));
      if (existing.length > 0) {
        res.status(409).json({ error: 'An account with this email already exists.' });
        return;
      }

      const [created] = await db
        .insert(users)
        .values({
          uid: `local_${crypto.randomUUID()}`,
          email,
          name: sanitizeText(name),
          phone: phone ? cleanIndianMobile(phone) : '',
          passwordHash: hashPassword(password),
          role: 'customer',
          emailVerified: false,
          authProviders: ['password'],
        })
        .returning();

      const { raw: rawVerifyToken, hash: verifyHash } = generateOpaqueToken(24);
      await db.insert(verificationTokens).values({
        userId: created.id,
        identifier: created.email,
        type: 'email_verify',
        tokenHash: verifyHash,
        expiresAt: new Date(Date.now() + EMAIL_VERIFY_TTL_MS),
      });

      const verifyUrl = `${getRequestOrigin(req)}/verify-email/${encodeURIComponent(rawVerifyToken)}`;
      const tpl = renderVerificationEmail({ name: created.name, verifyUrl });
      await dispatchTransactionalEmail(created.email, tpl.subject, tpl.html);
      logDevEmailPreview({ type: 'email_verify', to: created.email, token: rawVerifyToken, url: verifyUrl });

      const session = await createDbSession({ userId: created.id, req, rememberMe: false });
      setSessionCookie(res, req, session.rawToken, false);

      await recordSecurityEvent({
        userId: created.id,
        email: created.email,
        eventType: 'register',
        req,
      });

      const isDev = getServerEnv().NODE_ENV !== 'production';
      res.status(201).json({
        token: session.rawToken,
        user: sanitizeUserForClient(created),
        ...(isDev ? { devVerificationToken: rawVerifyToken } : {}),
      });
    } catch (error) {
      console.error('POST /api/auth/register failed:', error);
      res.status(500).json({ error: 'Registration failed. Please try again.' });
    }
  });

  router.post('/auth/login', async (req, res) => {
    try {
      await ensureSeeded();
      if (!(await enforceLimit(req, res, 'login', 15, 60_000))) return;

      const parsed = loginSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid login fields.' });
        return;
      }

      const { email, password, rememberMe } = parsed.data;
      const acctLimit = await limiter.consume(`login_acct:${email}`, 12, 15 * 60_000);
      if (!acctLimit.allowed) {
        res.set('Retry-After', String(acctLimit.retryAfterSeconds));
        res.status(429).json({
          error: 'Too many sign-in attempts. Please wait a few minutes and try again.',
        });
        return;
      }

      const [user] = await db
        .select()
        .from(users)
        .where(and(eq(users.email, email), isNull(users.deletedAt)));

      // Constant-time verification first so missing, blocked, or locked accounts cannot be enumerated before password proof
      const candidateHash = user?.passwordHash || DUMMY_PASSWORD_HASH;
      const passwordOk = verifyPassword(password, candidateHash);

      if (!user || !user.passwordHash || !passwordOk) {
        if (user && !user.isBlocked && !isAccountLocked(user.lockedUntil)) {
          const nextLock = computeNextLockoutState(user.failedLoginAttempts);
          await db
            .update(users)
            .set({
              failedLoginAttempts: nextLock.failedLoginAttempts,
              lockedUntil: nextLock.lockedUntil,
            })
            .where(eq(users.id, user.id));

          await recordSecurityEvent({
            userId: user.id,
            email: user.email,
            eventType: nextLock.justLocked ? 'account_locked' : 'login_failed',
            req,
            metadata: { failedAttempts: nextLock.failedLoginAttempts },
          });
        } else {
          await recordSecurityEvent({
            userId: user?.id ?? null,
            email,
            eventType: 'login_failed',
            req,
            metadata: { reason: user ? 'invalid_credentials_or_state' : 'not_found' },
          });
        }
        res.status(401).json({ error: 'Invalid email or password.' });
        return;
      }

      if (user.isBlocked) {
        await recordSecurityEvent({
          userId: user.id,
          email: user.email,
          eventType: 'login_blocked',
          req,
        });
        res.status(403).json({ error: 'This account has been suspended by store administration.' });
        return;
      }

      if (isAccountLocked(user.lockedUntil)) {
        const minsLeft = Math.max(
          1,
          Math.ceil((user.lockedUntil!.getTime() - Date.now()) / 60_000)
        );
        res.status(423).json({
          error: `Account temporarily locked due to repeated failed attempts. Try again in ${minsLeft} minute(s) or reset your password.`,
        });
        return;
      }

      if (user.failedLoginAttempts > 0 || user.lockedUntil) {
        await db
          .update(users)
          .set({ failedLoginAttempts: 0, lockedUntil: null })
          .where(eq(users.id, user.id));
      }

      const session = await createDbSession({ userId: user.id, req, rememberMe });
      setSessionCookie(res, req, session.rawToken, rememberMe);

      await recordSecurityEvent({
        userId: user.id,
        email: user.email,
        eventType: 'login_success',
        req,
        metadata: { rememberMe },
      });

      res.json({
        token: session.rawToken,
        user: sanitizeUserForClient(user),
      });
    } catch (error) {
      console.error('POST /api/auth/login failed:', error);
      res.status(500).json({ error: 'Unable to sign in right now.' });
    }
  });

  router.post('/auth/google', async (req, res) => {
    try {
      await ensureSeeded();
      if (!(await enforceLimit(req, res, 'google_auth', 15, 60_000))) return;
      const idToken = String(req.body?.idToken || '').trim();
      if (!idToken) {
        res.status(400).json({ error: 'Google ID token is required.' });
        return;
      }

      const decoded = await adminAuth.verifyIdToken(idToken);
      const picture = typeof decoded.picture === 'string' ? decoded.picture : null;
      const { user, linkedNewGoogle } = await getOrCreateFirebaseUser(
        decoded.uid,
        decoded.email || `${decoded.uid}@firebase.local`,
        decoded.name,
        Boolean(decoded.email_verified),
        picture
      );

      if (user.isBlocked) {
        await recordSecurityEvent({
          userId: user.id,
          email: user.email,
          eventType: 'login_blocked',
          req,
          metadata: { provider: 'google' },
        });
        res.status(403).json({ error: 'This account has been suspended by store administration.' });
        return;
      }

      const session = await createDbSession({ userId: user.id, req, rememberMe: true });
      setSessionCookie(res, req, session.rawToken, true);

      await recordSecurityEvent({
        userId: user.id,
        email: user.email,
        eventType: linkedNewGoogle ? 'google_linked' : 'login_success',
        req,
        metadata: { provider: 'google' },
      });

      res.json({
        token: session.rawToken,
        user: sanitizeUserForClient(user),
      });
    } catch (error) {
      if (error instanceof UnverifiedOAuthEmailError) {
        res.status(403).json({ error: error.message });
        return;
      }
      console.error('POST /api/auth/google failed:', error);
      res.status(401).json({ error: 'Google verification failed.' });
    }
  });

  router.post('/auth/verify-email', async (req, res) => {
    try {
      await ensureSeeded();
      const rawToken = String(req.body?.token || '').trim();
      if (!rawToken) {
        res.status(400).json({ error: 'Verification token is required.' });
        return;
      }

      const tokenHash = hashToken(rawToken);
      const rows = await db
        .select()
        .from(verificationTokens)
        .where(
          and(
            eq(verificationTokens.tokenHash, tokenHash),
            inArray(verificationTokens.type, ['email_verify', 'email_change'])
          )
        )
        .limit(1);

      const tokenRow = rows[0];
      if (!tokenRow) {
        res.status(400).json({ error: 'Verification link is invalid or has already been replaced.' });
        return;
      }

      const check = verifyHashedToken(
        rawToken,
        tokenRow.tokenHash,
        tokenRow.expiresAt,
        tokenRow.usedAt
      );
      if (!check.valid) {
        res.status(400).json({
          error:
            check.reason === 'used'
              ? 'This verification link has already been used.'
              : 'This verification link has expired. Request a new email.',
        });
        return;
      }

      if (!tokenRow.userId) {
        res.status(400).json({ error: 'Invalid verification token.' });
        return;
      }

      const [user] = await db.select().from(users).where(eq(users.id, tokenRow.userId));
      if (!user || user.deletedAt) {
        res.status(404).json({ error: 'Account no longer exists.' });
        return;
      }

      const updated = await db.transaction(async (tx) => {
        await tx
          .update(verificationTokens)
          .set({ usedAt: new Date() })
          .where(eq(verificationTokens.id, tokenRow.id));

        if (tokenRow.type === 'email_change' && user.pendingEmail) {
          const [nextUser] = await tx
            .update(users)
            .set({
              email: user.pendingEmail,
              pendingEmail: null,
              emailVerified: true,
            })
            .where(eq(users.id, user.id))
            .returning();
          return nextUser;
        }

        const [nextUser] = await tx
          .update(users)
          .set({ emailVerified: true, verificationToken: null })
          .where(eq(users.id, user.id))
          .returning();
        return nextUser;
      });

      if (tokenRow.type === 'email_verify') {
        const welcome = renderWelcomeEmail({
          name: updated.name,
          shopUrl: `${getRequestOrigin(req)}/shop`,
        });
        await dispatchTransactionalEmail(updated.email, welcome.subject, welcome.html);
      }

      await recordSecurityEvent({
        userId: updated.id,
        email: updated.email,
        eventType: tokenRow.type === 'email_change' ? 'email_changed' : 'email_verified',
        req,
      });

      res.json({
        verified: true,
        type: tokenRow.type,
        user: sanitizeUserForClient(updated),
      });
    } catch (error) {
      console.error('POST /api/auth/verify-email failed:', error);
      res.status(500).json({ error: 'Verification failed.' });
    }
  });

  router.post('/auth/resend-verification', optionalAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      if (!(await enforceLimit(req, res, 'resend_verify', 5, 60_000))) return;

      const targetEmail =
        req.authUser?.email ||
        String(req.body?.email || '').toLowerCase().trim();
      if (!targetEmail) {
        res.status(400).json({ error: 'Email address is required.' });
        return;
      }

      const [user] = await db
        .select()
        .from(users)
        .where(and(eq(users.email, targetEmail), isNull(users.deletedAt)));

      const isOwnerSession = Boolean(user && req.authUser && req.authUser.id === user.id);
      const uniformUnauthResp = {
        ok: true,
        cooldownSeconds: 60,
        message: 'If your account exists and needs verification, a fresh email has been sent.',
      };

      if (!user) {
        res.json(uniformUnauthResp);
        return;
      }

      if (user.emailVerified && !user.pendingEmail) {
        if (!isOwnerSession) {
          res.json(uniformUnauthResp);
          return;
        }
        res.json({ ok: true, alreadyVerified: true, message: 'Email is already verified.' });
        return;
      }

      const tokenType = user.pendingEmail ? 'email_change' : 'email_verify';
      const destinationEmail = user.pendingEmail || user.email;

      const recentTokens = await db
        .select()
        .from(verificationTokens)
        .where(
          and(
            eq(verificationTokens.userId, user.id),
            eq(verificationTokens.type, tokenType)
          )
        )
        .orderBy(desc(verificationTokens.createdAt))
        .limit(1);

      if (recentTokens[0]) {
        const elapsed = Date.now() - recentTokens[0].createdAt.getTime();
        if (elapsed < VERIFICATION_COOLDOWN_MS) {
          if (!isOwnerSession) {
            res.json(uniformUnauthResp);
            return;
          }
          const waitSec = Math.ceil((VERIFICATION_COOLDOWN_MS - elapsed) / 1000);
          res.status(429).json({
            error: `Please wait ${waitSec}s before requesting another verification link.`,
            retryAfterSeconds: waitSec,
          });
          return;
        }
      }

      // Invalidate old unused tokens
      await db
        .update(verificationTokens)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(verificationTokens.userId, user.id),
            eq(verificationTokens.type, tokenType),
            isNull(verificationTokens.usedAt)
          )
        );

      const { raw, hash } = generateOpaqueToken(24);
      await db.insert(verificationTokens).values({
        userId: user.id,
        identifier: destinationEmail,
        type: tokenType,
        tokenHash: hash,
        expiresAt: new Date(Date.now() + EMAIL_VERIFY_TTL_MS),
      });

      const verifyUrl = `${getRequestOrigin(req)}/verify-email/${encodeURIComponent(raw)}`;
      const tpl =
        tokenType === 'email_change'
          ? renderEmailChangeVerificationEmail({
              name: user.name,
              newEmail: destinationEmail,
              verifyUrl,
            })
          : renderVerificationEmail({ name: user.name, verifyUrl });

      await dispatchTransactionalEmail(destinationEmail, tpl.subject, tpl.html);
      logDevEmailPreview({ type: tokenType, to: destinationEmail, token: raw, url: verifyUrl });

      if (!isOwnerSession) {
        res.json(uniformUnauthResp);
        return;
      }

      res.json({
        ok: true,
        cooldownSeconds: 60,
        message: 'Verification link sent. Please check your inbox.',
        ...(getServerEnv().NODE_ENV !== 'production'
          ? { devVerificationToken: raw }
          : {}),
      });
    } catch (error) {
      console.error('POST /api/auth/resend-verification failed:', error);
      res.status(500).json({ error: 'Unable to resend verification email.' });
    }
  });

  router.post('/auth/forgot-password', async (req, res) => {
    try {
      await ensureSeeded();
      if (!(await enforceLimit(req, res, 'forgot_pw', 6, 60_000))) return;

      const { verifyTurnstileToken } = await import('../lib/security/turnstile.ts');
      const captchaCheck = await verifyTurnstileToken({
        token: typeof req.body?.captchaToken === 'string' ? req.body.captchaToken : '',
        remoteIp: getClientIp(req),
      });
      if (!captchaCheck.ok) {
        res.status(400).json({ error: captchaCheck.error || 'Verification failed.' });
        return;
      }

      const parsed = forgotPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Enter a valid email.' });
        return;
      }

      const email = parsed.data.email;
      const genericMsg =
        'If an account exists with that email, a one-time password reset link has been sent.';

      const [user] = await db
        .select()
        .from(users)
        .where(and(eq(users.email, email), isNull(users.deletedAt)));

      if (user) {
        await db
          .update(verificationTokens)
          .set({ usedAt: new Date() })
          .where(
            and(
              eq(verificationTokens.userId, user.id),
              eq(verificationTokens.type, 'password_reset'),
              isNull(verificationTokens.usedAt)
            )
          );

        const { raw, hash } = generateOpaqueToken(24);
        await db.insert(verificationTokens).values({
          userId: user.id,
          identifier: user.email,
          type: 'password_reset',
          tokenHash: hash,
          expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
        });

        const resetUrl = `${getRequestOrigin(req)}/reset-password/${encodeURIComponent(raw)}`;
        const tpl = renderPasswordResetEmail({ name: user.name, resetUrl });
        await dispatchTransactionalEmail(user.email, tpl.subject, tpl.html);
        logDevEmailPreview({ type: 'password_reset', to: user.email, token: raw, url: resetUrl });

        await recordSecurityEvent({
          userId: user.id,
          email: user.email,
          eventType: 'password_reset_requested',
          req,
        });
      }

      // Non-enumerating response: identical timing/shape regardless of email existence
      res.json({ ok: true, message: genericMsg });
    } catch (error) {
      console.error('POST /api/auth/forgot-password failed:', error);
      res.status(500).json({ error: 'Unable to process password reset request.' });
    }
  });

  router.post('/auth/reset-password', async (req, res) => {
    try {
      await ensureSeeded();
      if (!(await enforceLimit(req, res, 'reset_pw', 8, 60_000))) return;

      const parsed = resetPasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid reset parameters.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const { token, newPassword } = parsed.data;
      const tokenHash = hashToken(token);
      const rows = await db
        .select()
        .from(verificationTokens)
        .where(
          and(
            eq(verificationTokens.tokenHash, tokenHash),
            eq(verificationTokens.type, 'password_reset')
          )
        )
        .limit(1);

      const tokenRow = rows[0];
      if (!tokenRow || !tokenRow.userId) {
        res.status(400).json({ error: 'This password reset link is invalid or expired.' });
        return;
      }

      const check = verifyHashedToken(
        token,
        tokenRow.tokenHash,
        tokenRow.expiresAt,
        tokenRow.usedAt
      );
      if (!check.valid) {
        res.status(400).json({
          error:
            check.reason === 'used'
              ? 'This reset link has already been used.'
              : 'This reset link has expired. Please request a new one.',
        });
        return;
      }

      const [user] = await db.select().from(users).where(eq(users.id, tokenRow.userId));
      if (!user || user.deletedAt) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      await db.transaction(async (tx) => {
        await tx
          .update(verificationTokens)
          .set({ usedAt: new Date() })
          .where(eq(verificationTokens.id, tokenRow.id));

        const nextProviders = Array.from(
          new Set([...(user.authProviders ?? []), 'password'])
        );

        await tx
          .update(users)
          .set({
            passwordHash: hashPassword(newPassword),
            failedLoginAttempts: 0,
            lockedUntil: null,
            tokenVersion: user.tokenVersion + 1,
            authProviders: nextProviders,
            resetToken: null,
            resetTokenExpiry: null,
          })
          .where(eq(users.id, user.id));

        await tx
          .update(sessions)
          .set({ revokedAt: new Date() })
          .where(and(eq(sessions.userId, user.id), isNull(sessions.revokedAt)));
      });

      const notice = renderPasswordChangedEmail({
        name: user.name,
        changedAt: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
        supportEmail: 'namaste@ranaaachar.in',
      });
      await dispatchTransactionalEmail(user.email, notice.subject, notice.html);

      await recordSecurityEvent({
        userId: user.id,
        email: user.email,
        eventType: 'password_changed',
        req,
        metadata: { via: 'reset_token', allSessionsRevoked: true },
      });

      clearSessionCookie(res, req);
      res.json({ ok: true, message: 'Password updated and previous sessions signed out.' });
    } catch (error) {
      console.error('POST /api/auth/reset-password failed:', error);
      res.status(500).json({ error: 'Password reset failed.' });
    }
  });

  router.post('/auth/phone/send-otp', optionalAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      if (!(await enforceLimit(req, res, 'send_otp', 5, 60_000))) return;

      const parsed = sendPhoneOtpSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid mobile number.' });
        return;
      }

      const phone = normalizeIndianPhone(parsed.data.phone);
      const recent = await db
        .select()
        .from(verificationTokens)
        .where(
          and(
            eq(verificationTokens.identifier, phone),
            eq(verificationTokens.type, 'phone_otp')
          )
        )
        .orderBy(desc(verificationTokens.createdAt))
        .limit(1);

      if (recent[0] && Date.now() - recent[0].createdAt.getTime() < 30_000) {
        const waitSec = Math.ceil((30_000 - (Date.now() - recent[0].createdAt.getTime())) / 1000);
        res.status(429).json({
          error: `Please wait ${waitSec}s before requesting another OTP.`,
          retryAfterSeconds: waitSec,
        });
        return;
      }

      await db
        .update(verificationTokens)
        .set({ usedAt: new Date() })
        .where(
          and(
            eq(verificationTokens.identifier, phone),
            eq(verificationTokens.type, 'phone_otp'),
            isNull(verificationTokens.usedAt)
          )
        );

      const { otp, hash } = generateNumericOtp(6);
      await db.insert(verificationTokens).values({
        userId: req.authUser?.id ?? null,
        identifier: phone,
        type: 'phone_otp',
        tokenHash: hash,
        expiresAt: new Date(Date.now() + PHONE_OTP_TTL_MS),
      });

      const smsRes = await phoneOtpProvider.sendOtp(phone, otp);
      logDevEmailPreview({ type: 'phone_otp', to: phone, otp });

      res.json({
        ok: true,
        phone,
        cooldownSeconds: 30,
        provider: smsRes.provider,
        ...(smsRes.devPreviewOtp ? { devPreviewOtp: smsRes.devPreviewOtp } : {}),
      });
    } catch (error) {
      console.error('POST /api/auth/phone/send-otp failed:', error);
      res.status(500).json({ error: 'Could not send OTP.' });
    }
  });

  router.post('/auth/phone/verify-otp', optionalAuth, async (req: AuthRequest, res) => {
    try {
      await ensureSeeded();
      if (!(await enforceLimit(req, res, 'verify_otp', 10, 60_000))) return;

      const parsed = verifyPhoneOtpSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid OTP input.' });
        return;
      }

      const phone = normalizeIndianPhone(parsed.data.phone);
      const otp = parsed.data.otp;

      const rows = await db
        .select()
        .from(verificationTokens)
        .where(
          and(
            eq(verificationTokens.identifier, phone),
            eq(verificationTokens.type, 'phone_otp'),
            isNull(verificationTokens.usedAt)
          )
        )
        .orderBy(desc(verificationTokens.createdAt))
        .limit(1);

      const tokenRow = rows[0];
      if (!tokenRow) {
        res.status(400).json({ error: 'No active OTP found for this number. Request a new code.' });
        return;
      }

      if (tokenRow.attempts >= 5) {
        await db
          .update(verificationTokens)
          .set({ usedAt: new Date() })
          .where(eq(verificationTokens.id, tokenRow.id));
        res.status(429).json({ error: 'Too many invalid OTP attempts. Request a fresh code.' });
        return;
      }

      const check = verifyHashedToken(otp, tokenRow.tokenHash, tokenRow.expiresAt, tokenRow.usedAt);
      if (!check.valid) {
        await db
          .update(verificationTokens)
          .set({ attempts: tokenRow.attempts + 1 })
          .where(eq(verificationTokens.id, tokenRow.id));
        res.status(400).json({
          error: check.reason === 'expired' ? 'OTP has expired. Request a new code.' : 'Incorrect OTP code.',
        });
        return;
      }

      await db
        .update(verificationTokens)
        .set({ usedAt: new Date() })
        .where(eq(verificationTokens.id, tokenRow.id));

      let targetUser: typeof users.$inferSelect | undefined;
      if (req.authUser) {
        if (req.authUser.isBlocked) {
          await recordSecurityEvent({
            userId: req.authUser.id,
            email: req.authUser.email,
            eventType: 'login_blocked',
            req,
            metadata: { provider: 'phone_otp', phone },
          });
          res.status(403).json({ error: 'This account has been suspended by store administration.' });
          return;
        }
        const [updated] = await db
          .update(users)
          .set({
            phone,
            phoneVerified: true,
            authProviders: Array.from(new Set([...(req.authUser.authProviders || []), 'phone_otp'])),
          })
          .where(eq(users.id, req.authUser.id))
          .returning();
        targetUser = updated;
      } else {
        const byPhone = await db
          .select()
          .from(users)
          .where(and(eq(users.phone, phone), isNull(users.deletedAt)))
          .limit(1);
        if (byPhone[0]) {
          if (byPhone[0].isBlocked) {
            await recordSecurityEvent({
              userId: byPhone[0].id,
              email: byPhone[0].email,
              eventType: 'login_blocked',
              req,
              metadata: { provider: 'phone_otp', phone },
            });
            res.status(403).json({ error: 'This account has been suspended by store administration.' });
            return;
          }
          const [updated] = await db
            .update(users)
            .set({ phoneVerified: true })
            .where(eq(users.id, byPhone[0].id))
            .returning();
          targetUser = updated;
        } else {
          const [created] = await db
            .insert(users)
            .values({
              uid: `otp_${crypto.randomUUID()}`,
              email: `mobile.${phone}@phone.ranaaachar.in`,
              name: `Pantry Member (${phone.slice(-4)})`,
              phone,
              phoneVerified: true,
              role: 'customer',
              emailVerified: false,
              authProviders: ['phone_otp'],
            })
            .returning();
          targetUser = created;
        }
      }

      const session = await createDbSession({ userId: targetUser.id, req, rememberMe: true });
      setSessionCookie(res, req, session.rawToken, true);

      await recordSecurityEvent({
        userId: targetUser.id,
        email: targetUser.email,
        eventType: 'login_success',
        req,
        metadata: { provider: 'phone_otp', phone },
      });

      res.json({
        verified: true,
        token: session.rawToken,
        user: sanitizeUserForClient(targetUser),
      });
    } catch (error) {
      console.error('POST /api/auth/phone/verify-otp failed:', error);
      res.status(500).json({ error: 'OTP verification failed.' });
    }
  });

  router.post('/auth/logout', optionalAuth, async (req: AuthRequest, res) => {
    try {
      const { token } = extractRequestToken(req);
      if (token) {
        await revokeDbSessionByToken(token);
      }
      if (req.authUser) {
        await recordSecurityEvent({
          userId: req.authUser.id,
          email: req.authUser.email,
          eventType: 'logout',
          req,
        });
      }
      clearSessionCookie(res, req);
      res.json({ ok: true });
    } catch (error) {
      console.error('POST /api/auth/logout failed:', error);
      res.status(500).json({ error: 'Logout failed.' });
    }
  });

  router.post('/auth/logout-all', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const keepCurrent = Boolean(req.body?.keepCurrent);

      await revokeAllUserSessions(
        userId,
        keepCurrent ? req.authSessionId : undefined
      );

      if (!keepCurrent) {
        clearSessionCookie(res, req);
      }

      await recordSecurityEvent({
        userId,
        email: req.authUser!.email,
        eventType: 'logout_all',
        req,
        metadata: { keepCurrent },
      });

      res.json({ ok: true, keepCurrent });
    } catch (error) {
      console.error('POST /api/auth/logout-all failed:', error);
      res.status(500).json({ error: 'Failed to revoke sessions.' });
    }
  });

  // First-run admin setup/claim or ADMIN_PASSCODE verification (creates DB session too)
  router.post('/auth/admin-access', async (req, res) => {
    try {
      await ensureSeeded();
      if (!(await enforceLimit(req, res, 'admin_access', 8, 60_000))) return;

      const email = String(req.body?.email || 'admin@ranaaachar.in').toLowerCase().trim();
      const passcode = String(req.body?.passcode || '');
      if (passcode.length < 6) {
        res.status(400).json({ error: 'Admin password must be at least 6 characters.' });
        return;
      }

      const envPasscode = process.env.ADMIN_PASSCODE;
      let adminUser: typeof users.$inferSelect | undefined;

      if (envPasscode) {
        const a = Buffer.from(passcode);
        const b = Buffer.from(envPasscode);
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          await recordSecurityEvent({
            email,
            eventType: 'admin_access_failed',
            req,
            metadata: { mode: 'env_passcode' },
          });
          res.status(401).json({ error: 'Incorrect admin passcode.' });
          return;
        }
        const existingAdmins = await db
          .select()
          .from(users)
          .where(and(eq(users.role, 'super_admin'), isNull(users.deletedAt)));
        adminUser = existingAdmins[0];
        if (!adminUser) {
          const [inserted] = await db
            .insert(users)
            .values({
              uid: `admin_${crypto.randomUUID()}`,
              email,
              name: 'Rana Aachar Admin',
              role: 'super_admin',
              emailVerified: true,
              authProviders: ['password'],
            })
            .returning();
          adminUser = inserted;
        }
      } else {
        const existingAdmins = await db
          .select()
          .from(users)
          .where(and(eq(users.role, 'super_admin'), isNull(users.deletedAt)));
        const claimedAdmin = existingAdmins.find((u) => Boolean(u.passwordHash));

        if (claimedAdmin) {
          if (!verifyPassword(passcode, claimedAdmin.passwordHash!)) {
            await recordSecurityEvent({
              userId: claimedAdmin.id,
              email: claimedAdmin.email,
              eventType: 'admin_access_failed',
              req,
              metadata: { mode: 'claimed_admin' },
            });
            res.status(401).json({ error: 'Incorrect admin password.' });
            return;
          }
          adminUser = claimedAdmin;
        } else if (existingAdmins.length > 0) {
          await recordSecurityEvent({
            email,
            eventType: 'admin_access_failed',
            req,
            metadata: { mode: 'existing_oauth_admin_blocked' },
          });
          res.status(403).json({
            error: 'Super Admin already exists. Sign in with your primary method or configure ADMIN_PASSCODE.',
          });
          return;
        } else {
          const [existingByEmail] = await db
            .select()
            .from(users)
            .where(and(eq(users.email, email), isNull(users.deletedAt)));
          if (existingByEmail) {
            if (existingByEmail.isBlocked) {
              res.status(403).json({ error: 'This account has been suspended by store administration.' });
              return;
            }
            if (!existingByEmail.passwordHash) {
              res.status(409).json({
                error: 'An existing passwordless account uses this email. Sign in with your primary method first.',
              });
              return;
            }
            if (!verifyPassword(passcode, existingByEmail.passwordHash)) {
              await recordSecurityEvent({
                userId: existingByEmail.id,
                email: existingByEmail.email,
                eventType: 'admin_access_failed',
                req,
                metadata: { mode: 'bootstrap_existing_password_mismatch' },
              });
              res.status(401).json({ error: 'Incorrect account password.' });
              return;
            }
            const [updated] = await db
              .update(users)
              .set({
                role: 'super_admin',
                emailVerified: true,
              })
              .where(eq(users.id, existingByEmail.id))
              .returning();
            adminUser = updated;
          } else {
            const [inserted] = await db
              .insert(users)
              .values({
                uid: `admin_${crypto.randomUUID()}`,
                email,
                name: 'Rana Aachar Super Admin',
                passwordHash: hashPassword(passcode),
                role: 'super_admin',
                emailVerified: true,
                authProviders: ['password'],
              })
              .returning();
            adminUser = inserted;
          }
        }
      }

      if (adminUser.isBlocked) {
        await recordSecurityEvent({
          userId: adminUser.id,
          email: adminUser.email,
          eventType: 'admin_access_blocked',
          req,
        });
        res.status(403).json({ error: 'This account has been suspended by store administration.' });
        return;
      }

      const session = await createDbSession({ userId: adminUser.id, req, rememberMe: false });
      setSessionCookie(res, req, session.rawToken, false);
      await recordSecurityEvent({
        userId: adminUser.id,
        email: adminUser.email,
        eventType: 'admin_access_success',
        req,
      });
      res.json({ token: session.rawToken, user: sanitizeUserForClient(adminUser) });
    } catch (error) {
      console.error('POST /api/auth/admin-access failed:', error);
      res.status(500).json({ error: 'Admin verification failed.' });
    }
  });

  // ==================== ACCOUNT DASHBOARD ROUTES ====================

  router.get('/account/dashboard', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const [addrRows, orderRows, wishRows, reviewRows, activeSessionRows, recentSecurityRows] =
        await Promise.all([
          db
            .select()
            .from(addresses)
            .where(eq(addresses.userId, userId))
            .orderBy(desc(addresses.isDefault), desc(addresses.createdAt)),
          db
            .select()
            .from(orders)
            .where(eq(orders.userId, userId))
            .orderBy(desc(orders.createdAt)),
          db.select().from(wishlists).where(eq(wishlists.userId, userId)),
          db
            .select()
            .from(reviews)
            .where(eq(reviews.userId, userId))
            .orderBy(desc(reviews.createdAt)),
          db
            .select({ id: sessions.id, lastActiveAt: sessions.lastActiveAt, userAgent: sessions.userAgent })
            .from(sessions)
            .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt))),
          db
            .select({
              id: securityEvents.id,
              eventType: securityEvents.eventType,
              ipAddress: securityEvents.ipAddress,
              createdAt: securityEvents.createdAt,
            })
            .from(securityEvents)
            .where(eq(securityEvents.userId, userId))
            .orderBy(desc(securityEvents.createdAt))
            .limit(8),
        ]);

      const orderIds = orderRows.map((o) => o.id);
      const itemsByOrder: Record<number, Array<typeof orderItems.$inferSelect>> = {};
      if (orderIds.length > 0) {
        const allItems = await db
          .select()
          .from(orderItems)
          .where(inArray(orderItems.orderId, orderIds));
        for (const it of allItems) {
          (itemsByOrder[it.orderId] ??= []).push(it);
        }
      }

      const activeOrdersCount = orderRows.filter((o) =>
        ['placed', 'packed', 'shipped', 'out_for_delivery'].includes(o.orderStatus)
      ).length;
      const totalSpent = orderRows
        .filter((o) => o.orderStatus !== 'cancelled' && o.orderStatus !== 'returned')
        .reduce((sum, o) => sum + o.totalAmount, 0);

      res.json({
        profile: req.authUser,
        stats: {
          totalOrders: orderRows.length,
          activeOrdersCount,
          totalSpent,
          savedAddressesCount: addrRows.length,
          wishlistCount: wishRows.length,
          reviewCount: reviewRows.length,
          activeSessionsCount: activeSessionRows.length,
        },
        addresses: addrRows,
        orders: orderRows.map((o) => ({
          ...sanitizeOrderForCustomer(o),
          items: itemsByOrder[o.id] ?? [],
        })),
        wishlistProductIds: wishRows.map((w) => w.productId),
        reviews: reviewRows,
        activeSessions: activeSessionRows,
        securityEvents: recentSecurityRows,
      });
    } catch (error) {
      console.error('GET /api/account/dashboard failed:', error);
      res.status(500).json({ error: 'Failed to load account dashboard.' });
    }
  });

  // Paginated, searchable, filterable account orders
  router.get('/account/orders', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const q = String(req.query.q || '').trim();
      const status = String(req.query.status || '').trim();
      const fromStr = String(req.query.from || '').trim();
      const toStr = String(req.query.to || '').trim();
      const page = Math.max(1, Number(req.query.page || 1) || 1);
      const limit = Math.min(25, Math.max(1, Number(req.query.limit || 8) || 8));

      const conditions = [eq(orders.userId, userId)];
      if (status && status !== 'all') {
        conditions.push(eq(orders.orderStatus, status));
      }
      if (q) {
        conditions.push(
          or(
            ilike(orders.orderNumber, `%${q}%`),
            ilike(orders.trackingNumber, `%${q}%`),
            ilike(orders.customerName, `%${q}%`)
          )!
        );
      }
      if (fromStr) {
        const d = new Date(fromStr);
        if (!Number.isNaN(d.getTime())) conditions.push(gte(orders.createdAt, d));
      }
      if (toStr) {
        const d = new Date(toStr);
        if (!Number.isNaN(d.getTime())) {
          d.setHours(23, 59, 59, 999);
          conditions.push(lte(orders.createdAt, d));
        }
      }

      const whereClause = and(...conditions);
      const [countRow] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(orders)
        .where(whereClause);
      const total = countRow?.count ?? 0;
      const totalPages = Math.max(1, Math.ceil(total / limit));
      const offset = (page - 1) * limit;

      const orderRows = await db
        .select()
        .from(orders)
        .where(whereClause)
        .orderBy(desc(orders.createdAt))
        .limit(limit)
        .offset(offset);

      const itemsByOrder: Record<number, Array<typeof orderItems.$inferSelect>> = {};
      if (orderRows.length > 0) {
        const allItems = await db
          .select()
          .from(orderItems)
          .where(
            inArray(
              orderItems.orderId,
              orderRows.map((o) => o.id)
            )
          );
        for (const it of allItems) {
          (itemsByOrder[it.orderId] ??= []).push(it);
        }
      }

      res.json({
        orders: orderRows.map((o) => ({
          ...sanitizeOrderForCustomer(o),
          items: itemsByOrder[o.id] ?? [],
        })),
        total,
        page,
        limit,
        totalPages,
      });
    } catch (error) {
      console.error('GET /api/account/orders failed:', error);
      res.status(500).json({ error: 'Failed to load orders.' });
    }
  });

  // Strict owner-isolated Order Detail (returns 404 for another user's order!)
  router.get('/account/orders/:orderNumber', requireAuth, async (req: AuthRequest, res) => {
    try {
      const orderNumber = String(req.params.orderNumber || '').trim().toUpperCase();
      if (!orderNumber) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const [ord] = await db
        .select()
        .from(orders)
        .where(eq(orders.orderNumber, orderNumber));

      const isAllowedAdmin = can(req.authUser, PERMISSIONS.ORDERS_VIEW);
      if (!ord || (ord.userId !== req.authUser!.id && !isAllowedAdmin)) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const [items, returnRows, paymentRows, historyRows] = await Promise.all([
        db.select().from(orderItems).where(eq(orderItems.orderId, ord.id)),
        db
          .select()
          .from(returnRequests)
          .where(eq(returnRequests.orderId, ord.id))
          .orderBy(desc(returnRequests.createdAt)),
        db
          .select()
          .from(payments)
          .where(eq(payments.orderId, ord.id))
          .orderBy(desc(payments.createdAt)),
        db
          .select()
          .from(orderStatusHistory)
          .where(eq(orderStatusHistory.orderId, ord.id))
          .orderBy(orderStatusHistory.createdAt),
      ]);

      const prodIds = Array.from(new Set(items.map((i) => i.productId)));
      const slugMap: Record<number, { slug: string; image: string }> = {};
      if (prodIds.length > 0) {
        const prodRows = await db
          .select({ id: products.id, slug: products.slug, images: products.images })
          .from(products)
          .where(inArray(products.id, prodIds));
        for (const p of prodRows) {
          slugMap[p.id] = { slug: p.slug, image: p.images[0] || '' };
        }
      }

      res.json({
        order: {
          ...sanitizeOrderForCustomer(ord),
          items: items.map((it) => ({
            ...it,
            productSlug: slugMap[it.productId]?.slug ?? '',
            image: slugMap[it.productId]?.image ?? '',
          })),
          returnRequests: returnRows,
          payments: paymentRows.map(sanitizePaymentForCustomer),
          history: historyRows,
        },
      });
    } catch (error) {
      console.error('GET /api/account/orders/:orderNumber failed:', error);
      res.status(500).json({ error: 'Failed to load order details.' });
    }
  });

  // Order Return / Damage Claim with configurable window & up to 3 photos
  router.post('/account/orders/:orderNumber/return', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await enforceLimit(req, res, 'order_return', 10, 60_000))) return;
      const orderNumber = String(req.params.orderNumber || '').trim().toUpperCase();
      const [ord] = await db
        .select()
        .from(orders)
        .where(eq(orders.orderNumber, orderNumber));

      if (!ord || ord.userId !== req.authUser!.id) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }

      const [storeRow] = await db.select().from(settings).where(eq(settings.key, 'store'));
      const storeVal = (storeRow?.value ?? {}) as Record<string, unknown>;
      const returnWindowDays = Number(storeVal.returnWindowDays ?? 7);

      const windowCheck = canCustomerRequestReturn(
        ord.orderStatus,
        ord.deliveredAt,
        returnWindowDays
      );
      if (!windowCheck.allowed) {
        res.status(400).json({
          error: windowCheck.reason || 'Return or jar-issue requests apply to delivered orders.',
        });
        return;
      }

      const parsed = orderReturnRequestSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid return details.' });
        return;
      }

      const created = await db.transaction(async (tx) => {
        const [retRow] = await tx
          .insert(returnRequests)
          .values({
            orderId: ord.id,
            userId: req.authUser!.id,
            reason: parsed.data.reason,
            details: sanitizeText(parsed.data.details),
            photos: parsed.data.photos ?? [],
            status: 'requested',
          })
          .returning();

        await tx
          .update(orders)
          .set({
            orderStatus: 'return_requested',
            timeline: [
              ...(ord.timeline || []),
              {
                status: 'return_requested',
                title: 'Return / Jar Issue Requested',
                description: `Customer submitted claim (${parsed.data.reason}).`,
                timestamp: new Date().toISOString(),
              },
            ],
            updatedAt: new Date(),
          })
          .where(eq(orders.id, ord.id));

        await tx.insert(orderStatusHistory).values({
          orderId: ord.id,
          fromStatus: ord.orderStatus,
          toStatus: 'return_requested',
          actorType: 'customer',
          actorId: req.authUser!.id,
          actorLabel: req.authUser!.name,
          note: `Return requested (${parsed.data.reason}): ${sanitizeText(parsed.data.details).slice(0, 120)}`,
        });

        return retRow;
      });

      res.status(201).json({ returnRequest: created });
    } catch (error) {
      console.error('POST /api/account/orders/:orderNumber/return failed:', error);
      res.status(500).json({ error: 'Unable to submit return request.' });
    }
  });

  // ==================== ADDRESS BOOK ROUTES ====================

  router.get('/account/addresses', requireAuth, async (req: AuthRequest, res) => {
    try {
      const rows = await db
        .select()
        .from(addresses)
        .where(eq(addresses.userId, req.authUser!.id))
        .orderBy(desc(addresses.isDefault), desc(addresses.createdAt));
      res.json({ addresses: rows });
    } catch (error) {
      console.error('GET /api/account/addresses failed:', error);
      res.status(500).json({ error: 'Failed to load saved addresses.' });
    }
  });

  router.post('/account/addresses', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const existing = await db
        .select({ id: addresses.id })
        .from(addresses)
        .where(eq(addresses.userId, userId));

      if (existing.length >= MAX_ADDRESSES_PER_USER) {
        res.status(400).json({
          error: `You can save up to ${MAX_ADDRESSES_PER_USER} addresses. Delete an older address first.`,
        });
        return;
      }

      const parsed = indianAddressSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid address fields.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const makeDefault = parsed.data.isDefault || existing.length === 0;
      const created = await db.transaction(async (tx) => {
        if (makeDefault) {
          await tx
            .update(addresses)
            .set({ isDefault: false })
            .where(eq(addresses.userId, userId));
        }
        const [inserted] = await tx
          .insert(addresses)
          .values({
            userId,
            label: sanitizeText(parsed.data.label),
            addressType: parsed.data.addressType,
            fullName: sanitizeText(parsed.data.fullName),
            phone: parsed.data.phone,
            line1: sanitizeText(parsed.data.line1),
            line2: sanitizeText(parsed.data.line2 || ''),
            landmark: sanitizeText(parsed.data.landmark || ''),
            city: sanitizeText(parsed.data.city),
            state: sanitizeText(parsed.data.state),
            pincode: parsed.data.pincode,
            country: sanitizeText(parsed.data.country || 'India'),
            isDefault: makeDefault,
          })
          .returning();
        return inserted;
      });

      res.status(201).json({ address: created });
    } catch (error) {
      console.error('POST /api/account/addresses failed:', error);
      res.status(500).json({ error: 'Failed to save address.' });
    }
  });

  router.patch('/account/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const id = parsePositiveIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid address ID.' });
        return;
      }

      const [existing] = await db
        .select()
        .from(addresses)
        .where(and(eq(addresses.id, id), eq(addresses.userId, userId)));
      if (!existing) {
        res.status(404).json({ error: 'Address not found.' });
        return;
      }

      const parsed = indianAddressSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid address fields.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const makeDefault = parsed.data.isDefault || existing.isDefault;
      const updated = await db.transaction(async (tx) => {
        if (makeDefault) {
          await tx
            .update(addresses)
            .set({ isDefault: false })
            .where(eq(addresses.userId, userId));
        }
        const [row] = await tx
          .update(addresses)
          .set({
            label: sanitizeText(parsed.data.label),
            addressType: parsed.data.addressType,
            fullName: sanitizeText(parsed.data.fullName),
            phone: parsed.data.phone,
            line1: sanitizeText(parsed.data.line1),
            line2: sanitizeText(parsed.data.line2 || ''),
            landmark: sanitizeText(parsed.data.landmark || ''),
            city: sanitizeText(parsed.data.city),
            state: sanitizeText(parsed.data.state),
            pincode: parsed.data.pincode,
            country: sanitizeText(parsed.data.country || 'India'),
            isDefault: makeDefault,
          })
          .where(and(eq(addresses.id, id), eq(addresses.userId, userId)))
          .returning();
        return row;
      });

      res.json({ address: updated });
    } catch (error) {
      console.error('PATCH /api/account/addresses/:id failed:', error);
      res.status(500).json({ error: 'Failed to update address.' });
    }
  });

  router.post('/account/addresses/:id/default', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const id = parsePositiveIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid address ID.' });
        return;
      }
      const [existing] = await db
        .select()
        .from(addresses)
        .where(and(eq(addresses.id, id), eq(addresses.userId, userId)));
      if (!existing) {
        res.status(404).json({ error: 'Address not found.' });
        return;
      }

      const updated = await db.transaction(async (tx) => {
        await tx
          .update(addresses)
          .set({ isDefault: false })
          .where(eq(addresses.userId, userId));
        const [row] = await tx
          .update(addresses)
          .set({ isDefault: true })
          .where(and(eq(addresses.id, id), eq(addresses.userId, userId)))
          .returning();
        return row;
      });

      res.json({ address: updated });
    } catch (error) {
      console.error('POST /api/account/addresses/:id/default failed:', error);
      res.status(500).json({ error: 'Failed to set default address.' });
    }
  });

  router.delete('/account/addresses/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const id = parsePositiveIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid address ID.' });
        return;
      }
      const [existing] = await db
        .select()
        .from(addresses)
        .where(and(eq(addresses.id, id), eq(addresses.userId, userId)));
      if (!existing) {
        res.status(404).json({ error: 'Address not found.' });
        return;
      }

      await db
        .delete(addresses)
        .where(and(eq(addresses.id, id), eq(addresses.userId, userId)));

      if (existing.isDefault) {
        const [fallback] = await db
          .select()
          .from(addresses)
          .where(eq(addresses.userId, userId))
          .orderBy(desc(addresses.createdAt))
          .limit(1);
        if (fallback) {
          await db
            .update(addresses)
            .set({ isDefault: true })
            .where(eq(addresses.id, fallback.id));
        }
      }

      res.json({ deleted: true });
    } catch (error) {
      console.error('DELETE /api/account/addresses/:id failed:', error);
      res.status(500).json({ error: 'Failed to delete address.' });
    }
  });

  // ==================== ACCOUNT REVIEWS ROUTES ====================

  router.get('/account/reviews', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const rows = await db
        .select({
          id: reviews.id,
          productId: reviews.productId,
          rating: reviews.rating,
          title: reviews.title,
          comment: reviews.comment,
          status: reviews.status,
          verifiedPurchase: reviews.verifiedPurchase,
          helpfulCount: reviews.helpfulCount,
          createdAt: reviews.createdAt,
          productName: products.name,
          productSlug: products.slug,
          productImages: products.images,
        })
        .from(reviews)
        .innerJoin(products, eq(reviews.productId, products.id))
        .where(eq(reviews.userId, userId))
        .orderBy(desc(reviews.createdAt));

      res.json({
        reviews: rows.map((r) => ({
          id: r.id,
          productId: r.productId,
          productName: r.productName,
          productSlug: r.productSlug,
          productImage: r.productImages[0] || '',
          rating: r.rating,
          title: r.title,
          comment: r.comment,
          status: r.status,
          verifiedPurchase: r.verifiedPurchase,
          helpfulCount: r.helpfulCount,
          createdAt: r.createdAt,
        })),
      });
    } catch (error) {
      console.error('GET /api/account/reviews failed:', error);
      res.status(500).json({ error: 'Failed to load your reviews.' });
    }
  });

  router.patch('/account/reviews/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid review ID.' });
        return;
      }
      const [existing] = await db
        .select()
        .from(reviews)
        .where(and(eq(reviews.id, id), eq(reviews.userId, req.authUser!.id)));
      if (!existing) {
        res.status(404).json({ error: 'Review not found.' });
        return;
      }

      const parsed = accountReviewUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid review fields.' });
        return;
      }

      const [updated] = await db
        .update(reviews)
        .set({
          rating: parsed.data.rating,
          title: sanitizeText(parsed.data.title),
          comment: sanitizeText(parsed.data.comment),
        })
        .where(and(eq(reviews.id, id), eq(reviews.userId, req.authUser!.id)))
        .returning();

      await recalculateProductRatings(existing.productId);
      invalidateHomeCache();
      res.json({ review: updated });
    } catch (error) {
      console.error('PATCH /api/account/reviews/:id failed:', error);
      res.status(500).json({ error: 'Failed to update review.' });
    }
  });

  router.delete('/account/reviews/:id', requireAuth, async (req: AuthRequest, res) => {
    try {
      const id = parsePositiveIntId(req.params.id);
      if (!id) {
        res.status(400).json({ error: 'Invalid review ID.' });
        return;
      }
      const [existing] = await db
        .select()
        .from(reviews)
        .where(and(eq(reviews.id, id), eq(reviews.userId, req.authUser!.id)));
      if (!existing) {
        res.status(404).json({ error: 'Review not found.' });
        return;
      }

      await db
        .delete(reviews)
        .where(and(eq(reviews.id, id), eq(reviews.userId, req.authUser!.id)));

      await recalculateProductRatings(existing.productId);
      invalidateHomeCache();
      res.json({ deleted: true });
    } catch (error) {
      console.error('DELETE /api/account/reviews/:id failed:', error);
      res.status(500).json({ error: 'Failed to delete review.' });
    }
  });

  // ==================== PROFILE, SECURITY & GDPR/PRIVACY ROUTES ====================

  router.patch('/account/profile', requireAuth, async (req: AuthRequest, res) => {
    try {
      const parsed = profileUpdateSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid profile fields.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const currentPhone = cleanIndianMobile(req.authUser!.phone || '');
      const nextPhone = parsed.data.phone ? cleanIndianMobile(parsed.data.phone) : '';
      const phoneChanged = nextPhone !== currentPhone;

      const [updated] = await db
        .update(users)
        .set({
          name: sanitizeText(parsed.data.name),
          phone: nextPhone,
          ...(phoneChanged ? { phoneVerified: false } : {}),
          birthday: parsed.data.birthday,
          ...(parsed.data.avatarUrl !== undefined ? { avatarUrl: parsed.data.avatarUrl } : {}),
        })
        .where(eq(users.id, req.authUser!.id))
        .returning();

      res.json({ profile: sanitizeUserForClient(updated) });
    } catch (error) {
      console.error('PATCH /api/account/profile failed:', error);
      res.status(500).json({ error: 'Failed to update profile.' });
    }
  });

  router.patch('/account/preferences', requireAuth, async (req: AuthRequest, res) => {
    try {
      const parsed = notificationPrefsSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: 'Invalid notification preferences.' });
        return;
      }
      const [updated] = await db
        .update(users)
        .set({ notificationPrefs: parsed.data })
        .where(eq(users.id, req.authUser!.id))
        .returning();

      res.json({ profile: sanitizeUserForClient(updated) });
    } catch (error) {
      console.error('PATCH /api/account/preferences failed:', error);
      res.status(500).json({ error: 'Failed to update preferences.' });
    }
  });

  router.post('/account/change-email', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await enforceLimit(req, res, 'change_email', 5, 60_000))) return;
      const parsed = changeEmailSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid email request.' });
        return;
      }

      const [user] = await db.select().from(users).where(eq(users.id, req.authUser!.id));
      if (!user || user.deletedAt) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      if (user.passwordHash) {
        if (!parsed.data.currentPassword || !verifyPassword(parsed.data.currentPassword, user.passwordHash)) {
          res.status(401).json({ error: 'Current password is incorrect.' });
          return;
        }
      }

      const newEmail = parsed.data.newEmail;
      if (newEmail === user.email) {
        res.status(400).json({ error: 'That is already your active email address.' });
        return;
      }

      const conflict = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.email, newEmail), isNull(users.deletedAt)));
      if (conflict.length > 0) {
        res.status(409).json({ error: 'This email address is already registered to another account.' });
        return;
      }

      await db.transaction(async (tx) => {
        await tx
          .update(users)
          .set({ pendingEmail: newEmail })
          .where(eq(users.id, user.id));

        await tx
          .update(verificationTokens)
          .set({ usedAt: new Date() })
          .where(
            and(
              eq(verificationTokens.userId, user.id),
              eq(verificationTokens.type, 'email_change'),
              isNull(verificationTokens.usedAt)
            )
          );
      });

      const { raw, hash } = generateOpaqueToken(24);
      await db.insert(verificationTokens).values({
        userId: user.id,
        identifier: newEmail,
        type: 'email_change',
        tokenHash: hash,
        expiresAt: new Date(Date.now() + EMAIL_VERIFY_TTL_MS),
      });

      const verifyUrl = `${getRequestOrigin(req)}/verify-email/${encodeURIComponent(raw)}`;
      const tpl = renderEmailChangeVerificationEmail({
        name: user.name,
        newEmail,
        verifyUrl,
      });
      await dispatchTransactionalEmail(newEmail, tpl.subject, tpl.html);
      logDevEmailPreview({ type: 'email_change', to: newEmail, token: raw, url: verifyUrl });

      res.json({
        ok: true,
        pendingEmail: newEmail,
        message: `Confirmation link sent to ${newEmail}. Your email updates once confirmed.`,
        ...(getServerEnv().NODE_ENV !== 'production' ? { devVerificationToken: raw } : {}),
      });
    } catch (error) {
      console.error('POST /api/account/change-email failed:', error);
      res.status(500).json({ error: 'Unable to initiate email change.' });
    }
  });

  router.post('/account/change-password', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await enforceLimit(req, res, 'change_password', 8, 60_000))) return;
      const parsed = changePasswordSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({
          error: parsed.error.issues[0]?.message || 'Invalid password input.',
          fieldErrors: parsed.error.flatten().fieldErrors,
        });
        return;
      }

      const [user] = await db.select().from(users).where(eq(users.id, req.authUser!.id));
      if (!user || user.deletedAt) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      if (user.passwordHash) {
        if (!verifyPassword(parsed.data.currentPassword, user.passwordHash)) {
          res.status(401).json({ error: 'Current password is incorrect.' });
          return;
        }
      }

      await db
        .update(users)
        .set({
          passwordHash: hashPassword(parsed.data.newPassword),
          authProviders: Array.from(new Set([...(user.authProviders ?? []), 'password'])),
        })
        .where(eq(users.id, user.id));

      // Revoke all other sessions while preserving the active device session
      await revokeAllUserSessions(user.id, req.authSessionId);

      const notice = renderPasswordChangedEmail({
        name: user.name,
        changedAt: new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
        supportEmail: 'namaste@ranaaachar.in',
      });
      await dispatchTransactionalEmail(user.email, notice.subject, notice.html);

      await recordSecurityEvent({
        userId: user.id,
        email: user.email,
        eventType: 'password_changed',
        req,
        metadata: { via: 'profile_security', revokedOtherSessions: true },
      });

      res.json({ ok: true, message: 'Password updated and other signed-in devices logged out.' });
    } catch (error) {
      console.error('POST /api/account/change-password failed:', error);
      res.status(500).json({ error: 'Unable to change password.' });
    }
  });

  router.get('/account/export', requireAuth, async (req: AuthRequest, res) => {
    try {
      const userId = req.authUser!.id;
      const [userRow] = await db.select().from(users).where(eq(users.id, userId));
      const [addrRows, orderRows, wishRows, reviewRows, secRows] = await Promise.all([
        db.select().from(addresses).where(eq(addresses.userId, userId)),
        db.select().from(orders).where(eq(orders.userId, userId)),
        db.select().from(wishlists).where(eq(wishlists.userId, userId)),
        db.select().from(reviews).where(eq(reviews.userId, userId)),
        db
          .select({
            eventType: securityEvents.eventType,
            ipAddress: securityEvents.ipAddress,
            createdAt: securityEvents.createdAt,
          })
          .from(securityEvents)
          .where(eq(securityEvents.userId, userId))
          .orderBy(desc(securityEvents.createdAt))
          .limit(50),
      ]);

      const exportPayload = {
        exportedAt: new Date().toISOString(),
        brand: 'Rana Aachar',
        profile: userRow ? sanitizeUserForClient(userRow) : req.authUser,
        addresses: addrRows,
        orders: orderRows.map(sanitizeOrderForCustomer),
        wishlistProductIds: wishRows.map((w) => w.productId),
        reviews: reviewRows,
        recentSecurityActivity: secRows,
      };

      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Disposition', 'attachment; filename="rana-aachar-my-data.json"');
      res.send(JSON.stringify(exportPayload, null, 2));
    } catch (error) {
      console.error('GET /api/account/export failed:', error);
      res.status(500).json({ error: 'Failed to export your account data.' });
    }
  });

  router.post('/account/delete', requireAuth, async (req: AuthRequest, res) => {
    try {
      if (!(await enforceLimit(req, res, 'delete_account', 5, 60_000))) return;
      const parsed = deleteAccountSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message || 'Confirmation required.' });
        return;
      }

      const [user] = await db.select().from(users).where(eq(users.id, req.authUser!.id));
      if (!user || user.deletedAt) {
        res.status(404).json({ error: 'Account not found.' });
        return;
      }

      if (user.passwordHash) {
        if (!parsed.data.password || !verifyPassword(parsed.data.password, user.passwordHash)) {
          res.status(401).json({ error: 'Password verification failed. Account was not deleted.' });
          return;
        }
      }

      const suffix = `${user.id}_${Date.now()}`;
      await db.transaction(async (tx) => {
        // Anonymize historical orders to preserve GST/accounting records without PII
        const userOrders = await tx
          .select()
          .from(orders)
          .where(eq(orders.userId, user.id));
        for (const ord of userOrders) {
          await tx
            .update(orders)
            .set({
              userId: null,
              customerName: 'Deleted Customer',
              customerEmail: `anonymized_${suffix}@deleted.local`,
              customerPhone: '0000000000',
              shippingAddress: {
                fullName: 'Deleted Customer',
                phone: '0000000000',
                line1: 'Redacted per privacy request',
                line2: '',
                city: ord.shippingAddress.city,
                state: ord.shippingAddress.state,
                pincode: ord.shippingAddress.pincode,
                country: ord.shippingAddress.country,
              },
              giftMessage: null,
              orderNotes: null,
            })
            .where(eq(orders.id, ord.id));
        }

        await tx.delete(addresses).where(eq(addresses.userId, user.id));
        await tx.delete(wishlists).where(eq(wishlists.userId, user.id));
        await tx.delete(carts).where(eq(carts.userId, user.id));
        await tx.delete(verificationTokens).where(eq(verificationTokens.userId, user.id));
        await tx
          .update(sessions)
          .set({ revokedAt: new Date() })
          .where(eq(sessions.userId, user.id));

        await tx
          .update(users)
          .set({
            uid: `deleted_${suffix}`,
            email: `deleted_${suffix}@deleted.local`,
            name: 'Deleted User',
            phone: '',
            phoneVerified: false,
            birthday: null,
            avatarUrl: null,
            pendingEmail: null,
            passwordHash: null,
            tokenVersion: user.tokenVersion + 1,
            deletedAt: new Date(),
          })
          .where(eq(users.id, user.id));
      });

      await recordSecurityEvent({
        userId: null,
        email: null,
        eventType: 'account_deleted',
        req,
        metadata: { anonymizedUserId: user.id },
      });

      clearSessionCookie(res, req);
      res.json({ deleted: true });
    } catch (error) {
      console.error('POST /api/account/delete failed:', error);
      res.status(500).json({ error: 'Unable to delete account right now.' });
    }
  });

  // Preserve toggle route for backward compatibility
  router.post('/account/wishlist/:productId', requireAuth, async (req: AuthRequest, res) => {
    try {
      const productId = parsePositiveIntId(req.params.productId);
      if (!productId) {
        res.status(400).json({ error: 'Invalid product ID.' });
        return;
      }
      const existing = await db
        .select()
        .from(wishlists)
        .where(and(eq(wishlists.userId, req.authUser!.id), eq(wishlists.productId, productId)));
      if (existing.length > 0) {
        await db
          .delete(wishlists)
          .where(and(eq(wishlists.userId, req.authUser!.id), eq(wishlists.productId, productId)));
        res.json({ wishlisted: false });
        return;
      }
      await db.insert(wishlists).values({ userId: req.authUser!.id, productId });
      res.json({ wishlisted: true });
    } catch (error) {
      console.error('POST /api/account/wishlist/:productId failed:', error);
      res.status(500).json({ error: 'Failed to update wishlist.' });
    }
  });

  return router;
}
