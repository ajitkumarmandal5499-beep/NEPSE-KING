import type { OhlcBar, StockSecurity } from '../types/market';
import type { IndicatorDefinition } from '../types/scanner';

export type NumSeries = Array<number | null>;

/**
 * Complete catalog of indicators, price action fields, candlestick patterns, and fundamentals.
 */
export const INDICATOR_CATALOG: IndicatorDefinition[] = [
  // Moving Averages
  { id: 'SMA', label: 'SMA', category: 'Moving Average', hasPeriod: true, defaultPeriod: 20, description: 'Simple Moving Average' },
  { id: 'EMA', label: 'EMA', category: 'Moving Average', hasPeriod: true, defaultPeriod: 20, description: 'Exponential Moving Average' },
  { id: 'WMA', label: 'WMA', category: 'Moving Average', hasPeriod: true, defaultPeriod: 20, description: 'Weighted Moving Average' },
  { id: 'VWMA', label: 'VWMA', category: 'Moving Average', hasPeriod: true, defaultPeriod: 20, description: 'Volume Weighted Moving Average' },
  { id: 'HMA', label: 'HMA', category: 'Moving Average', hasPeriod: true, defaultPeriod: 20, description: 'Hull Moving Average' },
  // Trend
  { id: 'ADX', label: 'ADX', category: 'Trend', hasPeriod: true, defaultPeriod: 14, description: 'Average Directional Index' },
  { id: 'DI_PLUS', label: 'DI+', category: 'Trend', hasPeriod: true, defaultPeriod: 14, description: 'Positive Directional Indicator' },
  { id: 'DI_MINUS', label: 'DI-', category: 'Trend', hasPeriod: true, defaultPeriod: 14, description: 'Negative Directional Indicator' },
  { id: 'AROON_UP', label: 'Aroon Up', category: 'Trend', hasPeriod: true, defaultPeriod: 25, description: 'Aroon Up Oscillator' },
  { id: 'AROON_DOWN', label: 'Aroon Down', category: 'Trend', hasPeriod: true, defaultPeriod: 25, description: 'Aroon Down Oscillator' },
  { id: 'SUPERTREND', label: 'Supertrend', category: 'Trend', hasPeriod: true, defaultPeriod: 10, description: 'Supertrend Line Value' },
  { id: 'SUPERTREND_DIR', label: 'Supertrend Dir (1/-1)', category: 'Trend', hasPeriod: true, defaultPeriod: 10, description: '1 = bullish, -1 = bearish' },
  { id: 'ICHIMOKU_TENKAN', label: 'Ichimoku Tenkan', category: 'Trend', hasPeriod: true, defaultPeriod: 9, description: 'Conversion Line (Tenkan-sen)' },
  { id: 'ICHIMOKU_KIJUN', label: 'Ichimoku Kijun', category: 'Trend', hasPeriod: true, defaultPeriod: 26, description: 'Base Line (Kijun-sen)' },
  { id: 'ICHIMOKU_SENKOU_A', label: 'Ichimoku Span A', category: 'Trend', hasPeriod: false, description: 'Leading Span A' },
  { id: 'ICHIMOKU_SENKOU_B', label: 'Ichimoku Span B', category: 'Trend', hasPeriod: true, defaultPeriod: 52, description: 'Leading Span B' },
  { id: 'PSAR', label: 'Parabolic SAR', category: 'Trend', hasPeriod: false, description: 'Parabolic Stop and Reverse' },

  // Momentum
  { id: 'RSI', label: 'RSI', category: 'Momentum', hasPeriod: true, defaultPeriod: 14, description: 'Relative Strength Index' },
  { id: 'MACD_LINE', label: 'MACD Line', category: 'Momentum', hasPeriod: false, description: 'MACD (12, 26, 9) Line' },
  { id: 'MACD_SIGNAL', label: 'MACD Signal', category: 'Momentum', hasPeriod: false, description: 'MACD Signal Line (9)' },
  { id: 'MACD_HIST', label: 'MACD Histogram', category: 'Momentum', hasPeriod: false, description: 'MACD Line - Signal' },
  { id: 'STOCH_K', label: 'Stochastic %K', category: 'Momentum', hasPeriod: true, defaultPeriod: 14, description: 'Fast %K Oscillator' },
  { id: 'STOCH_D', label: 'Stochastic %D', category: 'Momentum', hasPeriod: true, defaultPeriod: 14, description: '3-bar SMA of %K' },
  { id: 'STOCH_RSI_K', label: 'Stoch RSI %K', category: 'Momentum', hasPeriod: true, defaultPeriod: 14, description: 'Stochastic RSI %K' },
  { id: 'STOCH_RSI_D', label: 'Stoch RSI %D', category: 'Momentum', hasPeriod: true, defaultPeriod: 14, description: 'Stochastic RSI %D' },
  { id: 'CCI', label: 'CCI', category: 'Momentum', hasPeriod: true, defaultPeriod: 20, description: 'Commodity Channel Index' },
  { id: 'WILLR', label: 'Williams %R', category: 'Momentum', hasPeriod: true, defaultPeriod: 14, description: 'Williams Percent Range (-100 to 0)' },
  { id: 'ROC', label: 'ROC %', category: 'Momentum', hasPeriod: true, defaultPeriod: 12, description: 'Rate of Change %' },
  { id: 'MOM', label: 'Momentum', category: 'Momentum', hasPeriod: true, defaultPeriod: 10, description: 'Close - Close[n]' },
  { id: 'TRIX', label: 'TRIX', category: 'Momentum', hasPeriod: true, defaultPeriod: 15, description: 'Triple EMA % Rate of Change' },

  // Volatility & Channels
  { id: 'BB_UPPER', label: 'Bollinger Upper', category: 'Volatility', hasPeriod: true, defaultPeriod: 20, description: 'Upper Band (SMA + 2σ)' },
  { id: 'BB_MIDDLE', label: 'Bollinger Middle', category: 'Volatility', hasPeriod: true, defaultPeriod: 20, description: 'Middle Band (SMA)' },
  { id: 'BB_LOWER', label: 'Bollinger Lower', category: 'Volatility', hasPeriod: true, defaultPeriod: 20, description: 'Lower Band (SMA - 2σ)' },
  { id: 'BB_WIDTH', label: 'Bollinger Width %', category: 'Volatility', hasPeriod: true, defaultPeriod: 20, description: '(Upper - Lower) / Middle %' },
  { id: 'ATR', label: 'ATR', category: 'Volatility', hasPeriod: true, defaultPeriod: 14, description: 'Average True Range' },
  { id: 'KC_UPPER', label: 'Keltner Upper', category: 'Volatility', hasPeriod: true, defaultPeriod: 20, description: 'EMA + 2*ATR' },
  { id: 'KC_LOWER', label: 'Keltner Lower', category: 'Volatility', hasPeriod: true, defaultPeriod: 20, description: 'EMA - 2*ATR' },
  { id: 'DC_UPPER', label: 'Donchian Upper', category: 'Volatility', hasPeriod: true, defaultPeriod: 20, description: 'Highest High (prior n)' },
  { id: 'DC_LOWER', label: 'Donchian Lower', category: 'Volatility', hasPeriod: true, defaultPeriod: 20, description: 'Lowest Low (prior n)' },
  { id: 'STDDEV', label: 'Std Deviation', category: 'Volatility', hasPeriod: true, defaultPeriod: 20, description: 'Rolling Close StdDev' },
  { id: 'HV', label: 'Historical Volatility %', category: 'Volatility', hasPeriod: true, defaultPeriod: 20, description: 'Annualized log-return vol %' },

  // Volume & Money Flow
  { id: 'VOLUME', label: 'Volume', category: 'Volume', hasPeriod: false, description: 'Bar Volume' },
  { id: 'VOL_SMA', label: 'Volume SMA', category: 'Volume', hasPeriod: true, defaultPeriod: 20, description: 'Volume Simple Moving Average' },
  { id: 'VOL_EMA', label: 'Volume EMA', category: 'Volume', hasPeriod: true, defaultPeriod: 20, description: 'Volume Exponential Moving Average' },
  { id: 'RVOL', label: 'Relative Volume', category: 'Volume', hasPeriod: true, defaultPeriod: 20, description: 'Volume / SMA(Volume, n)' },
  { id: 'VOL_OSC', label: 'Volume Oscillator %', category: 'Volume', hasPeriod: false, description: '(VolEMA14 - VolEMA28) / VolEMA28 %' },
  { id: 'OBV', label: 'OBV', category: 'Volume', hasPeriod: false, description: 'On-Balance Volume' },
  { id: 'VWAP', label: 'VWAP', category: 'Volume', hasPeriod: true, defaultPeriod: 20, description: 'Rolling Volume Weighted Avg Price' },
  { id: 'CMF', label: 'CMF', category: 'Volume', hasPeriod: true, defaultPeriod: 20, description: 'Chaikin Money Flow' },
  { id: 'MFI', label: 'MFI', category: 'Volume', hasPeriod: true, defaultPeriod: 14, description: 'Money Flow Index' },
  { id: 'ADL', label: 'Accum/Dist Line', category: 'Volume', hasPeriod: false, description: 'Accumulation / Distribution Line' },
  { id: 'FORCE', label: 'Force Index', category: 'Volume', hasPeriod: true, defaultPeriod: 13, description: 'Elder Force Index EMA' },

  // Price Action
  { id: 'OPEN', label: 'Open', category: 'Price Action', hasPeriod: false, description: 'Opening price' },
  { id: 'HIGH', label: 'High', category: 'Price Action', hasPeriod: false, description: 'High price' },
  { id: 'LOW', label: 'Low', category: 'Price Action', hasPeriod: false, description: 'Low price' },
  { id: 'CLOSE', label: 'Close / LTP', category: 'Price Action', hasPeriod: false, description: 'Closing price' },
  { id: 'PREV_CLOSE', label: 'Previous Close', category: 'Price Action', hasPeriod: false, description: 'Previous bar close' },
  { id: 'CHANGE', label: 'Daily Change', category: 'Price Action', hasPeriod: false, description: 'Close - Prev Close' },
  { id: 'CHANGE_PCT', label: 'Change %', category: 'Price Action', hasPeriod: false, description: 'Percent daily change' },
  { id: 'HIGH_52W', label: '52W High', category: 'Price Action', hasPeriod: false, description: 'Rolling 252-bar High' },
  { id: 'LOW_52W', label: '52W Low', category: 'Price Action', hasPeriod: false, description: 'Rolling 252-bar Low' },
  { id: 'SUPPORT_S1', label: 'Support (S1)', category: 'Price Action', hasPeriod: false, description: 'Pivot S1 level' },
  { id: 'RESISTANCE_R1', label: 'Resistance (R1)', category: 'Price Action', hasPeriod: false, description: 'Pivot R1 level' },
  { id: 'GAP_UP', label: 'Gap Up (1/0)', category: 'Price Action', hasPeriod: false, description: 'Open > Prev High' },
  { id: 'GAP_DOWN', label: 'Gap Down (1/0)', category: 'Price Action', hasPeriod: false, description: 'Open < Prev Low' },
  { id: 'HIGHER_HIGH', label: 'Higher High (1/0)', category: 'Price Action', hasPeriod: false, description: 'High > Prev High' },
  { id: 'HIGHER_LOW', label: 'Higher Low (1/0)', category: 'Price Action', hasPeriod: false, description: 'Low > Prev Low' },
  { id: 'LOWER_HIGH', label: 'Lower High (1/0)', category: 'Price Action', hasPeriod: false, description: 'High < Prev High' },
  { id: 'LOWER_LOW', label: 'Lower Low (1/0)', category: 'Price Action', hasPeriod: false, description: 'Low < Prev Low' },

  // Candlestick Patterns (1 = detected, 0 = not detected)
  { id: 'PAT_BULL_ENGULFING', label: 'Bullish Engulfing', category: 'Candlestick', hasPeriod: false, description: 'Bullish reversal candle' },
  { id: 'PAT_BEAR_ENGULFING', label: 'Bearish Engulfing', category: 'Candlestick', hasPeriod: false, description: 'Bearish reversal candle' },
  { id: 'PAT_HAMMER', label: 'Hammer', category: 'Candlestick', hasPeriod: false, description: 'Long lower shadow reversal' },
  { id: 'PAT_INVERTED_HAMMER', label: 'Inverted Hammer', category: 'Candlestick', hasPeriod: false, description: 'Long upper shadow at low' },
  { id: 'PAT_SHOOTING_STAR', label: 'Shooting Star', category: 'Candlestick', hasPeriod: false, description: 'Long upper shadow bearish' },
  { id: 'PAT_MORNING_STAR', label: 'Morning Star', category: 'Candlestick', hasPeriod: false, description: '3-bar bullish reversal' },
  { id: 'PAT_EVENING_STAR', label: 'Evening Star', category: 'Candlestick', hasPeriod: false, description: '3-bar bearish reversal' },
  { id: 'PAT_DOJI', label: 'Doji', category: 'Candlestick', hasPeriod: false, description: 'Indecision small body' },
  { id: 'PAT_HARAMI', label: 'Harami', category: 'Candlestick', hasPeriod: false, description: 'Inside-body reversal' },
  { id: 'PAT_PIERCING', label: 'Piercing Pattern', category: 'Candlestick', hasPeriod: false, description: 'Bullish 2-bar piercing' },
  { id: 'PAT_DARK_CLOUD', label: 'Dark Cloud Cover', category: 'Candlestick', hasPeriod: false, description: 'Bearish 2-bar cover' },
  { id: 'PAT_THREE_SOLDIERS', label: 'Three White Soldiers', category: 'Candlestick', hasPeriod: false, description: '3 consecutive bullish closes' },
  { id: 'PAT_THREE_CROWS', label: 'Three Black Crows', category: 'Candlestick', hasPeriod: false, description: '3 consecutive bearish closes' },
  { id: 'PAT_MARUBOZU', label: 'Marubozu', category: 'Candlestick', hasPeriod: false, description: 'Minimal wick conviction bar' },

  // Fundamentals
  { id: 'EPS', label: 'EPS', category: 'Fundamental', hasPeriod: false, description: 'Earnings Per Share (NPR)' },
  { id: 'PE', label: 'P/E Ratio', category: 'Fundamental', hasPeriod: false, description: 'Price to Earnings' },
  { id: 'PB', label: 'P/B Ratio', category: 'Fundamental', hasPeriod: false, description: 'Price to Book' },
  { id: 'BVPS', label: 'BVPS', category: 'Fundamental', hasPeriod: false, description: 'Book Value Per Share' },
  { id: 'ROE', label: 'ROE %', category: 'Fundamental', hasPeriod: false, description: 'Return on Equity %' },
  { id: 'ROA', label: 'ROA %', category: 'Fundamental', hasPeriod: false, description: 'Return on Assets %' },
  { id: 'DIV_YIELD', label: 'Dividend Yield %', category: 'Fundamental', hasPeriod: false, description: 'Annual dividend yield %' },
  { id: 'REV_GROWTH', label: 'Revenue Growth %', category: 'Fundamental', hasPeriod: false, description: 'Recent quarterly revenue growth %' },
  { id: 'PROFIT_GROWTH', label: 'Net Profit Growth %', category: 'Fundamental', hasPeriod: false, description: 'Recent quarterly net profit growth %' },
  { id: 'DEBT_TO_EQUITY', label: 'Debt to Equity', category: 'Fundamental', hasPeriod: false, description: 'Leverage ratio' },
  { id: 'CURRENT_RATIO', label: 'Current Ratio', category: 'Fundamental', hasPeriod: false, description: 'Liquidity ratio (fixture)' },
  { id: 'MARKET_CAP', label: 'Market Cap (NPR B)', category: 'Fundamental', hasPeriod: false, description: 'Market capitalization in NPR billions' },
];

export const PATTERN_IDS = [
  'PAT_BULL_ENGULFING',
  'PAT_BEAR_ENGULFING',
  'PAT_HAMMER',
  'PAT_INVERTED_HAMMER',
  'PAT_SHOOTING_STAR',
  'PAT_MORNING_STAR',
  'PAT_EVENING_STAR',
  'PAT_DOJI',
  'PAT_HARAMI',
  'PAT_PIERCING',
  'PAT_DARK_CLOUD',
  'PAT_THREE_SOLDIERS',
  'PAT_THREE_CROWS',
  'PAT_MARUBOZU',
] as const;

export const PATTERN_LABELS: Record<string, string> = {
  PAT_BULL_ENGULFING: 'Bullish Engulfing',
  PAT_BEAR_ENGULFING: 'Bearish Engulfing',
  PAT_HAMMER: 'Hammer',
  PAT_INVERTED_HAMMER: 'Inverted Hammer',
  PAT_SHOOTING_STAR: 'Shooting Star',
  PAT_MORNING_STAR: 'Morning Star',
  PAT_EVENING_STAR: 'Evening Star',
  PAT_DOJI: 'Doji',
  PAT_HARAMI: 'Harami',
  PAT_PIERCING: 'Piercing Pattern',
  PAT_DARK_CLOUD: 'Dark Cloud Cover',
  PAT_THREE_SOLDIERS: 'Three White Soldiers',
  PAT_THREE_CROWS: 'Three Black Crows',
  PAT_MARUBOZU: 'Marubozu',
};

function sanitizePeriod(period: number, fallback: number): number {
  if (!Number.isFinite(period) || period < 1) return fallback;
  return Math.min(500, Math.floor(period));
}

function emptySeries(n: number): NumSeries {
  return new Array<number | null>(n).fill(null);
}

// --- Pure mathematical helpers returning bar-aligned arrays ---

export function smaArray(values: NumSeries, periodRaw: number): NumSeries {
  const period = sanitizePeriod(periodRaw, 20);
  const out = emptySeries(values.length);
  if (values.length < period) return out;
  for (let i = period - 1; i < values.length; i++) {
    let sum = 0;
    let valid = true;
    for (let j = i - period + 1; j <= i; j++) {
      const v = values[j];
      if (v === null || !Number.isFinite(v)) {
        valid = false;
        break;
      }
      sum += v;
    }
    if (valid) out[i] = sum / period;
  }
  return out;
}

export function emaArray(values: NumSeries, periodRaw: number): NumSeries {
  const period = sanitizePeriod(periodRaw, 20);
  const out = emptySeries(values.length);
  if (values.length < period) return out;
  const k = 2 / (period + 1);
  let start = -1;
  for (let i = 0; i <= values.length - period; i++) {
    let ok = true;
    let sum = 0;
    for (let j = i; j < i + period; j++) {
      const v = values[j];
      if (v === null || !Number.isFinite(v)) {
        ok = false;
        break;
      }
      sum += v;
    }
    if (ok) {
      start = i + period - 1;
      out[start] = sum / period;
      break;
    }
  }
  if (start === -1) return out;
  for (let i = start + 1; i < values.length; i++) {
    const v = values[i];
    const prev = out[i - 1];
    if (v !== null && prev !== null) {
      out[i] = v * k + prev * (1 - k);
    }
  }
  return out;
}

export function wmaArray(values: NumSeries, periodRaw: number): NumSeries {
  const period = sanitizePeriod(periodRaw, 20);
  const out = emptySeries(values.length);
  const denom = (period * (period + 1)) / 2;
  for (let i = period - 1; i < values.length; i++) {
    let sum = 0;
    let ok = true;
    for (let j = 0; j < period; j++) {
      const v = values[i - period + 1 + j];
      if (v === null) {
        ok = false;
        break;
      }
      sum += v * (j + 1);
    }
    if (ok) out[i] = sum / denom;
  }
  return out;
}

export function vwmaArray(bars: OhlcBar[], periodRaw: number): NumSeries {
  const period = sanitizePeriod(periodRaw, 20);
  const out = emptySeries(bars.length);
  for (let i = period - 1; i < bars.length; i++) {
    let pv = 0;
    let vol = 0;
    for (let j = i - period + 1; j <= i; j++) {
      pv += bars[j].close * bars[j].volume;
      vol += bars[j].volume;
    }
    out[i] = vol > 0 ? pv / vol : bars[i].close;
  }
  return out;
}

export function hmaArray(values: NumSeries, periodRaw: number): NumSeries {
  const period = Math.max(2, sanitizePeriod(periodRaw, 20));
  const half = Math.max(1, Math.floor(period / 2));
  const sqrtP = Math.max(1, Math.round(Math.sqrt(period)));
  const wHalf = wmaArray(values, half);
  const wFull = wmaArray(values, period);
  const diff: NumSeries = values.map((_, i) =>
    wHalf[i] !== null && wFull[i] !== null ? 2 * wHalf[i]! - wFull[i]! : null,
  );
  return wmaArray(diff, sqrtP);
}

export function rsiArray(closes: number[], periodRaw: number): NumSeries {
  const period = sanitizePeriod(periodRaw, 14);
  const out = emptySeries(closes.length);
  if (closes.length <= period) return out;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gains += d;
    else losses -= d;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  out[period] = avgLoss === 0 ? (avgGain === 0 ? 50 : 100) : 100 - 100 / (1 + avgGain / avgLoss);
  for (let i = period + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    avgGain = (avgGain * (period - 1) + Math.max(d, 0)) / period;
    avgLoss = (avgLoss * (period - 1) + Math.max(-d, 0)) / period;
    out[i] = avgLoss === 0 ? (avgGain === 0 ? 50 : 100) : 100 - 100 / (1 + avgGain / avgLoss);
  }
  return out;
}

export function macdArrays(closes: number[], fast = 12, slow = 26, sigP = 9) {
  const f = emaArray(closes, fast);
  const s = emaArray(closes, slow);
  const line: NumSeries = closes.map((_, i) => (f[i] !== null && s[i] !== null ? f[i]! - s[i]! : null));
  const signal = emaArray(line, sigP);
  const hist: NumSeries = closes.map((_, i) => (line[i] !== null && signal[i] !== null ? line[i]! - signal[i]! : null));
  return { line, signal, hist };
}

export function stddevArray(values: NumSeries, periodRaw: number): NumSeries {
  const period = sanitizePeriod(periodRaw, 20);
  const out = emptySeries(values.length);
  for (let i = period - 1; i < values.length; i++) {
    let sum = 0;
    let ok = true;
    for (let j = i - period + 1; j <= i; j++) {
      if (values[j] === null) {
        ok = false;
        break;
      }
      sum += values[j]!;
    }
    if (!ok) continue;
    const mean = sum / period;
    let varSum = 0;
    for (let j = i - period + 1; j <= i; j++) varSum += (values[j]! - mean) ** 2;
    out[i] = Math.sqrt(varSum / period);
  }
  return out;
}

export function bollingerArrays(closes: number[], periodRaw = 20, mult = 2) {
  const mid = smaArray(closes, periodRaw);
  const sd = stddevArray(closes, periodRaw);
  const upper: NumSeries = closes.map((_, i) => (mid[i] !== null && sd[i] !== null ? mid[i]! + mult * sd[i]! : null));
  const lower: NumSeries = closes.map((_, i) => (mid[i] !== null && sd[i] !== null ? mid[i]! - mult * sd[i]! : null));
  const width: NumSeries = closes.map((_, i) =>
    mid[i] && upper[i] !== null && lower[i] !== null ? ((upper[i]! - lower[i]!) / mid[i]!) * 100 : null,
  );
  return { upper, middle: mid, lower, width };
}

export function atrArray(bars: OhlcBar[], periodRaw = 14): NumSeries {
  const period = sanitizePeriod(periodRaw, 14);
  const out = emptySeries(bars.length);
  if (bars.length <= period) return out;
  const tr: number[] = bars.map((b, i) => {
    if (i === 0) return b.high - b.low;
    const prev = bars[i - 1].close;
    return Math.max(b.high - b.low, Math.abs(b.high - prev), Math.abs(b.low - prev));
  });
  let atr = tr.slice(1, period + 1).reduce((a, b) => a + b, 0) / period;
  out[period] = atr;
  for (let i = period + 1; i < bars.length; i++) {
    atr = (atr * (period - 1) + tr[i]) / period;
    out[i] = atr;
  }
  return out;
}

export function stochasticArrays(bars: OhlcBar[], kPeriodRaw = 14, dPeriodRaw = 3) {
  const kPeriod = sanitizePeriod(kPeriodRaw, 14);
  const dPeriod = sanitizePeriod(dPeriodRaw, 3);
  const k = emptySeries(bars.length);
  for (let i = kPeriod - 1; i < bars.length; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - kPeriod + 1; j <= i; j++) {
      hi = Math.max(hi, bars[j].high);
      lo = Math.min(lo, bars[j].low);
    }
    const denom = hi - lo;
    k[i] = denom === 0 ? 50 : ((bars[i].close - lo) / denom) * 100;
  }
  const d = smaArray(k, dPeriod);
  return { k, d };
}

export function stochRsiArrays(closes: number[], periodRaw = 14) {
  const period = sanitizePeriod(periodRaw, 14);
  const rsi = rsiArray(closes, period);
  const k = emptySeries(closes.length);
  for (let i = period - 1; i < closes.length; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    let ok = true;
    for (let j = i - period + 1; j <= i; j++) {
      if (rsi[j] === null) {
        ok = false;
        break;
      }
      hi = Math.max(hi, rsi[j]!);
      lo = Math.min(lo, rsi[j]!);
    }
    if (!ok) continue;
    const denom = hi - lo;
    k[i] = denom === 0 ? 50 : ((rsi[i]! - lo) / denom) * 100;
  }
  const d = smaArray(k, 3);
  return { k, d };
}

export function cciArray(bars: OhlcBar[], periodRaw = 20): NumSeries {
  const period = sanitizePeriod(periodRaw, 20);
  const out = emptySeries(bars.length);
  const tp = bars.map((b) => (b.high + b.low + b.close) / 3);
  for (let i = period - 1; i < bars.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += tp[j];
    const mean = sum / period;
    let md = 0;
    for (let j = i - period + 1; j <= i; j++) md += Math.abs(tp[j] - mean);
    md /= period;
    out[i] = md === 0 ? 0 : (tp[i] - mean) / (0.015 * md);
  }
  return out;
}

export function williamsRArray(bars: OhlcBar[], periodRaw = 14): NumSeries {
  const period = sanitizePeriod(periodRaw, 14);
  const out = emptySeries(bars.length);
  for (let i = period - 1; i < bars.length; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      hi = Math.max(hi, bars[j].high);
      lo = Math.min(lo, bars[j].low);
    }
    const denom = hi - lo;
    out[i] = denom === 0 ? -50 : ((hi - bars[i].close) / denom) * -100;
  }
  return out;
}

export function rocArray(closes: number[], periodRaw = 12): NumSeries {
  const period = sanitizePeriod(periodRaw, 12);
  const out = emptySeries(closes.length);
  for (let i = period; i < closes.length; i++) {
    const prev = closes[i - period];
    out[i] = prev !== 0 ? ((closes[i] - prev) / prev) * 100 : null;
  }
  return out;
}

export function momentumArray(closes: number[], periodRaw = 10): NumSeries {
  const period = sanitizePeriod(periodRaw, 10);
  const out = emptySeries(closes.length);
  for (let i = period; i < closes.length; i++) out[i] = closes[i] - closes[i - period];
  return out;
}

export function trixArray(closes: number[], periodRaw = 15): NumSeries {
  const e1 = emaArray(closes, periodRaw);
  const e2 = emaArray(e1, periodRaw);
  const e3 = emaArray(e2, periodRaw);
  const out = emptySeries(closes.length);
  for (let i = 1; i < closes.length; i++) {
    if (e3[i] !== null && e3[i - 1] !== null && e3[i - 1]! !== 0) {
      out[i] = ((e3[i]! - e3[i - 1]!) / e3[i - 1]!) * 100;
    }
  }
  return out;
}

export function adxArrays(bars: OhlcBar[], periodRaw = 14) {
  const period = sanitizePeriod(periodRaw, 14);
  const n = bars.length;
  const adx = emptySeries(n);
  const diPlus = emptySeries(n);
  const diMinus = emptySeries(n);
  if (n <= period * 2) return { adx, diPlus, diMinus };

  const tr = new Array<number>(n).fill(0);
  const pdm = new Array<number>(n).fill(0);
  const mdm = new Array<number>(n).fill(0);
  for (let i = 1; i < n; i++) {
    tr[i] = Math.max(
      bars[i].high - bars[i].low,
      Math.abs(bars[i].high - bars[i - 1].close),
      Math.abs(bars[i].low - bars[i - 1].close),
    );
    const up = bars[i].high - bars[i - 1].high;
    const dn = bars[i - 1].low - bars[i].low;
    pdm[i] = up > dn && up > 0 ? up : 0;
    mdm[i] = dn > up && dn > 0 ? dn : 0;
  }

  let sTr = tr.slice(1, period + 1).reduce((a, b) => a + b, 0);
  let sP = pdm.slice(1, period + 1).reduce((a, b) => a + b, 0);
  let sM = mdm.slice(1, period + 1).reduce((a, b) => a + b, 0);
  const dx = emptySeries(n);
  for (let i = period; i < n; i++) {
    if (i > period) {
      sTr = sTr - sTr / period + tr[i];
      sP = sP - sP / period + pdm[i];
      sM = sM - sM / period + mdm[i];
    }
    const p = sTr > 0 ? (sP / sTr) * 100 : 0;
    const m = sTr > 0 ? (sM / sTr) * 100 : 0;
    diPlus[i] = p;
    diMinus[i] = m;
    const sum = p + m;
    dx[i] = sum > 0 ? (Math.abs(p - m) / sum) * 100 : 0;
  }

  const adxStart = period * 2 - 1;
  let sumDx = 0;
  for (let i = period; i <= adxStart; i++) sumDx += dx[i] ?? 0;
  let curAdx = sumDx / period;
  adx[adxStart] = curAdx;
  for (let i = adxStart + 1; i < n; i++) {
    curAdx = (curAdx * (period - 1) + (dx[i] ?? 0)) / period;
    adx[i] = curAdx;
  }
  return { adx, diPlus, diMinus };
}

export function aroonArrays(bars: OhlcBar[], periodRaw = 25) {
  const period = sanitizePeriod(periodRaw, 25);
  const up = emptySeries(bars.length);
  const down = emptySeries(bars.length);
  for (let i = period; i < bars.length; i++) {
    let hiIdx = i - period;
    let loIdx = i - period;
    for (let j = i - period; j <= i; j++) {
      if (bars[j].high >= bars[hiIdx].high) hiIdx = j;
      if (bars[j].low <= bars[loIdx].low) loIdx = j;
    }
    up[i] = ((period - (i - hiIdx)) / period) * 100;
    down[i] = ((period - (i - loIdx)) / period) * 100;
  }
  return { up, down };
}

export function supertrendArrays(bars: OhlcBar[], periodRaw = 10, mult = 3) {
  const atr = atrArray(bars, periodRaw);
  const n = bars.length;
  const line = emptySeries(n);
  const dir = emptySeries(n); // 1 bullish, -1 bearish
  let prevUpper = 0;
  let prevLower = 0;
  let prevDir = 1;
  let started = false;

  for (let i = 0; i < n; i++) {
    const a = atr[i];
    if (a === null) continue;
    const hl2 = (bars[i].high + bars[i].low) / 2;
    const basicUpper = hl2 + mult * a;
    const basicLower = hl2 - mult * a;
    if (!started) {
      prevUpper = basicUpper;
      prevLower = basicLower;
      prevDir = bars[i].close >= hl2 ? 1 : -1;
      line[i] = prevDir === 1 ? prevLower : prevUpper;
      dir[i] = prevDir;
      started = true;
      continue;
    }
    const finalUpper = basicUpper < prevUpper || bars[i - 1].close > prevUpper ? basicUpper : prevUpper;
    const finalLower = basicLower > prevLower || bars[i - 1].close < prevLower ? basicLower : prevLower;
    let curDir = prevDir;
    if (prevDir === 1 && bars[i].close < finalLower) curDir = -1;
    else if (prevDir === -1 && bars[i].close > finalUpper) curDir = 1;
    line[i] = curDir === 1 ? finalLower : finalUpper;
    dir[i] = curDir;
    prevUpper = finalUpper;
    prevLower = finalLower;
    prevDir = curDir;
  }
  return { line, dir };
}

function midpointSeries(bars: OhlcBar[], periodRaw: number): NumSeries {
  const period = sanitizePeriod(periodRaw, 9);
  const out = emptySeries(bars.length);
  for (let i = period - 1; i < bars.length; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      hi = Math.max(hi, bars[j].high);
      lo = Math.min(lo, bars[j].low);
    }
    out[i] = (hi + lo) / 2;
  }
  return out;
}

export function psarArray(bars: OhlcBar[], step = 0.02, maxStep = 0.2): NumSeries {
  const n = bars.length;
  const out = emptySeries(n);
  if (n < 2) return out;
  let bull = bars[1].close >= bars[0].close;
  let sar = bull ? bars[0].low : bars[0].high;
  let ep = bull ? bars[0].high : bars[0].low;
  let af = step;
  out[0] = sar;
  for (let i = 1; i < n; i++) {
    sar = sar + af * (ep - sar);
    if (bull) {
      if (bars[i].low < sar) {
        bull = false;
        sar = ep;
        ep = bars[i].low;
        af = step;
      } else {
        sar = Math.min(sar, bars[i - 1].low, i >= 2 ? bars[i - 2].low : bars[i - 1].low);
        if (bars[i].high > ep) {
          ep = bars[i].high;
          af = Math.min(maxStep, af + step);
        }
      }
    } else if (bars[i].high > sar) {
      bull = true;
      sar = ep;
      ep = bars[i].high;
      af = step;
    } else {
      sar = Math.max(sar, bars[i - 1].high, i >= 2 ? bars[i - 2].high : bars[i - 1].high);
      if (bars[i].low < ep) {
        ep = bars[i].low;
        af = Math.min(maxStep, af + step);
      }
    }
    out[i] = sar;
  }
  return out;
}

export function obvArray(bars: OhlcBar[]): NumSeries {
  const out = emptySeries(bars.length);
  if (!bars.length) return out;
  let val = 0;
  out[0] = 0;
  for (let i = 1; i < bars.length; i++) {
    if (bars[i].close > bars[i - 1].close) val += bars[i].volume;
    else if (bars[i].close < bars[i - 1].close) val -= bars[i].volume;
    out[i] = val;
  }
  return out;
}

export function adlArray(bars: OhlcBar[]): NumSeries {
  const out = emptySeries(bars.length);
  let val = 0;
  for (let i = 0; i < bars.length; i++) {
    const range = bars[i].high - bars[i].low;
    const mfm = range === 0 ? 0 : ((bars[i].close - bars[i].low) - (bars[i].high - bars[i].close)) / range;
    val += mfm * bars[i].volume;
    out[i] = val;
  }
  return out;
}

export function cmfArray(bars: OhlcBar[], periodRaw = 20): NumSeries {
  const period = sanitizePeriod(periodRaw, 20);
  const out = emptySeries(bars.length);
  const mfv = bars.map((b) => {
    const range = b.high - b.low;
    const mfm = range === 0 ? 0 : ((b.close - b.low) - (b.high - b.close)) / range;
    return mfm * b.volume;
  });
  for (let i = period - 1; i < bars.length; i++) {
    let mfvSum = 0;
    let volSum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      mfvSum += mfv[j];
      volSum += bars[j].volume;
    }
    out[i] = volSum > 0 ? mfvSum / volSum : 0;
  }
  return out;
}

export function mfiArray(bars: OhlcBar[], periodRaw = 14): NumSeries {
  const period = sanitizePeriod(periodRaw, 14);
  const out = emptySeries(bars.length);
  if (bars.length <= period) return out;
  const tp = bars.map((b) => (b.high + b.low + b.close) / 3);
  for (let i = period; i < bars.length; i++) {
    let pos = 0;
    let neg = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const flow = tp[j] * bars[j].volume;
      if (tp[j] > tp[j - 1]) pos += flow;
      else if (tp[j] < tp[j - 1]) neg += flow;
    }
    out[i] = neg === 0 ? (pos === 0 ? 50 : 100) : 100 - 100 / (1 + pos / neg);
  }
  return out;
}

export function vwapArray(bars: OhlcBar[], periodRaw = 20): NumSeries {
  const period = sanitizePeriod(periodRaw, 20);
  const out = emptySeries(bars.length);
  for (let i = period - 1; i < bars.length; i++) {
    let pv = 0;
    let vol = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const tp = (bars[j].high + bars[j].low + bars[j].close) / 3;
      pv += tp * bars[j].volume;
      vol += bars[j].volume;
    }
    out[i] = vol > 0 ? pv / vol : bars[i].close;
  }
  return out;
}

export function historicalVolatilityArray(closes: number[], periodRaw = 20): NumSeries {
  const period = sanitizePeriod(periodRaw, 20);
  const logRet: NumSeries = emptySeries(closes.length);
  for (let i = 1; i < closes.length; i++) {
    if (closes[i - 1] > 0 && closes[i] > 0) logRet[i] = Math.log(closes[i] / closes[i - 1]);
  }
  const sd = stddevArray(logRet, period);
  return sd.map((v) => (v !== null ? v * Math.sqrt(252) * 100 : null));
}

export function forceIndexArray(bars: OhlcBar[], periodRaw = 13): NumSeries {
  const raw: NumSeries = emptySeries(bars.length);
  for (let i = 1; i < bars.length; i++) raw[i] = (bars[i].close - bars[i - 1].close) * bars[i].volume;
  return emaArray(raw, periodRaw);
}

export function donchianArrays(bars: OhlcBar[], periodRaw = 20) {
  const period = sanitizePeriod(periodRaw, 20);
  const upper = emptySeries(bars.length);
  const lower = emptySeries(bars.length);
  for (let i = period; i < bars.length; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - period; j < i; j++) {
      hi = Math.max(hi, bars[j].high);
      lo = Math.min(lo, bars[j].low);
    }
    upper[i] = hi;
    lower[i] = lo;
  }
  return { upper, lower };
}

export function detectCandlestickPatternSeries(bars: OhlcBar[], patternId: string): NumSeries {
  const out = new Array<number | null>(bars.length).fill(0);
  for (let i = 0; i < bars.length; i++) {
    const c = bars[i];
    const body = Math.abs(c.close - c.open);
    const range = Math.max(0.0001, c.high - c.low);
    const upperWick = c.high - Math.max(c.open, c.close);
    const lowerWick = Math.min(c.open, c.close) - c.low;
    const p1 = i >= 1 ? bars[i - 1] : null;
    const p2 = i >= 2 ? bars[i - 2] : null;

    switch (patternId) {
      case 'PAT_DOJI':
        out[i] = body / range <= 0.12 ? 1 : 0;
        break;
      case 'PAT_HAMMER':
        out[i] = lowerWick >= body * 2 && upperWick <= body * 0.6 && body > 0 ? 1 : 0;
        break;
      case 'PAT_INVERTED_HAMMER':
        out[i] = upperWick >= body * 2 && lowerWick <= body * 0.6 && c.close >= c.open ? 1 : 0;
        break;
      case 'PAT_SHOOTING_STAR':
        out[i] = upperWick >= body * 2 && lowerWick <= body * 0.6 && c.close < c.open ? 1 : 0;
        break;
      case 'PAT_MARUBOZU':
        out[i] = body / range >= 0.85 ? 1 : 0;
        break;
      case 'PAT_BULL_ENGULFING':
        out[i] =
          p1 && p1.close < p1.open && c.close > c.open && c.open <= p1.close && c.close >= p1.open ? 1 : 0;
        break;
      case 'PAT_BEAR_ENGULFING':
        out[i] =
          p1 && p1.close > p1.open && c.close < c.open && c.open >= p1.close && c.close <= p1.open ? 1 : 0;
        break;
      case 'PAT_HARAMI':
        out[i] =
          p1 &&
          Math.max(c.open, c.close) <= Math.max(p1.open, p1.close) &&
          Math.min(c.open, c.close) >= Math.min(p1.open, p1.close) &&
          body < Math.abs(p1.close - p1.open) * 0.7
            ? 1
            : 0;
        break;
      case 'PAT_PIERCING':
        out[i] =
          p1 && p1.close < p1.open && c.close > c.open && c.open < p1.close && c.close > (p1.open + p1.close) / 2
            ? 1
            : 0;
        break;
      case 'PAT_DARK_CLOUD':
        out[i] =
          p1 && p1.close > p1.open && c.close < c.open && c.open > p1.close && c.close < (p1.open + p1.close) / 2
            ? 1
            : 0;
        break;
      case 'PAT_MORNING_STAR':
        out[i] =
          p1 &&
          p2 &&
          p2.close < p2.open &&
          Math.abs(p1.close - p1.open) < Math.abs(p2.close - p2.open) * 0.45 &&
          c.close > c.open &&
          c.close > (p2.open + p2.close) / 2
            ? 1
            : 0;
        break;
      case 'PAT_EVENING_STAR':
        out[i] =
          p1 &&
          p2 &&
          p2.close > p2.open &&
          Math.abs(p1.close - p1.open) < Math.abs(p2.close - p2.open) * 0.45 &&
          c.close < c.open &&
          c.close < (p2.open + p2.close) / 2
            ? 1
            : 0;
        break;
      case 'PAT_THREE_SOLDIERS':
        out[i] =
          p1 &&
          p2 &&
          p2.close > p2.open &&
          p1.close > p1.open &&
          c.close > c.open &&
          p1.close > p2.close &&
          c.close > p1.close
            ? 1
            : 0;
        break;
      case 'PAT_THREE_CROWS':
        out[i] =
          p1 &&
          p2 &&
          p2.close < p2.open &&
          p1.close < p1.open &&
          c.close < c.open &&
          p1.close < p2.close &&
          c.close < p1.close
            ? 1
            : 0;
        break;
      default:
        out[i] = 0;
    }
  }
  return out;
}

export function deriveFundamentalsMap(stock: StockSecurity): Record<string, number> {
  const f = stock.fundamentals;
  const q = f.quarters;
  const revGrowth =
    q.length >= 2 && q[q.length - 2].revenue > 0
      ? ((q[q.length - 1].revenue - q[q.length - 2].revenue) / q[q.length - 2].revenue) * 100
      : 0;
  const npGrowth =
    q.length >= 2 && Math.abs(q[q.length - 2].netProfit) > 0
      ? ((q[q.length - 1].netProfit - q[q.length - 2].netProfit) / Math.abs(q[q.length - 2].netProfit)) * 100
      : 0;
  const currentRatio = Number((1.15 + Math.max(0, 1.5 - f.debtToEquity * 0.25)).toFixed(2));
  return {
    EPS: f.eps,
    PE: f.peRatio,
    PB: f.pbRatio,
    BVPS: f.bvps,
    ROE: f.roe,
    ROA: f.roa,
    DIV_YIELD: f.dividendYield,
    REV_GROWTH: Number(revGrowth.toFixed(2)),
    PROFIT_GROWTH: Number(npGrowth.toFixed(2)),
    DEBT_TO_EQUITY: f.debtToEquity,
    CURRENT_RATIO: currentRatio,
    MARKET_CAP: f.marketCap,
  };
}

/**
 * Memoized series cache per security/timeframe so shared indicators are computed once.
 */
export class SecurityIndicatorContext {
  readonly bars: OhlcBar[];
  readonly closes: number[];
  readonly volumes: number[];
  readonly stock?: StockSecurity;
  private readonly cache = new Map<string, NumSeries>();

  constructor(bars: OhlcBar[], stock?: StockSecurity) {
    this.bars = bars;
    this.closes = bars.map((b) => b.close);
    this.volumes = bars.map((b) => b.volume);
    this.stock = stock;
  }

  getSeries(rawId: string, periodRaw?: number): NumSeries {
    const id = rawId.toUpperCase();
    const period = periodRaw !== undefined ? sanitizePeriod(periodRaw, 14) : undefined;
    const key = period !== undefined ? `${id}:${period}` : id;
    const hit = this.cache.get(key);
    if (hit) return hit;

    const bars = this.bars;
    const n = bars.length;
    let computed: NumSeries;

    switch (id) {
      case 'OPEN':
        computed = bars.map((b) => b.open);
        break;
      case 'HIGH':
      case 'DAY_HIGH':
        computed = bars.map((b) => b.high);
        break;
      case 'LOW':
      case 'DAY_LOW':
        computed = bars.map((b) => b.low);
        break;
      case 'CLOSE':
      case 'LTP':
        computed = this.closes;
        break;
      case 'PREV_CLOSE':
        computed = bars.map((_, i) => (i > 0 ? bars[i - 1].close : null));
        break;
      case 'CHANGE':
        computed = bars.map((b, i) => (i > 0 ? b.close - bars[i - 1].close : null));
        break;
      case 'CHANGE_PCT':
        computed = bars.map((b, i) =>
          i > 0 && bars[i - 1].close !== 0 ? ((b.close - bars[i - 1].close) / bars[i - 1].close) * 100 : null,
        );
        break;
      case 'HIGH_52W': {
        computed = emptySeries(n);
        for (let i = 0; i < n; i++) {
          let hi = -Infinity;
          for (let j = Math.max(0, i - 251); j <= i; j++) hi = Math.max(hi, bars[j].high);
          computed[i] = hi;
        }
        break;
      }
      case 'LOW_52W': {
        computed = emptySeries(n);
        for (let i = 0; i < n; i++) {
          let lo = Infinity;
          for (let j = Math.max(0, i - 251); j <= i; j++) lo = Math.min(lo, bars[j].low);
          computed[i] = lo;
        }
        break;
      }
      case 'SUPPORT_S1':
        computed = bars.map((b) => {
          const p = (b.high + b.low + b.close) / 3;
          return 2 * p - b.high;
        });
        break;
      case 'RESISTANCE_R1':
        computed = bars.map((b) => {
          const p = (b.high + b.low + b.close) / 3;
          return 2 * p - b.low;
        });
        break;
      case 'GAP_UP':
        computed = bars.map((b, i) => (i > 0 && b.open > bars[i - 1].high ? 1 : 0));
        break;
      case 'GAP_DOWN':
        computed = bars.map((b, i) => (i > 0 && b.open < bars[i - 1].low ? 1 : 0));
        break;
      case 'HIGHER_HIGH':
        computed = bars.map((b, i) => (i > 0 && b.high > bars[i - 1].high ? 1 : 0));
        break;
      case 'HIGHER_LOW':
        computed = bars.map((b, i) => (i > 0 && b.low > bars[i - 1].low ? 1 : 0));
        break;
      case 'LOWER_HIGH':
        computed = bars.map((b, i) => (i > 0 && b.high < bars[i - 1].high ? 1 : 0));
        break;
      case 'LOWER_LOW':
        computed = bars.map((b, i) => (i > 0 && b.low < bars[i - 1].low ? 1 : 0));
        break;
      case 'VOLUME':
        computed = this.volumes;
        break;
      case 'SMA':
        computed = smaArray(this.closes, period ?? 20);
        break;
      case 'EMA':
        computed = emaArray(this.closes, period ?? 20);
        break;
      case 'WMA':
        computed = wmaArray(this.closes, period ?? 20);
        break;
      case 'VWMA':
        computed = vwmaArray(bars, period ?? 20);
        break;
      case 'HMA':
        computed = hmaArray(this.closes, period ?? 20);
        break;
      case 'RSI':
        computed = rsiArray(this.closes, period ?? 14);
        break;
      case 'MACD_LINE':
      case 'MACD':
        computed = macdArrays(this.closes).line;
        break;
      case 'MACD_SIGNAL':
        computed = macdArrays(this.closes).signal;
        break;
      case 'MACD_HIST':
        computed = macdArrays(this.closes).hist;
        break;
      case 'STOCH_K':
        computed = stochasticArrays(bars, period ?? 14).k;
        break;
      case 'STOCH_D':
        computed = stochasticArrays(bars, period ?? 14).d;
        break;
      case 'STOCH_RSI_K':
        computed = stochRsiArrays(this.closes, period ?? 14).k;
        break;
      case 'STOCH_RSI_D':
        computed = stochRsiArrays(this.closes, period ?? 14).d;
        break;
      case 'CCI':
        computed = cciArray(bars, period ?? 20);
        break;
      case 'WILLR':
        computed = williamsRArray(bars, period ?? 14);
        break;
      case 'ROC':
        computed = rocArray(this.closes, period ?? 12);
        break;
      case 'MOM':
      case 'MOMENTUM':
        computed = momentumArray(this.closes, period ?? 10);
        break;
      case 'TRIX':
        computed = trixArray(this.closes, period ?? 15);
        break;
      case 'ADX':
        computed = adxArrays(bars, period ?? 14).adx;
        break;
      case 'DI_PLUS':
        computed = adxArrays(bars, period ?? 14).diPlus;
        break;
      case 'DI_MINUS':
        computed = adxArrays(bars, period ?? 14).diMinus;
        break;
      case 'AROON_UP':
        computed = aroonArrays(bars, period ?? 25).up;
        break;
      case 'AROON_DOWN':
        computed = aroonArrays(bars, period ?? 25).down;
        break;
      case 'SUPERTREND':
        computed = supertrendArrays(bars, period ?? 10).line;
        break;
      case 'SUPERTREND_DIR':
        computed = supertrendArrays(bars, period ?? 10).dir;
        break;
      case 'ICHIMOKU_TENKAN':
        computed = midpointSeries(bars, period ?? 9);
        break;
      case 'ICHIMOKU_KIJUN':
        computed = midpointSeries(bars, period ?? 26);
        break;
      case 'ICHIMOKU_SENKOU_A': {
        const t = midpointSeries(bars, 9);
        const k = midpointSeries(bars, 26);
        computed = bars.map((_, i) => (t[i] !== null && k[i] !== null ? (t[i]! + k[i]!) / 2 : null));
        break;
      }
      case 'ICHIMOKU_SENKOU_B':
        computed = midpointSeries(bars, period ?? 52);
        break;
      case 'PSAR':
        computed = psarArray(bars);
        break;
      case 'BB_UPPER':
        computed = bollingerArrays(this.closes, period ?? 20).upper;
        break;
      case 'BB_MIDDLE':
        computed = bollingerArrays(this.closes, period ?? 20).middle;
        break;
      case 'BB_LOWER':
        computed = bollingerArrays(this.closes, period ?? 20).lower;
        break;
      case 'BB_WIDTH':
        computed = bollingerArrays(this.closes, period ?? 20).width;
        break;
      case 'ATR':
        computed = atrArray(bars, period ?? 14);
        break;
      case 'KC_UPPER': {
        const e = emaArray(this.closes, period ?? 20);
        const a = atrArray(bars, 14);
        computed = bars.map((_, i) => (e[i] !== null && a[i] !== null ? e[i]! + 2 * a[i]! : null));
        break;
      }
      case 'KC_LOWER': {
        const e = emaArray(this.closes, period ?? 20);
        const a = atrArray(bars, 14);
        computed = bars.map((_, i) => (e[i] !== null && a[i] !== null ? e[i]! - 2 * a[i]! : null));
        break;
      }
      case 'DC_UPPER':
        computed = donchianArrays(bars, period ?? 20).upper;
        break;
      case 'DC_LOWER':
        computed = donchianArrays(bars, period ?? 20).lower;
        break;
      case 'STDDEV':
        computed = stddevArray(this.closes, period ?? 20);
        break;
      case 'HV':
        computed = historicalVolatilityArray(this.closes, period ?? 20);
        break;
      case 'VOL_SMA':
        computed = smaArray(this.volumes, period ?? 20);
        break;
      case 'VOL_EMA':
        computed = emaArray(this.volumes, period ?? 20);
        break;
      case 'RVOL':
      case 'RELATIVE_VOLUME': {
        const vSma = smaArray(this.volumes, period ?? 20);
        computed = this.volumes.map((v, i) => (vSma[i] && vSma[i]! > 0 ? v / vSma[i]! : null));
        break;
      }
      case 'VOL_OSC': {
        const fast = emaArray(this.volumes, 14);
        const slow = emaArray(this.volumes, 28);
        computed = this.volumes.map((_, i) =>
          fast[i] !== null && slow[i] && slow[i]! > 0 ? ((fast[i]! - slow[i]!) / slow[i]!) * 100 : null,
        );
        break;
      }
      case 'OBV':
        computed = obvArray(bars);
        break;
      case 'VWAP':
        computed = vwapArray(bars, period ?? 20);
        break;
      case 'CMF':
        computed = cmfArray(bars, period ?? 20);
        break;
      case 'MFI':
        computed = mfiArray(bars, period ?? 14);
        break;
      case 'ADL':
        computed = adlArray(bars);
        break;
      case 'FORCE':
        computed = forceIndexArray(bars, period ?? 13);
        break;
      default: {
        if (id.startsWith('PAT_')) {
          computed = detectCandlestickPatternSeries(bars, id);
        } else if (this.stock) {
          const fm = deriveFundamentalsMap(this.stock);
          const fVal = fm[id];
          computed = fVal !== undefined ? new Array<number | null>(n).fill(fVal) : emptySeries(n);
        } else {
          computed = emptySeries(n);
        }
      }
    }

    this.cache.set(key, computed);
    return computed;
  }

  getValueAt(id: string, period: number | undefined, index: number): number | null {
    if (index < 0 || index >= this.bars.length) return null;
    return this.getSeries(id, period)[index] ?? null;
  }

  getDetectedPatternsAt(index: number): string[] {
    return PATTERN_IDS.filter((pid) => this.getValueAt(pid, undefined, index) === 1).map(
      (pid) => PATTERN_LABELS[pid],
    );
  }
}
