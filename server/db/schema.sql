-- ============================================================================
-- BillAI canonical schema (PostgreSQL / Supabase)
--
-- IMPORTANT: this file is applied once by `npm run migrate` and performs a
-- clean rebuild of the BillAI tables. It intentionally drops the legacy
-- V0/V1/V2 tables. Data in those tables is not migrated because the project
-- moved to a clean schema.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Drop legacy tables in dependency order.
DROP TABLE IF EXISTS usage_logs CASCADE;
DROP TABLE IF EXISTS team_members CASCADE;
DROP TABLE IF EXISTS teams CASCADE;
DROP TABLE IF EXISTS projects CASCADE;
DROP TABLE IF EXISTS organizations CASCADE;
DROP TABLE IF EXISTS pricing CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- ---------------------------------------------------------------------------
-- Shared updated_at trigger
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ---------------------------------------------------------------------------
-- 1. Dashboard users
-- ---------------------------------------------------------------------------
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verification_token_hash TEXT,
  verification_token_expires TIMESTAMPTZ,
  password_reset_token_hash TEXT,
  password_reset_expires TIMESTAMPTZ,
  token_version INTEGER NOT NULL DEFAULT 0,
  last_login_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT users_email_lowercase CHECK (email = lower(email))
);

CREATE UNIQUE INDEX idx_users_email ON users (email);
CREATE INDEX idx_users_verification_token ON users (verification_token_hash)
  WHERE verification_token_hash IS NOT NULL;
CREATE INDEX idx_users_password_reset_token ON users (password_reset_token_hash)
  WHERE password_reset_token_hash IS NOT NULL;

CREATE TRIGGER trg_users_updated_at
BEFORE UPDATE ON users
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- 2. Organizations (owned by a dashboard user)
-- ---------------------------------------------------------------------------
CREATE TABLE organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  owner_user_id UUID NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT organizations_name_not_blank CHECK (length(btrim(name)) > 0)
);

CREATE INDEX idx_organizations_owner ON organizations (owner_user_id);

CREATE TRIGGER trg_organizations_updated_at
BEFORE UPDATE ON organizations
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- 3. Projects
-- ---------------------------------------------------------------------------
CREATE TABLE projects (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT projects_name_not_blank CHECK (length(btrim(name)) > 0)
);

CREATE INDEX idx_projects_org ON projects (org_id);

CREATE TRIGGER trg_projects_updated_at
BEFORE UPDATE ON projects
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- 4. Teams
-- ---------------------------------------------------------------------------
CREATE TABLE teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  project_id UUID NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT teams_name_not_blank CHECK (length(btrim(name)) > 0)
);

CREATE INDEX idx_teams_project ON teams (project_id);

CREATE TRIGGER trg_teams_updated_at
BEFORE UPDATE ON teams
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- 5. Team members / employee gateway keys
-- ---------------------------------------------------------------------------
CREATE TABLE team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams (id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  billai_key TEXT NOT NULL,
  invite_status TEXT NOT NULL DEFAULT 'pending',
  invite_token_hash TEXT,
  invite_token_expires TIMESTAMPTZ,
  monthly_budget_usd NUMERIC(14, 4),
  is_revoked BOOLEAN NOT NULL DEFAULT FALSE,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT team_members_email_lowercase CHECK (email = lower(email)),
  CONSTRAINT team_members_invite_status_valid CHECK (invite_status IN ('pending', 'active')),
  CONSTRAINT team_members_budget_non_negative CHECK (monthly_budget_usd IS NULL OR monthly_budget_usd >= 0)
);

CREATE UNIQUE INDEX idx_team_members_key ON team_members (billai_key);
CREATE UNIQUE INDEX idx_team_members_team_email ON team_members (team_id, lower(email));
CREATE UNIQUE INDEX idx_team_members_invite_token ON team_members (invite_token_hash)
  WHERE invite_token_hash IS NOT NULL;
CREATE INDEX idx_team_members_team ON team_members (team_id);

CREATE TRIGGER trg_team_members_updated_at
BEFORE UPDATE ON team_members
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- 6. Model pricing (USD per 1K tokens)
-- ---------------------------------------------------------------------------
CREATE TABLE pricing (
  provider TEXT NOT NULL,
  model TEXT NOT NULL,
  input_price_per_1k NUMERIC(14, 8) NOT NULL,
  output_price_per_1k NUMERIC(14, 8) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (provider, model),
  CONSTRAINT pricing_provider_not_blank CHECK (length(btrim(provider)) > 0),
  CONSTRAINT pricing_model_not_blank CHECK (length(btrim(model)) > 0),
  CONSTRAINT pricing_input_non_negative CHECK (input_price_per_1k >= 0),
  CONSTRAINT pricing_output_non_negative CHECK (output_price_per_1k >= 0)
);

CREATE TRIGGER trg_pricing_updated_at
BEFORE UPDATE ON pricing
FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ---------------------------------------------------------------------------
-- 7. Usage logs (metadata only; never stores prompts or completions)
-- ---------------------------------------------------------------------------
CREATE TABLE usage_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams (id) ON DELETE CASCADE,
  team_member_id UUID REFERENCES team_members (id) ON DELETE SET NULL,
  provider TEXT NOT NULL,
  model TEXT NOT NULL DEFAULT 'unknown',
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cost_usd NUMERIC(16, 8),
  latency_ms INTEGER NOT NULL DEFAULT 0,
  status_code INTEGER NOT NULL,
  streamed BOOLEAN NOT NULL DEFAULT FALSE,
  request_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT usage_logs_input_tokens_non_negative CHECK (input_tokens >= 0),
  CONSTRAINT usage_logs_output_tokens_non_negative CHECK (output_tokens >= 0),
  CONSTRAINT usage_logs_latency_non_negative CHECK (latency_ms >= 0)
);

CREATE INDEX idx_usage_logs_team_created ON usage_logs (team_id, created_at DESC);
CREATE INDEX idx_usage_logs_member_created ON usage_logs (team_member_id, created_at DESC);
CREATE INDEX idx_usage_logs_created ON usage_logs (created_at DESC);
CREATE INDEX idx_usage_logs_provider ON usage_logs (provider);

-- ---------------------------------------------------------------------------
-- 8. Seed pricing
--    Prices are USD per 1K tokens. Update them from the Pricing tab or SQL.
-- ---------------------------------------------------------------------------
INSERT INTO pricing (provider, model, input_price_per_1k, output_price_per_1k)
VALUES
  -- Groq
  ('groq', 'llama3-8b-8192', 0.00008000, 0.00008000),
  ('groq', 'llama3-70b-8192', 0.00059000, 0.00079000),
  ('groq', 'llama-3.1-8b-instant', 0.00008000, 0.00008000),
  ('groq', 'llama-3.1-70b-versatile', 0.00059000, 0.00079000),
  ('groq', 'llama-3.3-70b-versatile', 0.00059000, 0.00079000),
  ('groq', 'llama-3.3-70b-specdec', 0.00059000, 0.00099000),
  ('groq', 'meta-llama/llama-4-scout-17b-16e-instruct', 0.00011000, 0.00034000),
  ('groq', 'meta-llama/llama-4-maverick-17b-128e-instruct', 0.00020000, 0.00060000),
  ('groq', 'mixtral-8x7b-32768', 0.00024000, 0.00024000),
  ('groq', 'gemma-7b-it', 0.00007000, 0.00007000),
  ('groq', 'gemma2-9b-it', 0.00020000, 0.00020000),
  ('groq', 'deepseek-r1-distill-llama-70b', 0.00075000, 0.00099000),
  ('groq', 'deepseek-r1-distill-qwen-32b', 0.00069000, 0.00069000),
  ('groq', 'qwen-qwq-32b', 0.00029000, 0.00039000),
  ('groq', 'mistral-saba-24b', 0.00079000, 0.00079000),
  ('groq', 'llama-guard-3-8b', 0.00020000, 0.00020000),
  ('groq', 'openai/gpt-oss-20b', 0.00007500, 0.00030000),

  -- OpenAI
  ('openai', 'gpt-4o', 0.00250000, 0.01000000),
  ('openai', 'gpt-4o-mini', 0.00015000, 0.00060000),
  ('openai', 'gpt-4.1', 0.00200000, 0.00800000),
  ('openai', 'gpt-4.1-mini', 0.00040000, 0.00160000),
  ('openai', 'gpt-4.1-nano', 0.00010000, 0.00040000),
  ('openai', 'o3', 0.00200000, 0.00800000),
  ('openai', 'o4-mini', 0.00110000, 0.00440000),

  -- Anthropic
  ('anthropic', 'claude-3-5-sonnet-20241022', 0.00300000, 0.01500000),
  ('anthropic', 'claude-3-5-haiku-20241022', 0.00080000, 0.00400000),
  ('anthropic', 'claude-3-7-sonnet-20250219', 0.00300000, 0.01500000),
  ('anthropic', 'claude-sonnet-4-20250514', 0.00300000, 0.01500000),
  ('anthropic', 'claude-opus-4-20250514', 0.01500000, 0.07500000),
  ('anthropic', 'claude-opus-4-5', 0.01500000, 0.07500000),

  -- Gemini (via the OpenAI-compatible endpoint)
  ('gemini', 'gemini-1.5-pro', 0.00125000, 0.00500000),
  ('gemini', 'gemini-1.5-flash', 0.00007500, 0.00030000),
  ('gemini', 'gemini-2.0-flash', 0.00010000, 0.00040000),
  ('gemini', 'gemini-2.0-flash-lite', 0.00007500, 0.00030000),
  ('gemini', 'gemini-2.5-pro', 0.00125000, 0.01000000),
  ('gemini', 'gemini-2.5-flash', 0.00030000, 0.00250000)
ON CONFLICT (provider, model) DO UPDATE
SET input_price_per_1k = EXCLUDED.input_price_per_1k,
    output_price_per_1k = EXCLUDED.output_price_per_1k,
    updated_at = NOW();
