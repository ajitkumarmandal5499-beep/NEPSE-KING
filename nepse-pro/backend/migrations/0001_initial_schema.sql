-- NEPSE PRO PostgreSQL Schema (28 Core Relational Tables)
-- Use Alembic migrations in production to manage incremental schema evolution.

CREATE TABLE roles (
  id SERIAL PRIMARY KEY,
  name VARCHAR(32) UNIQUE NOT NULL,
  description TEXT
);

CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email VARCHAR(160) UNIQUE NOT NULL,
  phone VARCHAR(32) UNIQUE,
  full_name VARCHAR(120) NOT NULL,
  password_hash TEXT NOT NULL,
  role_id INT NOT NULL REFERENCES roles(id),
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  preferred_lang VARCHAR(5) NOT NULL DEFAULT 'en',
  preferred_calendar VARCHAR(5) NOT NULL DEFAULT 'ad',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan VARCHAR(24) NOT NULL CHECK (plan IN ('free', 'pro', 'premium')),
  status VARCHAR(24) NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ
);

CREATE TABLE payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  subscription_id UUID REFERENCES subscriptions(id),
  provider VARCHAR(40) NOT NULL,
  external_ref VARCHAR(120) UNIQUE,
  amount_npr NUMERIC(12, 2) NOT NULL,
  status VARCHAR(24) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE sectors (
  id SERIAL PRIMARY KEY,
  code VARCHAR(32) UNIQUE NOT NULL,
  name_en VARCHAR(80) NOT NULL,
  name_ne VARCHAR(120)
);

CREATE TABLE companies (
  id SERIAL PRIMARY KEY,
  sector_id INT NOT NULL REFERENCES sectors(id),
  name_en VARCHAR(160) NOT NULL,
  name_ne VARCHAR(200),
  website TEXT,
  description TEXT,
  listed_date DATE
);

CREATE TABLE securities (
  id SERIAL PRIMARY KEY,
  company_id INT NOT NULL REFERENCES companies(id),
  symbol VARCHAR(16) UNIQUE NOT NULL,
  instrument_type VARCHAR(24) NOT NULL DEFAULT 'EQ',
  shares_outstanding BIGINT,
  face_value NUMERIC(8, 2) DEFAULT 100.00,
  is_active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE indices (
  id SERIAL PRIMARY KEY,
  code VARCHAR(32) NOT NULL,
  name VARCHAR(80) NOT NULL,
  value NUMERIC(12, 2) NOT NULL,
  change_abs NUMERIC(10, 2) NOT NULL,
  change_pct NUMERIC(7, 3) NOT NULL,
  turnover_npr NUMERIC(18, 2),
  data_tag VARCHAR(16) NOT NULL,
  as_of TIMESTAMPTZ NOT NULL
);

CREATE TABLE market_prices (
  security_id INT PRIMARY KEY REFERENCES securities(id),
  ltp NUMERIC(12, 2) NOT NULL,
  open NUMERIC(12, 2),
  high NUMERIC(12, 2),
  low NUMERIC(12, 2),
  prev_close NUMERIC(12, 2),
  volume BIGINT NOT NULL DEFAULT 0,
  turnover_npr NUMERIC(18, 2) DEFAULT 0,
  data_tag VARCHAR(16) NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE historical_prices (
  id BIGSERIAL PRIMARY KEY,
  security_id INT NOT NULL REFERENCES securities(id),
  trade_date DATE NOT NULL,
  timeframe VARCHAR(8) NOT NULL DEFAULT '1D',
  open NUMERIC(12, 2) NOT NULL,
  high NUMERIC(12, 2) NOT NULL,
  low NUMERIC(12, 2) NOT NULL,
  close NUMERIC(12, 2) NOT NULL,
  volume BIGINT NOT NULL,
  data_tag VARCHAR(16) NOT NULL,
  UNIQUE (security_id, trade_date, timeframe)
);

CREATE TABLE fundamentals (
  id BIGSERIAL PRIMARY KEY,
  security_id INT NOT NULL REFERENCES securities(id),
  fiscal_year VARCHAR(16) NOT NULL,
  quarter VARCHAR(8) NOT NULL,
  eps NUMERIC(10, 2),
  pe_ratio NUMERIC(10, 2),
  pb_ratio NUMERIC(10, 2),
  bvps NUMERIC(10, 2),
  roe NUMERIC(8, 2),
  roa NUMERIC(8, 2),
  revenue_npr_m NUMERIC(14, 2),
  net_profit_npr_m NUMERIC(14, 2),
  debt_to_equity NUMERIC(8, 2),
  data_tag VARCHAR(16) NOT NULL,
  UNIQUE (security_id, fiscal_year, quarter)
);

CREATE TABLE dividends (
  id SERIAL PRIMARY KEY,
  security_id INT NOT NULL REFERENCES securities(id),
  fiscal_year VARCHAR(16) NOT NULL,
  bonus_pct NUMERIC(6, 2) DEFAULT 0,
  cash_pct NUMERIC(6, 2) DEFAULT 0,
  book_close_date DATE
);

CREATE TABLE corporate_actions (
  id SERIAL PRIMARY KEY,
  security_id INT NOT NULL REFERENCES securities(id),
  action_type VARCHAR(24) NOT NULL,
  ratio VARCHAR(24),
  ex_date DATE,
  details TEXT
);

CREATE TABLE announcements (
  id BIGSERIAL PRIMARY KEY,
  security_id INT REFERENCES securities(id),
  category VARCHAR(32) NOT NULL,
  title TEXT NOT NULL,
  summary TEXT,
  published_at TIMESTAMPTZ NOT NULL,
  source_url TEXT
);

CREATE TABLE watchlists (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(80) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE watchlist_items (
  watchlist_id UUID NOT NULL REFERENCES watchlists(id) ON DELETE CASCADE,
  security_id INT NOT NULL REFERENCES securities(id),
  added_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (watchlist_id, security_id)
);

CREATE TABLE portfolios (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name VARCHAR(80) NOT NULL DEFAULT 'Primary Portfolio',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE holdings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  portfolio_id UUID NOT NULL REFERENCES portfolios(id) ON DELETE CASCADE,
  security_id INT NOT NULL REFERENCES securities(id),
  quantity INT NOT NULL CHECK (quantity >= 0),
  wacc NUMERIC(12, 4) NOT NULL DEFAULT 0,
  UNIQUE (portfolio_id, security_id)
);

CREATE TABLE trades (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  portfolio_id UUID NOT NULL REFERENCES portfolios(id) ON DELETE CASCADE,
  security_id INT NOT NULL REFERENCES securities(id),
  side VARCHAR(12) NOT NULL CHECK (side IN ('BUY', 'SELL', 'BONUS', 'RIGHT')),
  quantity INT NOT NULL CHECK (quantity > 0),
  price NUMERIC(12, 2) NOT NULL,
  broker_fee NUMERIC(10, 2) DEFAULT 0,
  sebon_fee NUMERIC(10, 2) DEFAULT 0,
  dp_charge NUMERIC(8, 2) DEFAULT 0,
  cgt NUMERIC(10, 2) DEFAULT 0,
  trade_date DATE NOT NULL
);

CREATE TABLE transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  portfolio_id UUID NOT NULL REFERENCES portfolios(id) ON DELETE CASCADE,
  trade_id UUID REFERENCES trades(id),
  tx_type VARCHAR(24) NOT NULL,
  amount_npr NUMERIC(14, 2) NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE broker_data (
  id BIGSERIAL PRIMARY KEY,
  contract_id VARCHAR(40) UNIQUE,
  security_id INT NOT NULL REFERENCES securities(id),
  buyer_broker INT NOT NULL,
  seller_broker INT NOT NULL,
  quantity INT NOT NULL,
  rate NUMERIC(12, 2) NOT NULL,
  amount NUMERIC(16, 2) NOT NULL,
  trade_time TIMESTAMPTZ NOT NULL,
  data_tag VARCHAR(16) NOT NULL
);

CREATE TABLE strategies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id),
  name VARCHAR(100) NOT NULL,
  strategy_type VARCHAR(40) NOT NULL,
  params JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE signals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  strategy_id UUID REFERENCES strategies(id),
  security_id INT NOT NULL REFERENCES securities(id),
  signal_type VARCHAR(16) NOT NULL,
  entry_price NUMERIC(12, 2),
  stop_loss NUMERIC(12, 2),
  target_price NUMERIC(12, 2),
  disclaimer TEXT NOT NULL DEFAULT 'Research signal only; not investment advice.',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE backtest_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  strategy_id UUID NOT NULL REFERENCES strategies(id) ON DELETE CASCADE,
  security_id INT NOT NULL REFERENCES securities(id),
  total_return_pct NUMERIC(8, 3),
  max_drawdown_pct NUMERIC(8, 3),
  win_rate_pct NUMERIC(6, 2),
  profit_factor NUMERIC(8, 3),
  trades_log JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  security_id INT NOT NULL REFERENCES securities(id),
  condition VARCHAR(24) NOT NULL,
  target_value NUMERIC(14, 2) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  channel VARCHAR(16) NOT NULL DEFAULT 'fcm',
  title VARCHAR(160) NOT NULL,
  body TEXT NOT NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE paper_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  security_id INT NOT NULL REFERENCES securities(id),
  side VARCHAR(8) NOT NULL CHECK (side IN ('BUY', 'SELL')),
  order_type VARCHAR(12) NOT NULL CHECK (order_type IN ('MARKET', 'LIMIT')),
  quantity INT NOT NULL CHECK (quantity > 0),
  price NUMERIC(12, 2) NOT NULL,
  fees NUMERIC(10, 2) NOT NULL DEFAULT 0,
  status VARCHAR(16) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE audit_logs (
  id BIGSERIAL PRIMARY KEY,
  actor_id UUID REFERENCES users(id),
  actor_label VARCHAR(120) NOT NULL,
  action VARCHAR(80) NOT NULL,
  resource VARCHAR(120),
  outcome VARCHAR(24) NOT NULL,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_historical_sec_date ON historical_prices (security_id, trade_date DESC);
CREATE INDEX idx_broker_data_sec_time ON broker_data (security_id, trade_time DESC);
CREATE INDEX idx_audit_logs_created ON audit_logs (created_at DESC);
