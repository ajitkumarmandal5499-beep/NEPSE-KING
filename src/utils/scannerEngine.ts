import type { OhlcBar, StockSecurity } from '../types/market';
import type {
  ConditionEvalDetail,
  ConditionOperator,
  DataAvailabilityStatus,
  ScannerBacktestConfig,
  ScannerBacktestResult,
  ScannerBacktestTrade,
  ScannerCondition,
  ScannerDefinition,
  ScannerGroup,
  ScannerResultRow,
  ScannerTimeframe,
} from '../types/scanner';
import { compileSafeExpression } from './expressionParser.ts';
import { calculateTradeFees } from './nepseFees.ts';
import { SecurityIndicatorContext } from './scannerIndicators.ts';

export const TIMEFRAME_SUPPORT: Record<ScannerTimeframe, { supported: boolean; label: string; reason?: string }> = {
  '1m': { supported: false, label: '1m', reason: 'Requires licensed intraday feed' },
  '5m': { supported: false, label: '5m', reason: 'Requires licensed intraday feed' },
  '15m': { supported: false, label: '15m', reason: 'Requires licensed intraday feed' },
  '30m': { supported: false, label: '30m', reason: 'Requires licensed intraday feed' },
  '1h': { supported: false, label: '1h', reason: 'Requires licensed intraday feed' },
  '1D': { supported: true, label: 'Daily' },
  '1W': { supported: true, label: 'Weekly' },
  '1M': { supported: true, label: 'Monthly' },
};

export function resampleForScanner(bars: OhlcBar[], timeframe: ScannerTimeframe): OhlcBar[] {
  if (timeframe === '1D' || !TIMEFRAME_SUPPORT[timeframe].supported) return bars;
  const step = timeframe === '1W' ? 5 : 21;
  const out: OhlcBar[] = [];
  for (let i = 0; i < bars.length; i += step) {
    const chunk = bars.slice(i, i + step);
    if (!chunk.length) continue;
    out.push({
      time: chunk[chunk.length - 1].time,
      open: chunk[0].open,
      high: Math.max(...chunk.map((c) => c.high)),
      low: Math.min(...chunk.map((c) => c.low)),
      close: chunk[chunk.length - 1].close,
      volume: chunk.reduce((s, c) => s + c.volume, 0),
    });
  }
  return out;
}

export function conditionToLabel(c: ScannerCondition): string {
  const lhs = c.period > 0 ? `${c.indicator}(${c.period})` : c.indicator;
  const off = c.offset > 0 ? `[${c.offset}]` : '';
  const rhs =
    c.compareMode === 'indicator'
      ? `${c.compareIndicator || 'EMA'}${c.comparePeriod ? `(${c.comparePeriod})` : ''}${
          c.compareMultiplier && c.compareMultiplier !== 1 ? ` * ${c.compareMultiplier}` : ''
        }`
      : c.operator === 'between'
        ? `${c.value} & ${c.valueHigh ?? c.value}`
        : String(c.value);
  return `${lhs}${off} ${c.operator.replace(/_/g, ' ')} ${rhs}`;
}

export function evaluateCondition(
  c: ScannerCondition,
  ctx: SecurityIndicatorContext,
  barIndex: number,
): ConditionEvalDetail {
  const idx = barIndex - Math.max(0, c.offset);
  const label = conditionToLabel(c);
  if (idx < 0 || idx >= ctx.bars.length) {
    return { id: c.id, label, passed: false, lhs: null, rhs: null, note: 'Insufficient history' };
  }

  const lhs = ctx.getValueAt(c.indicator, c.period || undefined, idx);
  const rhsRaw =
    c.compareMode === 'indicator'
      ? ctx.getValueAt(c.compareIndicator || 'EMA', c.comparePeriod || undefined, idx)
      : c.value;
  const rhs =
    rhsRaw !== null && c.compareMode === 'indicator' && c.compareMultiplier
      ? rhsRaw * c.compareMultiplier
      : rhsRaw;

  if (lhs === null) {
    return { id: c.id, label, passed: false, lhs: null, rhs, note: 'Warmup / missing candle' };
  }

  let passed = false;
  switch (c.operator) {
    case 'gt':
      passed = rhs !== null && lhs > rhs;
      break;
    case 'lt':
      passed = rhs !== null && lhs < rhs;
      break;
    case 'eq':
      passed = rhs !== null && Math.abs(lhs - rhs) < 1e-4;
      break;
    case 'neq':
      passed = rhs !== null && Math.abs(lhs - rhs) >= 1e-4;
      break;
    case 'gte':
      passed = rhs !== null && lhs >= rhs;
      break;
    case 'lte':
      passed = rhs !== null && lhs <= rhs;
      break;
    case 'between': {
      const lo = Math.min(c.value, c.valueHigh ?? c.value);
      const hi = Math.max(c.value, c.valueHigh ?? c.value);
      passed = lhs >= lo && lhs <= hi;
      break;
    }
    case 'crosses_above': {
      const lPrev = ctx.getValueAt(c.indicator, c.period || undefined, idx - 1);
      const rPrevRaw =
        c.compareMode === 'indicator'
          ? ctx.getValueAt(c.compareIndicator || 'EMA', c.comparePeriod || undefined, idx - 1)
          : c.value;
      const rPrev =
        rPrevRaw !== null && c.compareMode === 'indicator' && c.compareMultiplier
          ? rPrevRaw * c.compareMultiplier
          : rPrevRaw;
      passed = lPrev !== null && rPrev !== null && rhs !== null && lPrev <= rPrev && lhs > rhs;
      break;
    }
    case 'crosses_below': {
      const lPrev = ctx.getValueAt(c.indicator, c.period || undefined, idx - 1);
      const rPrevRaw =
        c.compareMode === 'indicator'
          ? ctx.getValueAt(c.compareIndicator || 'EMA', c.comparePeriod || undefined, idx - 1)
          : c.value;
      const rPrev =
        rPrevRaw !== null && c.compareMode === 'indicator' && c.compareMultiplier
          ? rPrevRaw * c.compareMultiplier
          : rPrevRaw;
      passed = lPrev !== null && rPrev !== null && rhs !== null && lPrev >= rPrev && lhs < rhs;
      break;
    }
    case 'rising':
    case 'increasing': {
      const prev = ctx.getValueAt(c.indicator, c.period || undefined, idx - 1);
      passed = prev !== null && lhs > prev;
      break;
    }
    case 'falling':
    case 'decreasing': {
      const prev = ctx.getValueAt(c.indicator, c.period || undefined, idx - 1);
      passed = prev !== null && lhs < prev;
      break;
    }
  }

  return {
    id: c.id,
    label,
    passed,
    lhs: Number(lhs.toFixed(4)),
    rhs: rhs !== null ? Number(rhs.toFixed(4)) : null,
  };
}

export function evaluateGroup(
  group: ScannerGroup,
  ctx: SecurityIndicatorContext,
  barIndex: number,
): { passed: boolean; details: ConditionEvalDetail[] } {
  if (!group.enabled) return { passed: true, details: [] };
  const activeChildren = group.children.filter((ch) => ch.enabled);
  if (activeChildren.length === 0) return { passed: true, details: [] };

  const details: ConditionEvalDetail[] = [];
  const childResults: boolean[] = [];

  for (const child of activeChildren) {
    if (child.kind === 'condition') {
      const res = evaluateCondition(child, ctx, barIndex);
      details.push(res);
      childResults.push(res.passed);
    } else {
      const res = evaluateGroup(child, ctx, barIndex);
      details.push(...res.details);
      childResults.push(res.passed);
    }
  }

  const passed =
    group.logic === 'AND'
      ? childResults.every(Boolean)
      : group.logic === 'OR'
        ? childResults.some(Boolean)
        : !childResults.every(Boolean);
  return { passed, details };
}

function makeCond(partial: Partial<ScannerCondition> & { id: string; indicator: string }): ScannerCondition {
  return {
    kind: 'condition',
    enabled: true,
    period: 14,
    operator: 'gt',
    compareMode: 'value',
    value: 0,
    timeframe: '1D',
    offset: 0,
    ...partial,
  };
}

function makeDef(
  id: string,
  name: string,
  description: string,
  category: ScannerDefinition['category'],
  children: ScannerCondition[],
  expression: string,
): ScannerDefinition {
  return {
    id,
    name,
    description,
    category,
    mode: 'expression',
    expression,
    timeframe: '1D',
    isPrebuilt: true,
    rootGroup: { id: `grp-${id}`, kind: 'group', logic: 'AND', enabled: true, children },
    universe: { scope: 'all', sectors: [], symbols: [] },
  };
}

export const PREBUILT_SCANNERS: ScannerDefinition[] = [
  makeDef('rsi_oversold', 'RSI Oversold', 'RSI(14) below 35 momentum zone', 'momentum', [
    makeCond({ id: 'c1', indicator: 'RSI', period: 14, operator: 'lt', value: 35 }),
  ], 'RSI(14) < 35'),
  makeDef('rsi_overbought', 'RSI Overbought', 'RSI(14) above 65 extended zone', 'momentum', [
    makeCond({ id: 'c1', indicator: 'RSI', period: 14, operator: 'gt', value: 65 }),
  ], 'RSI(14) > 65'),
  makeDef('macd_bull_cross', 'MACD Bullish Crossover', 'MACD Line crosses above Signal Line', 'technical', [
    makeCond({ id: 'c1', indicator: 'MACD_LINE', period: 0, operator: 'crosses_above', compareMode: 'indicator', compareIndicator: 'MACD_SIGNAL', comparePeriod: 0 }),
  ], 'MACD_LINE crosses above MACD_SIGNAL'),
  makeDef('macd_bear_cross', 'MACD Bearish Crossover', 'MACD Line crosses below Signal Line', 'technical', [
    makeCond({ id: 'c1', indicator: 'MACD_LINE', period: 0, operator: 'crosses_below', compareMode: 'indicator', compareIndicator: 'MACD_SIGNAL', comparePeriod: 0 }),
  ], 'MACD_LINE crosses below MACD_SIGNAL'),
  makeDef('ema20_breakout', 'EMA 20 Breakout', 'Close crosses above EMA(20)', 'breakout', [
    makeCond({ id: 'c1', indicator: 'CLOSE', period: 0, operator: 'crosses_above', compareMode: 'indicator', compareIndicator: 'EMA', comparePeriod: 20 }),
  ], 'CLOSE crosses above EMA(20)'),
  makeDef('ema50_breakout', 'EMA 50 Breakout', 'Close crosses above EMA(50)', 'breakout', [
    makeCond({ id: 'c1', indicator: 'CLOSE', period: 0, operator: 'crosses_above', compareMode: 'indicator', compareIndicator: 'EMA', comparePeriod: 50 }),
  ], 'CLOSE crosses above EMA(50)'),
  makeDef('golden_cross', 'Golden Cross (50/200)', 'SMA(50) crosses above SMA(200)', 'trend', [
    makeCond({ id: 'c1', indicator: 'SMA', period: 50, operator: 'crosses_above', compareMode: 'indicator', compareIndicator: 'SMA', comparePeriod: 200 }),
  ], 'SMA(50) crosses above SMA(200)'),
  makeDef('death_cross', 'Death Cross (50/200)', 'SMA(50) crosses below SMA(200)', 'trend', [
    makeCond({ id: 'c1', indicator: 'SMA', period: 50, operator: 'crosses_below', compareMode: 'indicator', compareIndicator: 'SMA', comparePeriod: 200 }),
  ], 'SMA(50) crosses below SMA(200)'),
  makeDef('bb_breakout', 'Bollinger Band Breakout', 'Close above upper Bollinger Band (20)', 'breakout', [
    makeCond({ id: 'c1', indicator: 'CLOSE', period: 0, operator: 'gt', compareMode: 'indicator', compareIndicator: 'BB_UPPER', comparePeriod: 20 }),
  ], 'CLOSE > BB_UPPER(20)'),
  makeDef('supertrend_buy', 'Supertrend Buy', 'Supertrend direction flipped bullish (1)', 'trend', [
    makeCond({ id: 'c1', indicator: 'SUPERTREND_DIR', period: 10, operator: 'eq', value: 1 }),
  ], 'SUPERTREND_DIR(10) == 1'),
  makeDef('supertrend_sell', 'Supertrend Sell', 'Supertrend direction flipped bearish (-1)', 'trend', [
    makeCond({ id: 'c1', indicator: 'SUPERTREND_DIR', period: 10, operator: 'eq', value: -1 }),
  ], 'SUPERTREND_DIR(10) == -1'),
  makeDef('volume_spike', 'Volume Spike (>1.5x)', 'Volume greater than 1.5x 20-day average', 'volume', [
    makeCond({ id: 'c1', indicator: 'VOLUME', period: 0, operator: 'gt', compareMode: 'indicator', compareIndicator: 'VOL_SMA', comparePeriod: 20, compareMultiplier: 1.5 }),
  ], 'VOLUME > SMA(Volume, 20) * 1.5'),
  makeDef('rvol_above_2', 'Relative Volume Above 2', 'Relative volume above 2.0x', 'volume', [
    makeCond({ id: 'c1', indicator: 'RVOL', period: 20, operator: 'gt', value: 2 }),
  ], 'RVOL(20) > 2'),
  makeDef('new_52w_high', 'Near / New 52W High', 'Close within 3% of 52-week high', 'breakout', [
    makeCond({ id: 'c1', indicator: 'CLOSE', period: 0, operator: 'gte', compareMode: 'indicator', compareIndicator: 'HIGH_52W', comparePeriod: 0, compareMultiplier: 0.97 }),
  ], 'CLOSE >= HIGH_52W * 0.97'),
  makeDef('new_52w_low', 'Near / New 52W Low', 'Close within 3% of 52-week low', 'breakout', [
    makeCond({ id: 'c1', indicator: 'CLOSE', period: 0, operator: 'lte', compareMode: 'indicator', compareIndicator: 'LOW_52W', comparePeriod: 0, compareMultiplier: 1.03 }),
  ], 'CLOSE <= LOW_52W * 1.03'),
  makeDef('bull_engulfing', 'Bullish Engulfing', 'Two-bar bullish engulfing candle pattern', 'candlestick', [
    makeCond({ id: 'c1', indicator: 'PAT_BULL_ENGULFING', period: 0, operator: 'eq', value: 1 }),
  ], 'PAT_BULL_ENGULFING == 1'),
  makeDef('bear_engulfing', 'Bearish Engulfing', 'Two-bar bearish engulfing candle pattern', 'candlestick', [
    makeCond({ id: 'c1', indicator: 'PAT_BEAR_ENGULFING', period: 0, operator: 'eq', value: 1 }),
  ], 'PAT_BEAR_ENGULFING == 1'),
  makeDef('above_sma200', 'Price Above SMA 200', 'Long-term uptrend above 200-bar SMA', 'trend', [
    makeCond({ id: 'c1', indicator: 'CLOSE', period: 0, operator: 'gt', compareMode: 'indicator', compareIndicator: 'SMA', comparePeriod: 200 }),
  ], 'CLOSE > SMA(200)'),
  makeDef('momentum_breakout', 'Momentum Breakout', 'Close > EMA(20) and RSI(14) > 55 and RVOL > 1', 'momentum', [
    makeCond({ id: 'c1', indicator: 'CLOSE', period: 0, operator: 'gt', compareMode: 'indicator', compareIndicator: 'EMA', comparePeriod: 20 }),
    makeCond({ id: 'c2', indicator: 'RSI', period: 14, operator: 'gt', value: 55 }),
    makeCond({ id: 'c3', indicator: 'RVOL', period: 20, operator: 'gt', value: 1 }),
  ], 'CLOSE > EMA(20) AND RSI(14) > 55 AND RVOL(20) > 1'),
  makeDef('nepse_king_strong_buy', 'NEPSE King Strong Buy Setup', 'RSI(14) < 35, MACD crosses above Signal, Close > EMA(20), Relative Volume > 2', 'technical', [
    makeCond({ id: 'c1', indicator: 'RSI', period: 14, operator: 'lt', value: 35 }),
    makeCond({ id: 'c2', indicator: 'MACD_LINE', period: 0, operator: 'crosses_above', compareMode: 'indicator', compareIndicator: 'MACD_SIGNAL', comparePeriod: 0 }),
    makeCond({ id: 'c3', indicator: 'CLOSE', period: 0, operator: 'gt', compareMode: 'indicator', compareIndicator: 'EMA', comparePeriod: 20 }),
    makeCond({ id: 'c4', indicator: 'RVOL', period: 20, operator: 'gt', value: 2 }),
  ], 'RSI(14) < 35 AND MACD_LINE crosses above MACD_SIGNAL AND CLOSE > EMA(20) AND RVOL(20) > 2'),
];

const EXTERNAL_OPERATOR_MAP: Record<string, ConditionOperator> = {
  gt: 'gt',
  greater_than: 'gt',
  '>': 'gt',
  lt: 'lt',
  less_than: 'lt',
  '<': 'lt',
  eq: 'eq',
  equal: 'eq',
  equals: 'eq',
  '==': 'eq',
  '=': 'eq',
  neq: 'neq',
  not_equal: 'neq',
  '!=': 'neq',
  gte: 'gte',
  greater_than_or_equal: 'gte',
  '>=': 'gte',
  lte: 'lte',
  less_than_or_equal: 'lte',
  '<=': 'lte',
  crosses_above: 'crosses_above',
  cross_above: 'crosses_above',
  crosses_below: 'crosses_below',
  cross_below: 'crosses_below',
  between: 'between',
  rising: 'rising',
  falling: 'falling',
  increasing: 'increasing',
  decreasing: 'decreasing',
};

const EXTERNAL_INDICATOR_ALIAS: Record<string, string> = {
  MACD: 'MACD_LINE',
  RELATIVE_VOLUME: 'RVOL',
  REL_VOL: 'RVOL',
  LTP: 'CLOSE',
};

const NO_PERIOD_INDICATORS = new Set([
  'OPEN', 'HIGH', 'LOW', 'CLOSE', 'PREV_CLOSE', 'CHANGE', 'CHANGE_PCT',
  'VOLUME', 'OBV', 'ADL', 'MACD_LINE', 'MACD_SIGNAL', 'MACD_HIST', 'PSAR',
  'HIGH_52W', 'LOW_52W', 'SUPPORT_S1', 'RESISTANCE_R1', 'GAP_UP', 'GAP_DOWN',
  'HIGHER_HIGH', 'HIGHER_LOW', 'LOWER_HIGH', 'LOWER_LOW', 'VOL_OSC',
  'EPS', 'PE', 'PB', 'BVPS', 'ROE', 'ROA', 'DIV_YIELD', 'REV_GROWTH',
  'PROFIT_GROWTH', 'DEBT_TO_EQUITY', 'CURRENT_RATIO', 'MARKET_CAP',
]);

function normalizeTimeframe(tf: unknown): ScannerTimeframe {
  const s = String(tf ?? '1D').trim();
  if (s === '1d' || s === '1D' || s.toLowerCase() === 'daily') return '1D';
  if (s === '1w' || s === '1W' || s.toLowerCase() === 'weekly') return '1W';
  if (s === '1M' || s.toLowerCase() === 'monthly') return '1M';
  if (s === '1m' || s === '5m' || s === '15m' || s === '30m' || s === '1h') return s;
  throw new Error(`Unsupported timeframe "${s}". Use 1D, 1W, or 1M.`);
}

function normalizeIndicator(raw: unknown): string {
  const upper = String(raw ?? '').trim().toUpperCase();
  if (!upper) throw new Error('Condition indicator is required.');
  return EXTERNAL_INDICATOR_ALIAS[upper] ?? upper;
}

/**
 * Accepts either a native ScannerDefinition or compact JSON like:
 * { name, timeframe: "1d", logic: "AND", conditions: [{ indicator, period, operator, value, compareTo }] }
 */
export function normalizeExternalScannerJson(input: unknown): ScannerDefinition {
  if (!input || typeof input !== 'object') {
    throw new Error('Scanner JSON must be an object.');
  }
  const obj = input as Record<string, unknown>;
  const name = typeof obj.name === 'string' && obj.name.trim() ? obj.name.trim().slice(0, 120) : 'Imported Scanner';
  const timeframe = normalizeTimeframe(obj.timeframe);

  // If already a native ScannerDefinition with rootGroup, preserve & normalize timeframe
  if (obj.rootGroup && typeof obj.rootGroup === 'object') {
    return {
      ...(obj as unknown as ScannerDefinition),
      name,
      timeframe,
      id: typeof obj.id === 'string' && obj.id ? obj.id : `imp-${Date.now()}`,
      isPrebuilt: false,
    };
  }

  const logic = String(obj.logic ?? 'AND').toUpperCase() === 'OR' ? 'OR' : 'AND';
  const rawConds = Array.isArray(obj.conditions) ? obj.conditions : [];
  if (rawConds.length === 0) {
    throw new Error('Scanner JSON must contain at least one condition in "conditions".');
  }

  const children: ScannerCondition[] = rawConds.map((item, idx) => {
    if (!item || typeof item !== 'object') throw new Error(`Invalid condition at index ${idx}.`);
    const c = item as Record<string, unknown>;
    const indicator = normalizeIndicator(c.indicator);
    const opKey = String(c.operator ?? '').trim().toLowerCase();
    const operator = EXTERNAL_OPERATOR_MAP[opKey];
    if (!operator) throw new Error(`Unsupported operator "${String(c.operator)}" in condition ${idx + 1}.`);

    const hasCompareTo = typeof c.compareTo === 'string' && c.compareTo.trim().length > 0;
    const rawPeriod = typeof c.period === 'number' && Number.isFinite(c.period) ? Math.max(0, Math.floor(c.period)) : undefined;
    const lhsHasPeriod = !NO_PERIOD_INDICATORS.has(indicator) && !indicator.startsWith('PAT_');

    let period = 0;
    let compareMode: 'value' | 'indicator' = 'value';
    let compareIndicator: string | undefined;
    let comparePeriod: number | undefined;
    let value = 0;

    if (hasCompareTo) {
      compareMode = 'indicator';
      compareIndicator = normalizeIndicator(c.compareTo);
      const rhsHasPeriod = !NO_PERIOD_INDICATORS.has(compareIndicator) && !compareIndicator.startsWith('PAT_');
      if (typeof c.comparePeriod === 'number' && Number.isFinite(c.comparePeriod)) {
        period = lhsHasPeriod ? (rawPeriod ?? 14) : 0;
        comparePeriod = Math.max(0, Math.floor(c.comparePeriod));
      } else if (!lhsHasPeriod && rhsHasPeriod) {
        // Handle compact syntax: { indicator: "CLOSE", compareTo: "EMA", period: 20 }
        period = 0;
        comparePeriod = rawPeriod ?? 20;
      } else {
        period = lhsHasPeriod ? (rawPeriod ?? 14) : 0;
        comparePeriod = rhsHasPeriod ? 14 : 0;
      }
    } else {
      period = lhsHasPeriod ? (rawPeriod ?? (indicator === 'RVOL' ? 20 : 14)) : 0;
      value = typeof c.value === 'number' && Number.isFinite(c.value) ? c.value : 0;
    }

    return {
      id: `imp-c-${idx + 1}`,
      kind: 'condition',
      enabled: c.enabled !== false,
      indicator,
      period,
      operator,
      compareMode,
      value,
      valueHigh: typeof c.valueHigh === 'number' ? c.valueHigh : undefined,
      compareIndicator,
      comparePeriod,
      compareMultiplier: typeof c.compareMultiplier === 'number' ? c.compareMultiplier : 1,
      timeframe,
      offset: typeof c.offset === 'number' && Number.isFinite(c.offset) ? Math.max(0, Math.floor(c.offset)) : 0,
    };
  });

  const exprParts = children.map((ch) => {
    const lhs = ch.period > 0 ? `${ch.indicator}(${ch.period})` : ch.indicator;
    const opStr =
      ch.operator === 'lt' ? '<'
      : ch.operator === 'gt' ? '>'
      : ch.operator === 'lte' ? '<='
      : ch.operator === 'gte' ? '>='
      : ch.operator === 'eq' ? '=='
      : ch.operator === 'neq' ? '!='
      : ch.operator === 'crosses_above' ? 'crosses above'
      : ch.operator === 'crosses_below' ? 'crosses below'
      : ch.operator;
    const rhs = ch.compareMode === 'indicator'
      ? `${ch.compareIndicator}${ch.comparePeriod ? `(${ch.comparePeriod})` : ''}`
      : String(ch.value);
    return `${lhs} ${opStr} ${rhs}`;
  });

  return {
    id: `imp-${Date.now()}`,
    name,
    description: typeof obj.description === 'string' ? obj.description : `Imported JSON setup (${children.length} conditions)`,
    category: 'custom',
    mode: 'builder',
    expression: exprParts.join(` ${logic} `),
    timeframe,
    isPrebuilt: false,
    rootGroup: {
      id: `grp-imp-${Date.now()}`,
      kind: 'group',
      logic,
      enabled: true,
      children,
    },
    universe: { scope: 'all', sectors: [], symbols: [] },
  };
}

export function runScannerOverStocks(params: {
  stocks: StockSecurity[];
  definition: ScannerDefinition;
  dataStatus: DataAvailabilityStatus;
  watchlistSymbols?: string[];
  includeUnmatched?: boolean;
}): { rows: ScannerResultRow[]; universeCount: number; matchedCount: number; durationMs: number; error?: string } {
  const start = Date.now();
  const { stocks, definition, dataStatus, watchlistSymbols = [], includeUnmatched = false } = params;

  if (!TIMEFRAME_SUPPORT[definition.timeframe].supported) {
    return {
      rows: [],
      universeCount: 0,
      matchedCount: 0,
      durationMs: Date.now() - start,
      error: `Timeframe ${definition.timeframe} is unavailable: ${TIMEFRAME_SUPPORT[definition.timeframe].reason}.`,
    };
  }

  let compiledExpr: ReturnType<typeof compileSafeExpression> | null = null;
  if (definition.mode === 'expression') {
    try {
      compiledExpr = compileSafeExpression(definition.expression);
    } catch (err: unknown) {
      return {
        rows: [],
        universeCount: 0,
        matchedCount: 0,
        durationMs: Date.now() - start,
        error: err instanceof Error ? err.message : 'Invalid expression syntax.',
      };
    }
  }

  const u = definition.universe;
  const filteredUniverse = stocks.filter((s) => {
    if (u.scope === 'sectors' && u.sectors.length > 0 && !u.sectors.includes(s.sector)) return false;
    if (u.scope === 'symbols' && u.symbols.length > 0 && !u.symbols.includes(s.symbol)) return false;
    if (u.scope === 'watchlist' && watchlistSymbols.length > 0 && !watchlistSymbols.includes(s.symbol)) return false;
    if (u.minPrice !== undefined && s.ltp < u.minPrice) return false;
    if (u.maxPrice !== undefined && s.ltp > u.maxPrice) return false;
    if (u.minMarketCapB !== undefined && s.fundamentals.marketCap < u.minMarketCapB) return false;
    if (u.maxMarketCapB !== undefined && s.fundamentals.marketCap > u.maxMarketCapB) return false;
    if (u.minVolume !== undefined && s.volume < u.minVolume) return false;
    return true;
  });

  const rows: ScannerResultRow[] = [];

  for (const s of filteredUniverse) {
    const bars = resampleForScanner(s.history, definition.timeframe);
    if (bars.length === 0) continue;
    const ctx = new SecurityIndicatorContext(bars, s);
    const lastIdx = bars.length - 1;

    let matched = false;
    let details: ConditionEvalDetail[] = [];

    if (definition.mode === 'expression' && compiledExpr) {
      const res = compiledExpr.evaluate(ctx, lastIdx);
      matched = res.passed;
      details = [{ id: 'expr', label: compiledExpr.source, passed: res.passed, lhs: res.value, rhs: 1 }];
    } else {
      const res = evaluateGroup(definition.rootGroup, ctx, lastIdx);
      matched = res.passed;
      details = res.details;
    }

    const row: ScannerResultRow = {
      symbol: s.symbol,
      name: s.name,
      sector: s.sector,
      ltp: bars[lastIdx].close,
      prevClose: lastIdx > 0 ? bars[lastIdx - 1].close : bars[lastIdx].close,
      change: s.change,
      changePercent: s.changePercent,
      volume: bars[lastIdx].volume,
      relativeVolume: Number((ctx.getValueAt('RVOL', 20, lastIdx) ?? 0).toFixed(2)),
      turnover: s.turnover,
      marketCapB: s.fundamentals.marketCap,
      rsi14: ctx.getValueAt('RSI', 14, lastIdx) !== null ? Number(ctx.getValueAt('RSI', 14, lastIdx)!.toFixed(1)) : null,
      macdLine: ctx.getValueAt('MACD_LINE', undefined, lastIdx) !== null ? Number(ctx.getValueAt('MACD_LINE', undefined, lastIdx)!.toFixed(2)) : null,
      macdSignal: ctx.getValueAt('MACD_SIGNAL', undefined, lastIdx) !== null ? Number(ctx.getValueAt('MACD_SIGNAL', undefined, lastIdx)!.toFixed(2)) : null,
      ema20: ctx.getValueAt('EMA', 20, lastIdx) !== null ? Number(ctx.getValueAt('EMA', 20, lastIdx)!.toFixed(2)) : null,
      sma50: ctx.getValueAt('SMA', 50, lastIdx) !== null ? Number(ctx.getValueAt('SMA', 50, lastIdx)!.toFixed(2)) : null,
      supertrendDir: ctx.getValueAt('SUPERTREND_DIR', 10, lastIdx),
      patterns: ctx.getDetectedPatternsAt(lastIdx),
      eps: s.fundamentals.eps,
      pe: s.fundamentals.peRatio,
      pb: s.fundamentals.pbRatio,
      roe: s.fundamentals.roe,
      matched,
      passedCount: details.filter((d) => d.passed).length,
      totalCount: details.length,
      details,
      dataStatus,
    };

    if (matched || includeUnmatched) rows.push(row);
  }

  return {
    rows,
    universeCount: filteredUniverse.length,
    matchedCount: rows.filter((r) => r.matched).length,
    durationMs: Date.now() - start,
  };
}

/**
 * Bias-free historical scanner backtester:
 * - Evaluates signal strictly at bar t close using bars 0..t only
 * - Enters at bar t+1 open (no look-ahead bias)
 * - Exits at bar t+1+holdingBars close
 */
export function runHistoricalScannerBacktest(
  stock: StockSecurity,
  config: ScannerBacktestConfig,
): ScannerBacktestResult {
  const compiled = compileSafeExpression(config.expression);
  const ctx = new SecurityIndicatorContext(stock.history, stock);
  const bars = stock.history;
  const hold = Math.max(1, Math.min(60, Math.floor(config.holdingBars)));
  let cash = Math.max(10_000, config.initialCapital);
  let peak = cash;
  let maxDd = 0;

  const trades: ScannerBacktestTrade[] = [];
  const equityCurve: { time: string; value: number }[] = [];

  for (let t = 30; t < bars.length - hold - 1; t++) {
    const evalRes = compiled.evaluate(ctx, t);
    if (!evalRes.passed) {
      equityCurve.push({ time: bars[t].time, value: Number(cash.toFixed(2)) });
      continue;
    }

    const entryBar = bars[t + 1];
    const exitBar = bars[t + 1 + hold];
    const shares = Math.floor((cash * 0.96) / Math.max(1, entryBar.open));
    if (shares < 1) continue;

    const buyFees = config.includeFees ? calculateTradeFees({ side: 'BUY', quantity: shares, price: entryBar.open }) : null;
    const cost = buyFees ? buyFees.netPayable : shares * entryBar.open;
    const sellFees = config.includeFees
      ? calculateTradeFees({ side: 'SELL', quantity: shares, price: exitBar.close, waccForSale: entryBar.open })
      : null;
    const proceeds = sellFees ? sellFees.netPayable : shares * exitBar.close;

    const pnl = proceeds - cost;
    cash += pnl;
    peak = Math.max(peak, cash);
    maxDd = Math.max(maxDd, peak > 0 ? ((peak - cash) / peak) * 100 : 0);

    trades.push({
      signalDate: bars[t].time,
      entryDate: entryBar.time,
      exitDate: exitBar.time,
      entryPrice: entryBar.open,
      exitPrice: exitBar.close,
      returnPct: cost > 0 ? (pnl / cost) * 100 : 0,
      pnlNpr: pnl,
    });
    equityCurve.push({ time: exitBar.time, value: Number(cash.toFixed(2)) });
    t += hold; // non-overlapping position sizing
  }

  const wins = trades.filter((tr) => tr.pnlNpr > 0);
  const losses = trades.filter((tr) => tr.pnlNpr <= 0);
  const grossWin = wins.reduce((s, tr) => s + tr.pnlNpr, 0);
  const grossLoss = Math.abs(losses.reduce((s, tr) => s + tr.pnlNpr, 0));

  return {
    symbol: stock.symbol,
    expression: config.expression,
    holdingBars: hold,
    signalCount: trades.length,
    winRatePct: trades.length ? (wins.length / trades.length) * 100 : 0,
    avgReturnPct: trades.length ? trades.reduce((s, tr) => s + tr.returnPct, 0) / trades.length : 0,
    totalReturnPct: ((cash - config.initialCapital) / config.initialCapital) * 100,
    maxDrawdownPct: maxDd,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 9.9 : 0,
    finalEquity: cash,
    equityCurve,
    trades,
    disclaimer: 'Simulated historical backtest using next-bar open entry (no look-ahead). Past simulated results do not guarantee actual future performance.',
  };
}

export function exportScanResultsCsv(rows: ScannerResultRow[]): string {
  const header = [
    'symbol', 'name', 'sector', 'ltp', 'change_pct', 'rsi14', 'macd', 'ema20',
    'volume', 'relative_volume', 'pe', 'pb', 'roe', 'matched', 'passed_conditions', 'data_status',
  ];
  const escape = (v: string | number | boolean | null) => {
    const str = v === null ? '' : String(v);
    return str.includes(',') || str.includes('"') ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const lines = rows.map((r) =>
    [
      r.symbol, r.name, r.sector, r.ltp.toFixed(2), r.changePercent.toFixed(2),
      r.rsi14 ?? '', r.macdLine ?? '', r.ema20 ?? '', r.volume, r.relativeVolume,
      r.pe, r.pb, r.roe, r.matched, `${r.passedCount}/${r.totalCount}`, r.dataStatus,
    ]
      .map(escape)
      .join(','),
  );
  return [header.join(','), ...lines].join('\n');
}
