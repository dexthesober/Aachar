import { and, eq, isNull } from 'drizzle-orm';
import { db } from './index.ts';
import { users } from './schema.ts';
import { resolveEffectivePermissions } from '../lib/admin/permissions.ts';

const OWNER_ADMIN_EMAIL = 'tutunastrom@gmail.com';

export class UnverifiedOAuthEmailError extends Error {
  constructor(message = 'Your Google email must be verified before linking an existing account.') {
    super(message);
    this.name = 'UnverifiedOAuthEmailError';
  }
}

export function sanitizeUserForClient(row: typeof users.$inferSelect) {
  const effectivePermissions = resolveEffectivePermissions({
    role: row.role,
    permissions: row.permissions ?? [],
  });
  return {
    id: row.id,
    uid: row.uid,
    email: row.email,
    name: row.name,
    phone: row.phone ?? '',
    phoneVerified: row.phoneVerified,
    birthday: row.birthday ?? null,
    avatarUrl: row.avatarUrl ?? null,
    pendingEmail: row.pendingEmail ?? null,
    role: row.role,
    permissions: effectivePermissions,
    isBlocked: Boolean(row.isBlocked),
    emailVerified: row.emailVerified,
    notificationPrefs: row.notificationPrefs ?? {
      orderUpdates: true,
      offers: true,
      whatsappOptIn: false,
    },
    authProviders: row.authProviders ?? ['password'],
    hasPassword: Boolean(row.passwordHash),
    createdAt: row.createdAt,
  };
}

export async function getOrCreateFirebaseUser(
  uid: string,
  email: string,
  name?: string,
  firebaseEmailVerified = true,
  avatarUrl?: string | null
) {
  try {
    const normalizedEmail = email.toLowerCase().trim();
    const isInitialOwner = normalizedEmail === OWNER_ADMIN_EMAIL;
    const existingByEmail = await db
      .select()
      .from(users)
      .where(and(eq(users.email, normalizedEmail), isNull(users.deletedAt)));

    if (existingByEmail.length > 0) {
      const current = existingByEmail[0];
      // Prevent unverified OAuth claim from hijacking an existing email+password account
      if (!firebaseEmailVerified && current.uid !== uid) {
        throw new UnverifiedOAuthEmailError();
      }

      const nextRole =
        isInitialOwner && current.role === 'customer'
          ? 'super_admin'
          : current.role;
      const providers = Array.from(
        new Set([...(current.authProviders ?? ['password']), 'google'])
      );

      const [updated] = await db
        .update(users)
        .set({
          uid,
          name: name || current.name,
          emailVerified: true,
          role: nextRole,
          avatarUrl: current.avatarUrl || avatarUrl || null,
          authProviders: providers,
        })
        .where(eq(users.id, current.id))
        .returning();
      return { user: updated, linkedNewGoogle: !current.authProviders?.includes('google') };
    }

    if (!firebaseEmailVerified) {
      throw new UnverifiedOAuthEmailError();
    }

    const result = await db
      .insert(users)
      .values({
        uid,
        email: normalizedEmail,
        name: name || normalizedEmail.split('@')[0],
        role: isInitialOwner ? 'super_admin' : 'customer',
        emailVerified: true,
        avatarUrl: avatarUrl || null,
        authProviders: ['google'],
      })
      .onConflictDoUpdate({
        target: users.uid,
        set: {
          email: normalizedEmail,
          name: name || normalizedEmail.split('@')[0],
          emailVerified: true,
        },
      })
      .returning();

    return { user: result[0], linkedNewGoogle: false };
  } catch (error) {
    if (error instanceof UnverifiedOAuthEmailError) {
      throw error;
    }
    console.error('Database query failed in getOrCreateFirebaseUser:', error);
    throw new Error('Failed to synchronize user profile.', { cause: error });
  }
}

export async function getUserById(id: number) {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(and(eq(users.id, id), isNull(users.deletedAt)));
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in getUserById:', error);
    throw new Error('Failed to load user record.', { cause: error });
  }
}

export async function getUserByEmail(email: string) {
  try {
    const rows = await db
      .select()
      .from(users)
      .where(and(eq(users.email, email.toLowerCase().trim()), isNull(users.deletedAt)));
    return rows[0] ?? null;
  } catch (error) {
    console.error('Database query failed in getUserByEmail:', error);
    throw new Error('Failed to lookup user by email.', { cause: error });
  }
}
