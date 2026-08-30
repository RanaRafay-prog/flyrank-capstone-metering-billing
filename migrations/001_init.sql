-- 001_init.sql
-- Core schema: tenants, usage_events, processed_webhook_events.
-- Every usage_event and every tenant lookup is scoped by tenant_id,
-- which is how customer data stays isolated per tenant.

CREATE TABLE IF NOT EXISTS tenants (
  id                     INTEGER PRIMARY KEY AUTOINCREMENT,
  name                   TEXT NOT NULL,
  plan                   TEXT NOT NULL DEFAULT 'free' CHECK (plan IN ('free', 'pro')),
  subscription_status    TEXT NOT NULL DEFAULT 'active',
  stripe_customer_id     TEXT,
  stripe_subscription_id TEXT,
  created_at             TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS usage_events (
  id                   INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id            INTEGER NOT NULL,
  idempotency_key      TEXT NOT NULL,
  type                 TEXT NOT NULL CHECK (type IN ('api_call', 'ai_tokens')),
  quantity             INTEGER NOT NULL DEFAULT 1,
  input_tokens         INTEGER NOT NULL DEFAULT 0,
  cached_input_tokens  INTEGER NOT NULL DEFAULT 0,
  output_tokens        INTEGER NOT NULL DEFAULT 0,
  reasoning_tokens     INTEGER NOT NULL DEFAULT 0,
  created_at           TEXT NOT NULL DEFAULT (datetime('now')),
  FOREIGN KEY (tenant_id) REFERENCES tenants(id),
  UNIQUE (tenant_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_usage_events_tenant_created
  ON usage_events (tenant_id, created_at);

CREATE TABLE IF NOT EXISTS processed_webhook_events (
  id               INTEGER PRIMARY KEY AUTOINCREMENT,
  stripe_event_id  TEXT NOT NULL UNIQUE,
  type             TEXT NOT NULL,
  processed_at     TEXT NOT NULL DEFAULT (datetime('now'))
);
