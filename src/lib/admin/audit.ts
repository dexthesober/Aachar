import type { Request } from 'express';
import { db } from '../../db/index.ts';
import { auditLogs } from '../../db/schema.ts';
import { getClientIp, type AuthRequest } from '../../middleware/auth.ts';

export type AuditAction =
  | 'create'
  | 'update'
  | 'delete'
  | 'status_change'
  | 'refund'
  | 'login'
  | 'security';

export interface WriteAuditInput {
  req?: AuthRequest | Request;
  actorId?: number | null;
  actorEmail?: string;
  actorRole?: string;
  action: AuditAction;
  entityType: string;
  entityId: string | number;
  summary: string;
  beforeValues?: Record<string, unknown> | null;
  afterValues?: Record<string, unknown> | null;
}

const REDACT_KEYS = new Set([
  'password',
  'passwordHash',
  'reauthPassword',
  'token',
  'tokenHash',
  'secret',
  'razorpaySignature',
]);

function scrubSensitiveFields(
  obj: Record<string, unknown> | null | undefined
): Record<string, unknown> | null {
  if (!obj) return null;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (REDACT_KEYS.has(k)) {
      out[k] = '[REDACTED]';
    } else {
      out[k] = v;
    }
  }
  return out;
}

export async function writeAuditLog(
  input: WriteAuditInput,
  executor: typeof db = db
): Promise<void> {
  try {
    const authReq = input.req as AuthRequest | undefined;
    const actorId = input.actorId ?? authReq?.authUser?.id ?? null;
    const actorEmail = input.actorEmail ?? authReq?.authUser?.email ?? 'system';
    const actorRole = input.actorRole ?? authReq?.authUser?.role ?? 'system';
    const ipAddress = input.req ? getClientIp(input.req).slice(0, 64) : '';

    await executor.insert(auditLogs).values({
      actorId,
      actorEmail,
      actorRole,
      action: input.action,
      entityType: input.entityType,
      entityId: String(input.entityId),
      summary: input.summary,
      beforeValues: scrubSensitiveFields(input.beforeValues),
      afterValues: scrubSensitiveFields(input.afterValues),
      ipAddress,
    });
  } catch (err) {
    console.error('writeAuditLog warning:', err);
  }
}
