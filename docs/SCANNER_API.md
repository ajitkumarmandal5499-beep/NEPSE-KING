# NEPSE KING Custom Scanner — API & Grammar Reference

All endpoints are served under `/api/scanner/*` by the Express backend (`server/scannerRoutes.ts`).

> **Data Source Notice**: When `NEPSE_DATA_PROVIDER_URL` and `NEPSE_DATA_PROVIDER_API_KEY` are not configured, responses report `dataStatus: "DEMO"` using historical fixture candles. No live NEPSE prices are fabricated.

## Endpoints

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/api/scanner/meta` | Returns indicator catalog, timeframe support matrix, sectors, prebuilt scanners, and active `dataStatus`. |
| `POST` | `/api/scanner/run` | Executes a visual builder (`rootGroup`) or expression scan across the filtered universe with sorting, pagination, and a 15-second SHA-256 TTL cache. |
| `POST` | `/api/scanner/indicators` | Computes requested indicator values and candlestick patterns for a single symbol and timeframe. |
| `POST` | `/api/scanner/backtest` | Runs a bias-free single-symbol historical backtest (signal evaluated at bar `t` close, entry at bar `t+1` open, optional NEPSE brokerage/SEBON/DP/CGT fees). |
| `GET` | `/api/scanner/saved` | Lists user-saved custom scanners. |
| `POST` | `/api/scanner/saved` | Creates or updates a saved scanner (validates safe expression syntax before saving). |
| `DELETE` | `/api/scanner/saved/:id` | Deletes a saved scanner by ID. |
| `GET` | `/api/scanner/history` | Returns the latest 50 scan execution records. |
| `GET` | `/api/scanner/alerts` | Lists alert rules and deduplicated alert events. |
| `POST` | `/api/scanner/alerts` | Creates an alert rule (`symbol` or `*` for full-universe) after validating expression syntax. |
| `DELETE` | `/api/scanner/alerts/:id` | Deletes an alert rule. |
| `POST` | `/api/scanner/alerts/evaluate` | Evaluates active alerts with deduplication key `${alertId}:${symbol}:${barDate}:${expression}`. |

## Supported Timeframes

| Timeframe | Status | Notes |
| --- | --- | --- |
| `1D`, `1W`, `1M` | Enabled | Resampled from daily bars when `1W` (5-bar) or `1M` (21-bar) is selected. |
| `1m`, `5m`, `15m`, `30m`, `1h` | Unavailable | Clearly disabled in UI and rejected with HTTP `400` until a licensed intraday feed is connected. |

## Safe Expression Grammar

Expressions are parsed using a recursive-descent tokenizer and AST evaluator (`src/utils/expressionParser.ts`). **`eval` and `new Function` are never used.**

- **Logical operators**: `AND`, `OR`, `&&`, `||`, parentheses `( ... )`
- **Comparison operators**: `>`, `<`, `>=`, `<=`, `==`, `!=`, `crosses above`, `crosses below`
- **Arithmetic**: `+`, `-`, `*`, `/`
- **Bar offsets**: `CLOSE[1]`, `EMA(20)[2]` (bounded `0..100`)
- **Volume shorthand**: `SMA(Volume, 20)`, `EMA(Volume, 20)`
- **Allowlisted functions**: `SMA`, `EMA`, `WMA`, `VWMA`, `HMA`, `RSI`, `STOCH_K`, `STOCH_D`, `STOCH_RSI_K`, `STOCH_RSI_D`, `CCI`, `WILLR`, `ROC`, `MOM`, `TRIX`, `ADX`, `DI_PLUS`, `DI_MINUS`, `AROON_UP`, `AROON_DOWN`, `SUPERTREND`, `SUPERTREND_DIR`, `ICHIMOKU_TENKAN`, `ICHIMOKU_KIJUN`, `ICHIMOKU_SENKOU_B`, `BB_UPPER`, `BB_MIDDLE`, `BB_LOWER`, `BB_WIDTH`, `ATR`, `KC_UPPER`, `KC_LOWER`, `DC_UPPER`, `DC_LOWER`, `STDDEV`, `HV`, `VOL_SMA`, `VOL_EMA`, `RVOL`, `VWAP`, `CMF`, `MFI`, `FORCE`

### Examples
```text
CLOSE > EMA(20) AND RSI(14) > 55 AND RVOL(20) > 1.5
MACD_LINE crosses above MACD_SIGNAL
VOLUME > SMA(Volume, 20) * 2
(CLOSE >= HIGH_52W * 0.97 OR PAT_BULL_ENGULFING == 1) AND PE < 25
```

## Persistence & Database Migration

The Express preview stores saved scanners, scan history, and alert rules in memory for immediate zero-config testing. For production PostgreSQL deployments, apply:

```bash
psql "$DATABASE_URL" -f db/migrations/001_nepse_king_scanner.sql
```

## Compliance Notes

- Do **not** collect or store MeroShare or TMS credentials.
- Backtest outputs are historical simulations and never guarantee future returns.
- Run unit tests with `npx tsx --test tests/scanner.test.ts`.
