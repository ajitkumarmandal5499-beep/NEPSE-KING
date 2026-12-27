# NEPSE PRO — System Architecture & Folder Structure

> Note on runtime vs. blueprint: Inside AI Studio, **NEPSE PRO** runs live as a React + Vite + Express + TypeScript web application on port `3000` with TradingView Lightweight Charts (`lightweight-charts`) and a server-side Gemini AI assistant (`@google/genai`). The `/backend`, `/mobile`, and `docker-compose.yml` files provide production-ready starter blueprints for the multi-stack target architecture (FastAPI + PostgreSQL + Redis + Docker + Flutter).

## Repository Layout

```text
/
├── index.html                  # Fonts, SEO/OG metadata
├── server.ts                   # Live Express API + Vite dev server + Gemini AI route
├── src/
│   ├── App.tsx                 # Shell, sidebar nav, mobile nav, global state
│   ├── index.css               # Tailwind v4 dark navy theme & tabular numerals
│   ├── types/market.ts         # Domain TypeScript types
│   ├── data/simulatedMarket.ts # MarketDataProvider interface + simulated adapter
│   ├── utils/
│   │   ├── bsCalendar.ts       # AD <-> Bikram Sambat (BS) date converter
│   │   ├── nepseFees.ts        # NEPSE brokerage, SEBON, DP, CGT, WACC engine
│   │   ├── indicators.ts       # SMA, EMA, RSI, MACD, BB, ADX, Stoch, Backtester
│   │   └── i18n.ts             # English / Nepali (Devanagari) dictionary
│   ├── components/             # BrandLogo, MetricChange, LightweightChart, AuthModal
│   └── views/                  # All 14 workspace modules
├── docs/ARCHITECTURE.md        # Multi-stack architecture & compliance guide
├── backend/
│   ├── schema.sql              # Complete 28-table PostgreSQL DDL schema
│   └── main.py                 # FastAPI service & licensed provider adapter starter
├── mobile/lib/main.dart        # Flutter dark navy mobile app starter
└── docker-compose.yml          # PostgreSQL + Redis + FastAPI multi-container stack
```

## Market Data Adapter Architecture

```text
Licensed NEPSE / Commercial Provider API ─┐
                                          ├─> MarketDataAdapter Interface ─> Redis Cache ─> FastAPI REST & WebSocket ─> Web / Flutter
Simulated Fixture Adapter (dev/preview) ──┘
```

- Every price payload carries a `data_tag` (`LIVE`, `DELAYED`, `HISTORICAL`, or `SIMULATED`).
- Exchange trading hours follow Nepal Standard Time (`NPT`, UTC+5:45), Sunday–Thursday 11:00–15:00, with holiday awareness and graceful outage fallback.
- Real buy/sell execution stays disabled until formally authorized licensed broker API credentials and regulatory approvals are completed.
- MeroShare and TMS passwords are **never** collected, stored, or requested.
