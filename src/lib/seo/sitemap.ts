import { siteConfig } from '../../config/site.ts';
import { buildCanonicalUrl, isNoIndexRoute } from './canonical.ts';

export interface SitemapUrlEntry {
  loc: string;
  lastmod?: string;
  changefreq?: 'daily' | 'weekly' | 'monthly';
  priority?: number;
}

export const SITEMAP_MAX_URLS = 50000;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function buildRobotsTxt(baseUrl: string = siteConfig.url): string {
  const base = baseUrl.replace(/\/+$/, '');
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /admin/*',
    'Disallow: /account',
    'Disallow: /account/*',
    'Disallow: /api',
    'Disallow: /api/*',
    'Disallow: /checkout',
    'Disallow: /cart',
    'Disallow: /login',
    'Disallow: /register',
    'Disallow: /forgot-password',
    'Disallow: /reset-password',
    'Disallow: /verify-email',
    'Disallow: /verify-phone',
    'Disallow: /order/',
    'Disallow: /maintenance',
    'Disallow: /newsletter/',
    'Disallow: /search?*',
    'Disallow: /*?*sort=',
    'Disallow: /*?*minPrice=',
    'Disallow: /*?*maxPrice=',
    'Disallow: /*?*spice=',
    'Disallow: /*?*weight=',
    '',
    `Sitemap: ${base}/sitemap.xml`,
    '',
  ].join('\n');
}

export function buildSitemapEntries(input: {
  baseUrl?: string;
  categories: Array<{ slug: string }>;
  products: Array<{ slug: string; active: boolean; updatedAt?: Date | string }>;
  posts: Array<{ slug: string; status: string; published: boolean; scheduledAt?: Date | string | null; updatedAt?: Date | string; createdAt?: Date | string; category?: string; tags?: string[] }>;
  staticPages: Array<{ slug: string; updatedAt?: Date | string }>;
  now?: Date;
}): SitemapUrlEntry[] {
  const base = (input.baseUrl || siteConfig.url).replace(/\/+$/, '');
  const now = input.now || new Date();
  const entries: SitemapUrlEntry[] = [];
  const seen = new Set<string>();

  const pushPath = (
    rawPath: string,
    opts: Omit<SitemapUrlEntry, 'loc'>
  ) => {
    const clean = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
    if (isNoIndexRoute(clean)) return;
    const loc = buildCanonicalUrl(clean, base);
    if (seen.has(loc)) return;
    seen.add(loc);
    entries.push({ loc, ...opts });
  };

  // Core static indexable routes
  pushPath('/', { priority: 1.0, changefreq: 'daily', lastmod: now.toISOString() });
  pushPath('/shop', { priority: 0.9, changefreq: 'daily', lastmod: now.toISOString() });
  pushPath('/blog', { priority: 0.85, changefreq: 'daily', lastmod: now.toISOString() });
  pushPath('/about', { priority: 0.75, changefreq: 'monthly' });
  pushPath('/contact', { priority: 0.75, changefreq: 'monthly' });
  pushPath('/faq', { priority: 0.7, changefreq: 'monthly' });
  pushPath('/wholesale', { priority: 0.7, changefreq: 'monthly' });
  pushPath('/track-order', { priority: 0.6, changefreq: 'monthly' });
  pushPath('/kitchen-world', { priority: 0.6, changefreq: 'monthly' });
  pushPath('/policies/shipping', { priority: 0.5, changefreq: 'monthly' });
  pushPath('/policies/returns', { priority: 0.5, changefreq: 'monthly' });
  pushPath('/policies/privacy', { priority: 0.5, changefreq: 'monthly' });
  pushPath('/policies/terms', { priority: 0.5, changefreq: 'monthly' });
  pushPath('/policies/cancellation', { priority: 0.5, changefreq: 'monthly' });
  pushPath('/policies/cookies', { priority: 0.4, changefreq: 'monthly' });
  pushPath('/accessibility', { priority: 0.5, changefreq: 'monthly' });

  for (const page of input.staticPages) {
    const slugMap: Record<string, string> = {
      about: '/about',
      faq: '/faq',
      shipping: '/policies/shipping',
      returns: '/policies/returns',
      privacy: '/policies/privacy',
      terms: '/policies/terms',
      cancellation: '/policies/cancellation',
      cookies: '/policies/cookies',
    };
    const path = slugMap[page.slug];
    if (path && page.updatedAt) {
      const existing = entries.find((e) => e.loc === buildCanonicalUrl(path, base));
      if (existing) existing.lastmod = new Date(page.updatedAt).toISOString();
    }
  }

  // Category archive routes
  for (const cat of input.categories) {
    const route = cat.slug === 'gift-hampers' ? '/shop/combos' : `/shop/${cat.slug}`;
    pushPath(route, { priority: 0.85, changefreq: 'weekly', lastmod: now.toISOString() });
  }

  // Active product detail pages
  for (const prod of input.products) {
    if (!prod.active) continue;
    pushPath(`/product/${prod.slug}`, {
      priority: 0.8,
      changefreq: 'weekly',
      lastmod: prod.updatedAt ? new Date(prod.updatedAt).toISOString() : now.toISOString(),
    });
  }

  // Published (or past-scheduled) blog posts & category/tag archives
  const blogCatSlugs = new Set<string>();
  const blogTagSlugs = new Set<string>();
  for (const post of input.posts) {
    const isLive =
      post.status === 'published' ||
      (post.status === 'scheduled' &&
        post.scheduledAt &&
        new Date(post.scheduledAt) <= now) ||
      (post.published && post.status !== 'draft');
    if (!isLive) continue;

    pushPath(`/blog/${post.slug}`, {
      priority: 0.75,
      changefreq: 'monthly',
      lastmod: new Date(post.updatedAt || post.createdAt || now).toISOString(),
    });
    if (post.category) {
      blogCatSlugs.add(post.category.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
    }
    for (const tag of post.tags || []) {
      blogTagSlugs.add(tag.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, ''));
    }
  }

  for (const catSlug of blogCatSlugs) {
    if (catSlug) pushPath(`/blog/category/${catSlug}`, { priority: 0.6, changefreq: 'weekly' });
  }
  for (const tagSlug of blogTagSlugs) {
    if (tagSlug) pushPath(`/blog/tag/${tagSlug}`, { priority: 0.55, changefreq: 'weekly' });
  }

  return entries;
}

export function renderSitemapXml(entries: SitemapUrlEntry[]): string {
  const rows = entries
    .map((e) => {
      const parts = [`<loc>${escapeXml(e.loc)}</loc>`];
      if (e.lastmod) parts.push(`<lastmod>${escapeXml(e.lastmod)}</lastmod>`);
      if (e.changefreq) parts.push(`<changefreq>${e.changefreq}</changefreq>`);
      if (typeof e.priority === 'number') parts.push(`<priority>${e.priority.toFixed(1)}</priority>`);
      return `  <url>${parts.join('')}</url>`;
    })
    .join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows}\n</urlset>\n`;
}

export function renderSitemapIndexXml(
  chunkCount: number,
  baseUrl: string = siteConfig.url,
  lastmod: Date = new Date()
): string {
  const base = baseUrl.replace(/\/+$/, '');
  const sitemaps = Array.from({ length: chunkCount }, (_, i) => {
    const idx = i + 1;
    return `  <sitemap><loc>${escapeXml(`${base}/sitemap-${idx}.xml`)}</loc><lastmod>${lastmod.toISOString()}</lastmod></sitemap>`;
  }).join('\n');
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemaps}\n</sitemapindex>\n`;
}
