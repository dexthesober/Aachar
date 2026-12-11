import React from 'react';
import { Star } from 'lucide-react';
import type { RatingBreakdownResult } from '../../lib/shop-url';
import { RatingStars } from '../ui/index';

interface RatingBreakdownProps {
  breakdown: RatingBreakdownResult;
  activeRating: number | undefined;
  onSelectRating: (star: number | undefined) => void;
}

export const RatingBreakdown: React.FC<RatingBreakdownProps> = ({
  breakdown,
  activeRating,
  onSelectRating,
}) => {
  const stars = [5, 4, 3, 2, 1] as const;

  return (
    <div className="rounded-xl border border-[#D8C7FA] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#F4F1EB] pb-4">
        <div>
          <p className="font-mono text-4xl font-bold text-[#0B0A0F] tabular-nums">
            {breakdown.total > 0 ? breakdown.average.toFixed(1) : '—'}
          </p>
          <div className="mt-1">
            <RatingStars rating={breakdown.average} reviewCount={breakdown.total} size="md" />
          </div>
        </div>
        {activeRating !== undefined && (
          <button
            type="button"
            onClick={() => onSelectRating(undefined)}
            className="rounded-md border border-[#D8C7FA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#6C42B8] hover:bg-[#F4F1EB] cursor-pointer"
          >
            Showing {activeRating}★ · Clear filter
          </button>
        )}
      </div>

      <div className="mt-4 space-y-2" role="group" aria-label="Filter reviews by star rating">
        {stars.map((star) => {
          const count = breakdown.counts[star] ?? 0;
          const pct = breakdown.percentages[star] ?? 0;
          const isSelected = activeRating === star;

          return (
            <button
              key={star}
              type="button"
              aria-pressed={isSelected}
              onClick={() => onSelectRating(isSelected ? undefined : star)}
              className={`flex w-full items-center gap-3 rounded-md px-2 py-1 text-xs transition-colors cursor-pointer ${
                isSelected ? 'bg-[#F4F1EB] ring-1 ring-[#0B0A0F]/20' : 'hover:bg-[#FAF9F6]'
              }`}
            >
              <span className="inline-flex w-10 shrink-0 items-center gap-1 font-mono font-semibold text-[#0B0A0F] tabular-nums">
                <span>{star}</span>
                <Star className="h-3 w-3 fill-[#B896FA] text-[#B896FA]" />
              </span>
              <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#F4F1EB]">
                <div
                  className="h-full rounded-full bg-[#B896FA] transition-all duration-300"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <span className="w-12 shrink-0 text-right font-mono text-[11px] text-[#4A435C] tabular-nums">
                {count} ({pct}%)
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
};
