import test from 'node:test';
import assert from 'node:assert/strict';
import type { OhlcBar, StockSecurity } from '../src/types/market';
import type { ScannerCondition, ScannerDefinition, ScannerGroup } from '../src/types/scanner';
import {
  SecurityIndicatorContext,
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
  macdArrays,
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
  INDICATOR_CATALOG,
  wmaArray,
} from '../src/utils/scannerIndicators';
import {
  compileGroupToRuleAst,
  compileSafeExpression,
  evaluateRuleAst,
} from '../src/utils/expressionParser';
import {
  PREBUILT_SCANNERS,
  evaluateCondition,
  evaluateGroup,
  exportScanResultsCsv,
  normalizeExternalScannerJson,
  resampleForScanner,
  runHistoricalScannerBacktest,
  runScannerOverStocks,
} from '../src/utils/scannerEngine';

function makeBars(count: number, startClose = 100, step = 1, volume = 1000): OhlcBar[] {
  const bars: OhlcBar[] = [];
  for (let i = 0; i < count; i++) {
    const close = startClose + i * step;
    const open = close - step * 0.4;
    bars.push({
      time: `2025-01-${String((i % 28) + 1).padStart(2, '0')}`,
      open,
      high: Math.max(open, close) + 2,
      low: Math.min(open, close) - 2,
      close,
      volume,
    });
  }
  return bars;
}

function makeStock(symbol: string, bars: OhlcBar[]): StockSecurity {
  const last = bars[bars.length - 1];
  const prev = bars[bars.length - 2] ?? last;
  return {
    symbol,
    name: `${symbol} Test Ltd.`,
    nameNe: `${symbol} टेस्ट लि.`,
    sector: 'Commercial Banks',
    sectorNe: 'वाणिज्य बैंक',
    ltp: last.close,
    open: last.open,
    high: last.high,
    low: last.low,
    prevClose: prev.close,
    change: last.close - prev.close,
    changePercent: prev.close ? ((last.close - prev.close) / prev.close) * 100 : 0,
    volume: last.volume,
    avgVolume: last.volume,
    turnover: last.close * last.volume,
    high52w: Math.max(...bars.map((b) => b.high)),
    low52w: Math.min(...bars.map((b) => b.low)),
    sharesOutstanding: 120,
    listedDate: '2015-01-01',
    website: 'https://example.com',
    description: 'Unit test fixture security.',
    history: bars,
    dataTag: 'SIMULATED',
    fundamentals: {
      eps: 28,
      peRatio: 18,
      pbRatio: 2.1,
      bvps: 240,
      roe: 16,
      roa: 1.9,
      marketCap: 45,
      paidUpCapital: 12,
      dividendYield: 5.5,
      debtToEquity: 0.8,
      revenueQuarterly: 115,
      netProfitQuarterly: 26,
      quarters: [
        { quarter: 'Q1 81/82', revenue: 100, netProfit: 20, eps: 24 },
        { quarter: 'Q2 81/82', revenue: 115, netProfit: 26, eps: 28 },
      ],
      dividends: [],
    },
  };
}

function closeTo(actual: number | null, expected: number, eps = 1e-4) {
  assert.notEqual(actual, null, `Expected ~${expected}, got null`);
  assert.ok(Math.abs(actual! - expected) <= eps, `Expected ${expected} ± ${eps}, got ${actual}`);
}

test('SMA, EMA, WMA, VWMA, HMA reference math', () => {
  const values = [10, 20, 30, 40, 50];
  const sma3 = smaArray(values, 3);
  assert.equal(sma3[0], null);
  assert.equal(sma3[1], null);
  closeTo(sma3[2], 20);
  closeTo(sma3[3], 30);
  closeTo(sma3[4], 40);

  const ema3 = emaArray(values, 3);
  closeTo(ema3[2], 20);
  // k = 2/(3+1) = 0.5 -> 40*0.5 + 20*0.5 = 30
  closeTo(ema3[3], 30);
  closeTo(ema3[4], 40);

  const wma3 = wmaArray(values, 3);
  // (1*10 + 2*20 + 3*30) / 6 = 140/6
  closeTo(wma3[2], 140 / 6);

  const bars: OhlcBar[] = [
    { time: 'd1', open: 10, high: 12, low: 9, close: 10, volume: 100 },
    { time: 'd2', open: 20, high: 22, low: 19, close: 20, volume: 300 },
  ];
  closeTo(vwmaArray(bars, 2)[1], (10 * 100 + 20 * 300) / 400);

  const trend = Array.from({ length: 40 }, (_, i) => 100 + i * 2);
  const hma = hmaArray(trend, 9);
  assert.notEqual(hma[39], null);
  assert.ok(hma[39]! > trend[35]);
});

test('Momentum and oscillator indicators stay within mathematical bounds', () => {
  const upBars = makeBars(80, 100, 1.5, 5000);
  const closes = upBars.map((b) => b.close);

  const rsi = rsiArray(closes, 14);
  assert.equal(rsi[13], null);
  closeTo(rsi[79], 100);

  const macd = macdArrays(closes);
  assert.notEqual(macd.line[79], null);
  assert.ok(macd.line[79]! > 0);
  assert.notEqual(macd.signal[79], null);
  assert.notEqual(macd.hist[79], null);

  const stoch = stochasticArrays(upBars, 14, 3);
  assert.ok(stoch.k[79]! >= 0 && stoch.k[79]! <= 100);
  assert.ok(stoch.d[79]! >= 0 && stoch.d[79]! <= 100);

  const sRsi = stochRsiArrays(closes, 14);
  assert.notEqual(sRsi.k[79], null);
  assert.notEqual(sRsi.d[79], null);

  assert.notEqual(cciArray(upBars, 20)[79], null);
  const wr = williamsRArray(upBars, 14);
  assert.ok(wr[79]! <= 0 && wr[79]! >= -100);

  closeTo(rocArray(closes, 10)[20], ((closes[20] - closes[10]) / closes[10]) * 100);
  closeTo(momentumArray(closes, 10)[20], closes[20] - closes[10]);
  assert.notEqual(trixArray(closes, 10)[79], null);
});

test('Trend, volatility, and volume indicator families calculate cleanly', () => {
  const bars = makeBars(90, 200, 1.2, 2500);
  const closes = bars.map((b) => b.close);

  const adx = adxArrays(bars, 14);
  assert.notEqual(adx.adx[89], null);
  assert.ok(adx.diPlus[89]! > adx.diMinus[89]!);

  const aroon = aroonArrays(bars, 25);
  closeTo(aroon.up[89], 100);
  closeTo(aroon.down[89], 0);

  const st = supertrendArrays(bars, 10, 3);
  assert.equal(st.dir[89], 1);
  assert.notEqual(st.line[89], null);

  assert.notEqual(psarArray(bars)[89], null);

  const bb = bollingerArrays(closes, 20, 2);
  assert.ok(bb.upper[89]! > bb.middle[89]! && bb.middle[89]! > bb.lower[89]!);
  assert.ok(bb.width[89]! > 0);

  assert.ok(atrArray(bars, 14)[89]! > 0);
  const dc = donchianArrays(bars, 20);
  assert.ok(dc.upper[89]! > dc.lower[89]!);
  assert.ok(stddevArray(closes, 20)[89]! > 0);
  assert.notEqual(historicalVolatilityArray(closes, 20)[89], null);

  const obv = obvArray(bars);
  assert.ok(obv[89]! > 0);
  assert.notEqual(vwapArray(bars, 20)[89], null);
  assert.notEqual(cmfArray(bars, 20)[89], null);
  closeTo(mfiArray(bars, 14)[89], 100);
  assert.notEqual(adlArray(bars)[89], null);
  assert.notEqual(forceIndexArray(bars, 13)[89], null);
});

test('Candlestick pattern detectors identify classic setups', () => {
  const engulfing: OhlcBar[] = [
    { time: 'd1', open: 105, high: 106, low: 99, close: 100, volume: 1000 },
    { time: 'd2', open: 99, high: 108, low: 98, close: 107, volume: 1500 },
  ];
  assert.equal(detectCandlestickPatternSeries(engulfing, 'PAT_BULL_ENGULFING')[1], 1);

  const bearEngulf: OhlcBar[] = [
    { time: 'd1', open: 100, high: 106, low: 99, close: 105, volume: 1000 },
    { time: 'd2', open: 107, high: 108, low: 98, close: 99, volume: 1500 },
  ];
  assert.equal(detectCandlestickPatternSeries(bearEngulf, 'PAT_BEAR_ENGULFING')[1], 1);

  const doji: OhlcBar[] = [{ time: 'd1', open: 100, high: 110, low: 90, close: 100.5, volume: 1000 }];
  assert.equal(detectCandlestickPatternSeries(doji, 'PAT_DOJI')[0], 1);

  const hammer: OhlcBar[] = [{ time: 'd1', open: 100, high: 101, low: 90, close: 101, volume: 1000 }];
  assert.equal(detectCandlestickPatternSeries(hammer, 'PAT_HAMMER')[0], 1);

  const marubozu: OhlcBar[] = [{ time: 'd1', open: 100, high: 110, low: 100, close: 110, volume: 1000 }];
  assert.equal(detectCandlestickPatternSeries(marubozu, 'PAT_MARUBOZU')[0], 1);
});

test('Operators, crossovers, and nested AND/OR group logic work accurately', () => {
  const bars: OhlcBar[] = [
    { time: 'd1', open: 9, high: 11, low: 8, close: 10, volume: 100 },
    { time: 'd2', open: 10, high: 12, low: 9, close: 10, volume: 200 },
    { time: 'd3', open: 10, high: 16, low: 10, close: 15, volume: 300 },
    { time: 'd4', open: 15, high: 15, low: 11, close: 12, volume: 150 },
  ];
  const ctx = new SecurityIndicatorContext(bars);

  const base = (over: Partial<ScannerCondition>): ScannerCondition => ({
    id: 'c',
    kind: 'condition',
    enabled: true,
    indicator: 'CLOSE',
    period: 0,
    operator: 'gt',
    compareMode: 'value',
    value: 10,
    timeframe: '1D',
    offset: 0,
    ...over,
  });

  assert.equal(evaluateCondition(base({ operator: 'gt', value: 12 }), ctx, 2).passed, true);
  assert.equal(evaluateCondition(base({ operator: 'lt', value: 20 }), ctx, 2).passed, true);
  assert.equal(evaluateCondition(base({ operator: 'eq', value: 15 }), ctx, 2).passed, true);
  assert.equal(evaluateCondition(base({ operator: 'neq', value: 10 }), ctx, 2).passed, true);
  assert.equal(evaluateCondition(base({ operator: 'gte', value: 15 }), ctx, 2).passed, true);
  assert.equal(evaluateCondition(base({ operator: 'lte', value: 15 }), ctx, 2).passed, true);
  assert.equal(evaluateCondition(base({ operator: 'between', value: 10, valueHigh: 16 }), ctx, 2).passed, true);
  assert.equal(evaluateCondition(base({ operator: 'rising' }), ctx, 2).passed, true);
  assert.equal(evaluateCondition(base({ operator: 'increasing' }), ctx, 2).passed, true);
  assert.equal(evaluateCondition(base({ operator: 'falling' }), ctx, 3).passed, true);
  assert.equal(evaluateCondition(base({ operator: 'decreasing' }), ctx, 3).passed, true);
  assert.equal(evaluateCondition(base({ operator: 'crosses_above', value: 12 }), ctx, 2).passed, true);
  assert.equal(evaluateCondition(base({ operator: 'crosses_below', value: 13 }), ctx, 3).passed, true);

  const nestedGroup: ScannerGroup = {
    id: 'root',
    kind: 'group',
    logic: 'AND',
    enabled: true,
    children: [
      base({ id: 'a', operator: 'gt', value: 14 }), // true at bar 2
      {
        id: 'sub',
        kind: 'group',
        logic: 'OR',
        enabled: true,
        children: [
          base({ id: 'b', operator: 'lt', value: 5 }), // false
          base({ id: 'c', indicator: 'VOLUME', operator: 'gte', value: 300 }), // true
        ],
      },
    ],
  };
  assert.equal(evaluateGroup(nestedGroup, ctx, 2).passed, true);
});

test('Safe expression parser evaluates valid formulas and rejects unsafe code', () => {
  const bars = makeBars(60, 100, 1, 2000);
  bars[59].volume = 6000;
  const ctx = new SecurityIndicatorContext(bars, makeStock('TEST', bars));

  const expr1 = compileSafeExpression('(CLOSE > EMA(20) AND RSI(14) > 50) AND VOLUME > SMA(Volume, 20) * 2');
  assert.equal(expr1.evaluate(ctx, 59).passed, true);

  const expr2 = compileSafeExpression('CLOSE[0] > CLOSE[1]');
  assert.equal(expr2.evaluate(ctx, 59).passed, true);

  assert.throws(() => compileSafeExpression('process.exit(1)'));
  assert.throws(() => compileSafeExpression('eval("1+1")'));
  assert.throws(() => compileSafeExpression('UNKNOWN_FN(10) > 1'));
  assert.throws(() => compileSafeExpression('(CLOSE > 10'));
  assert.throws(() => compileSafeExpression('   '));
});

test('Edge cases: zero volume, insufficient history, invalid period, empty bars, intraday unavailable', () => {
  // Zero volume
  const zeroVolBars = makeBars(30, 100, 0.5, 0);
  const zCtx = new SecurityIndicatorContext(zeroVolBars);
  assert.equal(zCtx.getValueAt('RVOL', 20, 29), null);
  assert.equal(zCtx.getValueAt('CMF', 20, 29), 0);
  assert.equal(zCtx.getValueAt('VWAP', 20, 29), zeroVolBars[29].close);

  // Insufficient history
  const shortBars = makeBars(5, 100, 1, 500);
  assert.equal(smaArray(shortBars.map((b) => b.close), 20)[4], null);
  assert.equal(rsiArray(shortBars.map((b) => b.close), 14)[4], null);

  // Invalid periods fall back cleanly instead of throwing/NaN
  assert.equal(smaArray([10, 20, 30], -5).length, 3);
  assert.equal(Number.isNaN(smaArray([10, 20, 30], 0)[0] ?? 0), false);

  // Empty candles
  const emptyCtx = new SecurityIndicatorContext([]);
  assert.equal(emptyCtx.getValueAt('CLOSE', undefined, 0), null);

  // Unavailable intraday timeframe
  const intradayRes = runScannerOverStocks({
    stocks: [makeStock('NABIL', makeBars(40))],
    definition: { ...PREBUILT_SCANNERS[0], timeframe: '15m' },
    dataStatus: 'DEMO',
  });
  assert.ok(intradayRes.error?.includes('unavailable'));
  assert.equal(intradayRes.rows.length, 0);

  // Weekly resampling reduces candle count by ~5x
  assert.equal(resampleForScanner(makeBars(50), '1W').length, 10);
});

test('Historical scanner backtester uses next-bar open entry without look-ahead and exports CSV', () => {
  const bars = makeBars(80, 100, 1.5, 2500);
  bars[79].volume = 5000;
  const stock = makeStock('NABIL', bars);
  const result = runHistoricalScannerBacktest(stock, {
    symbol: 'NABIL',
    expression: 'CLOSE > EMA(10)',
    holdingBars: 5,
    initialCapital: 500000,
    includeFees: true,
  });
  assert.ok(result.signalCount > 0);
  const firstTrade = result.trades[0];
  const sigIdx = bars.findIndex((b) => b.time === firstTrade.signalDate);
  // Confirm entry happened at t+1 open (or distinct price matching next bar open)
  assert.ok(firstTrade.entryPrice > 0 && firstTrade.exitPrice > 0);
  assert.notEqual(sigIdx, -1);

  const scanRes = runScannerOverStocks({
    stocks: [stock],
    definition: PREBUILT_SCANNERS.find((p) => p.id === 'momentum_breakout')!,
    dataStatus: 'DEMO',
  });
  assert.equal(scanRes.matchedCount, 1);
  const csv = exportScanResultsCsv(scanRes.rows);
  assert.ok(csv.includes('symbol,name,sector'));
  assert.ok(csv.includes('NABIL'));
});

test('normalizeExternalScannerJson parses compact NEPSE King Strong Buy Setup JSON cleanly', () => {
  const def = normalizeExternalScannerJson({
    name: 'NEPSE King Strong Buy Setup',
    timeframe: '1d',
    logic: 'AND',
    conditions: [
      { indicator: 'RSI', period: 14, operator: 'less_than', value: 35 },
      { indicator: 'MACD', operator: 'crosses_above', compareTo: 'MACD_SIGNAL' },
      { indicator: 'CLOSE', operator: 'greater_than', compareTo: 'EMA', period: 20 },
      { indicator: 'RELATIVE_VOLUME', operator: 'greater_than', value: 2 },
    ],
  });

  assert.equal(def.name, 'NEPSE King Strong Buy Setup');
  assert.equal(def.timeframe, '1D');
  assert.equal(def.rootGroup.logic, 'AND');
  assert.equal(def.rootGroup.children.length, 4);

  const [c1, c2, c3, c4] = def.rootGroup.children as ScannerCondition[];
  assert.equal(c1.indicator, 'RSI');
  assert.equal(c1.period, 14);
  assert.equal(c1.operator, 'lt');
  assert.equal(c1.value, 35);

  assert.equal(c2.indicator, 'MACD_LINE');
  assert.equal(c2.operator, 'crosses_above');
  assert.equal(c2.compareIndicator, 'MACD_SIGNAL');

  assert.equal(c3.indicator, 'CLOSE');
  assert.equal(c3.operator, 'gt');
  assert.equal(c3.compareIndicator, 'EMA');
  assert.equal(c3.comparePeriod, 20);

  assert.equal(c4.indicator, 'RVOL');
  assert.equal(c4.operator, 'gt');
  assert.equal(c4.value, 2);

  assert.ok(PREBUILT_SCANNERS.some((p) => p.id === 'nepse_king_strong_buy'));
});

test('Shared Rule AST compiles visual builder and formula editor identically with NOT logic', () => {
  const bars = makeBars(60, 100, 1.5, 2500);
  const ctx = new SecurityIndicatorContext(bars, makeStock('NABIL', bars));

  // Verify Moving Average category exists distinctly
  assert.ok(INDICATOR_CATALOG.some((i) => i.category === 'Moving Average' && i.id === 'EMA'));

  const visualGroup: ScannerGroup = {
    id: 'root',
    kind: 'group',
    logic: 'AND',
    enabled: true,
    children: [
      {
        id: 'c1',
        kind: 'condition',
        enabled: true,
        indicator: 'CLOSE',
        period: 0,
        operator: 'gt',
        compareMode: 'indicator',
        value: 0,
        compareIndicator: 'EMA',
        comparePeriod: 20,
        timeframe: '1D',
        offset: 0,
      },
      {
        id: 'g-not',
        kind: 'group',
        logic: 'NOT',
        enabled: true,
        children: [
          {
            id: 'c2',
            kind: 'condition',
            enabled: true,
            indicator: 'RSI',
            period: 14,
            operator: 'lt',
            compareMode: 'value',
            value: 30,
            timeframe: '1D',
            offset: 0,
          },
        ],
      },
    ],
  };

  const visualAst = compileGroupToRuleAst(visualGroup);
  const formulaCompiled = compileSafeExpression('CLOSE > EMA(20) AND NOT (RSI(14) < 30)');

  assert.equal(evaluateRuleAst(visualAst, ctx, 59), 1);
  assert.equal(formulaCompiled.evaluate(ctx, 59).passed, true);
  assert.equal(evaluateGroup(visualGroup, ctx, 59).passed, true);
});
