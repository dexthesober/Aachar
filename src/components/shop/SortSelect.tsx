import React from 'react';
import type { ShopSortValue } from '../../lib/validations/catalog';

interface SortSelectProps {
  value: ShopSortValue;
  onChange: (next: ShopSortValue) => void;
  id?: string;
}

export const SortSelect: React.FC<SortSelectProps> = ({
  value,
  onChange,
  id = 'shop-sort-select',
}) => (
  <div className="inline-flex items-center gap-2">
    <label htmlFor={id} className="hidden text-xs font-medium text-[#4A435C] sm:inline">
      Sort by
    </label>
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value as ShopSortValue)}
      aria-label="Sort products"
      className="h-11 sm:h-10 rounded-md border border-[#D8C7FA] bg-white px-3 text-xs font-medium text-[#0B0A0F] cursor-pointer"
    >
      <option value="popularity">Popularity</option>
      <option value="newest">Newest Batches</option>
      <option value="price-asc">Price: Low to High</option>
      <option value="price-desc">Price: High to Low</option>
      <option value="rating">Customer Rating</option>
    </select>
  </div>
);
