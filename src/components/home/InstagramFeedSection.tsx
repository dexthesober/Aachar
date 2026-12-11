import React, { useState } from 'react';
import { ArrowUpRight, Heart, Instagram } from 'lucide-react';
import { siteConfig } from '../../config/site';
import type { InstagramTile } from '../../lib/home-config';
import { STATIC_INSTAGRAM_FEED } from '../../lib/home-config';
import { PageContainer, SectionHeading } from '../ui/index';

interface InstagramFeedSectionProps {
  tiles?: InstagramTile[];
}

/**
 * Displays curated kitchen & sun-curing photos from our Instagram presence.
 * Integration Point: When Instagram Graph API credentials (`IG_ACCESS_TOKEN`) are configured,
 * `tiles` will flow dynamically from `/api/home` via `src/lib/data/home.ts`.
 */
export const InstagramFeedSection: React.FC<InstagramFeedSectionProps> = ({
  tiles = STATIC_INSTAGRAM_FEED,
}) => {
  const [imgErrors, setImgErrors] = useState<Record<string, boolean>>({});

  return (
    <section aria-labelledby="instagram-feed-heading" className="py-12">
      <PageContainer>
        <SectionHeading
          kicker="Inside Our Courtyard"
          title="Fresh Batch Notes on Instagram"
          subtitle="Follow @ranaaachar for weekly masala-pounding mornings, seasonal mango harvests, and thali pairings."
          action={
            <a
              href={siteConfig.socialLinks.instagram}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-white px-4 py-2 text-xs font-semibold text-[#0B0A0F] hover:border-[#6C42B8] hover:text-[#6C42B8] transition-colors whitespace-nowrap"
            >
              <Instagram className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Follow @ranaaachar</span>
              <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          }
        />

        <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {tiles.slice(0, 6).map((tile) => (
            <a
              key={tile.id}
              href={tile.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group relative aspect-square overflow-hidden rounded-lg border border-[#D8C7FA] bg-[#F4F1EB]"
            >
              {!imgErrors[tile.id] ? (
                <img
                  src={tile.image}
                  alt={tile.alt}
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  onError={() =>
                    setImgErrors((prev) => ({ ...prev, [tile.id]: true }))
                  }
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center p-3 text-center">
                  <span className="font-serif text-xs font-medium text-[#0B0A0F]">
                    {tile.handle}
                  </span>
                </div>
              )}

              {/* Hover Scrim & Caption */}
              <div className="absolute inset-0 flex flex-col justify-end bg-gradient-to-t from-black/80 via-black/35 to-transparent p-3 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
                <p className="line-clamp-3 text-[11px] leading-snug text-[#FAF9F6]">
                  {tile.caption}
                </p>
                <div className="mt-2 flex items-center justify-between text-[11px] font-mono text-[#F4F1EB] tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Heart className="h-3 w-3 fill-[#6C42B8] text-[#6C42B8]" aria-hidden="true" />
                    {tile.likes}
                  </span>
                  <span>{tile.handle}</span>
                </div>
              </div>
            </a>
          ))}
        </div>
      </PageContainer>
    </section>
  );
};
