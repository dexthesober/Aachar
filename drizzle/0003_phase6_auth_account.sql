-- Phase 6: Authentication, Sessions, Security Audit Logs, Verification Tokens & Account Dashboard

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS phone_verified boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS birthday text,
  ADD COLUMN IF NOT EXISTS avatar_url text,
  ADD COLUMN IF NOT EXISTS pending_email text,
  ADD COLUMN IF NOT EXISTS failed_login_attempts integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS locked_until timestamp,
  ADD COLUMN IF NOT EXISTS token_version integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS notification_prefs jsonb NOT NULL DEFAULT '{"orderUpdates":true,"offers":true,"whatsappOptIn":false}'::jsonb,
  ADD COLUMN IF NOT EXISTS auth_providers jsonb NOT NULL DEFAULT '["password"]'::jsonb,
  ADD COLUMN IF NOT EXISTS deleted_at timestamp;

ALTER TABLE addresses
  ADD COLUMN IF NOT EXISTS address_type text NOT NULL DEFAULT 'home',
  ADD COLUMN IF NOT EXISTS landmark text DEFAULT '';

CREATE TABLE IF NOT EXISTS sessions (
  id serial PRIMARY KEY,
  user_id integer NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  user_agent text NOT NULL DEFAULT '',
  ip_address text NOT NULL DEFAULT '',
  remember_me boolean NOT NULL DEFAULT false,
  expires_at timestamp NOT NULL,
  revoked_at timestamp,
  last_active_at timestamp NOT NULL DEFAULT now(),
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_sessions_user_revoked ON sessions(user_id, revoked_at);

CREATE TABLE IF NOT EXISTS verification_tokens (
  id serial PRIMARY KEY,
  user_id integer REFERENCES users(id) ON DELETE CASCADE,
  identifier text NOT NULL,
  type text NOT NULL,
  token_hash text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  expires_at timestamp NOT NULL,
  used_at timestamp,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_vtokens_identifier_type ON verification_tokens(identifier, type);
CREATE INDEX IF NOT EXISTS idx_vtokens_hash_type ON verification_tokens(token_hash, type);

CREATE TABLE IF NOT EXISTS security_events (
  id serial PRIMARY KEY,
  user_id integer REFERENCES users(id) ON DELETE SET NULL,
  email text,
  event_type text NOT NULL,
  ip_address text NOT NULL DEFAULT '',
  user_agent text NOT NULL DEFAULT '',
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_security_events_user_time ON security_events(user_id, created_at);

CREATE TABLE IF NOT EXISTS return_requests (
  id serial PRIMARY KEY,
  order_id integer NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  user_id integer REFERENCES users(id) ON DELETE SET NULL,
  reason text NOT NULL,
  details text NOT NULL,
  status text NOT NULL DEFAULT 'requested',
  created_at timestamp NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_return_requests_order_user ON return_requests(order_id, user_id);
