import type { OhlcBar, StockSecurity } from '../types/market';
import type { ScannerTimeframe } from '../types/scanner';
import { compileSafeExpression } from './expressionParser.ts';
import {
  SecurityIndicatorContext,
  type NumSeries,
  adlArray,
  adxArrays,
  aroonArrays,
  atrArray,
  bollingerArrays,
  cciArray,
  cmfArray,
  detectCandlestickPatternSeries,
  donchianArrays,
  emaArray,
  forceIndexArray,
  historicalVolatilityArray,
  hmaArray,
  mfiArray,
  momentumArray,
  obvArray,
  psarArray,
  rocArray,
  rsiArray,
  smaArray,
  stddevArray,
  stochRsiArrays,
  stochasticArrays,
  supertrendArrays,
  trixArray,
  vwapArray,
  vwmaArray,
  williamsRArray,
  wmaArray,
  macdArrays,
} from './scannerIndicators.ts';

export type UniversalCategory =
  | 'Moving Averages'
  | 'Trend Indicators'
  | 'Momentum Indicators'
  | 'Oscillators'
  | 'Volatility Indicators'
  | 'Volume Indicators'
  | 'Market Strength'
  | 'Support & Resistance'
  | 'Price Action'
  | 'Candlestick Patterns'
  | 'Chart Patterns'
  | 'Fibonacci Studies'
  | 'Gann Studies'
  | 'Elliott Wave Studies'
  | 'Statistical Indicators'
  | 'Cycle Indicators'
  | 'Market Breadth'
  | 'Volume Profile'
  | 'Market Structure'
  | 'Custom Indicators';

export const UNIVERSAL_CATEGORIES: UniversalCategory[] = [
  'Moving Averages',
  'Trend Indicators',
  'Momentum Indicators',
  'Oscillators',
  'Volatility Indicators',
  'Volume Indicators',
  'Market Strength',
  'Support & Resistance',
  'Price Action',
  'Candlestick Patterns',
  'Chart Patterns',
  'Fibonacci Studies',
  'Gann Studies',
  'Elliott Wave Studies',
  'Statistical Indicators',
  'Cycle Indicators',
  'Market Breadth',
  'Volume Profile',
  'Market Structure',
  'Custom Indicators',
];

export type PluginStatus = 'implemented' | 'heuristic' | 'planned' | 'unavailable';
export type PluginSource = 'built_in' | 'approved_plugin' | 'custom_user';

export interface PluginParameterDef {
  key: string;
  label: string;
  type: 'number';
  default: number;
  min: number;
  max: number;
  step?: number;
}

export interface PluginOutputDef {
  key: string;
  label: string;
}

export interface IndicatorPlugin {
  id: string;
  name: string;
  category: UniversalCategory;
  description: string;
  formula: string;
  inputs: 'OHLCV' | 'CLOSE' | 'HL' | 'BREADTH';
  parameters: PluginParameterDef[];
  requiredHistory: number;
  outputs: PluginOutputDef[];
  supportedTimeframes: ScannerTimeframe[];
  scannerCompatible: boolean;
  tested: boolean;
  status: PluginStatus;
  source: PluginSource;
  version: string;
  confidenceNote?: string;
  limitations?: string;
  validateParams: (params: Record<string, number>) => { valid: boolean; error?: string };
  compute: (bars: OhlcBar[], params: Record<string, number>, stock?: StockSecurity) => Record<string, NumSeries>;
}

export interface CustomIndicatorSpec {
  id: string;
  name: string;
  description: string;
  version?: string;
  parameters: PluginParameterDef[];
  outputs: Array<{ key: string; label: string; formula: string }>;
}

export interface RegistryCounts {
  totalRegistered: number;
  fullyImplemented: number;
  heuristicStudies: number;
  fullyTested: number;
  scannerCompatible: number;
  plannedOrUnavailable: number;
  customUserCount: number;
}

const DEFAULT_TFS: ScannerTimeframe[] = ['1D', '1W', '1M'];

function makeDefaultValidator(defs: PluginParameterDef[]) {
  return (params: Record<string, number>) => {
    for (const d of defs) {
      const val = params[d.key] ?? d.default;
      if (!Number.isFinite(val)) return { valid: false, error: `${d.label} must be a finite number.` };
      if (val < d.min || val > d.max) return { valid: false, error: `${d.label} must be between ${d.min} and ${d.max}.` };
    }
    return { valid: true };
  };
}

function periodParam(def = 14, min = 1, max = 500): PluginParameterDef[] {
  return [{ key: 'period', label: 'Period', type: 'number', default: def, min, max, step: 1 }];
}

function emptyOut(keys: string[], n: number): Record<string, NumSeries> {
  const out: Record<string, NumSeries> = {};
  for (const k of keys) out[k] = new Array<number | null>(n).fill(null);
  return out;
}

// --- Advanced mathematical study helpers ---

function fibonacciRetracement(bars: OhlcBar[], lookbackRaw: number) {
  const lookback = Math.max(5, Math.min(500, Math.floor(lookbackRaw || 50)));
  const n = bars.length;
  const r236 = new Array<number | null>(n).fill(null);
  const r382 = new Array<number | null>(n).fill(null);
  const r500 = new Array<number | null>(n).fill(null);
  const r618 = new Array<number | null>(n).fill(null);
  const r786 = new Array<number | null>(n).fill(null);
  for (let i = lookback - 1; i < n; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - lookback + 1; j <= i; j++) {
      if (bars[j].high > hi) hi = bars[j].high;
      if (bars[j].low < lo) lo = bars[j].low;
    }
    const diff = hi - lo;
    r236[i] = hi - diff * 0.236;
    r382[i] = hi - diff * 0.382;
    r500[i] = hi - diff * 0.5;
    r618[i] = hi - diff * 0.618;
    r786[i] = hi - diff * 0.786;
  }
  return { fib_236: r236, fib_382: r382, fib_500: r500, fib_618: r618, fib_786: r786 };
}

function pivotPoints(bars: OhlcBar[]) {
  const n = bars.length;
  const out = emptyOut(['pp', 'r1', 'r2', 's1', 's2'], n);
  for (let i = 1; i < n; i++) {
    const p = bars[i - 1];
    const pp = (p.high + p.low + p.close) / 3;
    out.pp[i] = pp;
    out.r1[i] = 2 * pp - p.low;
    out.s1[i] = 2 * pp - p.high;
    out.r2[i] = pp + (p.high - p.low);
    out.s2[i] = pp - (p.high - p.low);
  }
  return out;
}

function gannAngles(bars: OhlcBar[], lookbackRaw: number) {
  const lookback = Math.max(10, Math.min(300, Math.floor(lookbackRaw || 30)));
  const n = bars.length;
  const out = emptyOut(['gann_1x1', 'gann_2x1', 'gann_1x2', 'confidence'], n);
  for (let i = lookback; i < n; i++) {
    let lowVal = Infinity;
    let lowIdx = i - lookback;
    let hiVal = -Infinity;
    for (let j = i - lookback; j < i; j++) {
      if (bars[j].low < lowVal) {
        lowVal = bars[j].low;
        lowIdx = j;
      }
      if (bars[j].high > hiVal) hiVal = bars[j].high;
    }
    const elapsed = Math.max(1, i - lowIdx);
    const scale = (hiVal - lowVal) / lookback || 1;
    out.gann_1x1[i] = lowVal + elapsed * scale;
    out.gann_2x1[i] = lowVal + elapsed * scale * 2;
    out.gann_1x2[i] = lowVal + elapsed * scale * 0.5;
    // Heuristic alignment confidence (0–100): proximity of close to 1x1 line
    const dist = Math.abs(bars[i].close - out.gann_1x1[i]!) / Math.max(1, hiVal - lowVal);
    out.confidence[i] = Math.max(15, Math.min(90, Math.round((1 - Math.min(1, dist)) * 100)));
  }
  return out;
}

function elliottWaveHeuristic(bars: OhlcBar[], swingRaw: number) {
  const swing = Math.max(3, Math.min(30, Math.floor(swingRaw || 5)));
  const n = bars.length;
  const out = emptyOut(['wave_bias', 'confidence'], n);
  for (let i = swing * 4; i < n; i++) {
    // Simple 4-leg swing structure check (heuristic only)
    const seg = bars.slice(i - swing * 4, i + 1);
    const q1 = seg[swing].close;
    const q2 = seg[swing * 2].close;
    const q3 = seg[swing * 3].close;
    const q4 = seg[seg.length - 1].close;
    const q0 = seg[0].close;
    if (q1 > q0 && q2 < q1 && q2 > q0 && q3 > q1 && q4 > q2) {
      out.wave_bias[i] = 1; // Bullish impulse-like sequence
      out.confidence[i] = 58;
    } else if (q1 < q0 && q2 > q1 && q2 < q0 && q3 < q1 && q4 < q2) {
      out.wave_bias[i] = -1; // Bearish impulse-like sequence
      out.confidence[i] = 58;
    } else {
      out.wave_bias[i] = 0;
      out.confidence[i] = 25;
    }
  }
  return out;
}

function linearRegressionStats(closes: number[], periodRaw: number) {
  const p = Math.max(3, Math.min(200, Math.floor(periodRaw || 20)));
  const n = closes.length;
  const out = emptyOut(['slope', 'r2', 'zscore'], n);
  const meanX = (p - 1) / 2;
  let denomX = 0;
  for (let k = 0; k < p; k++) denomX += (k - meanX) ** 2;

  for (let i = p - 1; i < n; i++) {
    let sumY = 0;
    for (let k = 0; k < p; k++) sumY += closes[i - p + 1 + k];
    const meanY = sumY / p;
    let num = 0;
    let ssTot = 0;
    for (let k = 0; k < p; k++) {
      const y = closes[i - p + 1 + k];
      num += (k - meanX) * (y - meanY);
      ssTot += (y - meanY) ** 2;
    }
    const slope = denomX > 0 ? num / denomX : 0;
    const intercept = meanY - slope * meanX;
    let ssRes = 0;
    for (let k = 0; k < p; k++) {
      const y = closes[i - p + 1 + k];
      const pred = intercept + slope * k;
      ssRes += (y - pred) ** 2;
    }
    const r2 = ssTot > 0 ? Math.max(0, Math.min(1, 1 - ssRes / ssTot)) : 0;
    const std = Math.sqrt(ssTot / p);
    out.slope[i] = slope;
    out.r2[i] = r2;
    out.zscore[i] = std > 0 ? (closes[i] - meanY) / std : 0;
  }
  return out;
}

function fisherTransform(bars: OhlcBar[], periodRaw: number) {
  const p = Math.max(3, Math.min(100, Math.floor(periodRaw || 10)));
  const n = bars.length;
  const out = emptyOut(['fisher', 'trigger'], n);
  let val = 0;
  let fish = 0;
  for (let i = p - 1; i < n; i++) {
    let hi = -Infinity;
    let lo = Infinity;
    for (let j = i - p + 1; j <= i; j++) {
      const hl2 = (bars[j].high + bars[j].low) / 2;
      if (hl2 > hi) hi = hl2;
      if (hl2 < lo) lo = hl2;
    }
    const hl2 = (bars[i].high + bars[i].low) / 2;
    const norm = hi === lo ? 0 : 2 * ((hl2 - lo) / (hi - lo) - 0.5);
    val = Math.max(-0.999, Math.min(0.999, 0.33 * norm + 0.67 * val));
    const prevFish = fish;
    fish = 0.5 * Math.log((1 + val) / (1 - val)) + 0.5 * prevFish;
    out.fisher[i] = fish;
    out.trigger[i] = prevFish;
  }
  return out;
}

function volumeProfileLevels(bars: OhlcBar[], lookbackRaw: number) {
  const lookback = Math.max(10, Math.min(250, Math.floor(lookbackRaw || 30)));
  const bins = 12;
  const n = bars.length;
  const out = emptyOut(['poc', 'vah', 'val'], n);
  for (let i = lookback - 1; i < n; i++) {
    const win = bars.slice(i - lookback + 1, i + 1);
    const totalVol = win.reduce((s, b) => s + b.volume, 0);
    if (totalVol <= 0) continue;
    const lo = Math.min(...win.map((b) => b.low));
    const hi = Math.max(...win.map((b) => b.high));
    const step = (hi - lo) / bins;
    if (step <= 0) {
      out.poc[i] = bars[i].close;
      out.vah[i] = bars[i].close;
      out.val[i] = bars[i].close;
      continue;
    }
    const hist = new Array<number>(bins).fill(0);
    for (const b of win) {
      const tp = (b.high + b.low + b.close) / 3;
      const idx = Math.max(0, Math.min(bins - 1, Math.floor((tp - lo) / step)));
      hist[idx] += b.volume;
    }
    let pocIdx = 0;
    for (let b = 1; b < bins; b++) if (hist[b] > hist[pocIdx]) pocIdx = b;
    out.poc[i] = lo + (pocIdx + 0.5) * step;

    // 70% value area expansion around POC
    let area = hist[pocIdx];
    let loIdx = pocIdx;
    let hiIdx = pocIdx;
    while (area / totalVol < 0.7 && (loIdx > 0 || hiIdx < bins - 1)) {
      const up = hiIdx < bins - 1 ? hist[hiIdx + 1] : -1;
      const dn = loIdx > 0 ? hist[loIdx - 1] : -1;
      if (up >= dn && hiIdx < bins - 1) {
        hiIdx++;
        area += hist[hiIdx];
      } else if (loIdx > 0) {
        loIdx--;
        area += hist[loIdx];
      } else break;
    }
    out.vah[i] = lo + (hiIdx + 1) * step;
    out.val[i] = lo + loIdx * step;
  }
  return out;
}

function marketStructureBos(bars: OhlcBar[], lookbackRaw: number) {
  const lb = Math.max(5, Math.min(100, Math.floor(lookbackRaw || 15)));
  const n = bars.length;
  const out = emptyOut(['bos_bull', 'bos_bear', 'swing_high', 'swing_low'], n);
  for (let i = lb; i < n; i++) {
    let sh = -Infinity;
    let sl = Infinity;
    for (let j = i - lb; j < i; j++) {
      if (bars[j].high > sh) sh = bars[j].high;
      if (bars[j].low < sl) sl = bars[j].low;
    }
    out.swing_high[i] = sh;
    out.swing_low[i] = sl;
    out.bos_bull[i] = bars[i].close > sh ? 1 : 0;
    out.bos_bear[i] = bars[i].close < sl ? 1 : 0;
  }
  return out;
}

function chartPatternsDetector(bars: OhlcBar[], lookbackRaw: number) {
  const lb = Math.max(10, Math.min(120, Math.floor(lookbackRaw || 25)));
  const n = bars.length;
  const out = emptyOut(['double_bottom', 'double_top', 'breakout', 'breakdown', 'confidence'], n);
  for (let i = lb; i < n; i++) {
    const win = bars.slice(i - lb, i);
    const half = Math.floor(win.length / 2);
    const lo1 = Math.min(...win.slice(0, half).map((b) => b.low));
    const lo2 = Math.min(...win.slice(half).map((b) => b.low));
    const hi1 = Math.max(...win.slice(0, half).map((b) => b.high));
    const hi2 = Math.max(...win.slice(half).map((b) => b.high));
    const prevHi = Math.max(...win.map((b) => b.high));
    const prevLo = Math.min(...win.map((b) => b.low));
    const tol = 0.025;
    out.double_bottom[i] = lo1 > 0 && Math.abs(lo1 - lo2) / lo1 <= tol && bars[i].close > lo2 * 1.03 ? 1 : 0;
    out.double_top[i] = hi1 > 0 && Math.abs(hi1 - hi2) / hi1 <= tol && bars[i].close < hi2 * 0.97 ? 1 : 0;
    out.breakout[i] = bars[i].close > prevHi ? 1 : 0;
    out.breakdown[i] = bars[i].close < prevLo ? 1 : 0;
    out.confidence[i] = out.breakout[i] || out.breakdown[i] ? 72 : out.double_bottom[i] || out.double_top[i] ? 60 : 0;
  }
  return out;
}

function rsiDivergence(bars: OhlcBar[], periodRaw: number) {
  const p = Math.max(5, Math.min(60, Math.floor(periodRaw || 14)));
  const rsi = rsiArray(bars.map((b) => b.close), p);
  const n = bars.length;
  const out = emptyOut(['bull_div', 'bear_div'], n);
  for (let i = 10; i < n; i++) {
    const rNow = rsi[i];
    const rPrev = rsi[i - 8];
    if (rNow === null || rPrev === null) continue;
    out.bull_div[i] = bars[i].low < bars[i - 8].low && rNow > rPrev && rNow < 45 ? 1 : 0;
    out.bear_div[i] = bars[i].high > bars[i - 8].high && rNow < rPrev && rNow > 55 ? 1 : 0;
  }
  return out;
}

function buildBuiltinPlugins(): IndicatorPlugin[] {
  const p = (id: string, name: string, category: UniversalCategory, description: string, formula: string, parameters: PluginParameterDef[], requiredHistory: number, outputs: PluginOutputDef[], compute: IndicatorPlugin['compute'], extra?: Partial<IndicatorPlugin>): IndicatorPlugin => ({
    id,
    name,
    category,
    description,
    formula,
    inputs: 'OHLCV',
    parameters,
    requiredHistory,
    outputs,
    supportedTimeframes: DEFAULT_TFS,
    scannerCompatible: true,
    tested: true,
    status: 'implemented',
    source: 'built_in',
    version: '1.0.0',
    validateParams: makeDefaultValidator(parameters),
    compute,
    ...extra,
  });

  const single = (fn: (b: OhlcBar[], pr: number) => NumSeries, outKey = 'value', outLabel = 'Value'): IndicatorPlugin['compute'] =>
    (bars, params) => ({ [outKey]: fn(bars, params.period ?? 14) });

  return [
    // Moving Averages
    p('SMA', 'Simple Moving Average', 'Moving Averages', 'Unweighted arithmetic mean of closing prices.', 'sum(Close, n) / n', periodParam(20), 20, [{ key: 'value', label: 'SMA' }], single((b, n) => smaArray(b.map((x) => x.close), n))),
    p('EMA', 'Exponential Moving Average', 'Moving Averages', 'Exponentially weighted average emphasizing recent closes.', 'EMA_t = Close * k + EMA_{t-1} * (1-k), k=2/(n+1)', periodParam(20), 20, [{ key: 'value', label: 'EMA' }], single((b, n) => emaArray(b.map((x) => x.close), n))),
    p('WMA', 'Weighted Moving Average', 'Moving Averages', 'Linearly weighted moving average.', 'sum(i * Close_i) / (n(n+1)/2)', periodParam(20), 20, [{ key: 'value', label: 'WMA' }], single((b, n) => wmaArray(b.map((x) => x.close), n))),
    p('VWMA', 'Volume Weighted Moving Average', 'Moving Averages', 'Prices weighted by bar volume.', 'sum(Close * Volume) / sum(Volume)', periodParam(20), 20, [{ key: 'value', label: 'VWMA' }], single(vwmaArray)),
    p('HMA', 'Hull Moving Average', 'Moving Averages', 'Low-lag moving average using nested WMAs.', 'WMA(2*WMA(n/2) - WMA(n), sqrt(n))', periodParam(20, 2, 500), 25, [{ key: 'value', label: 'HMA' }], single((b, n) => hmaArray(b.map((x) => x.close), n))),

    // Trend Indicators
    p('ADX', 'Average Directional Index & DMI', 'Trend Indicators', 'Trend strength (ADX) with directional indicators DI+ and DI-.', 'Wilder smoothed |DI+ - DI-| / (DI+ + DI-)', periodParam(14), 28, [{ key: 'adx', label: 'ADX' }, { key: 'di_plus', label: 'DI+' }, { key: 'di_minus', label: 'DI-' }], (b, pr) => {
      const r = adxArrays(b, pr.period ?? 14);
      return { adx: r.adx, di_plus: r.diPlus, di_minus: r.diMinus };
    }),
    p('AROON', 'Aroon Oscillator', 'Trend Indicators', 'Bars since highest high and lowest low within window.', '((n - bars_since_extreme) / n) * 100', periodParam(25), 26, [{ key: 'up', label: 'Aroon Up' }, { key: 'down', label: 'Aroon Down' }], (b, pr) => {
      const r = aroonArrays(b, pr.period ?? 25);
      return { up: r.up, down: r.down };
    }),
    p('SUPERTREND', 'Supertrend', 'Trend Indicators', 'ATR-based trailing trend line and direction flag.', 'HL2 ± mult * ATR(n); dir ∈ {1, -1}', [{ key: 'period', label: 'ATR Period', type: 'number', default: 10, min: 2, max: 100 }, { key: 'mult', label: 'Multiplier', type: 'number', default: 3, min: 0.5, max: 10, step: 0.5 }], 12, [{ key: 'line', label: 'Line' }, { key: 'dir', label: 'Direction (1/-1)' }], (b, pr) => {
      const r = supertrendArrays(b, pr.period ?? 10, pr.mult ?? 3);
      return { line: r.line, dir: r.dir };
    }),
    p('PSAR', 'Parabolic SAR', 'Trend Indicators', 'Trailing stop-and-reverse points accelerating with trend.', 'SAR_{t} = SAR_{t-1} + AF * (EP - SAR_{t-1})', [], 3, [{ key: 'value', label: 'SAR' }], (b) => ({ value: psarArray(b) })),

    // Momentum Indicators
    p('MACD', 'MACD (12, 26, 9)', 'Momentum Indicators', 'Moving Average Convergence Divergence line, signal, and histogram.', 'EMA(12) - EMA(26); Signal = EMA(9)', [], 35, [{ key: 'line', label: 'MACD Line' }, { key: 'signal', label: 'Signal' }, { key: 'hist', label: 'Histogram' }], (b) => {
      const r = macdArrays(b.map((x) => x.close));
      return { line: r.line, signal: r.signal, hist: r.hist };
    }),
    p('ROC', 'Rate of Change %', 'Momentum Indicators', 'Percent price change over n bars.', '((Close - Close[n]) / Close[n]) * 100', periodParam(12), 13, [{ key: 'value', label: 'ROC %' }], single((b, n) => rocArray(b.map((x) => x.close), n))),
    p('MOM', 'Momentum', 'Momentum Indicators', 'Absolute price difference over n bars.', 'Close - Close[n]', periodParam(10), 11, [{ key: 'value', label: 'Momentum' }], single((b, n) => momentumArray(b.map((x) => x.close), n))),
    p('TRIX', 'TRIX', 'Momentum Indicators', 'Triple-smoothed EMA percent rate of change.', 'ROC(EMA(EMA(EMA(Close, n))))', periodParam(15), 45, [{ key: 'value', label: 'TRIX %' }], single((b, n) => trixArray(b.map((x) => x.close), n))),

    // Oscillators
    p('RSI', 'Relative Strength Index', 'Oscillators', 'Wilder momentum oscillator bounded 0–100.', '100 - 100 / (1 + AvgGain / AvgLoss)', periodParam(14), 15, [{ key: 'value', label: 'RSI' }], single((b, n) => rsiArray(b.map((x) => x.close), n))),
    p('STOCH', 'Stochastic Oscillator', 'Oscillators', 'Close location within recent high-low range.', '%K = (Close - LL) / (HH - LL) * 100; %D = SMA(%K, 3)', periodParam(14), 17, [{ key: 'k', label: '%K' }, { key: 'd', label: '%D' }], (b, pr) => {
      const r = stochasticArrays(b, pr.period ?? 14, 3);
      return { k: r.k, d: r.d };
    }),
    p('STOCH_RSI', 'Stochastic RSI', 'Oscillators', 'Stochastic formula applied to RSI series.', 'Stoch(RSI(n), n)', periodParam(14), 28, [{ key: 'k', label: '%K' }, { key: 'd', label: '%D' }], (b, pr) => {
      const r = stochRsiArrays(b.map((x) => x.close), pr.period ?? 14);
      return { k: r.k, d: r.d };
    }),
    p('CCI', 'Commodity Channel Index', 'Oscillators', 'Mean deviation normalized typical price oscillator.', '(TP - SMA(TP)) / (0.015 * MeanDev)', periodParam(20), 20, [{ key: 'value', label: 'CCI' }], single(cciArray)),
    p('WILLR', 'Williams %R', 'Oscillators', 'Inverse stochastic oscillator bounded -100 to 0.', '(HH - Close) / (HH - LL) * -100', periodParam(14), 14, [{ key: 'value', label: '%R' }], single(williamsRArray)),

    // Volatility Indicators
    p('BB', 'Bollinger Bands', 'Volatility Indicators', 'SMA envelope widened by rolling standard deviation.', 'SMA(n) ± mult * StdDev(n)', [{ key: 'period', label: 'Period', type: 'number', default: 20, min: 2, max: 500 }, { key: 'mult', label: 'Std Mult', type: 'number', default: 2, min: 0.5, max: 5, step: 0.5 }], 20, [{ key: 'upper', label: 'Upper' }, { key: 'middle', label: 'Middle' }, { key: 'lower', label: 'Lower' }, { key: 'width', label: 'Width %' }], (b, pr) => bollingerArrays(b.map((x) => x.close), pr.period ?? 20, pr.mult ?? 2)),
    p('ATR', 'Average True Range', 'Volatility Indicators', 'Wilder smoothed true price range.', 'EMA_Wilder(max(H-L, |H-Cprev|, |L-Cprev|), n)', periodParam(14), 15, [{ key: 'value', label: 'ATR' }], single(atrArray)),
    p('DONCHIAN', 'Donchian Channels', 'Volatility Indicators', 'Prior n-bar breakout high/low channel.', 'HH(n, prior), LL(n, prior)', periodParam(20), 21, [{ key: 'upper', label: 'Upper' }, { key: 'lower', label: 'Lower' }], (b, pr) => donchianArrays(b, pr.period ?? 20)),
    p('HV', 'Historical Volatility %', 'Volatility Indicators', 'Annualized rolling log-return volatility.', 'StdDev(ln(C_t/C_{t-1}), n) * sqrt(252) * 100', periodParam(20), 21, [{ key: 'value', label: 'HV %' }], single((b, n) => historicalVolatilityArray(b.map((x) => x.close), n))),

    // Volume Indicators
    p('OBV', 'On-Balance Volume', 'Volume Indicators', 'Cumulative volume signed by price direction.', 'OBV_t = OBV_{t-1} + sign(ΔClose) * Volume', [], 2, [{ key: 'value', label: 'OBV' }], (b) => ({ value: obvArray(b) })),
    p('VWAP', 'Rolling VWAP', 'Volume Indicators', 'Volume-weighted typical price over n bars.', 'sum(TP * Vol) / sum(Vol)', periodParam(20), 20, [{ key: 'value', label: 'VWAP' }], single(vwapArray)),
    p('CMF', 'Chaikin Money Flow', 'Volume Indicators', 'Accumulation/distribution pressure over n bars.', 'sum(MFM * Vol) / sum(Vol)', periodParam(20), 20, [{ key: 'value', label: 'CMF' }], single(cmfArray)),
    p('MFI', 'Money Flow Index', 'Volume Indicators', 'Volume-weighted RSI bounded 0–100.', '100 - 100 / (1 + PosMF / NegMF)', periodParam(14), 15, [{ key: 'value', label: 'MFI' }], single(mfiArray)),
    p('ADL', 'Accumulation / Distribution', 'Volume Indicators', 'Cumulative money flow volume line.', 'sum(((C-L)-(H-C))/(H-L) * Vol)', [], 1, [{ key: 'value', label: 'ADL' }], (b) => ({ value: adlArray(b) })),
    p('FORCE', 'Elder Force Index', 'Volume Indicators', 'EMA of price change multiplied by volume.', 'EMA((Close - Close[1]) * Volume, n)', periodParam(13), 14, [{ key: 'value', label: 'Force' }], single(forceIndexArray)),
    p('RVOL', 'Relative Volume', 'Volume Indicators', 'Current volume relative to n-bar average volume.', 'Volume / SMA(Volume, n)', periodParam(20), 20, [{ key: 'value', label: 'RVOL' }], (b, pr) => {
      const vols = b.map((x) => x.volume);
      const sma = smaArray(vols, pr.period ?? 20);
      return { value: vols.map((v, i) => (sma[i] && sma[i]! > 0 ? v / sma[i]! : null)) };
    }),

    // Market Strength
    p('VOL_SMA', 'Volume SMA', 'Market Strength', 'Simple moving average of trading volume.', 'SMA(Volume, n)', periodParam(20), 20, [{ key: 'value', label: 'Vol SMA' }], (b, pr) => ({ value: smaArray(b.map((x) => x.volume), pr.period ?? 20) })),
    p('VOL_EMA', 'Volume EMA', 'Market Strength', 'Exponential moving average of trading volume.', 'EMA(Volume, n)', periodParam(20), 20, [{ key: 'value', label: 'Vol EMA' }], (b, pr) => ({ value: emaArray(b.map((x) => x.volume), pr.period ?? 20) })),

    // Support & Resistance
    p('PIVOTS', 'Classic Pivot Points', 'Support & Resistance', 'Prior-bar pivot support and resistance levels.', 'PP=(H+L+C)/3; R1=2PP-L; S1=2PP-H', [], 2, [{ key: 'pp', label: 'PP' }, { key: 'r1', label: 'R1' }, { key: 'r2', label: 'R2' }, { key: 's1', label: 'S1' }, { key: 's2', label: 'S2' }], (b) => pivotPoints(b)),

    // Price Action
    p('PRICE', 'Price OHLC & Change', 'Price Action', 'Raw candle fields and percent change.', 'OHLC, Close - PrevClose', [], 2, [{ key: 'close', label: 'Close' }, { key: 'open', label: 'Open' }, { key: 'high', label: 'High' }, { key: 'low', label: 'Low' }, { key: 'change_pct', label: 'Change %' }], (b) => ({
      close: b.map((x) => x.close),
      open: b.map((x) => x.open),
      high: b.map((x) => x.high),
      low: b.map((x) => x.low),
      change_pct: b.map((x, i) => (i > 0 && b[i - 1].close !== 0 ? ((x.close - b[i - 1].close) / b[i - 1].close) * 100 : null)),
    })),

    // Candlestick Patterns
    p('CANDLE_PATTERNS', 'Candlestick Reversal Suite', 'Candlestick Patterns', 'Detects major 1–3 bar candlestick patterns (1 = detected).', 'OHLC body/wick ratio & multi-bar engulfing/star geometry', [], 3, [
      { key: 'bull_engulf', label: 'Bull Engulfing' },
      { key: 'bear_engulf', label: 'Bear Engulfing' },
      { key: 'hammer', label: 'Hammer' },
      { key: 'doji', label: 'Doji' },
      { key: 'morning_star', label: 'Morning Star' },
      { key: 'evening_star', label: 'Evening Star' },
      { key: 'marubozu', label: 'Marubozu' },
    ], (b) => ({
      bull_engulf: detectCandlestickPatternSeries(b, 'PAT_BULL_ENGULFING'),
      bear_engulf: detectCandlestickPatternSeries(b, 'PAT_BEAR_ENGULFING'),
      hammer: detectCandlestickPatternSeries(b, 'PAT_HAMMER'),
      doji: detectCandlestickPatternSeries(b, 'PAT_DOJI'),
      morning_star: detectCandlestickPatternSeries(b, 'PAT_MORNING_STAR'),
      evening_star: detectCandlestickPatternSeries(b, 'PAT_EVENING_STAR'),
      marubozu: detectCandlestickPatternSeries(b, 'PAT_MARUBOZU'),
    })),

    // Chart Patterns (Heuristic)
    p('CHART_PATTERNS', 'Chart Patterns & Breakouts', 'Chart Patterns', 'Detects breakouts, breakdowns, double tops, and double bottoms.', 'Rolling range tolerance (±2.5%) & close breakout vs prior n bars', periodParam(25, 10, 120), 26, [{ key: 'breakout', label: 'Breakout (1/0)' }, { key: 'breakdown', label: 'Breakdown (1/0)' }, { key: 'double_bottom', label: 'Double Bottom' }, { key: 'double_top', label: 'Double Top' }, { key: 'confidence', label: 'Confidence %' }], (b, pr) => chartPatternsDetector(b, pr.period ?? 25), {
      status: 'heuristic',
      confidenceNote: 'Rule-based geometry confidence (60–72%). Always inspect chart structure visually.',
      limitations: 'Heuristic pattern detector — does not guarantee future breakout continuation.',
    }),
    p('RSI_DIVERGENCE', 'RSI Divergence', 'Chart Patterns', 'Detects 8-bar bullish/bearish price vs RSI divergence.', 'Price LL + RSI HL (bullish); Price HH + RSI LH (bearish)', periodParam(14, 5, 60), 25, [{ key: 'bull_div', label: 'Bullish Div' }, { key: 'bear_div', label: 'Bearish Div' }], (b, pr) => rsiDivergence(b, pr.period ?? 14), {
      status: 'heuristic',
      confidenceNote: 'Fixed-window divergence check; sensitive to bar selection.',
      limitations: 'No guarantee of reversal; confirm with trend and volume.',
    }),

    // Fibonacci Studies
    p('FIB_RETRACE', 'Fibonacci Retracement Levels', 'Fibonacci Studies', 'Rolling swing retracement levels (23.6%–78.6%).', 'High - k * (High - Low), k ∈ {0.236, 0.382, 0.5, 0.618, 0.786}', periodParam(50, 5, 500), 50, [{ key: 'fib_236', label: '23.6%' }, { key: 'fib_382', label: '38.2%' }, { key: 'fib_500', label: '50.0%' }, { key: 'fib_618', label: '61.8%' }, { key: 'fib_786', label: '78.6%' }], (b, pr) => fibonacciRetracement(b, pr.period ?? 50)),

    // Gann Studies (Heuristic)
    p('GANN_ANGLES', 'Gann Fan Angles (1x1 / 2x1 / 1x2)', 'Gann Studies', 'Time-price scaled fan projected from rolling swing low.', 'SwingLow + elapsed * scale * slope', periodParam(30, 10, 300), 31, [{ key: 'gann_1x1', label: '1x1 Angle' }, { key: 'gann_2x1', label: '2x1 Angle' }, { key: 'gann_1x2', label: '1x2 Angle' }, { key: 'confidence', label: 'Alignment %' }], (b, pr) => gannAngles(b, pr.period ?? 30), {
      status: 'heuristic',
      confidenceNote: 'Alignment score measures close proximity to scaled 1x1 line.',
      limitations: 'Gann scaling is subjective and depends heavily on chosen swing anchor.',
    }),

    // Elliott Wave Studies (Heuristic)
    p('ELLIOTT_WAVE', 'Elliott Wave Impulse Heuristic', 'Elliott Wave Studies', 'Approximates 4-leg rising/falling impulse sequences.', 'Higher-high/higher-low 4-segment checkpoint sequence', [{ key: 'swing', label: 'Leg Bars', type: 'number', default: 5, min: 3, max: 30 }], 21, [{ key: 'wave_bias', label: 'Bias (1/0/-1)' }, { key: 'confidence', label: 'Confidence %' }], (b, pr) => elliottWaveHeuristic(b, pr.swing ?? 5), {
      status: 'heuristic',
      confidenceNote: 'Heuristic sequence confidence capped at 58%.',
      limitations: 'Automated Elliott Wave counts are inherently subjective and never guaranteed.',
    }),

    // Statistical Indicators
    p('LINREG_STATS', 'Linear Regression & Z-Score', 'Statistical Indicators', 'Rolling OLS slope, R-squared fit, and close Z-score.', 'OLS fit on Close[t-n+1..t]; Z = (Close - μ) / σ', periodParam(20, 3, 200), 20, [{ key: 'slope', label: 'Slope' }, { key: 'r2', label: 'R² Fit' }, { key: 'zscore', label: 'Z-Score' }], (b, pr) => linearRegressionStats(b.map((x) => x.close), pr.period ?? 20)),
    p('STDDEV', 'Rolling Standard Deviation', 'Statistical Indicators', 'Population standard deviation of closing prices.', 'sqrt(sum((Close - μ)^2) / n)', periodParam(20, 2, 500), 20, [{ key: 'value', label: 'StdDev' }], single((b, n) => stddevArray(b.map((x) => x.close), n))),

    // Cycle Indicators
    p('FISHER', 'Ehlers Fisher Transform', 'Cycle Indicators', 'Gaussian transform sharpening price turning points.', '0.5 * ln((1 + x) / (1 - x)) smoothed', periodParam(10, 3, 100), 10, [{ key: 'fisher', label: 'Fisher' }, { key: 'trigger', label: 'Trigger' }], (b, pr) => fisherTransform(b, pr.period ?? 10)),

    // Volume Profile
    p('VOL_PROFILE', 'Volume Profile (POC / VAH / VAL)', 'Volume Profile', '12-bin price-by-volume histogram with 70% value area.', 'Bin with max volume = POC; expand until 70% volume', periodParam(30, 10, 250), 30, [{ key: 'poc', label: 'POC' }, { key: 'vah', label: 'VAH (70%)' }, { key: 'val', label: 'VAL (70%)' }], (b, pr) => volumeProfileLevels(b, pr.period ?? 30)),

    // Market Structure
    p('MARKET_STRUCTURE', 'Market Structure (BOS / Swings)', 'Market Structure', 'Tracks Break of Structure above/below prior swing points.', 'Close > PriorSwingHigh (BOS Bull); Close < PriorSwingLow (BOS Bear)', periodParam(15, 5, 100), 16, [{ key: 'bos_bull', label: 'BOS Bull (1/0)' }, { key: 'bos_bear', label: 'BOS Bear (1/0)' }, { key: 'swing_high', label: 'Swing High' }, { key: 'swing_low', label: 'Swing Low' }], (b, pr) => marketStructureBos(b, pr.period ?? 15)),

    // Market Breadth (Honest Planned / Requires Multi-Symbol Breadth Feed)
    {
      id: 'ADV_DEC_LINE',
      name: 'Advance-Decline Line',
      category: 'Market Breadth',
      description: 'Cumulative advancers minus decliners across NEPSE exchange.',
      formula: 'AD_t = AD_{t-1} + (Advancers - Decliners)',
      inputs: 'BREADTH',
      parameters: [],
      requiredHistory: 1,
      outputs: [{ key: 'value', label: 'A/D Line' }],
      supportedTimeframes: ['1D'],
      scannerCompatible: false,
      tested: false,
      status: 'unavailable',
      source: 'built_in',
      version: '0.1.0',
      limitations: 'Requires exchange-wide daily advance/decline feed from an authorized MDP.',
      validateParams: () => ({ valid: true }),
      compute: (bars) => emptyOut(['value'], bars.length),
    },
    {
      id: 'MCCLELLAN_OSC',
      name: 'McClellan Oscillator',
      category: 'Market Breadth',
      description: '19-day vs 39-day EMA of net advancing issues.',
      formula: 'EMA19(NetAdv) - EMA39(NetAdv)',
      inputs: 'BREADTH',
      parameters: [],
      requiredHistory: 39,
      outputs: [{ key: 'value', label: 'McClellan' }],
      supportedTimeframes: ['1D'],
      scannerCompatible: false,
      tested: false,
      status: 'planned',
      source: 'built_in',
      version: '0.1.0',
      limitations: 'Planned — requires historical NEPSE breadth time series from licensed MDP.',
      validateParams: () => ({ valid: true }),
      compute: (bars) => emptyOut(['value'], bars.length),
    },
    {
      id: 'HURST_EXP',
      name: 'Hurst Exponent',
      category: 'Statistical Indicators',
      description: 'Rescaled range estimator measuring mean-reversion vs trending persistence.',
      formula: 'R/S(n) ~ c * n^H',
      inputs: 'CLOSE',
      parameters: periodParam(100, 30, 500),
      requiredHistory: 100,
      outputs: [{ key: 'value', label: 'Hurst H' }],
      supportedTimeframes: ['1D'],
      scannerCompatible: false,
      tested: false,
      status: 'planned',
      source: 'built_in',
      version: '0.1.0',
      limitations: 'Planned — requires longer multi-year candle histories for stable R/S estimation.',
      validateParams: makeDefaultValidator(periodParam(100, 30, 500)),
      compute: (bars) => emptyOut(['value'], bars.length),
    },
    {
      id: 'INTRADAY_DELTA',
      name: 'Cumulative Volume Delta',
      category: 'Volume Profile',
      description: 'Aggressive buy minus sell volume accumulated from tick/trade prints.',
      formula: 'sum(BuyAggVol - SellAggVol)',
      inputs: 'OHLCV',
      parameters: [],
      requiredHistory: 1,
      outputs: [{ key: 'value', label: 'CVD' }],
      supportedTimeframes: ['1m', '5m', '15m'],
      scannerCompatible: false,
      tested: false,
      status: 'unavailable',
      source: 'built_in',
      version: '0.1.0',
      limitations: 'Unavailable — requires licensed intraday floorsheet/tick orderflow stream.',
      validateParams: () => ({ valid: true }),
      compute: (bars) => emptyOut(['value'], bars.length),
    },
  ];
}

class UniversalIndicatorRegistry {
  private readonly plugins = new Map<string, IndicatorPlugin>();

  constructor() {
    for (const plugin of buildBuiltinPlugins()) {
      this.plugins.set(plugin.id.toUpperCase(), plugin);
    }
  }

  register(plugin: IndicatorPlugin): void {
    const cleanId = plugin.id.trim().toUpperCase();
    if (!cleanId) throw new Error('Plugin id is required.');
    this.plugins.set(cleanId, { ...plugin, id: cleanId });
  }

  unregisterCustom(id: string): boolean {
    const key = id.trim().toUpperCase();
    const existing = this.plugins.get(key);
    if (!existing || existing.source !== 'custom_user') return false;
    return this.plugins.delete(key);
  }

  get(id: string): IndicatorPlugin | undefined {
    return this.plugins.get(id.trim().toUpperCase());
  }

  listAll(): IndicatorPlugin[] {
    return Array.from(this.plugins.values());
  }

  listScannerCompatible(): IndicatorPlugin[] {
    return this.listAll().filter(
      (pl) => pl.scannerCompatible && (pl.status === 'implemented' || pl.status === 'heuristic'),
    );
  }

  getCounts(): RegistryCounts {
    const all = this.listAll();
    return {
      totalRegistered: all.length,
      fullyImplemented: all.filter((x) => x.status === 'implemented').length,
      heuristicStudies: all.filter((x) => x.status === 'heuristic').length,
      fullyTested: all.filter((x) => x.tested).length,
      scannerCompatible: all.filter((x) => x.scannerCompatible && (x.status === 'implemented' || x.status === 'heuristic')).length,
      plannedOrUnavailable: all.filter((x) => x.status === 'planned' || x.status === 'unavailable').length,
      customUserCount: all.filter((x) => x.source === 'custom_user').length,
    };
  }

  /**
   * Builds and validates a safe user-defined custom indicator plugin using the
   * recursive-descent expression parser (ZERO eval / exec / Function).
   */
  registerCustomIndicator(spec: CustomIndicatorSpec): IndicatorPlugin {
    const cleanId = spec.id.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
    if (!cleanId || cleanId.length < 2) throw new Error('Custom indicator ID must be at least 2 characters (A-Z, 0-9, _).');
    if (!spec.name.trim()) throw new Error('Custom indicator name is required.');
    if (!spec.outputs.length) throw new Error('Define at least one output formula.');

    // Validate every output formula at registration time (parameter names substituted with defaults for syntax check)
    const compiledOutputs = spec.outputs.map((out) => {
      const substituted = spec.parameters.reduce(
        (expr, prm) => expr.replace(new RegExp(`\\b${prm.key}\\b`, 'gi'), String(prm.default)),
        out.formula,
      );
      compileSafeExpression(substituted); // throws if invalid/unsafe
      return out;
    });

    const plugin: IndicatorPlugin = {
      id: cleanId,
      name: spec.name.trim(),
      category: 'Custom Indicators',
      description: spec.description.trim() || 'User-defined safe formula indicator.',
      formula: compiledOutputs.map((o) => `${o.label}: ${o.formula}`).join(' | '),
      inputs: 'OHLCV',
      parameters: spec.parameters,
      requiredHistory: Math.max(1, ...spec.parameters.map((p) => (p.key.toLowerCase().includes('period') ? p.default : 1))),
      outputs: compiledOutputs.map((o) => ({ key: o.key, label: o.label })),
      supportedTimeframes: DEFAULT_TFS,
      scannerCompatible: true,
      tested: false,
      status: 'implemented',
      source: 'custom_user',
      version: spec.version || '1.0.0',
      validateParams: makeDefaultValidator(spec.parameters),
      compute: (bars, params, stock) => {
        const ctx = new SecurityIndicatorContext(bars, stock);
        const result: Record<string, NumSeries> = {};
        for (const out of compiledOutputs) {
          const substituted = spec.parameters.reduce(
            (expr, prm) => expr.replace(new RegExp(`\\b${prm.key}\\b`, 'gi'), String(params[prm.key] ?? prm.default)),
            out.formula,
          );
          const compiled = compileSafeExpression(substituted);
          result[out.key] = bars.map((_, i) => compiled.evaluate(ctx, i).value);
        }
        return result;
      },
    };

    this.register(plugin);
    return plugin;
  }
}

export const indicatorRegistry = new UniversalIndicatorRegistry();

export type UniversalOperator =
  | 'gt'
  | 'lt'
  | 'eq'
  | 'neq'
  | 'gte'
  | 'lte'
  | 'crosses_above'
  | 'crosses_below'
  | 'between'
  | 'outside'
  | 'rising'
  | 'falling'
  | 'increasing'
  | 'decreasing';

export interface UniversalCondition {
  id: string;
  kind: 'condition';
  enabled: boolean;
  pluginId: string;
  outputKey: string;
  params: Record<string, number>;
  operator: UniversalOperator;
  compareMode: 'value' | 'price' | 'plugin';
  value: number;
  valueHigh?: number;
  priceField?: 'open' | 'high' | 'low' | 'close';
  comparePluginId?: string;
  compareOutputKey?: string;
  compareParams?: Record<string, number>;
  offset: number;
}

export interface UniversalGroup {
  id: string;
  kind: 'group';
  logic: 'AND' | 'OR' | 'NOT';
  enabled: boolean;
  children: Array<UniversalCondition | UniversalGroup>;
}

export interface UniversalEvalDetail {
  id: string;
  label: string;
  passed: boolean;
  lhs: number | null;
  rhs: number | null;
  confidenceNote?: string;
}

export function evaluateUniversalGroup(
  group: UniversalGroup,
  bars: OhlcBar[],
  barIndex: number,
  stock?: StockSecurity,
  depth = 0,
  memo?: Map<string, Record<string, NumSeries>>,
): { passed: boolean; details: UniversalEvalDetail[] } {
  if (depth > 12) throw new Error('Maximum nested group depth (12) exceeded.');
  if (!group.enabled) return { passed: true, details: [] };
  const active = group.children.filter((c) => c.enabled);
  if (active.length === 0) return { passed: true, details: [] };

  const localMemo = memo ?? new Map<string, Record<string, NumSeries>>();
  const getPluginOutput = (pluginId: string, params: Record<string, number>, outputKey: string, idx: number): { value: number | null; plugin?: IndicatorPlugin } => {
    const plugin = indicatorRegistry.get(pluginId);
    if (!plugin || idx < 0 || idx >= bars.length) return { value: null, plugin };
    const valid = plugin.validateParams(params);
    if (!valid.valid) return { value: null, plugin };
    const cacheKey = `${plugin.id}:${JSON.stringify(params)}`;
    let seriesMap = localMemo.get(cacheKey);
    if (!seriesMap) {
      seriesMap = plugin.compute(bars, params, stock);
      localMemo.set(cacheKey, seriesMap);
    }
    const arr = seriesMap[outputKey] ?? Object.values(seriesMap)[0];
    return { value: arr?.[idx] ?? null, plugin };
  };

  const results: boolean[] = [];
  const details: UniversalEvalDetail[] = [];

  for (const child of active) {
    if (child.kind === 'group') {
      const sub = evaluateUniversalGroup(child, bars, barIndex, stock, depth + 1, localMemo);
      results.push(sub.passed);
      details.push(...sub.details);
      continue;
    }

    const idx = barIndex - Math.max(0, Math.floor(child.offset || 0));
    const lhsRes = getPluginOutput(child.pluginId, child.params, child.outputKey, idx);
    const lhs = lhsRes.value;
    let rhs: number | null = child.value;
    let rhsLabel = String(child.value);

    const resolveRhsAt = (targetIdx: number): number | null => {
      if (child.compareMode === 'value') return child.value;
      if (child.compareMode === 'price') {
        const b = bars[targetIdx];
        if (!b) return null;
        return b[child.priceField || 'close'];
      }
      return getPluginOutput(
        child.comparePluginId || 'EMA',
        child.compareParams || { period: 20 },
        child.compareOutputKey || 'value',
        targetIdx,
      ).value;
    };

    if (child.compareMode === 'price') {
      rhs = resolveRhsAt(idx);
      rhsLabel = (child.priceField || 'close').toUpperCase();
    } else if (child.compareMode === 'plugin') {
      rhs = resolveRhsAt(idx);
      rhsLabel = `${child.comparePluginId || 'EMA'}.${child.compareOutputKey || 'value'}`;
    }

    const label = `${child.pluginId}.${child.outputKey}${child.offset ? `[${child.offset}]` : ''} ${child.operator.replace(/_/g, ' ')} ${child.operator === 'between' || child.operator === 'outside' ? `${child.value}..${child.valueHigh ?? child.value}` : rhsLabel}`;
    let passed = false;

    if (lhs !== null) {
      switch (child.operator) {
        case 'gt': passed = rhs !== null && lhs > rhs; break;
        case 'lt': passed = rhs !== null && lhs < rhs; break;
        case 'gte': passed = rhs !== null && lhs >= rhs; break;
        case 'lte': passed = rhs !== null && lhs <= rhs; break;
        case 'eq': passed = rhs !== null && Math.abs(lhs - rhs) < 1e-4; break;
        case 'neq': passed = rhs !== null && Math.abs(lhs - rhs) >= 1e-4; break;
        case 'between': {
          const lo = Math.min(child.value, child.valueHigh ?? child.value);
          const hi = Math.max(child.value, child.valueHigh ?? child.value);
          passed = lhs >= lo && lhs <= hi;
          break;
        }
        case 'outside': {
          const lo = Math.min(child.value, child.valueHigh ?? child.value);
          const hi = Math.max(child.value, child.valueHigh ?? child.value);
          passed = lhs < lo || lhs > hi;
          break;
        }
        case 'crosses_above': {
          const lp = getPluginOutput(child.pluginId, child.params, child.outputKey, idx - 1).value;
          const rp = resolveRhsAt(idx - 1);
          passed = lp !== null && rp !== null && rhs !== null && lp <= rp && lhs > rhs;
          break;
        }
        case 'crosses_below': {
          const lp = getPluginOutput(child.pluginId, child.params, child.outputKey, idx - 1).value;
          const rp = resolveRhsAt(idx - 1);
          passed = lp !== null && rp !== null && rhs !== null && lp >= rp && lhs < rhs;
          break;
        }
        case 'rising':
        case 'increasing': {
          const lp = getPluginOutput(child.pluginId, child.params, child.outputKey, idx - 1).value;
          passed = lp !== null && lhs > lp;
          break;
        }
        case 'falling':
        case 'decreasing': {
          const lp = getPluginOutput(child.pluginId, child.params, child.outputKey, idx - 1).value;
          passed = lp !== null && lhs < lp;
          break;
        }
      }
    }

    results.push(passed);
    details.push({
      id: child.id,
      label,
      passed,
      lhs: lhs !== null ? Number(lhs.toFixed(4)) : null,
      rhs: rhs !== null ? Number(rhs.toFixed(4)) : null,
      confidenceNote: lhsRes.plugin?.confidenceNote,
    });
  }

  const passed =
    group.logic === 'AND'
      ? results.every(Boolean)
      : group.logic === 'OR'
        ? results.some(Boolean)
        : !results.every(Boolean);

  return { passed, details };
}
