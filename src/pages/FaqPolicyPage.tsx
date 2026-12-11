import React, { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Printer } from 'lucide-react';
import { siteConfig } from '../config/site';
import { applyDocumentSeo } from '../lib/seo';
import { buildBreadcrumbJsonLd, buildFaqPageJsonLd } from '../lib/seo/jsonld';
import { extractHeadingsAndInjectIds } from '../lib/seo/toc';
import { sanitizeRichHtml } from '../lib/admin/html-sanitize';
import {
  FaqAccordion,
  type FaqCategoryDTO,
  type FaqItemDTO,
} from '../components/content/FaqAccordion';
import { PageHero } from '../components/content/PageHero';
import { ProseContent } from '../components/content/ProseContent';
import { TableOfContents } from '../components/content/TableOfContents';

export type FaqPolicyMode =
  | 'faq'
  | 'shipping'
  | 'returns'
  | 'privacy'
  | 'terms'
  | 'cancellation'
  | 'cookies';

interface FaqPolicyPageProps {
  mode: FaqPolicyMode;
  onNavigate: (path: string) => void;
}

interface CmsPagePayload {
  slug: string;
  title: string;
  subtitle?: string;
  contentHtml: string;
  seoTitle?: string;
  seoDescription?: string;
  isLegalDraft?: boolean;
  lastReviewedAt?: string;
  updatedAt?: string;
}

const POLICY_TABS: Array<{ id: FaqPolicyMode; label: string; path: string }> = [
  { id: 'faq', label: 'FAQs', path: '/faq' },
  { id: 'shipping', label: 'Shipping Policy', path: '/policies/shipping' },
  { id: 'returns', label: 'Returns & Refunds', path: '/policies/returns' },
  { id: 'cancellation', label: 'Cancellation Policy', path: '/policies/cancellation' },
  { id: 'privacy', label: 'Privacy Policy', path: '/policies/privacy' },
  { id: 'terms', label: 'Terms & Conditions', path: '/policies/terms' },
  { id: 'cookies', label: 'Cookie Policy', path: '/policies/cookies' },
];

export const FaqPolicyPage: React.FC<FaqPolicyPageProps> = ({ mode, onNavigate }) => {
  const [cmsPage, setCmsPage] = useState<CmsPagePayload | null>(null);
  const [faqCategories, setFaqCategories] = useState<FaqCategoryDTO[]>([]);
  const [faqItems, setFaqItems] = useState<FaqItemDTO[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setCmsPage(null);

    const reqs: Promise<unknown>[] = [
      fetch(`/api/pages/${encodeURIComponent(mode)}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((json) => {
          if (active && json?.page) setCmsPage(json.page);
        })
        .catch(() => {}),
    ];

    if (mode === 'faq') {
      reqs.push(
        fetch('/api/faqs')
          .then((res) => (res.ok ? res.json() : null))
          .then((json) => {
            if (active && json) {
              setFaqCategories(json.categories ?? []);
              setFaqItems(json.items ?? []);
            }
          })
          .catch(() => {})
      );
    }

    Promise.all(reqs).finally(() => {
      if (active) setLoading(false);
    });

    return () => {
      active = false;
    };
  }, [mode]);

  const headings = useMemo(() => {
    if (!cmsPage?.contentHtml) return [];
    return extractHeadingsAndInjectIds(sanitizeRichHtml(cmsPage.contentHtml)).headings;
  }, [cmsPage?.contentHtml]);

  const activeTabMeta = POLICY_TABS.find((t) => t.id === mode) ?? POLICY_TABS[0];
  const canonicalUrl = `${siteConfig.url}${activeTabMeta.path}`;

  useEffect(() => {
    const schemas: Array<{ id: string; data: Record<string, unknown> }> = [
      {
        id: 'rana-policy-breadcrumb',
        data: buildBreadcrumbJsonLd([
          { name: 'Home', url: siteConfig.url },
          { name: activeTabMeta.label, url: canonicalUrl },
        ]),
      },
    ];

    if (mode === 'faq' && faqItems.length > 0) {
      schemas.push({
        id: 'rana-faq-jsonld',
        data: buildFaqPageJsonLd(
          faqItems.map((f) => ({ q: f.question, a: f.answer }))
        ),
      });
    }

    return applyDocumentSeo(
      {
        title: cmsPage?.seoTitle || `${activeTabMeta.label} | Rana Aachar`,
        description:
          cmsPage?.seoDescription ||
          cmsPage?.subtitle ||
          `Official ${activeTabMeta.label} for Rana Aachar Jaipur.`,
        canonicalUrl,
        ogImage: `${siteConfig.url}/api/og/page/${mode}.svg`,
        hreflangPath: activeTabMeta.path,
      },
      schemas
    );
  }, [mode, cmsPage, faqItems, activeTabMeta, canonicalUrl]);

  const reviewedLabel = cmsPage?.lastReviewedAt || cmsPage?.updatedAt;

  return (
    <div className="bg-[#FAF9F6]">
      <PageHero
        eyebrow={mode === 'faq' ? 'Kitchen Answers' : 'Store Policy'}
        title={cmsPage?.title || activeTabMeta.label}
        subtitle={cmsPage?.subtitle}
        metaLine={
          reviewedLabel
            ? `Last Reviewed: ${new Date(reviewedLabel).toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'long',
                year: 'numeric',
              })}`
            : undefined
        }
        breadcrumbs={[{ label: 'Home', href: '/' }, { label: activeTabMeta.label }]}
        onNavigate={onNavigate}
      />

      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-8">
        {/* Policy Navigation Strip */}
        <div className="flex flex-col gap-3 border-b border-[#D8C7FA]/80 pb-4 sm:flex-row sm:items-center sm:justify-between print:hidden">
          <div className="glass-tablist flex w-full overflow-x-auto no-scrollbar gap-1.5 rounded-xl border border-[#D8C7FA]/70 p-1.5 text-xs font-semibold sm:w-auto sm:flex-wrap">
            {POLICY_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => onNavigate(tab.path)}
                className={`min-h-10 shrink-0 rounded-lg px-3.5 transition-all whitespace-nowrap cursor-pointer ${
                  mode === tab.id
                    ? 'glass-tab-active border border-white/85 text-[#6C42B8]'
                    : 'border border-transparent text-[#4A435C] hover:bg-white/45 hover:text-[#0B0A0F]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {mode !== 'faq' && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-white px-4 text-xs font-semibold text-[#0B0A0F] hover:border-[#6C42B8]"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print Policy</span>
            </button>
          )}
        </div>

        {loading ? (
          <div className="space-y-4">
            <div className="h-24 animate-pulse rounded-xl bg-[#F4F1EB]" />
            <div className="h-64 animate-pulse rounded-xl bg-[#F4F1EB]" />
          </div>
        ) : mode === 'faq' ? (
          <div className="space-y-8">
            {cmsPage?.contentHtml && (
              <div className="rounded-xl border border-[#D8C7FA] bg-white p-6">
                <ProseContent html={cmsPage.contentHtml} />
              </div>
            )}
            <FaqAccordion categories={faqCategories} items={faqItems} />
          </div>
        ) : (
          <div className="grid gap-8 lg:grid-cols-12">
            {headings.length > 0 && (
              <div className="lg:col-span-4 print:hidden">
                <TableOfContents headings={headings} title="Policy Sections" />
              </div>
            )}
            <article
              className={`rounded-xl border border-[#D8C7FA] bg-white p-6 sm:p-8 ${
                headings.length > 0 ? 'lg:col-span-8' : 'lg:col-span-12'
              }`}
            >
              {cmsPage?.isLegalDraft && (
                <div className="mb-6 flex items-start gap-3 rounded-lg border border-[#B896FA]/50 bg-[#B896FA]/10 p-4 text-xs text-[#4A435C] print:hidden">
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 shrink-0 text-[#B896FA]"
                    aria-hidden="true"
                  />
                  <div>
                    <p className="font-semibold text-[#0B0A0F]">
                      Standard Store Policy Template — Scheduled Legal Review
                    </p>
                    <p className="mt-0.5">
                      Written specifically for Rana Aachar Jaipur operations and India DPDP/GST rules. Reviewable with your legal advisor and editable anytime from Admin Content CMS.
                    </p>
                  </div>
                </div>
              )}

              {cmsPage?.contentHtml ? (
                <ProseContent html={cmsPage.contentHtml} />
              ) : (
                <p className="text-sm text-[#4A435C]">
                  Policy details are maintained from our Jaipur kitchen office. Contact{' '}
                  {siteConfig.supportEmail} for written clarification.
                </p>
              )}
            </article>
          </div>
        )}
      </div>
    </div>
  );
};
