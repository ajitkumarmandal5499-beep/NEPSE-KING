-- NEPSE KING Custom Market Scanner — PostgreSQL Production Migration
-- Migration: 001_nepse_king_scanner.sql
-- Covers all 15 normalized tables with strict referential integrity, CHECK constraints, and indexes.

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. sectors
CREATE TABLE IF NOT EXISTS sectors (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code            VARCHAR(32) NOT NULL UNIQUE,
  name            VARCHAR(100) NOT NULL UNIQUE,
  display_order   INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. users
CREATE TABLE IF NOT EXISTS users (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email           VARCHAR(255) NOT NULL UNIQUE,
  phone           VARCHAR(24) UNIQUE,
  full_name       VARCHAR(120) NOT NULL,
  password_hash   TEXT,
  role            VARCHAR(20) NOT NULL DEFAULT 'investor'
                  CHECK (role IN ('investor', 'analyst', 'admin')),
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. securities
CREATE TABLE IF NOT EXISTS securities (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  symbol          VARCHAR(20) NOT NULL UNIQUE,
  name            VARCHAR(180) NOT NULL,
  sector_id       UUID NOT NULL REFERENCES sectors(id) ON DELETE RESTRICT,
  instrument_type VARCHAR(30) NOT NULL DEFAULT 'EQUITY'
                  CHECK (instrument_type IN ('EQUITY', 'PROMOTER', 'MUTUAL_FUND', 'DEBENTURE', 'PREFERENCE')),
  listed_shares   BIGINT CHECK (listed_shares IS NULL OR listed_shares >= 0),
  face_value      NUMERIC(10, 2) NOT NULL DEFAULT 100.00 CHECK (face_value > 0),
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  data_source     VARCHAR(32) NOT NULL DEFAULT 'LICENSED_PROVIDER',
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_securities_sector ON securities(sector_id);
CREATE INDEX IF NOT EXISTS idx_securities_active_symbol ON securities(symbol) WHERE is_active = TRUE;

-- 4. market_candles
CREATE TABLE IF NOT EXISTS market_candles (
  id              BIGSERIAL PRIMARY KEY,
  security_id     UUID NOT NULL REFERENCES securities(id) ON DELETE CASCADE,
  timeframe       VARCHAR(8) NOT NULL
                  CHECK (timeframe IN ('1m', '5m', '15m', '30m', '1h', '1D', '1W', '1M')),
  bar_time        TIMESTAMPTZ NOT NULL,
  open_price      NUMERIC(14, 4) NOT NULL CHECK (open_price >= 0),
  high_price      NUMERIC(14, 4) NOT NULL CHECK (high_price >= 0),
  low_price       NUMERIC(14, 4) NOT NULL CHECK (low_price >= 0),
  close_price     NUMERIC(14, 4) NOT NULL CHECK (close_price >= 0),
  volume          BIGINT NOT NULL DEFAULT 0 CHECK (volume >= 0),
  turnover_npr    NUMERIC(18, 2) NOT NULL DEFAULT 0 CHECK (turnover_npr >= 0),
  trades_count    INTEGER NOT NULL DEFAULT 0 CHECK (trades_count >= 0),
  data_status     VARCHAR(16) NOT NULL DEFAULT 'HISTORICAL'
                  CHECK (data_status IN ('LIVE', 'DELAYED', 'HISTORICAL', 'DEMO', 'UNAVAILABLE')),
  ingested_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT chk_candle_hl CHECK (high_price >= low_price),
  CONSTRAINT uq_candle_sec_tf_time UNIQUE (security_id, timeframe, bar_time)
);

CREATE INDEX IF NOT EXISTS idx_market_candles_lookup
  ON market_candles(security_id, timeframe, bar_time DESC);
CREATE INDEX IF NOT EXISTS idx_market_candles_tf_time
  ON market_candles(timeframe, bar_time DESC);

-- 5. fundamentals
CREATE TABLE IF NOT EXISTS fundamentals (
  id                  UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  security_id         UUID NOT NULL REFERENCES securities(id) ON DELETE CASCADE,
  fiscal_year         VARCHAR(16) NOT NULL,
  quarter             VARCHAR(8) NOT NULL CHECK (quarter IN ('Q1', 'Q2', 'Q3', 'Q4', 'ANNUAL')),
  eps                 NUMERIC(12, 4),
  pe_ratio            NUMERIC(12, 4),
  pb_ratio            NUMERIC(12, 4),
  bvps                NUMERIC(12, 4),
  roe_pct             NUMERIC(10, 4),
  roa_pct             NUMERIC(10, 4),
  dividend_yield_pct  NUMERIC(10, 4),
  revenue_growth_pct  NUMERIC(10, 4),
  net_profit_growth   NUMERIC(10, 4),
  debt_to_equity      NUMERIC(12, 4),
  current_ratio       NUMERIC(12, 4),
  market_cap_b_npr    NUMERIC(16, 4) CHECK (market_cap_b_npr IS NULL OR market_cap_b_npr >= 0),
  reported_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT uq_fundamentals_sec_period UNIQUE (security_id, fiscal_year, quarter)
);

CREATE INDEX IF NOT EXISTS idx_fundamentals_sec_reported
  ON fundamentals(security_id, reported_at DESC);

-- 6. indicator_cache
CREATE TABLE IF NOT EXISTS indicator_cache (
  id              BIGSERIAL PRIMARY KEY,
  security_id     UUID NOT NULL REFERENCES securities(id) ON DELETE CASCADE,
  timeframe       VARCHAR(8) NOT NULL
                  CHECK (timeframe IN ('1m', '5m', '15m', '30m', '1h', '1D', '1W', '1M')),
  indicator_id    VARCHAR(48) NOT NULL,
  period          INTEGER NOT NULL DEFAULT 0 CHECK (period >= 0 AND period <= 500),
  bar_time        TIMESTAMPTZ NOT NULL,
  value_num       NUMERIC(20, 6),
  computed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  expires_at      TIMESTAMPTZ,
  CONSTRAINT uq_indicator_cache_key UNIQUE (security_id, timeframe, indicator_id, period, bar_time)
);

CREATE INDEX IF NOT EXISTS idx_indicator_cache_lookup
  ON indicator_cache(security_id, timeframe, indicator_id, period, bar_time DESC);
CREATE INDEX IF NOT EXISTS idx_indicator_cache_expires
  ON indicator_cache(expires_at) WHERE expires_at IS NOT NULL;

-- 7. scanner_templates (prebuilt catalog templates)
CREATE TABLE IF NOT EXISTS scanner_templates (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug            VARCHAR(64) NOT NULL UNIQUE,
  name            VARCHAR(120) NOT NULL,
  description     TEXT NOT NULL DEFAULT '',
  category        VARCHAR(24) NOT NULL
                  CHECK (category IN ('custom', 'technical', 'fundamental', 'candlestick', 'volume', 'breakout', 'trend', 'momentum')),
  expression      TEXT NOT NULL,
  definition_json JSONB NOT NULL,
  default_tf      VARCHAR(8) NOT NULL DEFAULT '1D'
                  CHECK (default_tf IN ('1m', '5m', '15m', '30m', '1h', '1D', '1W', '1M')),
  is_active       BOOLEAN NOT NULL DEFAULT TRUE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 8. custom_scanners (user-saved scanners)
CREATE TABLE IF NOT EXISTS custom_scanners (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name            VARCHAR(120) NOT NULL,
  description     TEXT NOT NULL DEFAULT '',
  category        VARCHAR(24) NOT NULL DEFAULT 'custom'
                  CHECK (category IN ('custom', 'technical', 'fundamental', 'candlestick', 'volume', 'breakout', 'trend', 'momentum')),
  mode            VARCHAR(16) NOT NULL DEFAULT 'builder'
                  CHECK (mode IN ('builder', 'expression')),
  expression      TEXT NOT NULL DEFAULT '',
  timeframe       VARCHAR(8) NOT NULL DEFAULT '1D'
                  CHECK (timeframe IN ('1m', '5m', '15m', '30m', '1h', '1D', '1W', '1M')),
  universe_json   JSONB NOT NULL DEFAULT '{"scope":"all","sectors":[],"symbols":[]}'::jsonb,
  share_token     VARCHAR(32) UNIQUE,
  is_public       BOOLEAN NOT NULL DEFAULT FALSE,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_custom_scanners_user ON custom_scanners(user_id, updated_at DESC);

-- 9. scanner_groups (nested AND/OR trees belonging to a custom scanner)
CREATE TABLE IF NOT EXISTS scanner_groups (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scanner_id      UUID NOT NULL REFERENCES custom_scanners(id) ON DELETE CASCADE,
  parent_group_id UUID REFERENCES scanner_groups(id) ON DELETE CASCADE,
  logic           VARCHAR(3) NOT NULL DEFAULT 'AND' CHECK (logic IN ('AND', 'OR')),
  enabled         BOOLEAN NOT NULL DEFAULT TRUE,
  sort_order      INTEGER NOT NULL DEFAULT 0,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scanner_groups_scanner ON scanner_groups(scanner_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_scanner_groups_parent ON scanner_groups(parent_group_id);

-- 10. scanner_conditions (leaf conditions inside scanner_groups)
CREATE TABLE IF NOT EXISTS scanner_conditions (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  scanner_id         UUID NOT NULL REFERENCES custom_scanners(id) ON DELETE CASCADE,
  group_id           UUID NOT NULL REFERENCES scanner_groups(id) ON DELETE CASCADE,
  enabled            BOOLEAN NOT NULL DEFAULT TRUE,
  indicator_id       VARCHAR(48) NOT NULL,
  period             INTEGER NOT NULL DEFAULT 0 CHECK (period >= 0 AND period <= 500),
  operator           VARCHAR(20) NOT NULL
                     CHECK (operator IN (
                       'gt', 'lt', 'eq', 'neq', 'gte', 'lte',
                       'crosses_above', 'crosses_below', 'between',
                       'rising', 'falling', 'increasing', 'decreasing'
                     )),
  compare_mode       VARCHAR(16) NOT NULL DEFAULT 'value'
                     CHECK (compare_mode IN ('value', 'indicator')),
  compare_value      NUMERIC(20, 6),
  compare_value_high NUMERIC(20, 6),
  compare_indicator  VARCHAR(48),
  compare_period     INTEGER CHECK (compare_period IS NULL OR (compare_period >= 0 AND compare_period <= 500)),
  compare_multiplier NUMERIC(12, 6) DEFAULT 1.0,
  timeframe          VARCHAR(8) NOT NULL DEFAULT '1D'
                     CHECK (timeframe IN ('1m', '5m', '15m', '30m', '1h', '1D', '1W', '1M')),
  candle_offset      INTEGER NOT NULL DEFAULT 0 CHECK (candle_offset >= 0 AND candle_offset <= 100),
  sort_order         INTEGER NOT NULL DEFAULT 0,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scanner_conditions_group ON scanner_conditions(group_id, sort_order);
CREATE INDEX IF NOT EXISTS idx_scanner_conditions_scanner ON scanner_conditions(scanner_id);

-- 11. scanner_runs (execution history)
CREATE TABLE IF NOT EXISTS scanner_runs (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID REFERENCES users(id) ON DELETE SET NULL,
  scanner_id      UUID REFERENCES custom_scanners(id) ON DELETE SET NULL,
  scanner_name    VARCHAR(120) NOT NULL,
  category        VARCHAR(24) NOT NULL,
  timeframe       VARCHAR(8) NOT NULL
                  CHECK (timeframe IN ('1m', '5m', '15m', '30m', '1h', '1D', '1W', '1M')),
  definition_json JSONB NOT NULL,
  universe_count  INTEGER NOT NULL DEFAULT 0 CHECK (universe_count >= 0),
  matched_count   INTEGER NOT NULL DEFAULT 0 CHECK (matched_count >= 0),
  duration_ms     INTEGER NOT NULL DEFAULT 0 CHECK (duration_ms >= 0),
  data_status     VARCHAR(16) NOT NULL
                  CHECK (data_status IN ('LIVE', 'DELAYED', 'HISTORICAL', 'DEMO', 'UNAVAILABLE')),
  executed_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_scanner_runs_user_time ON scanner_runs(user_id, executed_at DESC);
CREATE INDEX IF NOT EXISTS idx_scanner_runs_scanner ON scanner_runs(scanner_id, executed_at DESC);

-- 12. scanner_results (persisted matched rows per run)
CREATE TABLE IF NOT EXISTS scanner_results (
  id              BIGSERIAL PRIMARY KEY,
  run_id          UUID NOT NULL REFERENCES scanner_runs(id) ON DELETE CASCADE,
  security_id     UUID NOT NULL REFERENCES securities(id) ON DELETE CASCADE,
  symbol          VARCHAR(20) NOT NULL,
  ltp             NUMERIC(14, 4) NOT NULL,
  change_pct      NUMERIC(10, 4),
  volume          BIGINT,
  relative_volume NUMERIC(10, 4),
  rsi_14          NUMERIC(10, 4),
  macd_line       NUMERIC(14, 6),
  ema_20          NUMERIC(14, 4),
  matched         BOOLEAN NOT NULL DEFAULT TRUE,
  passed_count    INTEGER NOT NULL DEFAULT 0,
  total_count     INTEGER NOT NULL DEFAULT 0,
  details_json    JSONB NOT NULL DEFAULT '[]'::jsonb,
  CONSTRAINT uq_scanner_results_run_sec UNIQUE (run_id, security_id)
);

CREATE INDEX IF NOT EXISTS idx_scanner_results_run ON scanner_results(run_id, matched);

-- 13. alerts (user scanner & symbol alert rules)
CREATE TABLE IF NOT EXISTS alerts (
  id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id            UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  scanner_id         UUID REFERENCES custom_scanners(id) ON DELETE SET NULL,
  name               VARCHAR(120) NOT NULL,
  symbol             VARCHAR(20) NOT NULL DEFAULT '*',
  expression         TEXT NOT NULL,
  timeframe          VARCHAR(8) NOT NULL DEFAULT '1D'
                     CHECK (timeframe IN ('1m', '5m', '15m', '30m', '1h', '1D', '1W', '1M')),
  channel            VARCHAR(16) NOT NULL DEFAULT 'in_app'
                     CHECK (channel IN ('in_app', 'push', 'email')),
  is_active          BOOLEAN NOT NULL DEFAULT TRUE,
  last_triggered_key TEXT,
  created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alerts_user_active ON alerts(user_id, is_active);

-- 14. alert_events (deduplicated alert trigger log)
CREATE TABLE IF NOT EXISTS alert_events (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  alert_id        UUID NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  security_id     UUID REFERENCES securities(id) ON DELETE SET NULL,
  symbol          VARCHAR(20) NOT NULL,
  message         TEXT NOT NULL,
  dedup_key       TEXT NOT NULL UNIQUE,
  is_read         BOOLEAN NOT NULL DEFAULT FALSE,
  triggered_at    TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_alert_events_alert_time ON alert_events(alert_id, triggered_at DESC);

-- 15. audit_logs (immutable security & administrative trail)
CREATE TABLE IF NOT EXISTS audit_logs (
  id              BIGSERIAL PRIMARY KEY,
  user_id         UUID REFERENCES users(id) ON DELETE SET NULL,
  action          VARCHAR(80) NOT NULL,
  resource_type   VARCHAR(48) NOT NULL,
  resource_id     VARCHAR(80),
  metadata_json   JSONB NOT NULL DEFAULT '{}'::jsonb,
  ip_address      INET,
  created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_created ON audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_logs_action ON audit_logs(action, created_at DESC);

COMMIT;
