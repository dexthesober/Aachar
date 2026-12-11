import { getServerEnv } from '../env.ts';
import { logger, redactSensitiveValue } from '../logger.ts';

interface ParsedSentryDsn {
  endpoint: string;
  publicKey: string;
  host: string;
}

export function parseSentryDsn(dsn: string): ParsedSentryDsn | null {
  if (!dsn || !dsn.trim()) return null;
  try {
    const parsed = new URL(dsn.trim());
    const publicKey = parsed.username;
    const projectId = parsed.pathname.replace(/^\/+/, '');
    if (!publicKey || !projectId) return null;
    return {
      publicKey,
      host: parsed.host,
      endpoint: `${parsed.protocol}//${parsed.host}/api/${projectId}/envelope/`,
    };
  } catch {
    return null;
  }
}

async function sendSentryEnvelope(
  parsed: ParsedSentryDsn,
  eventPayload: Record<string, unknown>
): Promise<void> {
  const envelopeHeader = JSON.stringify({
    sent_at: new Date().toISOString(),
    dsn: `https://${parsed.publicKey}@${parsed.host}`,
  });
  const itemHeader = JSON.stringify({ type: 'event' });
  const body = `${envelopeHeader}\n${itemHeader}\n${JSON.stringify(eventPayload)}`;

  await fetch(parsed.endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-sentry-envelope',
      'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${parsed.publicKey}, sentry_client=rana-aachar/1.0`,
    },
    body,
    signal: AbortSignal.timeout(2500),
  });
}

export async function captureServerException(
  error: unknown,
  context?: {
    requestId?: string;
    path?: string;
    method?: string;
    extra?: Record<string, unknown>;
  }
): Promise<void> {
  const errObj = error instanceof Error ? error : new Error(String(error));
  logger.error('captured_exception', {
    requestId: context?.requestId,
    path: context?.path,
    method: context?.method,
    error: errObj,
    extra: context?.extra,
  });

  const env = getServerEnv();
  const parsed = parseSentryDsn(env.SENTRY_DSN);
  if (!parsed) return;

  const event = {
    event_id: crypto.randomUUID().replace(/-/g, ''),
    timestamp: Math.floor(Date.now() / 1000),
    platform: 'node',
    environment: env.NODE_ENV,
    level: 'error',
    exception: {
      values: [
        {
          type: errObj.name,
          value: redactSensitiveValue(errObj.message),
          stacktrace: errObj.stack
            ? {
                frames: errObj.stack
                  .split('\n')
                  .slice(1, 15)
                  .map((line) => ({ filename: line.trim() })),
              }
            : undefined,
        },
      ],
    },
    tags: {
      service: 'rana-aachar-api',
      ...(context?.path ? { route: context.path } : {}),
    },
    extra: redactSensitiveValue({
      requestId: context?.requestId,
      method: context?.method,
      ...context?.extra,
    }),
  };

  try {
    await sendSentryEnvelope(parsed, event);
  } catch (sendErr) {
    logger.warn('sentry_envelope_failed', { error: sendErr });
  }
}

let handlersInstalled = false;

export function installGlobalErrorHandlers(): void {
  if (handlersInstalled) return;
  handlersInstalled = true;

  process.on('unhandledRejection', (reason) => {
    void captureServerException(reason, { extra: { source: 'unhandledRejection' } });
  });

  process.on('uncaughtException', (err) => {
    void captureServerException(err, { extra: { source: 'uncaughtException' } });
  });
}
