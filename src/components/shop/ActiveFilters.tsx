import React from 'react';
import { X } from 'lucide-react';
import type { ShopFacetCategory } from '../../lib/data/products';
import { SPICE_BUCKET_DEFINITIONS, type ShopUrlState } from '../../lib/shop-url';
import { formatINR } from '../../lib/pricing';

interface ActiveFiltersProps {
  state: ShopUrlState;
  categories: ShopFacetCategory[];
  onChange: (patch: Partial<ShopUrlState>) => void;
  onClearAll: () => void;
}

export const ActiveFilters: React.FC<ActiveFiltersProps> = ({
  state,
  categories,
  onChange,
  onClearAll,
}) => {
  const chips: Array<{ id: string; label: string; onRemove: () => void }> = [];

  for (const slug of state.categories) {
    const label = categories.find((c) => c.slug === slug)?.name || slug;
    chips.push({
      id: `cat-${slug}`,
      label: `Category: ${label}`,
      onRemove: () =>
        onChange({ categories: state.categories.filter((c) => c !== slug), page: 1 }),
    });
  }

  if (typeof state.minPrice === 'number' || typeof state.maxPrice === 'number') {
    const label =
      typeof state.minPrice === 'number' && typeof state.maxPrice === 'number'
        ? `${formatINR(state.minPrice)} – ${formatINR(state.maxPrice)}`
        : typeof state.minPrice === 'number'
          ? `Min ${formatINR(state.minPrice)}`
          : `Under ${formatINR(state.maxPrice!)}`;
    chips.push({
      id: 'price',
      label: `Price: ${label}`,
      onRemove: () => onChange({ minPrice: undefined, maxPrice: undefined, page: 1 }),
    });
  }

  for (const bucket of state.spiceBuckets) {
    const def = SPICE_BUCKET_DEFINITIONS.find((d) => d.key === bucket);
    chips.push({
      id: `spice-${bucket}`,
      label: `Spice: ${def?.label || bucket}`,
      onRemove: () =>
        onChange({
          spiceBuckets: state.spiceBuckets.filter((s) => s !== bucket),
          page: 1,
        }),
    });
  }

  for (const w of state.weights) {
    chips.push({
      id: `weight-${w}`,
      label: `Weight: ${w}`,
      onRemove: () =>
        onChange({ weights: state.weights.filter((x) => x !== w), page: 1 }),
    });
  }

  if (state.oilFree) {
    chips.push({
      id: 'oilFree',
      label: 'Oil-Free',
      onRemove: () => onChange({ oilFree: false, page: 1 }),
    });
  }

  if (state.vegOnly) {
    chips.push({
      id: 'vegOnly',
      label: 'Pure Veg',
      onRemove: () => onChange({ vegOnly: false, page: 1 }),
    });
  }

  if (state.jainOnly) {
    chips.push({
      id: 'jainOnly',
      label: 'Jain Friendly',
      onRemove: () => onChange({ jainOnly: false, page: 1 }),
    });
  }

  if (state.inStockOnly) {
    chips.push({
      id: 'inStockOnly',
      label: 'In Stock Only',
      onRemove: () => onChange({ inStockOnly: false, page: 1 }),
    });
  }

  if (typeof state.minRating === 'number') {
    chips.push({
      id: 'minRating',
      label: `${state.minRating.toFixed(1)}★ & above`,
      onRemove: () => onChange({ minRating: undefined, page: 1 }),
    });
  }

  if (state.q) {
    chips.push({
      id: 'query',
      label: `Search: “${state.q}”`,
      onRemove: () => onChange({ q: '', page: 1 }),
    });
  }

  if (chips.length === 0) return null;

  return (
    <div
      className="mb-4 flex flex-wrap items-center gap-2"
      role="region"
      aria-label="Active filters"
    >
      {chips.map((chip) => (
        <button
          key={chip.id}
          type="button"
          onClick={chip.onRemove}
          aria-label={`Remove ${chip.label}`}
          className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-[#D8C7FA] bg-white px-2.5 py-1 text-xs font-medium text-[#0B0A0F] hover:border-[#6C42B8] hover:text-[#6C42B8] transition-colors cursor-pointer"
        >
          <span>{chip.label}</span>
          <X className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
        </button>
      ))}
      <button
        type="button"
        onClick={onClearAll}
        className="ml-1 text-xs font-semibold text-[#6C42B8] underline hover:text-[#55309A] cursor-pointer"
      >
        Clear all
      </button>
    </div>
  );
};
