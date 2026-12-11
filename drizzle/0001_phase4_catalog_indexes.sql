-- Phase 4: Search & Catalog Filtering Indexes for Rana Aachar PostgreSQL
-- Apply trigram extension and GIN indexes for fast full-text + typo-tolerant search.

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Standard B-Tree indexes (managed by Drizzle schema.ts as well)
CREATE INDEX IF NOT EXISTS idx_products_cat_active
  ON products (category_id, active);

CREATE INDEX IF NOT EXISTS idx_products_filter_flags
  ON products (spice_level, is_oil_free, is_jain_friendly, rating_avg);

CREATE INDEX IF NOT EXISTS idx_products_sort_flags
  ON products (is_bestseller, is_new_arrival, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_variants_product_filter
  ON product_variants (product_id, weight_label, price, stock);

CREATE INDEX IF NOT EXISTS idx_reviews_product_status
  ON reviews (product_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_stock_notify_variant_email
  ON stock_notifications (variant_id, email);

-- Full-text search expression GIN index across product name, short_desc, description, ingredients, and tags
CREATE INDEX IF NOT EXISTS idx_products_fts_gin
  ON products USING GIN (
    to_tsvector(
      'english',
      coalesce(name, '') || ' ' ||
      coalesce(short_desc, '') || ' ' ||
      coalesce(description, '') || ' ' ||
      coalesce(ingredients, '') || ' ' ||
      coalesce(tags::text, '')
    )
  );

-- Trigram GIN index for typo-tolerant search fallback on product names
CREATE INDEX IF NOT EXISTS idx_products_name_trgm
  ON products USING GIN (name gin_trgm_ops);
