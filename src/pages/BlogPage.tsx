import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ChefHat,
  Clock,
  Mail,
  Rss,
  Search,
  ShoppingBag,
  Tag,
} from 'lucide-react';
import type { BlogRecipeData } from '../db/schema';
import { siteConfig } from '../config/site';
import { getDefaultVariant, type ProductDTO } from '../lib/catalog';
import { formatINR } from '../lib/pricing';
import { applyDocumentSeo } from '../lib/seo';
import { sanitizeRichHtml } from '../lib/admin/html-sanitize';
import {
  buildArticleJsonLd,
  buildBreadcrumbJsonLd,
  buildRecipeJsonLd,
} from '../lib/seo/jsonld';
import { extractHeadingsAndInjectIds } from '../lib/seo/toc';
import { useStore } from '../store/useStore';
import { AuthorBox } from '../components/content/AuthorBox';
import { PageHero } from '../components/content/PageHero';
import { PostCard, type BlogPostSummary } from '../components/content/PostCard';
import { ProseContent } from '../components/content/ProseContent';
import { ReadingProgress } from '../components/content/ReadingProgress';
import { ShareButtons } from '../components/content/ShareButtons';
import { TableOfContents } from '../components/content/TableOfContents';

interface BlogPostDetail extends BlogPostSummary {
  content: string;
  ogImage?: string;
  seoTitle?: string;
  seoDescription?: string;
  status?: string;
  updatedAt?: string;
  recipeJson?: BlogRecipeData | null;
}

interface BlogCategoryRow {
  id: number;
  name: string;
  slug: string;
  description: string;
}

interface BlogTagRow {
  id: number;
  name: string;
  slug: string;
}

interface BlogPageProps {
  slug?: string;
  categoryFilter?: string;
  tagFilter?: string;
  previewToken?: string;
  onNavigate: (path: string) => void;
}

export const BlogPage: React.FC<BlogPageProps> = ({
  slug,
  categoryFilter,
  tagFilter,
  previewToken,
  onNavigate,
}) => {
  const { addToCart, pushToast } = useStore();
  const [posts, setPosts] = useState<BlogPostSummary[]>([]);
  const [featured, setFeatured] = useState<BlogPostSummary[]>([]);
  const [categories, setCategories] = useState<BlogCategoryRow[]>([]);
  const [tags, setTags] = useState<BlogTagRow[]>([]);
  const [pageNum, setPageNum] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [searchQuery, setSearchQuery] = useState('');
  const [submittedSearch, setSubmittedSearch] = useState('');

  const [activePost, setActivePost] = useState<BlogPostDetail | null>(null);
  const [relatedProducts, setRelatedProducts] = useState<ProductDTO[]>([]);
  const [relatedPosts, setRelatedPosts] = useState<BlogPostSummary[]>([]);
  const [isPreview, setIsPreview] = useState(false);
  const [loading, setLoading] = useState(true);

  const [blogEmail, setBlogEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);

  useEffect(() => {
    setPageNum(1);
  }, [categoryFilter, tagFilter, submittedSearch]);

  useEffect(() => {
    let active = true;
    setLoading(true);

    if (slug) {
      const qs = previewToken ? `?preview=${encodeURIComponent(previewToken)}` : '';
      fetch(`/api/blog/${encodeURIComponent(slug)}${qs}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active) return;
          setActivePost(data?.post ?? null);
          setRelatedProducts(data?.relatedProducts ?? []);
          setRelatedPosts(data?.relatedPosts ?? []);
          setIsPreview(Boolean(data?.isPreview));
        })
        .catch(() => {
          if (active) setActivePost(null);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    } else {
      const qs = new URLSearchParams();
      if (categoryFilter) qs.set('category', categoryFilter);
      if (tagFilter) qs.set('tag', tagFilter);
      if (submittedSearch) qs.set('q', submittedSearch);
      qs.set('page', String(pageNum));
      qs.set('limit', '9');

      fetch(`/api/blog?${qs.toString()}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (!active) return;
          setActivePost(null);
          setPosts(data?.posts ?? []);
          setFeatured(data?.featured ?? []);
          setCategories(data?.categories ?? []);
          setTags(data?.tags ?? []);
          setTotalPages(data?.pagination?.totalPages ?? 1);
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }

    return () => {
      active = false;
    };
  }, [slug, previewToken, categoryFilter, tagFilter, submittedSearch, pageNum]);

  const headings = useMemo(() => {
    if (!activePost?.content) return [];
    return extractHeadingsAndInjectIds(sanitizeRichHtml(activePost.content)).headings;
  }, [activePost?.content]);

  // Document SEO & JSON-LD
  useEffect(() => {
    if (slug && activePost) {
      const canonical = `${siteConfig.url}/blog/${activePost.slug}`;
      const schemas: Array<{ id: string; data: Record<string, unknown> }> = [
        {
          id: 'rana-blog-breadcrumb',
          data: buildBreadcrumbJsonLd([
            { name: 'Home', url: siteConfig.url },
            { name: 'Journal', url: `${siteConfig.url}/blog` },
            { name: activePost.title, url: canonical },
          ]),
        },
        {
          id: 'rana-blog-article-jsonld',
          data: buildArticleJsonLd({
            headline: activePost.title,
            description: activePost.excerpt,
            image: activePost.coverImage,
            authorName: activePost.author,
            datePublished: activePost.createdAt,
            dateModified: activePost.updatedAt || activePost.createdAt,
            url: canonical,
          }),
        },
      ];
      if (activePost.recipeJson) {
        schemas.push({
          id: 'rana-blog-recipe-jsonld',
          data: buildRecipeJsonLd({
            name: activePost.title,
            description: activePost.excerpt,
            image: activePost.coverImage,
            authorName: activePost.author,
            datePublished: activePost.createdAt,
            recipe: activePost.recipeJson,
          }),
        });
      }

      return applyDocumentSeo(
        {
          title: activePost.seoTitle || `${activePost.title} | Rana Aachar Journal`,
          description: activePost.seoDescription || activePost.excerpt,
          canonicalUrl: canonical,
          robots: isPreview ? 'noindex, nofollow' : 'index, follow',
          ogType: 'article',
          ogImage: activePost.ogImage || `${siteConfig.url}/api/og/blog/${activePost.slug}.svg`,
          hreflangPath: `/blog/${activePost.slug}`,
        },
        schemas
      );
    }

    const activePath = categoryFilter
      ? `/blog/category/${categoryFilter}`
      : tagFilter
        ? `/blog/tag/${tagFilter}`
        : '/blog';
    const indexTitle = categoryFilter
      ? `${categoryFilter.replace(/-/g, ' ')} Articles | Rana Aachar Journal`
      : tagFilter
        ? `#${tagFilter} Stories & Recipes | Rana Aachar Journal`
        : 'The Rana Aachar Journal — Recipes, Storage & Heritage Craft';

    return applyDocumentSeo(
      {
        title: indexTitle,
        description:
          'Seasonal Indian pickle recipes, 21-day Jaipur sun-curing stories, NRI travel guides, and winter immunity pantry rituals.',
        canonicalUrl: `${siteConfig.url}${activePath}`,
        ogImage: `${siteConfig.url}/api/og/page/blog.svg`,
        hreflangPath: activePath,
      },
      [
        {
          id: 'rana-blog-breadcrumb',
          data: buildBreadcrumbJsonLd([
            { name: 'Home', url: siteConfig.url },
            { name: 'Journal', url: `${siteConfig.url}/blog` },
          ]),
        },
      ]
    );
  }, [slug, activePost, isPreview, categoryFilter, tagFilter]);

  const handleBlogNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!blogEmail.trim()) return;
    setSubscribing(true);
    try {
      const res = await fetch('/api/newsletter/subscribe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: blogEmail.trim(), source: 'blog' }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Failed');
      setBlogEmail('');
      if (data.devConfirmPath) {
        onNavigate(data.devConfirmPath);
      } else {
        pushToast(data.message || 'Check your inbox to confirm your subscription!', 'success');
      }
    } catch {
      pushToast('Please enter a valid email address.', 'error');
    } finally {
      setSubscribing(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 space-y-6">
        <div className="h-44 animate-pulse rounded-xl bg-[#F4F1EB]" />
        <div className="grid gap-6 md:grid-cols-3">
          <div className="h-72 animate-pulse rounded-xl bg-[#F4F1EB]" />
          <div className="h-72 animate-pulse rounded-xl bg-[#F4F1EB]" />
          <div className="h-72 animate-pulse rounded-xl bg-[#F4F1EB]" />
        </div>
      </div>
    );
  }

  // ---------- Article Detail View ----------
  if (slug) {
    if (!activePost) {
      return (
        <div className="mx-auto max-w-3xl px-4 py-16 text-center space-y-4">
          <h1 className="font-serif text-3xl font-bold text-[#0B0A0F]">Article Not Found</h1>
          <p className="text-sm text-[#4A435C]">
            This story may be in draft mode or moved. Explore all seasonal pickle recipes below.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('/blog')}
            className="min-h-11 rounded-md bg-[#6C42B8] px-5 text-xs font-semibold text-white"
          >
            Back to Journal
          </button>
        </div>
      );
    }

    const formattedDate = new Date(activePost.createdAt).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    return (
      <div className="bg-[#FAF9F6]">
        <ReadingProgress />

        {isPreview && (
          <div className="border-b border-[#B896FA] bg-[#B896FA]/15 px-4 py-2 text-center text-xs font-semibold text-[#0B0A0F]">
            Admin Draft Preview Mode — Not indexed by search engines
          </div>
        )}

        <PageHero
          eyebrow={`${activePost.category} · ${activePost.readTime}`}
          title={activePost.title}
          subtitle={activePost.excerpt}
          metaLine={`By ${activePost.author} · Published ${formattedDate}`}
          breadcrumbs={[
            { label: 'Home', href: '/' },
            { label: 'Journal', href: '/blog' },
            { label: activePost.title },
          ]}
          onNavigate={onNavigate}
        />

        <article className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-10">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => onNavigate('/blog')}
              className="inline-flex min-h-11 items-center gap-1.5 text-xs font-semibold text-[#6C42B8] hover:underline"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>All Kitchen Stories</span>
            </button>
            <ShareButtons title={activePost.title} />
          </div>

          <div className="overflow-hidden rounded-xl border border-[#D8C7FA] bg-white">
            <img
              src={activePost.coverImage}
              alt={activePost.title}
              className="max-h-[460px] w-full object-cover"
            />
          </div>

          <div className="grid gap-10 lg:grid-cols-12">
            {headings.length > 0 && (
              <div className="lg:col-span-4 order-2 lg:order-1">
                <TableOfContents headings={headings} title="Article Contents" />
              </div>
            )}

            <div
              className={`space-y-8 order-1 lg:order-2 ${
                headings.length > 0 ? 'lg:col-span-8' : 'lg:col-span-12 max-w-3xl mx-auto'
              }`}
            >
              {/<[a-z][\s\S]*>/i.test(activePost.content) ? (
                <ProseContent html={activePost.content} />
              ) : (
                <div className="space-y-4 text-base leading-relaxed text-[#252130]">
                  {activePost.content.split('\n\n').map((para, i) => (
                    <p key={i}>{para}</p>
                  ))}
                </div>
              )}

              {/* Structured Recipe Card (for Recipe posts with JSON-LD) */}
              {activePost.recipeJson && (
                <section className="rounded-xl border border-[#D8C7FA] bg-white p-6 sm:p-8 space-y-6">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D8C7FA] pb-4">
                    <div className="flex items-center gap-2.5">
                      <ChefHat className="h-5 w-5 text-[#6C42B8]" aria-hidden="true" />
                      <div>
                        <p className="font-mono text-[10px] uppercase tracking-wider text-[#6C42B8]">
                          Heirloom Recipe Card
                        </p>
                        <h2 className="font-serif text-xl font-bold text-[#0B0A0F]">
                          {activePost.title}
                        </h2>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-4 font-mono text-xs text-[#4A435C]">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 text-[#B896FA]" aria-hidden="true" />
                        Yield: {activePost.recipeJson.recipeYield}
                      </span>
                      <span>Cuisine: {activePost.recipeJson.recipeCuisine}</span>
                    </div>
                  </div>

                  <div className="grid gap-6 md:grid-cols-12">
                    <div className="space-y-2 md:col-span-5">
                      <h3 className="font-serif text-base font-bold text-[#0B0A0F]">Ingredients</h3>
                      <ul className="space-y-1.5 text-sm text-[#252130] list-disc pl-4">
                        {activePost.recipeJson.ingredients.map((ing, idx) => (
                          <li key={idx}>{ing}</li>
                        ))}
                      </ul>
                    </div>
                    <div className="space-y-2 md:col-span-7">
                      <h3 className="font-serif text-base font-bold text-[#0B0A0F]">
                        Step-by-Step Method
                      </h3>
                      <ol className="space-y-2.5 text-sm text-[#252130] list-decimal pl-5">
                        {activePost.recipeJson.instructions.map((step, idx) => (
                          <li key={idx} className="leading-relaxed">
                            {step}
                          </li>
                        ))}
                      </ol>
                    </div>
                  </div>
                </section>
              )}

              {/* Tags */}
              {activePost.tags && activePost.tags.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 border-t border-[#D8C7FA] pt-4 text-xs">
                  <Tag className="h-3.5 w-3.5 text-[#6D6482]" aria-hidden="true" />
                  {activePost.tags.map((tg) => {
                    const tSlug = tg.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
                    return (
                      <button
                        key={tg}
                        type="button"
                        onClick={() => onNavigate(`/blog/tag/${tSlug}`)}
                        className="rounded border border-[#D8C7FA] bg-white px-2.5 py-1 font-mono text-[11px] text-[#4A435C] hover:border-[#6C42B8] hover:text-[#6C42B8]"
                      >
                        #{tg}
                      </button>
                    );
                  })}
                </div>
              )}

              <AuthorBox author={activePost.author} category={activePost.category} />

              {/* Inline Blog Newsletter Subscription */}
              <div className="rounded-xl border border-[#D8C7FA] bg-[#0B0A0F] p-6 text-[#FAF9F6]">
                <h3 className="font-serif text-xl font-bold">
                  Get Fresh Harvest Batches &amp; Kitchen Recipes in Your Inbox
                </h3>
                <p className="mt-1 text-xs text-[#C9B9EE]">
                  Double opt-in seasonal alerts for Summer Kairi, Winter Gajar-Gobhi, and heirloom stories.
                </p>
                <form
                  onSubmit={handleBlogNewsletter}
                  className="mt-4 flex flex-col gap-2 sm:flex-row"
                >
                  <label htmlFor="blog-inline-newsletter" className="sr-only">
                    Email address
                  </label>
                  <input
                    id="blog-inline-newsletter"
                    type="email"
                    required
                    value={blogEmail}
                    onChange={(e) => setBlogEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="h-11 flex-1 rounded-md border border-[#363047] bg-[#1C1926] px-3 text-sm text-white placeholder:text-[#B5A4DE]"
                  />
                  <button
                    type="submit"
                    disabled={subscribing}
                    className="inline-flex h-11 items-center justify-center gap-2 rounded-md bg-[#B896FA] px-5 text-xs font-semibold text-[#0B0A0F] hover:bg-[#A67DF7]"
                  >
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{subscribing ? 'Sending...' : 'Subscribe'}</span>
                  </button>
                </form>
              </div>
            </div>
          </div>

          {/* Shop This Pickle — Linked Products */}
          {relatedProducts.length > 0 && (
            <section className="border-t border-[#D8C7FA] pt-10 space-y-5">
              <div>
                <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
                  From This Story
                </p>
                <h2 className="font-serif text-2xl font-bold text-[#0B0A0F]">
                  Shop This Pickle
                </h2>
              </div>
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {relatedProducts.map((prod) => {
                  const defVar = getDefaultVariant(prod);
                  return (
                    <div
                      key={prod.id}
                      className="flex items-center gap-4 rounded-xl border border-[#D8C7FA] bg-white p-4"
                    >
                      <img
                        src={prod.images[0] || '/src/assets/images/product_mango_achar_1796205207440.jpg'}
                        alt={prod.name}
                        className="h-20 w-20 shrink-0 rounded-lg object-cover border border-[#D8C7FA]"
                      />
                      <div className="min-w-0 flex-1 space-y-1">
                        <a
                          href={`/product/${prod.slug}`}
                          onClick={(e) => {
                            e.preventDefault();
                            onNavigate(`/product/${prod.slug}`);
                          }}
                          className="block font-serif text-sm font-bold text-[#0B0A0F] hover:text-[#6C42B8] line-clamp-2"
                        >
                          {prod.name}
                        </a>
                        {defVar && (
                          <p className="font-mono text-xs font-semibold text-[#6C42B8]">
                            {formatINR(defVar.price)} &middot; {defVar.weightLabel}
                          </p>
                        )}
                        {defVar && (
                          <button
                            type="button"
                            onClick={() =>
                              void addToCart({
                                productId: prod.id,
                                variantId: defVar.id,
                                categoryId: prod.categoryId,
                                name: prod.name,
                                nameHi: prod.nameHi,
                                slug: prod.slug,
                                weightLabel: defVar.weightLabel,
                                sku: defVar.sku,
                                price: defVar.price,
                                mrp: defVar.mrp,
                                gstRate: prod.gstRate,
                                image: prod.images[0] || '',
                                maxStock: defVar.stock,
                                availableVariants: prod.variants,
                              })
                            }
                            className="mt-1 inline-flex min-h-9 items-center gap-1.5 rounded bg-[#6C42B8] px-3 text-[11px] font-semibold text-white hover:bg-[#55309A]"
                          >
                            <ShoppingBag className="h-3 w-3" aria-hidden="true" />
                            <span>Add to Bag</span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Related Journal Posts */}
          {relatedPosts.length > 0 && (
            <section className="border-t border-[#D8C7FA] pt-10 space-y-5">
              <h2 className="font-serif text-2xl font-bold text-[#0B0A0F]">
                More From Our Kitchen Journal
              </h2>
              <div className="grid gap-6 md:grid-cols-3">
                {relatedPosts.map((rp) => (
                  <PostCard key={rp.id} post={rp} onNavigate={onNavigate} />
                ))}
              </div>
            </section>
          )}
        </article>
      </div>
    );
  }

  // ---------- Blog Index / Category / Tag Archive View ----------
  return (
    <div className="bg-[#FAF9F6]">
      <PageHero
        eyebrow="Kitchen Stories, Recipes & Pairings"
        title={
          categoryFilter
            ? `Category: ${categoryFilter.replace(/-/g, ' ')}`
            : tagFilter
              ? `Topic: #${tagFilter}`
              : 'The Rana Aachar Journal'
        }
        subtitle="Seasonal harvest blueprints, 21-day Jaipur courtyard fermentation notes, NRI travel tips, and time-tested Indian pickle recipes."
        breadcrumbs={[
          { label: 'Home', href: '/' },
          { label: 'Journal', href: categoryFilter || tagFilter ? '/blog' : undefined },
          ...(categoryFilter ? [{ label: categoryFilter.replace(/-/g, ' ') }] : []),
          ...(tagFilter ? [{ label: `#${tagFilter}` }] : []),
        ]}
        onNavigate={onNavigate}
      />

      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-10">
        {/* Search, Category Filter & RSS Feed Link */}
        <div className="flex flex-col gap-4 border-b border-[#D8C7FA] pb-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-2 text-xs font-semibold">
              <button
                type="button"
                onClick={() => onNavigate('/blog')}
                className={`min-h-11 rounded-md border px-3.5 transition-colors ${
                  !categoryFilter && !tagFilter
                    ? 'border-[#0B0A0F] bg-[#0B0A0F] text-[#FAF9F6]'
                    : 'border-[#D8C7FA] bg-white text-[#4A435C] hover:text-[#0B0A0F]'
                }`}
              >
                All Stories
              </button>
              {categories.map((c) => (
                <button
                  key={c.slug}
                  type="button"
                  onClick={() => onNavigate(`/blog/category/${c.slug}`)}
                  className={`min-h-11 rounded-md border px-3.5 transition-colors ${
                    categoryFilter === c.slug
                      ? 'border-[#6C42B8] bg-[#6C42B8] text-[#FAF9F6]'
                      : 'border-[#D8C7FA] bg-white text-[#4A435C] hover:text-[#0B0A0F]'
                  }`}
                >
                  {c.name}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setSubmittedSearch(searchQuery.trim());
                }}
                className="relative"
              >
                <label htmlFor="blog-search-input" className="sr-only">
                  Search journal articles
                </label>
                <Search
                  className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-[#6D6482]"
                  aria-hidden="true"
                />
                <input
                  id="blog-search-input"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search recipes, mango, NRI..."
                  className="h-11 w-56 rounded-md border border-[#D8C7FA] bg-white pl-9 pr-3 text-xs text-[#0B0A0F]"
                />
              </form>
              <a
                href="/blog/feed.xml"
                target="_blank"
                rel="noopener noreferrer"
                title="Subscribe via RSS Feed"
                className="inline-flex h-11 items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-white px-3 text-xs font-semibold text-[#4A435C] hover:text-[#6C42B8]"
              >
                <Rss className="h-3.5 w-3.5 text-[#B896FA]" aria-hidden="true" />
                <span>RSS</span>
              </a>
            </div>
          </div>

          {tags.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono text-[11px] uppercase tracking-wider text-[#4A435C]">
                Topics:
              </span>
              {tags.map((t) => (
                <button
                  key={t.slug}
                  type="button"
                  onClick={() => onNavigate(`/blog/tag/${t.slug}`)}
                  className={`rounded border px-2.5 py-1 font-mono text-[11px] transition-colors ${
                    tagFilter === t.slug
                      ? 'border-[#0B0A0F] bg-[#0B0A0F] text-[#FAF9F6]'
                      : 'border-[#D8C7FA] bg-white text-[#4A435C] hover:border-[#6C42B8]'
                  }`}
                >
                  #{t.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Featured Story Spotlight on Clean Index */}
        {!categoryFilter && !tagFilter && !submittedSearch && pageNum === 1 && featured.length > 0 && (
          <section className="space-y-4">
            <p className="font-mono text-xs font-semibold uppercase tracking-wider text-[#6C42B8]">
              Featured Stories
            </p>
            <PostCard post={featured[0]} onNavigate={onNavigate} featuredLayout />
          </section>
        )}

        {/* Article Grid */}
        {posts.length === 0 ? (
          <div className="rounded-xl border border-[#D8C7FA] bg-white p-10 text-center space-y-3">
            <h2 className="font-serif text-xl font-bold text-[#0B0A0F]">
              No matching stories found
            </h2>
            <p className="text-sm text-[#4A435C]">
              Try resetting your search or exploring all kitchen guides.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSubmittedSearch('');
                onNavigate('/blog');
              }}
              className="min-h-11 rounded-md bg-[#0B0A0F] px-5 text-xs font-semibold text-white"
            >
              Show All Articles
            </button>
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {posts.map((post) => (
              <PostCard key={post.id} post={post} onNavigate={onNavigate} />
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-center gap-2 pt-2">
            {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setPageNum(n)}
                className={`h-10 min-w-10 rounded-md border px-3 font-mono text-xs font-semibold ${
                  pageNum === n
                    ? 'border-[#0B0A0F] bg-[#0B0A0F] text-white'
                    : 'border-[#D8C7FA] bg-white text-[#4A435C]'
                }`}
              >
                {n}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
