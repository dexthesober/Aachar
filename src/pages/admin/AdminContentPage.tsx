import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Edit3,
  ExternalLink,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { FormSection } from '../../components/admin/FormSection';
import { PageHeader } from '../../components/admin/PageHeader';
import { RichTextEditor } from '../../components/admin/RichTextEditor';
import { StatusBadge } from '../../components/admin/StatusBadge';
import { buildAuthHeaders, useStore } from '../../store/useStore';

interface BannerRow {
  id: number;
  title: string;
  subtitle: string;
  ctaLabel: string;
  ctaHref: string;
  image: string;
  startsAt: string | null;
  endsAt: string | null;
  active: boolean;
  sortOrder: number;
}

interface BlogRow {
  id: number;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category: string;
  author: string;
  readTime: string;
  coverImage: string;
  ogImage?: string;
  isFeatured?: boolean;
  tags?: string[];
  relatedProductSlugs?: string[];
  seoTitle?: string;
  seoDescription?: string;
  status: 'draft' | 'scheduled' | 'published';
  scheduledAt: string | null;
}

interface StaticPageRow {
  slug: string;
  title: string;
  subtitle?: string;
  heroImage?: string;
  ogImage?: string;
  contentHtml: string;
  faqItems: Array<{ q: string; a: string }>;
  seoTitle: string;
  seoDescription: string;
  isLegalDraft?: boolean;
  lastReviewedAt?: string | null;
  version: number;
}

interface HomeSectionCfg {
  key: string;
  label: string;
  enabled: boolean;
  sortOrder: number;
}

interface RedirectRow {
  id: number;
  sourcePath: string;
  destinationPath: string;
  statusCode: number;
  active: boolean;
  hitCount: number;
  note: string;
  createdAt: string;
}

interface SubscriberRow {
  id: number;
  email: string;
  name: string;
  status: 'pending' | 'confirmed' | 'unsubscribed';
  source: string;
  consentGiven: boolean;
  consentTimestamp: string;
  confirmedAt: string | null;
  createdAt: string;
}

export const AdminContentPage: React.FC = () => {
  const { sessionToken, pushToast } = useStore();
  const [tab, setTab] = useState<'banners' | 'home' | 'blog' | 'pages' | 'redirects' | 'subscribers'>('banners');
  const [banners, setBanners] = useState<BannerRow[]>([]);
  const [blogs, setBlogs] = useState<BlogRow[]>([]);
  const [pages, setPages] = useState<StaticPageRow[]>([]);
  const [homeSections, setHomeSections] = useState<HomeSectionCfg[]>([]);
  const [announcements, setAnnouncements] = useState<string[]>([]);
  const [redirects, setRedirects] = useState<RedirectRow[]>([]);
  const [subscribers, setSubscribers] = useState<SubscriberRow[]>([]);

  // Banner modal
  const [bannerModal, setBannerModal] = useState(false);
  const [bannerEditId, setBannerEditId] = useState<number | null>(null);
  const [bannerForm, setBannerForm] = useState({
    title: '',
    subtitle: '',
    ctaLabel: 'Shop Now',
    ctaHref: '/shop',
    image: '/src/assets/images/hero_rana_aachar_1796205206534.jpg',
    startsAt: '',
    endsAt: '',
    active: true,
    sortOrder: 1,
  });

  // Blog modal
  const [blogModal, setBlogModal] = useState(false);
  const [blogEditId, setBlogEditId] = useState<number | null>(null);
  const [previewPath, setPreviewPath] = useState<string | null>(null);
  const [blogForm, setBlogForm] = useState({
    title: '',
    slug: '',
    excerpt: '',
    content: '<p>Write your seasonal kitchen story...</p>',
    category: 'Craft & Heritage',
    author: 'Rana Aachar Editorial',
    readTime: '4 min read',
    coverImage: '/src/assets/images/story_sun_curing_1796205210420.jpg',
    ogImage: '',
    isFeatured: false,
    relatedProductSlugsText: '',
    seoTitle: '',
    seoDescription: '',
    status: 'published' as 'draft' | 'scheduled' | 'published',
    scheduledAt: '',
  });

  // Redirect creation form
  const [redirectForm, setRedirectForm] = useState({
    sourcePath: '',
    destinationPath: '',
    statusCode: 301,
    note: '',
  });

  // Static page editor
  const [selectedSlug, setSelectedSlug] = useState('about');
  const [pageForm, setPageForm] = useState<StaticPageRow | null>(null);

  const load = useCallback(async () => {
    const [contentRes, redirRes, subRes] = await Promise.all([
      fetch('/api/admin/content', {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      }),
      fetch('/api/admin/redirects', {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      }),
      fetch('/api/admin/subscribers', {
        credentials: 'include',
        headers: buildAuthHeaders(sessionToken),
      }),
    ]);

    const d = await contentRes.json().catch(() => ({}));
    if (contentRes.ok) {
      setBanners(d.banners ?? []);
      setBlogs(d.blogs ?? []);
      setPages(d.staticPages ?? []);
      setHomeSections(d.homeSections ?? []);
      setAnnouncements(d.announcements ?? []);
      const found =
        (d.staticPages ?? []).find((p: StaticPageRow) => p.slug === selectedSlug) ||
        d.staticPages?.[0];
      if (found) setPageForm(found);
    }

    if (redirRes.ok) {
      const rd = await redirRes.json().catch(() => ({}));
      setRedirects(rd.redirects ?? []);
    }

    if (subRes.ok) {
      const sd = await subRes.json().catch(() => ({}));
      setSubscribers(sd.subscribers ?? []);
    }
  }, [sessionToken, selectedSlug]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = bannerEditId ? `/api/admin/banners/${bannerEditId}` : '/api/admin/banners';
    const method = bannerEditId ? 'PUT' : 'POST';
    const res = await fetch(url, {
      method,
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        ...bannerForm,
        startsAt: bannerForm.startsAt || null,
        endsAt: bannerForm.endsAt || null,
      }),
    });
    if (res.ok) {
      pushToast('Hero banner saved.', 'success');
      setBannerModal(false);
      void load();
    } else {
      pushToast('Failed to save banner.', 'error');
    }
  };

  const deleteBanner = async (id: number) => {
    const res = await fetch(`/api/admin/banners/${id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
    });
    if (res.ok) {
      pushToast('Banner deleted.', 'info');
      void load();
    }
  };

  const saveHomeLayout = async () => {
    const res = await fetch('/api/admin/home-layout', {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ homeSections, announcements: announcements.filter((a) => a.trim()) }),
    });
    if (res.ok) pushToast('Homepage layout & announcement bar updated.', 'success');
  };

  const saveBlog = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = blogEditId ? `/api/admin/blog/${blogEditId}` : '/api/admin/blog';
    const method = blogEditId ? 'PUT' : 'POST';
    const relatedProductSlugs = blogForm.relatedProductSlugsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const res = await fetch(url, {
      method,
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        title: blogForm.title,
        slug: blogForm.slug || undefined,
        excerpt: blogForm.excerpt,
        content: blogForm.content,
        category: blogForm.category,
        author: blogForm.author,
        readTime: blogForm.readTime,
        coverImage: blogForm.coverImage,
        ogImage: blogForm.ogImage,
        isFeatured: blogForm.isFeatured,
        relatedProductSlugs,
        seoTitle: blogForm.seoTitle,
        seoDescription: blogForm.seoDescription,
        status: blogForm.status,
        scheduledAt: blogForm.scheduledAt || null,
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      pushToast(d.error || 'Could not save blog article.', 'error');
      return;
    }
    pushToast('Journal article saved.', 'success');
    setBlogModal(false);
    void load();
  };

  const generateDraftPreview = async (postId: number) => {
    const res = await fetch(`/api/admin/blog/${postId}/preview-token`, {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok || !d.previewPath) {
      pushToast(d.error || 'Could not generate preview link.', 'error');
      return;
    }
    setPreviewPath(d.previewPath);
    pushToast('Signed 24-hour draft preview link generated.', 'success');
  };

  const saveStaticPage = async () => {
    if (!pageForm) return;
    const res = await fetch(`/api/admin/static-pages/${encodeURIComponent(pageForm.slug)}`, {
      method: 'PUT',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        title: pageForm.title,
        subtitle: pageForm.subtitle || '',
        heroImage: pageForm.heroImage || '',
        ogImage: pageForm.ogImage || '',
        contentHtml: pageForm.contentHtml,
        faqItems: pageForm.faqItems,
        seoTitle: pageForm.seoTitle,
        seoDescription: pageForm.seoDescription,
        isLegalDraft: Boolean(pageForm.isLegalDraft),
        version: pageForm.version,
      }),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      pushToast(d.error || 'Failed to save CMS page.', 'error');
      return;
    }
    setPageForm(d.page);
    pushToast(
      `Published updates to /${
        pageForm.slug === 'faq' || pageForm.slug === 'about'
          ? pageForm.slug
          : `policies/${pageForm.slug}`
      }`,
      'success'
    );
    void load();
  };

  const createRedirect = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch('/api/admin/redirects', {
      method: 'POST',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify(redirectForm),
    });
    const d = await res.json().catch(() => ({}));
    if (!res.ok) {
      pushToast(d.error || 'Could not create redirect rule.', 'error');
      return;
    }
    pushToast(`Added ${d.redirect.statusCode} redirect rule.`, 'success');
    setRedirectForm({ sourcePath: '', destinationPath: '', statusCode: 301, note: '' });
    void load();
  };

  const toggleRedirectActive = async (row: RedirectRow) => {
    const res = await fetch(`/api/admin/redirects/${row.id}`, {
      method: 'PATCH',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ active: !row.active }),
    });
    if (res.ok) void load();
  };

  const deleteRedirect = async (id: number) => {
    const res = await fetch(`/api/admin/redirects/${id}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
    });
    if (res.ok) {
      pushToast('Redirect rule removed.', 'info');
      void load();
    }
  };

  const downloadSubscribersCsv = async () => {
    const res = await fetch('/api/admin/subscribers?format=csv', {
      credentials: 'include',
      headers: buildAuthHeaders(sessionToken),
    });
    if (!res.ok) {
      pushToast('Failed to export subscribers CSV.', 'error');
      return;
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'rana-aachar-subscribers.csv';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Content, SEO, Redirects & CMS"
        subtitle="Manage hero banners, homepage sections, Journal articles, About/FAQ/Policy pages, URL redirects, and newsletter subscribers."
      />

      <div className="glass-tablist flex w-full overflow-x-auto no-scrollbar gap-1.5 rounded-xl border border-[#D8C7FA]/70 p-1.5 text-xs font-semibold sm:flex-wrap">
        {[
          { id: 'banners', label: 'Hero Banners' },
          { id: 'home', label: 'Home Sections & Announcements' },
          { id: 'blog', label: 'Journal Blog' },
          { id: 'pages', label: 'About, FAQ & Policy Pages' },
          { id: 'redirects', label: `URL Redirects (${redirects.length})` },
          { id: 'subscribers', label: `Subscribers (${subscribers.length})` },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id as typeof tab)}
            className={`shrink-0 rounded-lg px-4 py-2 transition-all whitespace-nowrap cursor-pointer ${
              tab === t.id
                ? 'glass-tab-active border border-white/85 text-[#6C42B8]'
                : 'border border-transparent text-[#4A435C] hover:bg-white/45 hover:text-[#0B0A0F]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'banners' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setBannerEditId(null);
                setBannerForm({
                  title: '',
                  subtitle: '',
                  ctaLabel: 'Shop Pickles',
                  ctaHref: '/shop',
                  image: '/src/assets/images/hero_rana_aachar_1796205206534.jpg',
                  startsAt: '',
                  endsAt: '',
                  active: true,
                  sortOrder: banners.length + 1,
                });
                setBannerModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#6C42B8] px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Banner</span>
            </button>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            {banners.map((b) => (
              <div key={b.id} className="overflow-hidden rounded-xl border border-[#D8C7FA] bg-white">
                <img src={b.image} alt={b.title} className="h-36 w-full object-cover" />
                <div className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <h3 className="font-serif text-base font-bold">{b.title}</h3>
                    <StatusBadge status={b.active ? 'active' : 'draft'} />
                  </div>
                  <p className="text-xs text-[#4A435C]">{b.subtitle}</p>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setBannerEditId(b.id);
                        setBannerForm({
                          title: b.title,
                          subtitle: b.subtitle,
                          ctaLabel: b.ctaLabel,
                          ctaHref: b.ctaHref,
                          image: b.image,
                          startsAt: b.startsAt ? String(b.startsAt).slice(0, 10) : '',
                          endsAt: b.endsAt ? String(b.endsAt).slice(0, 10) : '',
                          active: b.active,
                          sortOrder: b.sortOrder,
                        });
                        setBannerModal(true);
                      }}
                      className="rounded border border-[#D8C7FA] px-2.5 py-1 text-xs font-semibold"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteBanner(b.id)}
                      className="rounded border border-[#D8C7FA] px-2.5 py-1 text-xs font-semibold text-rose-600"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'home' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <FormSection title="Homepage Section Order & Visibility">
            <div className="space-y-2 text-xs">
              {homeSections.map((sec, idx) => (
                <div
                  key={sec.key}
                  className="flex items-center justify-between rounded-lg border border-[#D8C7FA] bg-[#FAF9F6] px-3 py-2.5"
                >
                  <label className="flex items-center gap-2 font-semibold">
                    <input
                      type="checkbox"
                      checked={sec.enabled}
                      onChange={(e) => {
                        const next = [...homeSections];
                        next[idx] = { ...sec, enabled: e.target.checked };
                        setHomeSections(next);
                      }}
                    />
                    <span>{sec.label}</span>
                  </label>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => {
                        const next = [...homeSections];
                        const [m] = next.splice(idx, 1);
                        next.splice(idx - 1, 0, m);
                        setHomeSections(next.map((s, i) => ({ ...s, sortOrder: i + 1 })));
                      }}
                      className="rounded border border-[#D8C7FA] bg-white p-1 disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === homeSections.length - 1}
                      onClick={() => {
                        const next = [...homeSections];
                        const [m] = next.splice(idx, 1);
                        next.splice(idx + 1, 0, m);
                        setHomeSections(next.map((s, i) => ({ ...s, sortOrder: i + 1 })));
                      }}
                      className="rounded border border-[#D8C7FA] bg-white p-1 disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </FormSection>

          <FormSection title="Top Announcement Bar Messages">
            <div className="space-y-2 text-xs">
              {announcements.map((msg, idx) => (
                <div key={idx} className="flex gap-2">
                  <input
                    value={msg}
                    onChange={(e) => {
                      const next = [...announcements];
                      next[idx] = e.target.value;
                      setAnnouncements(next);
                    }}
                    className="flex-1 rounded-md border border-[#D8C7FA] px-3 py-2"
                  />
                  <button
                    type="button"
                    onClick={() => setAnnouncements(announcements.filter((_, i) => i !== idx))}
                    className="rounded border border-[#D8C7FA] px-2 text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() => setAnnouncements([...announcements, ''])}
                className="inline-flex items-center gap-1 rounded-md border border-[#D8C7FA] px-3 py-1.5 font-semibold"
              >
                <Plus className="h-3.5 w-3.5" /> Add Message
              </button>
              <div className="pt-3">
                <button
                  type="button"
                  onClick={() => void saveHomeLayout()}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[#0B0A0F] px-4 py-2 font-semibold text-white"
                >
                  <Save className="h-3.5 w-3.5" /> Save Layout & Ticker
                </button>
              </div>
            </div>
          </FormSection>
        </div>
      )}

      {tab === 'blog' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {previewPath ? (
              <div className="flex items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-950">
                <span className="font-semibold">Draft preview link ready:</span>
                <a
                  href={previewPath}
                  className="inline-flex items-center gap-1 font-mono font-semibold text-[#6C42B8] underline"
                >
                  <span>Open Preview</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            ) : (
              <div />
            )}
            <button
              type="button"
              onClick={() => {
                setBlogEditId(null);
                setPreviewPath(null);
                setBlogForm({
                  title: '',
                  slug: '',
                  excerpt: '',
                  content: '<p>Crafted under the Jaipur sun...</p>',
                  category: 'Craft & Heritage',
                  author: 'Rana Aachar Editorial',
                  readTime: '4 min read',
                  coverImage: '/src/assets/images/story_sun_curing_1796205210420.jpg',
                  ogImage: '',
                  isFeatured: false,
                  relatedProductSlugsText: '',
                  seoTitle: '',
                  seoDescription: '',
                  status: 'published',
                  scheduledAt: '',
                });
                setBlogModal(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#6C42B8] px-4 py-2 text-xs font-semibold text-white"
            >
              <Plus className="h-3.5 w-3.5" /> Write Article
            </button>
          </div>
          <div className="space-y-2.5">
            {blogs.map((post) => (
              <div
                key={post.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D8C7FA] bg-white p-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-serif text-base font-bold text-[#0B0A0F]">{post.title}</h3>
                    <StatusBadge status={post.status || 'published'} />
                    {post.isFeatured && (
                      <span className="rounded bg-[#B896FA]/15 px-2 py-0.5 font-mono text-[10px] font-semibold uppercase text-[#4C2889]">
                        Featured
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#4A435C]">
                    /{post.slug} · {post.category} · {post.readTime}
                  </p>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => void generateDraftPreview(post.id)}
                    className="rounded border border-[#D8C7FA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB]"
                  >
                    Preview Draft
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setBlogEditId(post.id);
                      setPreviewPath(null);
                      setBlogForm({
                        title: post.title,
                        slug: post.slug,
                        excerpt: post.excerpt,
                        content: post.content,
                        category: post.category,
                        author: post.author,
                        readTime: post.readTime,
                        coverImage: post.coverImage,
                        ogImage: post.ogImage || '',
                        isFeatured: Boolean(post.isFeatured),
                        relatedProductSlugsText: (post.relatedProductSlugs || []).join(', '),
                        seoTitle: post.seoTitle || '',
                        seoDescription: post.seoDescription || '',
                        status: post.status || 'published',
                        scheduledAt: post.scheduledAt ? String(post.scheduledAt).slice(0, 10) : '',
                      });
                      setBlogModal(true);
                    }}
                    className="rounded border border-[#D8C7FA] px-3 py-1.5 text-xs font-semibold"
                  >
                    <Edit3 className="inline h-3.5 w-3.5 mr-1" /> Edit
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'pages' && (
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {pages.map((p) => (
              <button
                key={p.slug}
                type="button"
                onClick={() => {
                  setSelectedSlug(p.slug);
                  setPageForm(p);
                }}
                className={`rounded-md border px-3.5 py-1.5 text-xs font-semibold capitalize ${
                  pageForm?.slug === p.slug
                    ? 'border-[#6C42B8] bg-[#6C42B8] text-white'
                    : 'border-[#D8C7FA] bg-white text-[#4A435C]'
                }`}
              >
                {p.slug}
              </button>
            ))}
          </div>

          {pageForm && (
            <FormSection
              title={`Editing CMS Page: /${pageForm.slug}`}
              actions={
                <div className="flex items-center gap-3">
                  {pageForm.lastReviewedAt && (
                    <span className="font-mono text-[11px] text-[#4A435C]">
                      Last reviewed:{' '}
                      {new Date(pageForm.lastReviewedAt).toLocaleDateString('en-IN')}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void saveStaticPage()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-[#0B0A0F] px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Save className="h-3.5 w-3.5" /> Publish Page
                  </button>
                </div>
              }
            >
              <div className="space-y-4 text-xs">
                <div className="grid gap-3 sm:grid-cols-2">
                  <div>
                    <label className="font-semibold">Page Headline</label>
                    <input
                      value={pageForm.title}
                      onChange={(e) => setPageForm({ ...pageForm, title: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-semibold">Subtitle / Intro Summary</label>
                    <input
                      value={pageForm.subtitle || ''}
                      onChange={(e) => setPageForm({ ...pageForm, subtitle: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-semibold">SEO Title Override</label>
                    <input
                      value={pageForm.seoTitle || ''}
                      onChange={(e) => setPageForm({ ...pageForm, seoTitle: e.target.value })}
                      className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                    />
                  </div>
                  <div>
                    <label className="font-semibold">SEO Meta Description</label>
                    <input
                      value={pageForm.seoDescription || ''}
                      onChange={(e) =>
                        setPageForm({ ...pageForm, seoDescription: e.target.value })
                      }
                      className="mt-1 w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 font-semibold text-[#4A435C]">
                  <input
                    type="checkbox"
                    checked={Boolean(pageForm.isLegalDraft)}
                    onChange={(e) =>
                      setPageForm({ ...pageForm, isLegalDraft: e.target.checked })
                    }
                  />
                  <span>Display Legal Draft Compliance Review Notice Banner on Policy Page</span>
                </label>

                <RichTextEditor
                  label="Page Body (Sanitized Rich Text)"
                  value={pageForm.contentHtml}
                  onChange={(html) => setPageForm({ ...pageForm, contentHtml: html })}
                />
                {pageForm.slug === 'faq' && (
                  <div className="space-y-2 border-t border-[#D8C7FA] pt-3">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold">FAQ Accordion Items</span>
                      <button
                        type="button"
                        onClick={() =>
                          setPageForm({
                            ...pageForm,
                            faqItems: [...pageForm.faqItems, { q: '', a: '' }],
                          })
                        }
                        className="rounded border border-[#D8C7FA] px-2.5 py-1 font-semibold"
                      >
                        + Add Q&amp;A
                      </button>
                    </div>
                    {pageForm.faqItems.map((faq, idx) => (
                      <div
                        key={idx}
                        className="rounded-lg border border-[#D8C7FA] bg-[#FAF9F6] p-3 space-y-2"
                      >
                        <input
                          value={faq.q}
                          onChange={(e) => {
                            const next = [...pageForm.faqItems];
                            next[idx] = { ...faq, q: e.target.value };
                            setPageForm({ ...pageForm, faqItems: next });
                          }}
                          placeholder="Question"
                          className="w-full rounded border border-[#D8C7FA] bg-white px-2.5 py-1.5 font-semibold"
                        />
                        <textarea
                          rows={2}
                          value={faq.a}
                          onChange={(e) => {
                            const next = [...pageForm.faqItems];
                            next[idx] = { ...faq, a: e.target.value };
                            setPageForm({ ...pageForm, faqItems: next });
                          }}
                          placeholder="Answer"
                          className="w-full rounded border border-[#D8C7FA] bg-white p-2"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </FormSection>
          )}
        </div>
      )}

      {tab === 'redirects' && (
        <div className="space-y-5 text-xs">
          <FormSection title="Create 301 / 302 URL Redirect Rule">
            <form onSubmit={createRedirect} className="grid gap-3 sm:grid-cols-5">
              <input
                required
                placeholder="From (/old-path)"
                value={redirectForm.sourcePath}
                onChange={(e) =>
                  setRedirectForm({ ...redirectForm, sourcePath: e.target.value })
                }
                className="rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
              />
              <input
                required
                placeholder="To (/new-path)"
                value={redirectForm.destinationPath}
                onChange={(e) =>
                  setRedirectForm({ ...redirectForm, destinationPath: e.target.value })
                }
                className="rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
              />
              <select
                value={redirectForm.statusCode}
                onChange={(e) =>
                  setRedirectForm({ ...redirectForm, statusCode: Number(e.target.value) })
                }
                className="rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
              >
                <option value={301}>301 Permanent</option>
                <option value={302}>302 Temporary</option>
              </select>
              <input
                placeholder="Reason / Note"
                value={redirectForm.note}
                onChange={(e) => setRedirectForm({ ...redirectForm, note: e.target.value })}
                className="rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
              />
              <button
                type="submit"
                className="inline-flex items-center justify-center gap-1 rounded-md bg-[#6C42B8] px-4 py-2 font-semibold text-white"
              >
                <Plus className="h-3.5 w-3.5" /> Add Redirect
              </button>
            </form>
          </FormSection>

          <FormSection title="Active & Historic Redirect Rules">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-[#D8C7FA] text-[11px] uppercase text-[#6D6482]">
                    <th className="py-2 pr-3">Source Path</th>
                    <th className="py-2 pr-3">Destination</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Hits</th>
                    <th className="py-2 pr-3">State</th>
                    <th className="py-2 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6]">
                  {redirects.map((r) => (
                    <tr key={r.id}>
                      <td className="py-2.5 pr-3 font-mono font-semibold text-[#0B0A0F]">
                        {r.sourcePath}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-[#6C42B8]">
                        {r.destinationPath}
                      </td>
                      <td className="py-2.5 pr-3 font-mono">{r.statusCode}</td>
                      <td className="py-2.5 pr-3 font-mono">{r.hitCount}</td>
                      <td className="py-2.5 pr-3">
                        <button
                          type="button"
                          onClick={() => void toggleRedirectActive(r)}
                          className={`rounded px-2 py-0.5 font-semibold ${
                            r.active
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-stone-100 text-stone-600'
                          }`}
                        >
                          {r.active ? 'Active' : 'Paused'}
                        </button>
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => void deleteRedirect(r.id)}
                          className="rounded border border-[#D8C7FA] px-2 py-1 text-rose-600 hover:bg-rose-50"
                        >
                          Delete
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </FormSection>
        </div>
      )}

      {tab === 'subscribers' && (
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-3 font-mono">
              <span className="rounded-lg border border-[#D8C7FA] bg-white px-3 py-1.5">
                Confirmed:{' '}
                <strong>{subscribers.filter((s) => s.status === 'confirmed').length}</strong>
              </span>
              <span className="rounded-lg border border-[#D8C7FA] bg-white px-3 py-1.5">
                Pending:{' '}
                <strong>{subscribers.filter((s) => s.status === 'pending').length}</strong>
              </span>
              <span className="rounded-lg border border-[#D8C7FA] bg-white px-3 py-1.5">
                Unsubscribed:{' '}
                <strong>{subscribers.filter((s) => s.status === 'unsubscribed').length}</strong>
              </span>
            </div>
            <button
              type="button"
              onClick={() => void downloadSubscribersCsv()}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#0B0A0F] px-4 py-2 font-semibold text-white hover:bg-[#272335]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
          </div>

          <FormSection title="Double Opt-In Newsletter Subscribers (DPDP Consent Logged)">
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-[#D8C7FA] text-[11px] uppercase text-[#6D6482]">
                    <th className="py-2 pr-3">Email</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Source</th>
                    <th className="py-2 pr-3">Consent Date</th>
                    <th className="py-2">Confirmed At</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFECE6]">
                  {subscribers.map((s) => (
                    <tr key={s.id}>
                      <td className="py-2.5 pr-3 font-semibold text-[#0B0A0F]">{s.email}</td>
                      <td className="py-2.5 pr-3">
                        <StatusBadge
                          status={
                            s.status === 'confirmed'
                              ? 'active'
                              : s.status === 'pending'
                                ? 'pending'
                                : 'draft'
                          }
                        />
                      </td>
                      <td className="py-2.5 pr-3 capitalize">{s.source}</td>
                      <td className="py-2.5 pr-3 font-mono">
                        {new Date(s.consentTimestamp).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-2.5 font-mono">
                        {s.confirmedAt
                          ? new Date(s.confirmedAt).toLocaleDateString('en-IN')
                          : '—'}
                      </td>
                    </tr>
                  ))}
                  {subscribers.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-6 text-center text-[#4A435C]">
                        No newsletter subscribers recorded yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </FormSection>
        </div>
      )}

      {bannerModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={saveBanner}
            className="w-full max-w-lg rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-6 shadow-xl space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold">
                {bannerEditId ? 'Edit Banner' : 'New Hero Banner'}
              </h3>
              <button type="button" onClick={() => setBannerModal(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              required
              placeholder="Title"
              value={bannerForm.title}
              onChange={(e) => setBannerForm({ ...bannerForm, title: e.target.value })}
              className="w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
            />
            <input
              required
              placeholder="Subtitle"
              value={bannerForm.subtitle}
              onChange={(e) => setBannerForm({ ...bannerForm, subtitle: e.target.value })}
              className="w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                placeholder="CTA Label"
                value={bannerForm.ctaLabel}
                onChange={(e) => setBannerForm({ ...bannerForm, ctaLabel: e.target.value })}
                className="rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
              />
              <input
                required
                placeholder="CTA Link (/shop)"
                value={bannerForm.ctaHref}
                onChange={(e) => setBannerForm({ ...bannerForm, ctaHref: e.target.value })}
                className="rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
              />
            </div>
            <input
              required
              placeholder="Banner Image URL"
              value={bannerForm.image}
              onChange={(e) => setBannerForm({ ...bannerForm, image: e.target.value })}
              className="w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
            />
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={bannerForm.active}
                onChange={(e) => setBannerForm({ ...bannerForm, active: e.target.checked })}
              />
              <span>Active Banner</span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBannerModal(false)}
                className="rounded-md border border-[#D8C7FA] bg-white px-4 py-2 font-semibold"
              >
                Cancel
              </button>
              <button type="submit" className="rounded-md bg-[#6C42B8] px-4 py-2 font-semibold text-white">
                Save Banner
              </button>
            </div>
          </form>
        </div>
      )}

      {blogModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/50 p-4">
          <form
            onSubmit={saveBlog}
            className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-[#D8C7FA] bg-[#FAF9F6] p-6 shadow-xl space-y-3 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-serif text-lg font-bold">
                {blogEditId ? 'Edit Journal Article' : 'Write Journal Article'}
              </h3>
              <button type="button" onClick={() => setBlogModal(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                required
                placeholder="Article Title"
                value={blogForm.title}
                onChange={(e) => setBlogForm({ ...blogForm, title: e.target.value })}
                className="w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
              />
              <input
                placeholder="URL Slug (auto-generated if blank)"
                value={blogForm.slug}
                onChange={(e) => setBlogForm({ ...blogForm, slug: e.target.value })}
                className="w-full rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <input
                placeholder="Category"
                value={blogForm.category}
                onChange={(e) => setBlogForm({ ...blogForm, category: e.target.value })}
                className="rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
              />
              <select
                value={blogForm.status}
                onChange={(e) =>
                  setBlogForm({
                    ...blogForm,
                    status: e.target.value as typeof blogForm.status,
                  })
                }
                className="rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
              >
                <option value="published">Published</option>
                <option value="draft">Draft</option>
                <option value="scheduled">Scheduled</option>
              </select>
              <input
                type="date"
                value={blogForm.scheduledAt}
                onChange={(e) => setBlogForm({ ...blogForm, scheduledAt: e.target.value })}
                className="rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
              />
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <input
                placeholder="Related Product Slugs (comma separated)"
                value={blogForm.relatedProductSlugsText}
                onChange={(e) =>
                  setBlogForm({ ...blogForm, relatedProductSlugsText: e.target.value })
                }
                className="rounded-md border border-[#D8C7FA] bg-white px-3 py-2 font-mono"
              />
              <input
                placeholder="Custom OG Image URL (optional)"
                value={blogForm.ogImage}
                onChange={(e) => setBlogForm({ ...blogForm, ogImage: e.target.value })}
                className="rounded-md border border-[#D8C7FA] bg-white px-3 py-2"
              />
            </div>
            <label className="inline-flex items-center gap-2 font-semibold">
              <input
                type="checkbox"
                checked={blogForm.isFeatured}
                onChange={(e) =>
                  setBlogForm({ ...blogForm, isFeatured: e.target.checked })
                }
              />
              <span>Feature this article in the Journal Spotlight</span>
            </label>
            <textarea
              required
              rows={2}
              placeholder="Short excerpt..."
              value={blogForm.excerpt}
              onChange={(e) => setBlogForm({ ...blogForm, excerpt: e.target.value })}
              className="w-full rounded-md border border-[#D8C7FA] bg-white p-2.5"
            />
            <RichTextEditor
              label="Article Body"
              value={blogForm.content}
              onChange={(html) => setBlogForm({ ...blogForm, content: html })}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setBlogModal(false)}
                className="rounded-md border border-[#D8C7FA] bg-white px-4 py-2 font-semibold"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-md bg-[#6C42B8] px-4 py-2 font-semibold text-white"
              >
                Save Article
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
