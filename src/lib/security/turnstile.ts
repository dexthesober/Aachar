import { getServerEnv } from '../env.ts';

export interface TurnstileVerificationResult {
  ok: boolean;
  bypassed?: boolean;
  error?: string;
}

/**
 * Verifies Cloudflare Turnstile CAPTCHA responses when `TURNSTILE_SECRET_KEY` is configured.
 * Passes cleanly in local/preview environments when the secret key is unset.
 */
export async function verifyTurnstileToken(params: {
  token?: string | null;
  remoteIp?: string;
  secretOverride?: string;
  fetchImpl?: typeof fetch;
}): Promise<TurnstileVerificationResult> {
  const secret = (params.secretOverride ?? getServerEnv().TURNSTILE_SECRET_KEY).trim();
  if (!secret) {
    return { ok: true, bypassed: true };
  }

  const cleanToken = String(params.token || '').trim();
  if (!cleanToken) {
    return { ok: false, error: 'Please complete the human verification challenge.' };
  }

  try {
    const body = new URLSearchParams({
      secret,
      response: cleanToken,
      ...(params.remoteIp ? { remoteip: params.remoteIp } : {}),
    });
    const doFetch = params.fetchImpl ?? fetch;
    const res = await doFetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
      signal: AbortSignal.timeout(3000),
    });
    if (!res.ok) {
      return { ok: false, error: 'Verification service temporarily unavailable.' };
    }
    const data = (await res.json()) as { success?: boolean; 'error-codes'?: string[] };
    if (!data.success) {
      return { ok: false, error: 'Human verification failed. Please retry.' };
    }
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not verify challenge. Please retry.' };
  }
}
