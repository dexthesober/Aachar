import React, { Suspense, lazy, useEffect, useMemo } from 'react';
import { siteConfig } from '../config/site';
import {
  sortAndFilterHomeSections,
  type HomeCategory,
  type HomeData,
  type HomeSectionKey,
} from '../lib/home-config';
import { applyDocumentSeo } from '../lib/seo';
import { buildOrganizationJsonLd, buildWebSiteJsonLd } from '../lib/seo/jsonld';
import { useStore } from '../store/useStore';
import { BestsellersSection } from '../components/home/BestsellersSection';
import { FeaturedCategories } from '../components/home/FeaturedCategories';
import { HeroSlider } from '../components/home/HeroSlider';
import { HomeSectionSkeleton } from '../components/home/HomeSectionSkeleton';
import { UspStrip } from '../components/home/UspStrip';
import { Button, PageContainer } from '../components/ui/index';

// Re-export shared Home types so App.tsx and other consumers stay cleanly typed
export type { HomeCategory, HomeData };

const StoryTeaser = lazy(() =>
  import('../components/home/StoryTeaser').then((m) => ({ default: m.StoryTeaser }))
);
const HowItsMade = lazy(() =>
  import('../components/home/HowItsMade').then((m) => ({ default: m.HowItsMade }))
);
const NewArrivalsSection = lazy(() =>
  import('../components/home/NewArrivalsSection').then((m) => ({
    default: m.NewArrivalsSection,
  }))
);
const CombosSection = lazy(() =>
  import('../components/home/CombosSection').then((m) => ({ default: m.CombosSection }))
);
const TrustStatsSection = lazy(() =>
  import('../components/home/TrustStatsSection').then((m) => ({
    default: m.TrustStatsSection,
  }))
);
const TestimonialsSection = lazy(() =>
  import('../components/home/TestimonialsSection').then((m) => ({
    default: m.TestimonialsSection,
  }))
);
const InstagramFeedSection = lazy(() =>
  import('../components/home/InstagramFeedSection').then((m) => ({
    default: m.InstagramFeedSection,
  }))
);
const FaqTeaserSection = lazy(() =>
  import('../components/home/FaqTeaserSection').then((m) => ({
    default: m.FaqTeaserSection,
  }))
);
const NewsletterSection = lazy(() =>
  import('../components/home/NewsletterSection').then((m) => ({
    default: m.NewsletterSection,
  }))
);

interface HomePageProps {
  data: HomeData | null;
  loading: boolean;
  onNavigate: (path: string) => void;
}

export const HomePage: React.FC<HomePageProps> = ({ data, loading, onNavigate }) => {
  const { lang } = useStore();

  // Page metadata, canonical URL, hreflang alternates, and Organization + WebSite JSON-LD
  useEffect(() => {
    return applyDocumentSeo(
      {
        title: 'Rana Aachar — Homemade Indian Pickles | Sun-Cured Since 1984',
        description: siteConfig.description,
        canonicalUrl: `${siteConfig.url}/`,
        robots: 'index, follow',
        ogType: 'website',
        ogImage: '/api/og/default.svg',
        hreflangPath: '/',
      },
      [
        {
          id: 'rana-org-jsonld',
          data: buildOrganizationJsonLd(siteConfig.url),
        },
        {
          id: 'rana-website-jsonld',
          data: buildWebSiteJsonLd(siteConfig.url),
        },
      ]
    );
  }, []);

  const orderedSections = useMemo(
    () => sortAndFilterHomeSections(data?.settings?.homeSections),
    [data?.settings?.homeSections]
  );

  const renderSection = (key: HomeSectionKey): React.ReactNode => {
    switch (key) {
      case 'hero':
        return (
          <HeroSlider
            banners={data?.banners ?? []}
            lang={lang}
            onNavigate={onNavigate}
          />
        );
      case 'usp':
        return (
          <UspStrip
            lang={lang}
            fssaiNumber={data?.settings?.fssaiNumber}
            freeShippingThreshold={data?.settings?.freeShippingThreshold}
          />
        );
      case 'categories':
        return (
          <FeaturedCategories
            categories={data?.categories ?? []}
            loading={loading}
            lang={lang}
            onNavigate={onNavigate}
          />
        );
      case 'bestsellers':
        return (
          <BestsellersSection
            products={data?.bestsellers ?? []}
            loading={loading}
            lang={lang}
            onNavigate={onNavigate}
          />
        );
      case 'story':
        return (
          <Suspense fallback={<HomeSectionSkeleton variant="split" />}>
            <StoryTeaser lang={lang} onNavigate={onNavigate} />
          </Suspense>
        );
      case 'how_its_made':
        return (
          <Suspense fallback={<HomeSectionSkeleton variant="band" />}>
            <HowItsMade />
          </Suspense>
        );
      case 'new_arrivals':
        return (
          <Suspense fallback={<HomeSectionSkeleton variant="grid" />}>
            <NewArrivalsSection
              products={data?.newArrivals ?? []}
              loading={loading}
              onNavigate={onNavigate}
            />
          </Suspense>
        );
      case 'combos':
        return (
          <Suspense fallback={<HomeSectionSkeleton variant="grid" />}>
            <CombosSection
              combos={data?.giftCombos ?? []}
              lang={lang}
              onNavigate={onNavigate}
            />
          </Suspense>
        );
      case 'trust_stats':
        return (
          <Suspense fallback={<HomeSectionSkeleton variant="band" />}>
            <TrustStatsSection stats={data?.settings?.stats} />
          </Suspense>
        );
      case 'testimonials':
        return (
          <Suspense fallback={<HomeSectionSkeleton variant="band" />}>
            <TestimonialsSection reviews={data?.reviews ?? []} />
          </Suspense>
        );
      case 'instagram':
        return (
          <Suspense fallback={<HomeSectionSkeleton variant="band" />}>
            <InstagramFeedSection tiles={data?.instagramFeed} />
          </Suspense>
        );
      case 'faq':
        return (
          <Suspense fallback={<HomeSectionSkeleton variant="split" />}>
            <FaqTeaserSection onNavigate={onNavigate} />
          </Suspense>
        );
      case 'newsletter':
        return (
          <Suspense fallback={<HomeSectionSkeleton variant="band" />}>
            <NewsletterSection />
          </Suspense>
        );
      default:
        return null;
    }
  };

  return (
    <div className="bg-[#FAF9F6]">
      {!loading && !data && (
        <PageContainer className="py-4">
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#D8C7FA] bg-white px-4 py-3 text-xs text-[#4A435C]"
          >
            <span>Showing heritage storefront highlights while live catalog refreshes.</span>
            <Button variant="outline" size="sm" onClick={() => onNavigate('/shop')}>
              Browse Full Shop
            </Button>
          </div>
        </PageContainer>
      )}

      {orderedSections.map((section) => (
        <React.Fragment key={section.key}>{renderSection(section.key)}</React.Fragment>
      ))}
    </div>
  );
};
