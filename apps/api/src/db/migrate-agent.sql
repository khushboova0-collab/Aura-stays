-- Agent / Telegram tables migration
-- Run once: psql $DATABASE_URL -f migrate-agent.sql

CREATE TABLE IF NOT EXISTS telegram_sessions (
  id              SERIAL PRIMARY KEY,
  telegram_user_id TEXT NOT NULL UNIQUE,
  telegram_username TEXT,
  user_id         INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  linked_at       TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_conversations (
  id              SERIAL PRIMARY KEY,
  telegram_user_id TEXT NOT NULL UNIQUE,
  messages        JSONB NOT NULL DEFAULT '[]',
  updated_at      TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS agent_audit_log (
  id              SERIAL PRIMARY KEY,
  telegram_user_id TEXT NOT NULL,
  user_id         INTEGER,
  tool_called     TEXT NOT NULL,
  input           JSONB,
  output          JSONB,
  created_at      TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_audit_log_user   ON agent_audit_log(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_tool   ON agent_audit_log(tool_called);
CREATE INDEX IF NOT EXISTS idx_audit_log_time   ON agent_audit_log(created_at DESC);
