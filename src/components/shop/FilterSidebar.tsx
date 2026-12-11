import React from 'react';
import { RotateCcw, Star } from 'lucide-react';
import type { ShopFacetData } from '../../lib/data/products';
import type { ShopUrlState, SpiceBucketKey } from '../../lib/shop-url';
import { formatINR } from '../../lib/pricing';

interface FilterSidebarProps {
  state: ShopUrlState;
  facets: ShopFacetData;
  onChange: (next: Partial<ShopUrlState>) => void;
  onReset: () => void;
  idPrefix?: string;
}

export const FilterSidebar: React.FC<FilterSidebarProps> = ({
  state,
  facets,
  onChange,
  onReset,
  idPrefix = 'desktop',
}) => {
  const minBound = facets.priceBounds.min;
  const maxBound = Math.max(minBound + 100, facets.priceBounds.max);
  const currentMax = typeof state.maxPrice === 'number' ? state.maxPrice : maxBound;
  const currentMin = typeof state.minPrice === 'number' ? state.minPrice : minBound;

  const toggleCategory = (slug: string) => {
    const exists = state.categories.includes(slug);
    const nextCats = exists
      ? state.categories.filter((c) => c !== slug)
      : [...state.categories, slug];
    onChange({ categories: nextCats, page: 1 });
  };

  const toggleSpice = (key: SpiceBucketKey) => {
    const exists = state.spiceBuckets.includes(key);
    const next = exists
      ? state.spiceBuckets.filter((s) => s !== key)
      : [...state.spiceBuckets, key];
    onChange({ spiceBuckets: next, page: 1 });
  };

  const toggleWeight = (label: string) => {
    const exists = state.weights.includes(label);
    const next = exists ? state.weights.filter((w) => w !== label) : [...state.weights, label];
    onChange({ weights: next, page: 1 });
  };

  return (
    <div className="space-y-6 text-sm">
      {/* Categories (Multi-select) */}
      <div>
        <h3 className="font-serif text-sm font-bold text-[#0B0A0F] mb-2.5">Category</h3>
        <div className="space-y-1">
          {facets.categories.map((cat) => {
            const checked = state.categories.includes(cat.slug);
            return (
              <label
                key={cat.slug}
                className="flex min-h-[36px] cursor-pointer items-center justify-between gap-2 rounded px-2 py-1 text-xs text-[#0B0A0F] hover:bg-[#F4F1EB]/70 transition-colors"
              >
                <span className="flex items-center gap-2 min-w-0">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleCategory(cat.slug)}
                    className="h-4 w-4 shrink-0 rounded accent-[#6C42B8]"
                  />
                  <span className="truncate font-medium">{cat.name}</span>
                </span>
                <span className="font-mono text-[11px] text-[#4A435C] tabular-nums">
                  {cat.count}
                </span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Price Range (Slider + Min/Max Inputs) */}
      <div className="border-t border-[#F4F1EB] pt-4">
        <div className="flex items-center justify-between mb-2">
          <h3 className="font-serif text-sm font-bold text-[#0B0A0F]">Price Range</h3>
          <span className="font-mono text-[11px] text-[#4A435C] tabular-nums">
            {formatINR(currentMin)} – {formatINR(currentMax)}
          </span>
        </div>

        <label htmlFor={`${idPrefix}-max-price-slider`} className="sr-only">
          Maximum starting price slider
        </label>
        <input
          id={`${idPrefix}-max-price-slider`}
          type="range"
          min={minBound}
          max={maxBound}
          step={50}
          value={Math.min(maxBound, Math.max(minBound, currentMax))}
          onChange={(e) => {
            const nextMax = Number(e.target.value);
            onChange({
              maxPrice: nextMax >= maxBound ? undefined : nextMax,
              page: 1,
            });
          }}
          className="w-full accent-[#6C42B8] cursor-pointer"
        />

        <div className="mt-2.5 grid grid-cols-2 gap-2">
          <div>
            <label htmlFor={`${idPrefix}-min-price`} className="block text-[10px] font-medium text-[#4A435C] mb-1">
              Min (₹)
            </label>
            <input
              id={`${idPrefix}-min-price`}
              type="number"
              min={0}
              max={maxBound}
              value={state.minPrice ?? ''}
              placeholder={String(minBound)}
              onChange={(e) => {
                const raw = e.target.value.trim();
                onChange({
                  minPrice: raw === '' ? undefined : Math.max(0, Number(raw)),
                  page: 1,
                });
              }}
              className="h-9 w-full rounded-md border border-[#D8C7FA] bg-white px-2.5 font-mono text-xs tabular-nums text-[#0B0A0F]"
            />
          </div>
          <div>
            <label htmlFor={`${idPrefix}-max-price`} className="block text-[10px] font-medium text-[#4A435C] mb-1">
              Max (₹)
            </label>
            <input
              id={`${idPrefix}-max-price`}
              type="number"
              min={0}
              max={maxBound * 2}
              value={state.maxPrice ?? ''}
              placeholder={String(maxBound)}
              onChange={(e) => {
                const raw = e.target.value.trim();
                onChange({
                  maxPrice: raw === '' ? undefined : Math.max(0, Number(raw)),
                  page: 1,
                });
              }}
              className="h-9 w-full rounded-md border border-[#D8C7FA] bg-white px-2.5 font-mono text-xs tabular-nums text-[#0B0A0F]"
            />
          </div>
        </div>
      </div>

      {/* Spice Level */}
      <div className="border-t border-[#F4F1EB] pt-4">
        <h3 className="font-serif text-sm font-bold text-[#0B0A0F] mb-2.5">Spice Level</h3>
        <div className="space-y-1">
          {facets.spiceBuckets.map((bucket) => {
            const checked = state.spiceBuckets.includes(bucket.key);
            return (
              <label
                key={bucket.key}
                className="flex min-h-[36px] cursor-pointer items-center justify-between gap-2 rounded px-2 py-1 text-xs text-[#0B0A0F] hover:bg-[#F4F1EB]/70 transition-colors"
              >
                <span className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleSpice(bucket.key)}
                    className="h-4 w-4 rounded accent-[#6C42B8]"
                  />
                  <span>{bucket.label}</span>
                </span>
                <span className="font-mono text-[11px] text-[#4A435C] tabular-nums">
                  {bucket.count}
                </span>
              </label>
            );
          })}
        </div>
      </div>

      {/* Weight / Pack Size */}
      <div className="border-t border-[#F4F1EB] pt-4">
        <h3 className="font-serif text-sm font-bold text-[#0B0A0F] mb-2.5">Jar Weight</h3>
        <div className="flex flex-wrap gap-2">
          {facets.weights.map((w) => {
            const active = state.weights.includes(w.label);
            return (
              <button
                key={w.label}
                type="button"
                aria-pressed={active}
                onClick={() => toggleWeight(w.label)}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'border-[#0B0A0F] bg-[#0B0A0F] text-[#FAF9F6]'
                    : 'border-[#D8C7FA] bg-[#FAF9F6] text-[#0B0A0F] hover:border-[#0B0A0F]'
                }`}
              >
                <span>{w.label}</span>
                <span className="font-mono text-[10px] opacity-75 tabular-nums">({w.count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Dietary & Stock Toggles */}
      <div className="space-y-1.5 border-t border-[#F4F1EB] pt-4 text-xs">
        <h3 className="font-serif text-sm font-bold text-[#0B0A0F] mb-2">Dietary &amp; Stock</h3>

        <label className="flex min-h-[36px] cursor-pointer items-center justify-between gap-2 rounded px-2 py-1 text-[#0B0A0F] hover:bg-[#F4F1EB]/70">
          <span className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={state.oilFree}
              onChange={(e) => onChange({ oilFree: e.target.checked, page: 1 })}
              className="h-4 w-4 rounded accent-[#6C42B8]"
            />
            <span>Oil-Free / Zero-Oil</span>
          </span>
          <span className="font-mono text-[11px] text-[#4A435C] tabular-nums">
            {facets.oilFreeCount}
          </span>
        </label>

        <label className="flex min-h-[36px] cursor-pointer items-center justify-between gap-2 rounded px-2 py-1 text-[#0B0A0F] hover:bg-[#F4F1EB]/70">
          <span className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={state.vegOnly}
              onChange={(e) => onChange({ vegOnly: e.target.checked, page: 1 })}
              className="h-4 w-4 rounded accent-[#6C42B8]"
            />
            <span>100% Pure Vegetarian</span>
          </span>
        </label>

        <label className="flex min-h-[36px] cursor-pointer items-center justify-between gap-2 rounded px-2 py-1 text-[#0B0A0F] hover:bg-[#F4F1EB]/70">
          <span className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={state.jainOnly}
              onChange={(e) => onChange({ jainOnly: e.target.checked, page: 1 })}
              className="h-4 w-4 rounded accent-[#6C42B8]"
            />
            <span>Jain Friendly (No Onion/Garlic)</span>
          </span>
          <span className="font-mono text-[11px] text-[#4A435C] tabular-nums">
            {facets.jainCount}
          </span>
        </label>

        <label className="flex min-h-[36px] cursor-pointer items-center justify-between gap-2 rounded px-2 py-1 text-[#0B0A0F] hover:bg-[#F4F1EB]/70">
          <span className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={state.inStockOnly}
              onChange={(e) => onChange({ inStockOnly: e.target.checked, page: 1 })}
              className="h-4 w-4 rounded accent-[#6C42B8]"
            />
            <span>In Stock Only</span>
          </span>
          <span className="font-mono text-[11px] text-[#4A435C] tabular-nums">
            {facets.inStockCount}
          </span>
        </label>
      </div>

      {/* Minimum Rating */}
      <div className="border-t border-[#F4F1EB] pt-4">
        <h3 className="font-serif text-sm font-bold text-[#0B0A0F] mb-2">Customer Rating</h3>
        <div className="space-y-1 text-xs">
          {[4.8, 4.5, 4.0].map((threshold) => {
            const active = state.minRating === threshold;
            return (
              <button
                key={threshold}
                type="button"
                aria-pressed={active}
                onClick={() =>
                  onChange({ minRating: active ? undefined : threshold, page: 1 })
                }
                className={`flex min-h-[34px] w-full items-center gap-2 rounded px-2 py-1 text-left transition-colors cursor-pointer ${
                  active ? 'bg-[#0B0A0F] text-[#FAF9F6]' : 'text-[#4A435C] hover:bg-[#F4F1EB]'
                }`}
              >
                <Star
                  className={`h-3.5 w-3.5 ${
                    active ? 'fill-[#B896FA] text-[#B896FA]' : 'fill-[#B896FA] text-[#B896FA]'
                  }`}
                />
                <span className="font-medium tabular-nums">{threshold.toFixed(1)}★ &amp; above</span>
              </button>
            );
          })}
        </div>
      </div>

      <button
        type="button"
        onClick={onReset}
        className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-md border border-[#D8C7FA] bg-white text-xs font-semibold text-[#0B0A0F] hover:bg-[#F4F1EB] cursor-pointer"
      >
        <RotateCcw className="h-3.5 w-3.5" />
        <span>Clear all filters</span>
      </button>
    </div>
  );
};
