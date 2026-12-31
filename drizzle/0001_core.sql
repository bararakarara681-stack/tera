CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text UNIQUE NOT NULL CHECK (email = lower(trim(email))),
  password_hash text NOT NULL,
  role text NOT NULL DEFAULT 'OPERATOR' CHECK (role IN ('ADMIN','OPERATOR')),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE brand_settings (
  id integer PRIMARY KEY CHECK (id = 1),
  origin_city text NOT NULL DEFAULT 'Radomsko',
  max_distance_km integer NOT NULL DEFAULT 200 CHECK (max_distance_km >= 0),
  max_lead_age_hours integer NOT NULL DEFAULT 24 CHECK (max_lead_age_hours > 0),
  allowed_lead_tiers text[] NOT NULL DEFAULT ARRAY['Pewny lead'],
  require_manual_low_confidence boolean NOT NULL DEFAULT true,
  require_manual_on_duplicate boolean NOT NULL DEFAULT true,
  max_auto_price_spread_ratio float8 NOT NULL DEFAULT 2 CHECK (max_auto_price_spread_ratio >= 1),
  default_operating_mode text NOT NULL DEFAULT 'SEMI_AUTO' CHECK (default_operating_mode IN ('SEMI_AUTO','FULL_AUTO')),
  global_kill_switch boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO brand_settings(id) VALUES (1);

CREATE TABLE leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  canonical_post_url text UNIQUE NOT NULL,
  discord_message_id text UNIQUE,
  payload jsonb NOT NULL,
  fb_group_id text,
  location text,
  job_summary text,
  post_published_at timestamptz,
  possible_duplicate_of_lead_id uuid REFERENCES leads(id) ON DELETE SET NULL,
  status text NOT NULL DEFAULT 'NEW' CHECK (status IN ('NEW','ANALYZING','AWAITING_APPROVAL','QUEUED','IN_PROGRESS','PARTIAL_DONE','DONE','SKIPPED','NEEDS_HUMAN','FAILED')),
  decision_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX leads_triage ON leads(status,created_at DESC);
CREATE INDEX leads_group ON leads(fb_group_id,post_published_at DESC);
CREATE INDEX leads_summary ON leads USING gin(job_summary gin_trgm_ops);

CREATE TABLE audit_logs (
  id bigserial PRIMARY KEY,
  lead_id uuid REFERENCES leads(id) ON DELETE SET NULL,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  level text NOT NULL DEFAULT 'INFO' CHECK (level IN ('INFO','WARN','ERROR','SECURITY')),
  event_code text NOT NULL,
  message text NOT NULL DEFAULT '',
  metadata_json jsonb NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_lead ON audit_logs(lead_id,created_at DESC);
