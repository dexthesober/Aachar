const AUTH_LOOP_PATHS = ['/login', '/register', '/forgot-password', '/auth'];

/**
 * Validates callbackUrl against open-redirect vectors:
 * - Rejects protocol-relative URLs (//evil.com), full URLs (https://...), javascript:, backslashes, and control chars.
 * - Rejects recursive auth pages so login always lands on a genuine storefront/account destination.
 */
export function validateCallbackUrl(
  rawUrl: string | null | undefined,
  fallback = '/account'
): string {
  if (!rawUrl) return fallback;
  const trimmed = rawUrl.trim();
  if (!trimmed) return fallback;

  // Reject control chars, backslashes, or protocol-relative / scheme URLs
  if (/[\u0000-\u001F\u007F\\]/.test(trimmed)) return fallback;
  if (!trimmed.startsWith('/')) return fallback;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return fallback;

  try {
    const parsed = new URL(trimmed, 'https://ranaaachar.local');
    if (parsed.origin !== 'https://ranaaachar.local') return fallback;
    const base = parsed.pathname.toLowerCase();
    if (AUTH_LOOP_PATHS.some((p) => base === p || base.startsWith(`${p}/`))) {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
