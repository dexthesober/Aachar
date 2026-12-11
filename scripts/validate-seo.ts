import 'dotenv/config';
import { asc, eq } from 'drizzle-orm';
import { siteConfig } from '../src/config/site.ts';
import { db } from '../src/db/index.ts';
import {
  blogPosts,
  categories,
  faqItems,
  products,
  productVariants,
  staticPages,
} from '../src/db/schema.ts';
import {
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
  buildFaqPageJsonLd,
  buildItemListJsonLd,
  buildLocalBusinessJsonLd,
  buildOrganizationJsonLd,
  buildProductJsonLd,
  buildRecipeJsonLd,
  buildWebSiteJsonLd,
  validateJsonLdSchema,
} from '../src/lib/seo/jsonld.ts';
import { buildSitemapEntries, renderSitemapXml } from '../src/lib/seo/sitemap.ts';
import { extractHeadingsAndInjectIds } from '../src/lib/seo/toc.ts';

async function main() {
  const issues: string[] = [];

  const [catRows, prodRows, varRows, postRows, pageRows, faqRows] = await Promise.all([
    db.select().from(categories).orderBy(asc(categories.sortOrder)),
    db.select().from(products).where(eq(products.active, true)).orderBy(asc(products.id)),
    db.select().from(productVariants).where(eq(productVariants.active, true)),
    db.select().from(blogPosts).orderBy(asc(blogPosts.id)),
    db.select().from(staticPages).orderBy(asc(staticPages.id)),
    db.select().from(faqItems).where(eq(faqItems.active, true)),
  ]);

  if (prodRows.length === 0) issues.push('No active products found in DB.');
  if (postRows.length === 0) issues.push('No blog posts found in DB.');
  if (pageRows.length === 0) issues.push('No static CMS pages found in DB.');

  for (const prod of prodRows) {
    if (!prod.name?.trim()) issues.push(`Product #${prod.id} missing name.`);
    if (!prod.shortDesc?.trim()) issues.push(`Product ${prod.slug} missing meta/short description.`);
    if (!prod.images || prod.images.length === 0) {
      issues.push(`Product ${prod.slug} missing primary image.`);
    }
    const vars = varRows.filter((v) => v.productId === prod.id);
    if (vars.length === 0) {
      issues.push(`Product ${prod.slug} has zero active variants.`);
    }
  }

  for (const post of postRows) {
    if (!post.title?.trim()) issues.push(`Blog post #${post.id} missing title.`);
    if (!post.excerpt?.trim()) issues.push(`Blog post ${post.slug} missing excerpt/description.`);
    if (!post.coverImage?.trim()) issues.push(`Blog post ${post.slug} missing cover image.`);
    const { headings } = extractHeadingsAndInjectIds(post.content);
    if (headings.length === 0 && post.status === 'published') {
      issues.push(`Published blog post ${post.slug} should include at least one H2/H3 section.`);
    }
  }

  for (const page of pageRows) {
    if (!page.title?.trim()) issues.push(`Static page "${page.slug}" missing title.`);
    if (page.slug !== 'faq' && !page.contentHtml?.trim()) {
      issues.push(`Static page "${page.slug}" has empty body HTML.`);
    }
  }

  const entries = buildSitemapEntries({
    baseUrl: siteConfig.url,
    categories: catRows.map((c) => ({ slug: c.slug })),
    products: prodRows.map((p) => ({
      slug: p.slug,
      active: p.active,
      updatedAt: p.createdAt,
    })),
    posts: postRows.map((p) => ({
      slug: p.slug,
      status: p.status,
      published: p.published,
      scheduledAt: p.scheduledAt,
      updatedAt: p.updatedAt,
      createdAt: p.createdAt,
      category: p.category,
      tags: p.tags,
    })),
    staticPages: pageRows.map((s) => ({ slug: s.slug, updatedAt: s.updatedAt })),
  });

  const sitemapXml = renderSitemapXml(entries);
  if (!sitemapXml.includes('<urlset')) {
    issues.push('Generated sitemap XML missing <urlset> root.');
  }

  // Validate all 9 JSON-LD schema types using real DB data
  const sampleProduct = prodRows[0];
  const sampleVar = varRows.find((v) => v.productId === sampleProduct?.id);
  const sampleRecipePost = postRows.find((p) => Boolean(p.recipeJson));
  const schemasToCheck: Array<Record<string, unknown>> = [
    buildOrganizationJsonLd(siteConfig.url),
    buildWebSiteJsonLd(siteConfig.url),
    buildLocalBusinessJsonLd(siteConfig.url),
    buildBreadcrumbJsonLd([
      { name: 'Home', url: siteConfig.url },
      { name: 'Shop', url: `${siteConfig.url}/shop` },
    ]),
    buildFaqPageJsonLd(
      faqRows.slice(0, 3).map((f) => ({ q: f.question, a: f.answer }))
    ),
    buildItemListJsonLd({
      name: 'Rana Aachar Pantry',
      url: `${siteConfig.url}/shop`,
      items: prodRows.slice(0, 3).map((p) => ({
        name: p.name,
        url: `${siteConfig.url}/product/${p.slug}`,
      })),
    }),
  ];

  if (sampleProduct && sampleVar) {
    schemasToCheck.push(
      buildProductJsonLd({
        name: sampleProduct.name,
        description: sampleProduct.shortDesc,
        images: sampleProduct.images,
        sku: sampleVar.sku,
        price: sampleVar.price,
        inStock: sampleVar.stock > 0,
        canonicalUrl: `${siteConfig.url}/product/${sampleProduct.slug}`,
        ratingValue: sampleProduct.ratingAvg,
        reviewCount: Math.max(1, sampleProduct.reviewCount),
      })
    );
  }

  if (postRows[0]) {
    schemasToCheck.push(
      buildArticleJsonLd({
        headline: postRows[0].title,
        description: postRows[0].excerpt,
        image: postRows[0].coverImage,
        authorName: postRows[0].author,
        datePublished: postRows[0].createdAt.toISOString(),
        url: `${siteConfig.url}/blog/${postRows[0].slug}`,
      })
    );
  }

  if (sampleRecipePost?.recipeJson) {
    schemasToCheck.push(
      buildRecipeJsonLd({
        name: sampleRecipePost.title,
        description: sampleRecipePost.excerpt,
        image: sampleRecipePost.coverImage,
        authorName: sampleRecipePost.author,
        datePublished: sampleRecipePost.createdAt.toISOString(),
        recipe: sampleRecipePost.recipeJson,
      })
    );
  }

  for (const schema of schemasToCheck) {
    const check = validateJsonLdSchema(schema);
    if (!check.valid) {
      issues.push(`Invalid ${check.type} JSON-LD: ${check.errors.join('; ')}`);
    }
  }

  if (issues.length > 0) {
    console.error('SEO Validation failed:');
    for (const issue of issues) {
      console.error(` - ${issue}`);
    }
    process.exit(1);
  }

  console.log(
    `SEO validation passed (${entries.length} sitemap URLs, ${prodRows.length} products, ${postRows.length} posts, ${pageRows.length} pages, ${schemasToCheck.length} JSON-LD schemas checked).`
  );
  process.exit(0);
}

main().catch((err) => {
  console.error('SEO validation script crashed:', err);
  process.exit(1);
});
