# NEPSE PRO

Nepal Stock Market Intelligence, Technical Charting, Portfolio Management, Paper Trading, and AI Research Platform.

## Live Preview App (React + Express + TradingView Lightweight Charts)

The interactive web app runs in this repository via:
```bash
npm install
npm run dev
```

### Key Features Implemented Live
- Market Overview (NEPSE, Sensitive, Float indices, breadth, movers, sectors)
- TradingView Lightweight Charts v5 (Candlestick, Line, Volume, EMA/SMA, Bollinger Bands, RSI, MACD, Stochastic, drawing tools)
- Technical Summary (trend, crossovers, breakouts, candlestick patterns, pivot levels)
- Fundamental Valuation & Peer Comparison + Dividend History
- Stock Scanner (presets & custom RSI/P/E/sector filters)
- Strategy Desk & Backtester (EMA crossover, RSI mean reversion, breakout with NEPSE fees/CGT toggle)
- Portfolio & WACC Tracker (manual buy/sell/bonus/right, broker CSV import/export, sector allocation)
- Broker Analytics & Floorsheet sample view
- IPO / FPO / Right Share / Auction center with AD/BS calendar dates
- Multiple Watchlists & Custom Alerts
- Paper Trading simulator (NPR 1,000,000 virtual cash)
- Server-side Gemini AI Research Assistant (`/api/ai/analyze`)
- News, Academy & Bilingual Glossary
- Plans & Billing preview
- Admin Console (provider outage simulator, RBAC-protected server audit logs)
- English / Nepali (Devanagari) language & AD / Bikram Sambat (BS) calendar toggles

## Compliance & Data Integrity
- Simulated research fixtures are clearly labeled throughout the UI. Connect a licensed NEPSE data adapter via `NEPSE_DATA_PROVIDER_URL` and `NEPSE_DATA_PROVIDER_API_KEY`.
- Never enter or store MeroShare or TMS passwords.
- Research signals and AI summaries never promise returns and do not constitute investment advice.

## Multi-Stack Production Blueprints
- `docs/ARCHITECTURE.md` — architecture & folder layout
- `backend/schema.sql` — 28-table PostgreSQL schema
- `backend/main.py` — FastAPI starter with adapter interface & WebSocket route
- `docker-compose.yml` — PostgreSQL, Redis, and FastAPI deployment config
- `mobile/lib/main.dart` — Flutter mobile starter screen
