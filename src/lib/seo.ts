import { siteConfig } from '../config/site';
import { buildHreflangAlternates, type HreflangAlternate } from './seo/canonical';

export interface SeoMetaPayload {
  title: string;
  description: string;
  canonicalUrl: string;
  robots?: string;
  ogType?: 'website' | 'article' | 'product';
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  prevUrl?: string | null;
  nextUrl?: string | null;
  hreflangPath?: string;
  alternates?: HreflangAlternate[];
}

export function applyDocumentSeo(
  meta: SeoMetaPayload,
  jsonLdScripts: Array<{ id: string; data: unknown }> = []
): () => void {
  const prevTitle = document.title;
  document.title = meta.title;

  const resolvedOgImage = meta.ogImage
    ? meta.ogImage.startsWith('http')
      ? meta.ogImage
      : `${siteConfig.url}${meta.ogImage.startsWith('/') ? meta.ogImage : `/${meta.ogImage}`}`
    : `${siteConfig.url}/api/og/default.svg`;

  const setMetaTag = (attr: 'name' | 'property', key: string, content: string) => {
    let el = document.head.querySelector<HTMLMetaElement>(`meta[${attr}="${key}"]`);
    const created = !el;
    const prevContent = el?.getAttribute('content') ?? null;
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute('content', content);
    return () => {
      if (created) {
        el?.remove();
      } else if (prevContent !== null) {
        el?.setAttribute('content', prevContent);
      }
    };
  };

  const setLinkTag = (rel: string, href: string | null | undefined, hreflang?: string) => {
    const selector = hreflang
      ? `link[rel="${rel}"][hreflang="${hreflang}"]`
      : `link[rel="${rel}"]:not([hreflang])`;
    const existing = document.head.querySelector<HTMLLinkElement>(selector);
    if (!href) {
      if (existing && rel !== 'canonical') existing.remove();
      return () => {};
    }
    const created = !existing;
    const prevHref = existing?.getAttribute('href') ?? null;
    const el = existing ?? document.createElement('link');
    el.setAttribute('rel', rel);
    if (hreflang) el.setAttribute('hreflang', hreflang);
    el.setAttribute('href', href);
    if (created) document.head.appendChild(el);
    return () => {
      if (created) el.remove();
      else if (prevHref !== null) el.setAttribute('href', prevHref);
    };
  };

  const alternates =
    meta.alternates ??
    (meta.hreflangPath
      ? buildHreflangAlternates(meta.hreflangPath, siteConfig.url)
      : []);

  const cleanups: Array<() => void> = [
    setMetaTag('name', 'description', meta.description),
    setMetaTag('name', 'robots', meta.robots ?? 'index, follow'),
    setMetaTag('property', 'og:type', meta.ogType ?? 'website'),
    setMetaTag('property', 'og:url', meta.canonicalUrl),
    setMetaTag('property', 'og:site_name', siteConfig.brandName),
    setMetaTag('property', 'og:title', meta.ogTitle ?? meta.title),
    setMetaTag('property', 'og:description', meta.ogDescription ?? meta.description),
    setMetaTag('property', 'og:image', resolvedOgImage),
    setMetaTag('name', 'twitter:card', 'summary_large_image'),
    setMetaTag('name', 'twitter:title', meta.ogTitle ?? meta.title),
    setMetaTag('name', 'twitter:description', meta.ogDescription ?? meta.description),
    setMetaTag('name', 'twitter:image', resolvedOgImage),
    setLinkTag('canonical', meta.canonicalUrl),
    setLinkTag('prev', meta.prevUrl),
    setLinkTag('next', meta.nextUrl),
    ...alternates.map((alt) => setLinkTag('alternate', alt.href, alt.hreflang)),
  ];

  for (const item of jsonLdScripts) {
    let scriptEl = document.getElementById(item.id) as HTMLScriptElement | null;
    const created = !scriptEl;
    if (!scriptEl) {
      scriptEl = document.createElement('script');
      scriptEl.id = item.id;
      scriptEl.type = 'application/ld+json';
      document.head.appendChild(scriptEl);
    }
    scriptEl.textContent = JSON.stringify(item.data);
    cleanups.push(() => {
      if (created) scriptEl?.remove();
    });
  }

  return () => {
    document.title = prevTitle;
    cleanups.forEach((fn) => fn());
  };
}
