import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

const LEVEL_RANK: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const SENSITIVE_KEY_RE =
  /pass|secret|token|cookie|authorization|apikey|api_key|signature|gstin|phone|email|card|cvv|otp|ssn/i;

function resolveActiveLevel(): LogLevel {
  const raw = String(process.env.LOG_LEVEL || 'info').toLowerCase();
  if (raw === 'debug' || raw === 'info' || raw === 'warn' || raw === 'error') {
    return raw;
  }
  return 'info';
}

export function maskEmail(email: string): string {
  const clean = email.trim();
  const at = clean.indexOf('@');
  if (at <= 1) return '***@***';
  const local = clean.slice(0, at);
  const domain = clean.slice(at + 1);
  return `${local[0]}***${local.slice(-1)}@${domain}`;
}

export function maskPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length < 4) return '****';
  return `******${digits.slice(-4)}`;
}

export function redactSensitiveValue(value: unknown, depth = 0): unknown {
  if (depth > 5) return '[Truncated]';
  if (value === null || value === undefined) return value;

  if (typeof value === 'string') {
    if (value.length > 500) return `${value.slice(0, 500)}...[truncated]`;
    return value
      .replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer [REDACTED]')
      .replace(/ras_[A-Za-z0-9_-]+/g, 'ras_[REDACTED]')
      .replace(/rzp_(?:live|test)_[A-Za-z0-9]+/g, 'rzp_[REDACTED]');
  }

  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => redactSensitiveValue(item, depth + 1));
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: redactSensitiveValue(value.message, depth + 1),
      stack: process.env.NODE_ENV === 'production' ? undefined : value.stack,
    };
  }

  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_RE.test(k)) {
        if (/email/i.test(k) && typeof v === 'string' && v.includes('@')) {
          out[k] = maskEmail(v);
        } else if (/phone|mobile/i.test(k) && typeof v === 'string') {
          out[k] = maskPhone(v);
        } else {
          out[k] = '[REDACTED]';
        }
      } else {
        out[k] = redactSensitiveValue(v, depth + 1);
      }
    }
    return out;
  }

  return value;
}

export function writeStructuredLog(
  level: LogLevel,
  message: string,
  meta?: Record<string, unknown>
): void {
  if (LEVEL_RANK[level] < LEVEL_RANK[resolveActiveLevel()]) return;
  const entry = {
    ts: new Date().toISOString(),
    level,
    service: 'rana-aachar',
    msg: message,
    ...(meta ? (redactSensitiveValue(meta) as Record<string, unknown>) : {}),
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

export const logger = {
  debug: (msg: string, meta?: Record<string, unknown>) => writeStructuredLog('debug', msg, meta),
  info: (msg: string, meta?: Record<string, unknown>) => writeStructuredLog('info', msg, meta),
  warn: (msg: string, meta?: Record<string, unknown>) => writeStructuredLog('warn', msg, meta),
  error: (msg: string, meta?: Record<string, unknown>) => writeStructuredLog('error', msg, meta),
};

export interface RequestWithId extends Request {
  requestId?: string;
}

export function requestLoggerMiddleware(
  req: RequestWithId,
  res: Response,
  next: NextFunction
): void {
  const incomingId = typeof req.headers['x-request-id'] === 'string'
    ? req.headers['x-request-id'].trim().slice(0, 64)
    : '';
  const requestId = incomingId || crypto.randomUUID();
  req.requestId = requestId;
  res.setHeader('X-Request-Id', requestId);

  const startedAt = Date.now();
  res.on('finish', () => {
    if (!req.path.startsWith('/api')) return;
    const durationMs = Date.now() - startedAt;
    const level: LogLevel =
      res.statusCode >= 500 ? 'error' : res.statusCode >= 400 ? 'warn' : 'info';
    writeStructuredLog(level, 'http_request', {
      requestId,
      method: req.method,
      path: req.path,
      status: res.statusCode,
      durationMs,
    });
  });

  next();
}
