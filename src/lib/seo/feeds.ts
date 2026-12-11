import { siteConfig } from '../../config/site.ts';
import { buildCsvDocument } from '../admin/reports.ts';

function escapeXml(value: string): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export interface FeedBlogPost {
  title: string;
  slug: string;
  excerpt: string;
  author: string;
  category: string;
  createdAt: Date | string;
}

export function buildRssFeedXml(
  posts: FeedBlogPost[],
  baseUrl: string = siteConfig.url
): string {
  const base = baseUrl.replace(/\/+$/, '');
  const itemsXml = posts
    .map((post) => {
      const link = `${base}/blog/${post.slug}`;
      return [
        '    <item>',
        `      <title>${escapeXml(post.title)}</title>`,
        `      <link>${escapeXml(link)}</link>`,
        `      <guid isPermaLink="true">${escapeXml(link)}</guid>`,
        `      <description>${escapeXml(post.excerpt)}</description>`,
        `      <category>${escapeXml(post.category)}</category>`,
        `      <author>${escapeXml(`${siteConfig.supportEmail} (${post.author})`)}</author>`,
        `      <pubDate>${new Date(post.createdAt).toUTCString()}</pubDate>`,
        '    </item>',
      ].join('\n');
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(`${siteConfig.brandName} Journal`)}</title>
    <link>${escapeXml(`${base}/blog`)}</link>
    <description>${escapeXml('Heirloom pickle recipes, storage rituals, and Jaipur kitchen stories.')}</description>
    <language>en-in</language>
    <atom:link href="${escapeXml(`${base}/blog/feed.xml`)}" rel="self" type="application/rss+xml" />
${itemsXml}
  </channel>
</rss>
`;
}

export interface MerchantFeedProduct {
  id: number;
  name: string;
  slug: string;
  shortDesc: string;
  brand: string;
  categoryName: string;
  gstRate: number;
  images: string[];
  active: boolean;
  variants: Array<{
    sku: string;
    weightLabel: string;
    price: number;
    mrp: number;
    stock: number;
    active: boolean;
  }>;
}

export function buildGoogleMerchantFeedXml(
  products: MerchantFeedProduct[],
  baseUrl: string = siteConfig.url
): string {
  const base = baseUrl.replace(/\/+$/, '');
  const items: string[] = [];

  for (const prod of products) {
    if (!prod.active) continue;
    const img = prod.images[0] || '/src/assets/images/product_mango_achar_1796205207440.jpg';
    const fullImg = img.startsWith('http') ? img : `${base}${img}`;
    for (const v of prod.variants) {
      if (!v.active) continue;
      const link = `${base}/product/${prod.slug}?variant=${encodeURIComponent(v.weightLabel)}`;
      items.push(
        [
          '    <item>',
          `      <g:id>${escapeXml(v.sku)}</g:id>`,
          `      <g:title>${escapeXml(`${prod.name} (${v.weightLabel})`)}</g:title>`,
          `      <g:description>${escapeXml(prod.shortDesc)}</g:description>`,
          `      <g:link>${escapeXml(link)}</g:link>`,
          `      <g:image_link>${escapeXml(fullImg)}</g:image_link>`,
          `      <g:condition>new</g:condition>`,
          `      <g:availability>${v.stock > 0 ? 'in_stock' : 'out_of_stock'}</g:availability>`,
          `      <g:price>${v.price.toFixed(2)} INR</g:price>`,
          ...(v.mrp > v.price
            ? [`      <g:sale_price>${v.price.toFixed(2)} INR</g:sale_price>`]
            : []),
          `      <g:brand>${escapeXml(prod.brand || siteConfig.brandName)}</g:brand>`,
          `      <g:mpn>${escapeXml(v.sku)}</g:mpn>`,
          `      <g:identifier_exists>no</g:identifier_exists>`,
          `      <g:google_product_category>Food, Beverages &amp; Tobacco &gt; Food Items &gt; Condiments &amp; Sauces</g:google_product_category>`,
          `      <g:product_type>${escapeXml(prod.categoryName || 'Indian Pickles')}</g:product_type>`,
          `      <g:shipping><g:country>IN</g:country><g:service>Standard</g:service><g:price>${v.price >= siteConfig.freeShippingThreshold ? '0.00' : siteConfig.standardShippingFee.toFixed(2)} INR</g:price></g:shipping>`,
          `      <g:tax><g:country>IN</g:country><g:rate>${prod.gstRate}</g:rate><g:tax_ship>yes</g:tax_ship></g:tax>`,
          '    </item>',
        ].join('\n')
      );
    }
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss xmlns:g="http://base.google.com/ns/1.0" version="2.0">
  <channel>
    <title>${escapeXml(siteConfig.brandName)}</title>
    <link>${escapeXml(base)}</link>
    <description>${escapeXml(siteConfig.description)}</description>
${items.join('\n')}
  </channel>
</rss>
`;
}

export function buildMetaCatalogCsv(
  products: MerchantFeedProduct[],
  baseUrl: string = siteConfig.url
): string {
  const base = baseUrl.replace(/\/+$/, '');
  const rows: Array<Array<string | number>> = [];
  for (const prod of products) {
    if (!prod.active) continue;
    const img = prod.images[0] || '/src/assets/images/product_mango_achar_1796205207440.jpg';
    const fullImg = img.startsWith('http') ? img : `${base}${img}`;
    for (const v of prod.variants) {
      if (!v.active) continue;
      rows.push([
        v.sku,
        `${prod.name} (${v.weightLabel})`,
        prod.shortDesc,
        v.stock > 0 ? 'in stock' : 'out of stock',
        'new',
        `${v.price.toFixed(2)} INR`,
        `${base}/product/${prod.slug}?variant=${encodeURIComponent(v.weightLabel)}`,
        fullImg,
        prod.brand || siteConfig.brandName,
        prod.categoryName || 'Indian Pickles',
      ]);
    }
  }
  return buildCsvDocument(
    [
      'id',
      'title',
      'description',
      'availability',
      'condition',
      'price',
      'link',
      'image_link',
      'brand',
      'product_type',
    ],
    rows
  );
}

export function renderOgCardSvg(params: {
  kicker: string;
  title: string;
  subtitle: string;
  priceBadge?: string;
}): string {
  const cleanTitle = escapeXml(params.title.slice(0, 72));
  const cleanSub = escapeXml(params.subtitle.slice(0, 120));
  const cleanKicker = escapeXml(params.kicker.toUpperCase());
  const badge = params.priceBadge ? escapeXml(params.priceBadge) : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#FAF9F6"/>
  <rect x="36" y="36" width="1128" height="558" rx="20" fill="#F4F1EB" stroke="#D8C7FA" stroke-width="2"/>
  <rect x="76" y="84" width="104" height="6" rx="3" fill="#6C42B8"/>
  <text x="76" y="132" font-family="monospace" font-size="22" font-weight="700" fill="#6C42B8" letter-spacing="2">${cleanKicker}</text>
  <text x="76" y="235" font-family="Georgia, serif" font-size="54" font-weight="700" fill="#0B0A0F">${cleanTitle}</text>
  <text x="76" y="310" font-family="sans-serif" font-size="28" fill="#4A435C">${cleanSub}</text>
  ${
    badge
      ? `<rect x="76" y="378" width="260" height="58" rx="10" fill="#0B0A0F"/>
         <text x="104" y="416" font-family="monospace" font-size="26" font-weight="700" fill="#FAF9F6">${badge}</text>`
      : ''
  }
  <line x1="76" y1="490" x2="1124" y2="490" stroke="#D8C7FA" stroke-width="2"/>
  <text x="76" y="540" font-family="Georgia, serif" font-size="30" font-weight="700" fill="#0B0A0F">Rana Aachar</text>
  <text x="300" y="540" font-family="monospace" font-size="20" fill="#6C42B8">Ghar Jaisa Swaad · Sun-Cured in Jaipur · FSSAI 12224027000814</text>
</svg>`;
}
