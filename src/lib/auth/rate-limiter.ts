export interface RateLimitCheckResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimiterStore {
  consume(key: string, limit: number, windowMs: number): Promise<RateLimitCheckResult>;
}

export const MAX_FAILED_LOGIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000;

const MAX_MEMORY_BUCKETS = 10_000;

export class InMemoryRateLimiter implements RateLimiterStore {
  private buckets = new Map<string, { hits: number[]; expiresAt: number }>();

  private pruneExpired(now: number): void {
    for (const [k, entry] of this.buckets.entries()) {
      if (entry.expiresAt <= now) {
        this.buckets.delete(k);
      }
    }
    while (this.buckets.size >= MAX_MEMORY_BUCKETS) {
      const oldestKey = this.buckets.keys().next().value;
      if (oldestKey === undefined) break;
      this.buckets.delete(oldestKey);
    }
  }

  async consume(key: string, limit: number, windowMs: number): Promise<RateLimitCheckResult> {
    const now = Date.now();
    if (this.buckets.size >= MAX_MEMORY_BUCKETS) {
      this.pruneExpired(now);
    }

    const existing = this.buckets.get(key);
    const recent = (existing?.hits || []).filter((ts) => now - ts < windowMs);
    if (recent.length >= limit) {
      const oldest = recent[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    }
    recent.push(now);
    this.buckets.delete(key);
    this.buckets.set(key, { hits: recent, expiresAt: now + windowMs });
    return {
      allowed: true,
      remaining: Math.max(0, limit - recent.length),
      retryAfterSeconds: 0,
    };
  }
}

export class UpstashRedisRateLimiter implements RateLimiterStore {
  constructor(
    private readonly restUrl: string,
    private readonly restToken: string,
    private readonly fallback = new InMemoryRateLimiter()
  ) {}

  async consume(key: string, limit: number, windowMs: number): Promise<RateLimitCheckResult> {
    const redisKey = `ra:rl:${key}`;
    try {
      const res = await fetch(`${this.restUrl.replace(/\/+$/, '')}/pipeline`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.restToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify([
          ['INCR', redisKey],
          ['PEXPIRE', redisKey, String(windowMs), 'NX'],
          ['PTTL', redisKey],
        ]),
        signal: AbortSignal.timeout(1500),
      });
      if (!res.ok) {
        return this.fallback.consume(key, limit, windowMs);
      }
      const data = (await res.json()) as Array<{ result?: number }>;
      const count = Number(data?.[0]?.result ?? 1);
      const ttlMs = Math.max(1000, Number(data?.[2]?.result ?? windowMs));
      if (count > limit) {
        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.ceil(ttlMs / 1000),
        };
      }
      return {
        allowed: true,
        remaining: Math.max(0, limit - count),
        retryAfterSeconds: 0,
      };
    } catch {
      return this.fallback.consume(key, limit, windowMs);
    }
  }
}

const sharedFallbackLimiter = new InMemoryRateLimiter();

export function createRateLimiter(): RateLimiterStore {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim();
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim();
  if (url && token) {
    return new UpstashRedisRateLimiter(url, token, sharedFallbackLimiter);
  }
  return sharedFallbackLimiter;
}

export function isAccountLocked(lockedUntil: Date | null | undefined, now = new Date()): boolean {
  if (!lockedUntil) return false;
  return lockedUntil.getTime() > now.getTime();
}

export function computeNextLockoutState(
  currentAttempts: number,
  now = new Date()
): { failedLoginAttempts: number; lockedUntil: Date | null; justLocked: boolean } {
  const nextAttempts = currentAttempts + 1;
  if (nextAttempts >= MAX_FAILED_LOGIN_ATTEMPTS) {
    return {
      failedLoginAttempts: nextAttempts,
      lockedUntil: new Date(now.getTime() + LOCKOUT_DURATION_MS),
      justLocked: true,
    };
  }
  return {
    failedLoginAttempts: nextAttempts,
    lockedUntil: null,
    justLocked: false,
  };
}
