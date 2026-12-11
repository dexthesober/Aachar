-- Phase 5: Cart, Wishlist & Coupons schema extensions for Rana Aachar

ALTER TABLE coupons
  ADD COLUMN IF NOT EXISTS per_user_limit integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS first_order_only boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS applicable_category_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS applicable_product_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS excluded_product_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS starts_at timestamp;

CREATE TABLE IF NOT EXISTS coupon_usages (
  id serial PRIMARY KEY,
  coupon_id integer NOT NULL REFERENCES coupons(id) ON DELETE CASCADE,
  user_id integer REFERENCES users(id) ON DELETE SET NULL,
  customer_email text NOT NULL,
  order_id integer REFERENCES orders(id) ON DELETE SET NULL,
  discount_amount integer NOT NULL DEFAULT 0,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_coupon_usages_coupon_user ON coupon_usages (coupon_id, user_id);
CREATE INDEX IF NOT EXISTS idx_coupon_usages_coupon_email ON coupon_usages (coupon_id, customer_email);

CREATE TABLE IF NOT EXISTS carts (
  id serial PRIMARY KEY,
  user_id integer REFERENCES users(id) ON DELETE CASCADE,
  guest_token text UNIQUE,
  email text,
  coupon_code text,
  gift_wrap boolean NOT NULL DEFAULT false,
  gift_message text,
  order_note text,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_carts_user_id ON carts (user_id);
CREATE INDEX IF NOT EXISTS idx_carts_abandoned_lookup ON carts (updated_at, email);

CREATE TABLE IF NOT EXISTS cart_items (
  id serial PRIMARY KEY,
  cart_id integer NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  product_id integer NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  variant_id integer NOT NULL REFERENCES product_variants(id) ON DELETE CASCADE,
  quantity integer NOT NULL DEFAULT 1,
  price_snapshot integer NOT NULL,
  created_at timestamp NOT NULL DEFAULT now(),
  updated_at timestamp NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_cart_items_cart_variant ON cart_items (cart_id, variant_id);

ALTER TABLE wishlists
  ADD COLUMN IF NOT EXISTS added_price integer;
CREATE UNIQUE INDEX IF NOT EXISTS idx_wishlists_user_product ON wishlists (user_id, product_id);

CREATE TABLE IF NOT EXISTS wishlist_shares (
  id serial PRIMARY KEY,
  user_id integer NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  created_at timestamp NOT NULL DEFAULT now()
);
