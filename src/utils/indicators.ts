import type { BacktestResult, BacktestTrade, OhlcBar, StrategyConfig } from '../types/market';
import { calculateTradeFees } from './nepseFees.ts';

export interface SeriesPoint {
  time: string;
  value: number;
}

export function computeSMA(bars: OhlcBar[], period: number): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  if (bars.length < period) return out;
  let sum = 0;
  for (let i = 0; i < bars.length; i++) {
    sum += bars[i].close;
    if (i >= period) sum -= bars[i - period].close;
    if (i >= period - 1) {
      out.push({ time: bars[i].time, value: Number((sum / period).toFixed(2)) });
    }
  }
  return out;
}

export function computeEMA(bars: OhlcBar[], period: number): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  if (bars.length < period) return out;
  const k = 2 / (period + 1);
  let ema = 0;
  for (let i = 0; i < period; i++) ema += bars[i].close;
  ema /= period;
  out.push({ time: bars[period - 1].time, value: Number(ema.toFixed(2)) });
  for (let i = period; i < bars.length; i++) {
    ema = bars[i].close * k + ema * (1 - k);
    out.push({ time: bars[i].time, value: Number(ema.toFixed(2)) });
  }
  return out;
}

export function computeBollingerBands(
  bars: OhlcBar[],
  period = 20,
  mult = 2,
): { upper: SeriesPoint[]; middle: SeriesPoint[]; lower: SeriesPoint[] } {
  const upper: SeriesPoint[] = [];
  const middle: SeriesPoint[] = [];
  const lower: SeriesPoint[] = [];
  for (let i = period - 1; i < bars.length; i++) {
    const slice = bars.slice(i - period + 1, i + 1);
    const mean = slice.reduce((a, b) => a + b.close, 0) / period;
    const variance = slice.reduce((a, b) => a + (b.close - mean) ** 2, 0) / period;
    const std = Math.sqrt(variance);
    const time = bars[i].time;
    middle.push({ time, value: Number(mean.toFixed(2)) });
    upper.push({ time, value: Number((mean + mult * std).toFixed(2)) });
    lower.push({ time, value: Number((mean - mult * std).toFixed(2)) });
  }
  return { upper, middle, lower };
}

export function computeRSI(bars: OhlcBar[], period = 14): SeriesPoint[] {
  const out: SeriesPoint[] = [];
  if (bars.length <= period) return out;
  let gains = 0;
  let losses = 0;
  for (let i = 1; i <= period; i++) {
    const diff = bars[i].close - bars[i - 1].close;
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  let avgGain = gains / period;
  let avgLoss = losses / period;
  let rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  out.push({ time: bars[period].time, value: Number((100 - 100 / (1 + rs)).toFixed(2)) });

  for (let i = period + 1; i < bars.length; i++) {
    const diff = bars[i].close - bars[i - 1].close;
    const gain = diff > 0 ? diff : 0;
    const loss = diff < 0 ? -diff : 0;
    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;
    rs = avgLoss === 0 ? 100 : avgGain / avgLoss;
    out.push({ time: bars[i].time, value: Number((100 - 100 / (1 + rs)).toFixed(2)) });
  }
  return out;
}

export function computeMACD(
  bars: OhlcBar[],
  fast = 12,
  slow = 26,
  signalPeriod = 9,
): { macd: SeriesPoint[]; signal: SeriesPoint[]; histogram: SeriesPoint[] } {
  const fastEma = computeEMA(bars, fast);
  const slowEma = computeEMA(bars, slow);
  const fastMap = new Map(fastEma.map((p) => [p.time, p.value]));
  const macd: SeriesPoint[] = [];

  for (const s of slowEma) {
    const f = fastMap.get(s.time);
    if (f !== undefined) {
      macd.push({ time: s.time, value: Number((f - s.value).toFixed(2)) });
    }
  }

  const signal: SeriesPoint[] = [];
  const histogram: SeriesPoint[] = [];
  if (macd.length >= signalPeriod) {
    const k = 2 / (signalPeriod + 1);
    let sig = macd.slice(0, signalPeriod).reduce((a, b) => a + b.value, 0) / signalPeriod;
    signal.push({ time: macd[signalPeriod - 1].time, value: Number(sig.toFixed(2)) });
    histogram.push({
      time: macd[signalPeriod - 1].time,
      value: Number((macd[signalPeriod - 1].value - sig).toFixed(2)),
    });
    for (let i = signalPeriod; i < macd.length; i++) {
      sig = macd[i].value * k + sig * (1 - k);
      signal.push({ time: macd[i].time, value: Number(sig.toFixed(2)) });
      histogram.push({
        time: macd[i].time,
        value: Number((macd[i].value - sig).toFixed(2)),
      });
    }
  }
  return { macd, signal, histogram };
}

export function computeStochastic(
  bars: OhlcBar[],
  kPeriod = 14,
  dPeriod = 3,
): { k: SeriesPoint[]; d: SeriesPoint[] } {
  const kLine: SeriesPoint[] = [];
  for (let i = kPeriod - 1; i < bars.length; i++) {
    const slice = bars.slice(i - kPeriod + 1, i + 1);
    const highest = Math.max(...slice.map((b) => b.high));
    const lowest = Math.min(...slice.map((b) => b.low));
    const denom = highest - lowest;
    const val = denom === 0 ? 50 : ((bars[i].close - lowest) / denom) * 100;
    kLine.push({ time: bars[i].time, value: Number(val.toFixed(2)) });
  }
  const dLine: SeriesPoint[] = [];
  for (let i = dPeriod - 1; i < kLine.length; i++) {
    const avg = kLine.slice(i - dPeriod + 1, i + 1).reduce((s, p) => s + p.value, 0) / dPeriod;
    dLine.push({ time: kLine[i].time, value: Number(avg.toFixed(2)) });
  }
  return { k: kLine, d: dLine };
}

export function computeADX(bars: OhlcBar[], period = 14): number {
  if (bars.length < period + 2) return 20;
  let trSum = 0;
  let plusDmSum = 0;
  let minusDmSum = 0;
  for (let i = bars.length - period; i < bars.length; i++) {
    const cur = bars[i];
    const prev = bars[i - 1];
    const tr = Math.max(
      cur.high - cur.low,
      Math.abs(cur.high - prev.close),
      Math.abs(cur.low - prev.close),
    );
    const upMove = cur.high - prev.high;
    const downMove = prev.low - cur.low;
    const plusDm = upMove > downMove && upMove > 0 ? upMove : 0;
    const minusDm = downMove > upMove && downMove > 0 ? downMove : 0;
    trSum += tr;
    plusDmSum += plusDm;
    minusDmSum += minusDm;
  }
  if (trSum === 0) return 0;
  const plusDi = (plusDmSum / trSum) * 100;
  const minusDi = (minusDmSum / trSum) * 100;
  const sum = plusDi + minusDi;
  return sum === 0 ? 0 : Number(((Math.abs(plusDi - minusDi) / sum) * 100).toFixed(1));
}

export function computePivots(bars: OhlcBar[]) {
  const last = bars[bars.length - 1];
  const p = (last.high + last.low + last.close) / 3;
  return {
    r2: Number((p + (last.high - last.low)).toFixed(2)),
    r1: Number((2 * p - last.low).toFixed(2)),
    pivot: Number(p.toFixed(2)),
    s1: Number((2 * p - last.high).toFixed(2)),
    s2: Number((p - (last.high - last.low)).toFixed(2)),
  };
}

export interface TechnicalSummary {
  trend: 'Uptrend' | 'Downtrend' | 'Sideways';
  rsi: number;
  macdHist: number;
  adx: number;
  stochK: number;
  sma20: number;
  ema50: number;
  crossover: 'Golden Cross (20/50)' | 'Death Cross (20/50)' | 'None';
  breakout: '20-Day High Breakout' | '20-Day Low Breakdown' | 'Within Range';
  patterns: string[];
  pivots: ReturnType<typeof computePivots>;
}

export function analyzeTechnicals(bars: OhlcBar[]): TechnicalSummary {
  const sma20Arr = computeSMA(bars, 20);
  const ema20Arr = computeEMA(bars, 20);
  const ema50Arr = computeEMA(bars, 50);
  const rsiArr = computeRSI(bars, 14);
  const macdObj = computeMACD(bars);
  const stochObj = computeStochastic(bars);
  const adx = computeADX(bars, 14);

  const lastClose = bars[bars.length - 1]?.close ?? 0;
  const sma20 = sma20Arr[sma20Arr.length - 1]?.value ?? lastClose;
  const ema20 = ema20Arr[ema20Arr.length - 1]?.value ?? lastClose;
  const ema50 = ema50Arr[ema50Arr.length - 1]?.value ?? lastClose;
  const prevEma20 = ema20Arr[ema20Arr.length - 2]?.value ?? ema20;
  const prevEma50 = ema50Arr[ema50Arr.length - 2]?.value ?? ema50;

  let trend: TechnicalSummary['trend'] = 'Sideways';
  if (lastClose > ema20 && ema20 > ema50) trend = 'Uptrend';
  else if (lastClose < ema20 && ema20 < ema50) trend = 'Downtrend';

  let crossover: TechnicalSummary['crossover'] = 'None';
  if (prevEma20 <= prevEma50 && ema20 > ema50) crossover = 'Golden Cross (20/50)';
  else if (prevEma20 >= prevEma50 && ema20 < ema50) crossover = 'Death Cross (20/50)';

  const prior20 = bars.slice(-21, -1);
  const high20 = prior20.length ? Math.max(...prior20.map((b) => b.high)) : lastClose;
  const low20 = prior20.length ? Math.min(...prior20.map((b) => b.low)) : lastClose;
  let breakout: TechnicalSummary['breakout'] = 'Within Range';
  if (lastClose > high20) breakout = '20-Day High Breakout';
  else if (lastClose < low20) breakout = '20-Day Low Breakdown';

  const patterns: string[] = [];
  if (bars.length >= 2) {
    const cur = bars[bars.length - 1];
    const prev = bars[bars.length - 2];
    const body = Math.abs(cur.close - cur.open);
    const range = Math.max(0.01, cur.high - cur.low);
    const lowerWick = Math.min(cur.open, cur.close) - cur.low;
    const upperWick = cur.high - Math.max(cur.open, cur.close);

    if (body / range < 0.12) patterns.push('Doji');
    if (lowerWick > body * 2 && upperWick < body * 0.6) patterns.push('Hammer');
    if (
      prev.close < prev.open &&
      cur.close > cur.open &&
      cur.close >= prev.open &&
      cur.open <= prev.close
    ) {
      patterns.push('Bullish Engulfing');
    }
    if (
      prev.close > prev.open &&
      cur.close < cur.open &&
      cur.open >= prev.close &&
      cur.close <= prev.open
    ) {
      patterns.push('Bearish Engulfing');
    }
  }

  return {
    trend,
    rsi: rsiArr[rsiArr.length - 1]?.value ?? 50,
    macdHist: macdObj.histogram[macdObj.histogram.length - 1]?.value ?? 0,
    adx,
    stochK: stochObj.k[stochObj.k.length - 1]?.value ?? 50,
    sma20,
    ema50,
    crossover,
    breakout,
    patterns: patterns.length ? patterns : ['No prominent reversal candle'],
    pivots: computePivots(bars),
  };
}

export function resampleBars(bars: OhlcBar[], timeframe: '15m' | '1H' | '1D' | '1W' | '1M'): OhlcBar[] {
  if (timeframe === '1D' || timeframe === '15m' || timeframe === '1H') {
    if (timeframe === '1D') return bars;
    // Slice recent bars to give focused intraday-style zoom (simulated granularity notice in UI)
    return bars.slice(timeframe === '15m' ? -45 : -90);
  }
  const bucketSize = timeframe === '1W' ? 5 : 21;
  const out: OhlcBar[] = [];
  for (let i = 0; i < bars.length; i += bucketSize) {
    const chunk = bars.slice(i, i + bucketSize);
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

export function runBacktest(bars: OhlcBar[], config: StrategyConfig): BacktestResult {
  const fastEma = new Map(computeEMA(bars, config.fastPeriod).map((p) => [p.time, p.value]));
  const slowEma = new Map(computeEMA(bars, config.slowPeriod).map((p) => [p.time, p.value]));
  const rsiMap = new Map(computeRSI(bars, 14).map((p) => [p.time, p.value]));

  let cash = config.initialCapital;
  let shares = 0;
  let entryPrice = 0;
  let entryDate = '';
  let entryCost = 0;

  const equityCurve: { time: string; value: number }[] = [];
  const trades: BacktestTrade[] = [];
  let peak = config.initialCapital;
  let maxDrawdown = 0;

  for (let i = 20; i < bars.length; i++) {
    const bar = bars[i];
    const prevBar = bars[i - 1];
    const fast = fastEma.get(bar.time);
    const slow = slowEma.get(bar.time);
    const prevFast = fastEma.get(prevBar.time);
    const prevSlow = slowEma.get(prevBar.time);
    const rsi = rsiMap.get(bar.time);

    if (shares > 0) {
      const changePct = ((bar.close - entryPrice) / entryPrice) * 100;
      let exitReason: BacktestTrade['reason'] | null = null;
      if (changePct <= -config.stopLossPercent) exitReason = 'Stop Loss';
      else if (changePct >= config.targetPercent) exitReason = 'Target';
      else if (config.type === 'ema_crossover' && fast !== undefined && slow !== undefined && fast < slow) {
        exitReason = 'Signal';
      } else if (config.type === 'rsi_reversion' && rsi !== undefined && rsi >= config.rsiSell) {
        exitReason = 'Signal';
      } else if (config.type === 'momentum_breakout' && fast !== undefined && bar.close < fast) {
        exitReason = 'Signal';
      }

      if (exitReason || i === bars.length - 1) {
        const fee = config.includeFees
          ? calculateTradeFees({
              side: 'SELL',
              quantity: shares,
              price: bar.close,
              waccForSale: entryPrice,
              holdingPeriod: 'short',
            })
          : { netPayable: shares * bar.close };
        cash += fee.netPayable;
        const pnl = fee.netPayable - entryCost;
        trades.push({
          entryDate,
          exitDate: bar.time,
          entryPrice,
          exitPrice: bar.close,
          shares,
          pnl,
          pnlPercent: entryCost > 0 ? (pnl / entryCost) * 100 : 0,
          reason: exitReason ?? 'End of Period',
        });
        shares = 0;
        entryPrice = 0;
        entryCost = 0;
      }
    } else {
      let buySignal = false;
      if (
        config.type === 'ema_crossover' &&
        fast !== undefined &&
        slow !== undefined &&
        prevFast !== undefined &&
        prevSlow !== undefined &&
        prevFast <= prevSlow &&
        fast > slow
      ) {
        buySignal = true;
      } else if (config.type === 'rsi_reversion' && rsi !== undefined && rsi <= config.rsiBuy) {
        buySignal = true;
      } else if (config.type === 'momentum_breakout') {
        const priorHigh = Math.max(...bars.slice(i - 20, i).map((b) => b.high));
        if (bar.close > priorHigh) buySignal = true;
      }

      if (buySignal && i < bars.length - 2) {
        const buyShares = Math.floor((cash * 0.98) / bar.close);
        if (buyShares >= 10) {
          const fee = config.includeFees
            ? calculateTradeFees({ side: 'BUY', quantity: buyShares, price: bar.close })
            : { netPayable: buyShares * bar.close };
          if (fee.netPayable <= cash) {
            cash -= fee.netPayable;
            shares = buyShares;
            entryPrice = bar.close;
            entryDate = bar.time;
            entryCost = fee.netPayable;
          }
        }
      }
    }

    const equity = cash + shares * bar.close;
    peak = Math.max(peak, equity);
    const dd = peak > 0 ? ((peak - equity) / peak) * 100 : 0;
    maxDrawdown = Math.max(maxDrawdown, dd);
    equityCurve.push({ time: bar.time, value: Number(equity.toFixed(2)) });
  }

  const finalEquity = equityCurve[equityCurve.length - 1]?.value ?? config.initialCapital;
  const winners = trades.filter((t) => t.pnl > 0);
  const losers = trades.filter((t) => t.pnl <= 0);
  const grossProfit = winners.reduce((s, t) => s + t.pnl, 0);
  const grossLoss = Math.abs(losers.reduce((s, t) => s + t.pnl, 0));

  return {
    finalEquity,
    totalReturnPercent: ((finalEquity - config.initialCapital) / config.initialCapital) * 100,
    maxDrawdownPercent: maxDrawdown,
    winRatePercent: trades.length ? (winners.length / trades.length) * 100 : 0,
    totalTrades: trades.length,
    profitFactor: grossLoss > 0 ? grossProfit / grossLoss : grossProfit > 0 ? 9.9 : 0,
    equityCurve,
    trades,
  };
}
