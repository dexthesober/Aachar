import { siteConfig } from '../../config/site.ts';

export function normalizeTrailingSlash(pathname: string): string {
  const clean = pathname.split('?')[0].trim() || '/';
  if (clean === '/') return '/';
  return clean.replace(/\/+$/, '') || '/';
}

export function buildCanonicalUrl(
  pathOrUrl: string,
  baseUrl: string = siteConfig.url
): string {
  const base = baseUrl.replace(/\/+$/, '');
  if (/^https?:\/\//i.test(pathOrUrl)) {
    const parsed = new URL(pathOrUrl);
    const normPath = normalizeTrailingSlash(parsed.pathname);
    return `${base}${normPath === '/' ? '/' : normPath}${parsed.search}`;
  }
  const [rawPath, rawSearch] = pathOrUrl.split('?');
  const normalizedPath = normalizeTrailingSlash(
    rawPath.startsWith('/') ? rawPath : `/${rawPath}`
  );
  const qs = rawSearch ? `?${rawSearch}` : '';
  return `${base}${normalizedPath}${qs}`;
}

export interface HreflangAlternate {
  hreflang: 'en-IN' | 'hi-IN' | 'x-default';
  href: string;
}

export function buildHreflangAlternates(
  canonicalPath: string,
  baseUrl: string = siteConfig.url
): HreflangAlternate[] {
  const base = baseUrl.replace(/\/+$/, '');
  const normalized = normalizeTrailingSlash(canonicalPath);
  const enHref = `${base}${normalized}`;
  const hiHref = `${base}${normalized}?lang=hi`;
  return [
    { hreflang: 'en-IN', href: enHref },
    { hreflang: 'hi-IN', href: hiHref },
    { hreflang: 'x-default', href: enHref },
  ];
}

const NOINDEX_PREFIXES = [
  '/admin',
  '/account',
  '/cart',
  '/checkout',
  '/login',
  '/register',
  '/auth',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/verify-phone',
  '/order/',
  '/order-success',
  '/order-failure',
  '/maintenance',
  '/newsletter/',
  '/401',
  '/403',
  '/404',
  '/500',
];

export function isNoIndexRoute(pathname: string, search = ''): boolean {
  const normalized = normalizeTrailingSlash(pathname).toLowerCase();
  if (
    NOINDEX_PREFIXES.some(
      (prefix) =>
        normalized === prefix.replace(/\/$/, '') || normalized.startsWith(prefix)
    )
  ) {
    return true;
  }
  const cleanSearch = search.replace(/^\?/, '').trim();
  if (normalized === '/search') {
    return true;
  }
  if ((normalized === '/shop' || normalized.startsWith('/shop/')) && cleanSearch.length > 0) {
    const sp = new URLSearchParams(cleanSearch);
    // Single-category query without filter/sort params still points canonical to clean URL,
    // while parameterized combinations (price/spice/sort/q/page>1) are marked noindex.
    for (const key of Array.from(sp.keys())) {
      if (key !== 'category' || sp.get('category')?.includes(',')) {
        return true;
      }
    }
  }
  if (normalized === '/wishlist' && cleanSearch.length > 0) {
    return true;
  }
  return false;
}

export interface RedirectRule {
  sourcePath: string;
  destinationPath: string;
  statusCode: number;
  active: boolean;
}

export function resolveRedirectChain(
  requestPath: string,
  rules: RedirectRule[],
  maxHops = 5
): { destination: string; statusCode: number; matched: boolean } | null {
  let current = normalizeTrailingSlash(requestPath);
  const visited = new Set<string>([current]);
  let finalStatus = 301;
  let hops = 0;

  while (hops < maxHops) {
    const match = rules.find(
      (r) => r.active && normalizeTrailingSlash(r.sourcePath) === current
    );
    if (!match) break;

    const nextNorm = /^https?:\/\//i.test(match.destinationPath)
      ? match.destinationPath
      : normalizeTrailingSlash(match.destinationPath);

    if (visited.has(nextNorm)) {
      break; // Prevent redirect loops
    }
    visited.add(nextNorm);
    current = nextNorm;
    finalStatus = match.statusCode || 301;
    hops++;
  }

  if (hops === 0) return null;
  return {
    destination: current,
    statusCode: finalStatus,
    matched: true,
  };
}
