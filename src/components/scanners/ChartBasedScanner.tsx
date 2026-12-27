import React, { useMemo, useState } from 'react';
import { Maximize2, Play, X } from 'lucide-react';
import { TradingChart, type IndicatorToggles } from '../LightweightChart';
import { MetricChange } from '../MetricChange';
import type { StockSecurity } from '../../types/market';
import type { ScannerTimeframe } from '../../types/scanner';
import { compileSafeExpression } from '../../utils/expressionParser';
import { TIMEFRAME_SUPPORT, resampleForScanner } from '../../utils/scannerEngine';
import { SecurityIndicatorContext } from '../../utils/scannerIndicators';

interface ChartBasedScannerProps {
  stocks: StockSecurity[];
  dataStatus: string;
}

interface ChartRuleOption {
  id: string;
  label: string;
  expression: string;
  indicatorKey: keyof IndicatorToggles | 'supertrend' | 'macd' | 'rsi';
}

const CHART_RULES: ChartRuleOption[] = [
  { id: 'above_sma20', label: 'Close > SMA (20)', expression: 'CLOSE > SMA(20)', indicatorKey: 'sma20' },
  { id: 'above_ema20', label: 'Close > EMA (20)', expression: 'CLOSE > EMA(20)', indicatorKey: 'ema20' },
  { id: 'ema20_gt_ema50', label: 'EMA (20) > EMA (50)', expression: 'EMA(20) > EMA(50)', indicatorKey: 'ema50' },
  { id: 'above_bb_upper', label: 'Close > BB Upper (20)', expression: 'CLOSE > BB_UPPER(20)', indicatorKey: 'bb' },
  { id: 'rsi_oversold', label: 'RSI (14) < 35', expression: 'RSI(14) < 35', indicatorKey: 'rsi' },
  { id: 'rsi_bull', label: 'RSI (14) > 55', expression: 'RSI(14) > 55', indicatorKey: 'rsi' },
  { id: 'macd_bull_cross', label: 'MACD crosses above Signal', expression: 'MACD_LINE crosses above MACD_SIGNAL', indicatorKey: 'macd' },
  { id: 'supertrend_bull', label: 'Supertrend Bullish (10)', expression: 'SUPERTREND_DIR(10) == 1', indicatorKey: 'supertrend' },
];

export const ChartBasedScanner: React.FC<ChartBasedScannerProps> = ({ stocks, dataStatus }) => {
  const [symbol, setSymbol] = useState(stocks[0]?.symbol || 'NABIL');
  const [timeframe, setTimeframe] = useState<ScannerTimeframe>('1D');
  const [chartType, setChartType] = useState<'candlestick' | 'line'>('candlestick');
  const [toggles, setToggles] = useState<IndicatorToggles>({
    sma20: false,
    ema20: true,
    ema50: false,
    bb: true,
    volume: true,
    oscillator: 'rsi',
  });
  const [selectedRuleIds, setSelectedRuleIds] = useState<string[]>(['above_ema20']);
  const [combineLogic, setCombineLogic] = useState<'AND' | 'OR'>('AND');
  const [matches, setMatches] = useState<
    Array<{
      stock: StockSecurity;
      ltp: number;
      rsi: number | null;
      ema20: number | null;
      macd: number | null;
      rvol: number | null;
      asOf: string;
    }>
  >([]);
  const [hasScanned, setHasScanned] = useState(false);
  const [fullScreenSymbol, setFullScreenSymbol] = useState<string | null>(null);

  const activeStock = useMemo(
    () => stocks.find((s) => s.symbol === symbol) || stocks[0],
    [stocks, symbol],
  );
  const activeBars = useMemo(
    () => (activeStock ? resampleForScanner(activeStock.history, timeframe) : []),
    [activeStock, timeframe],
  );

  // Compute live indicator readout using the exact same SecurityIndicatorContext engine as scanners
  const chartReadout = useMemo(() => {
    if (!activeStock || activeBars.length === 0) return null;
    const ctx = new SecurityIndicatorContext(activeBars, activeStock);
    const i = activeBars.length - 1;
    return {
      close: activeBars[i].close,
      sma20: ctx.getValueAt('SMA', 20, i),
      ema20: ctx.getValueAt('EMA', 20, i),
      ema50: ctx.getValueAt('EMA', 50, i),
      rsi14: ctx.getValueAt('RSI', 14, i),
      macd: ctx.getValueAt('MACD_LINE', undefined, i),
      bbUpper: ctx.getValueAt('BB_UPPER', 20, i),
    };
  }, [activeStock, activeBars]);

  const compiledExpr = useMemo(() => {
    const active = CHART_RULES.filter((r) => selectedRuleIds.includes(r.id));
    if (active.length === 0) return '';
    return active.map((r) => `(${r.expression})`).join(` ${combineLogic} `);
  }, [selectedRuleIds, combineLogic]);

  const toggleRule = (rule: ChartRuleOption) => {
    setSelectedRuleIds((prev) =>
      prev.includes(rule.id) ? prev.filter((id) => id !== rule.id) : [...prev, rule.id],
    );
    // Automatically mirror the indicator onto the chart so visual & scan stay synchronized
    const key = rule.indicatorKey;
    if (key === 'sma20' || key === 'ema20' || key === 'ema50' || key === 'bb') {
      setToggles((t) => ({ ...t, [key]: true }));
    } else if (key === 'rsi' || key === 'macd') {
      setToggles((t) => ({ ...t, oscillator: key }));
    }
  };

  const runChartScan = () => {
    if (!compiledExpr) return;
    const compiled = compileSafeExpression(compiledExpr);
    const out: typeof matches = [];
    for (const s of stocks) {
      const bars = resampleForScanner(s.history, timeframe);
      if (bars.length === 0) continue;
      const ctx = new SecurityIndicatorContext(bars, s);
      const lastIdx = bars.length - 1;
      if (compiled.evaluate(ctx, lastIdx).passed) {
        out.push({
          stock: s,
          ltp: bars[lastIdx].close,
          rsi: ctx.getValueAt('RSI', 14, lastIdx),
          ema20: ctx.getValueAt('EMA', 20, lastIdx),
          macd: ctx.getValueAt('MACD_LINE', undefined, lastIdx),
          rvol: ctx.getValueAt('RVOL', 20, lastIdx),
          asOf: bars[lastIdx].time,
        });
      }
    }
    setMatches(out);
    setHasScanned(true);
  };

  const fullScreenStock = useMemo(
    () => (fullScreenSymbol ? stocks.find((s) => s.symbol === fullScreenSymbol) || null : null),
    [fullScreenSymbol, stocks],
  );

  return (
    <div className="space-y-4">
      {/* Chart Control Bar */}
      <div className="rounded-xl border border-[#1E2D47] bg-[#0D1526] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#F8FAFC]">Chart-Based Scanner</h3>
            <p className="text-[11px] text-[#94A3B8]">
              Powered by TradingView Lightweight Charts wired to the shared NEPSE KING indicator engine ({dataStatus} dataset).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={symbol}
              onChange={(e) => setSymbol(e.target.value)}
              className="rounded-lg border border-[#243554] bg-[#070B14] px-2.5 py-1.5 font-mono text-[#F8FAFC]"
              aria-label="Chart reference symbol"
            >
              {stocks.map((s) => (
                <option key={s.symbol} value={s.symbol}>
                  {s.symbol}
                </option>
              ))}
            </select>
            <select
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value as ScannerTimeframe)}
              className="rounded-lg border border-[#243554] bg-[#070B14] px-2.5 py-1.5 font-mono text-[#E6EDF7]"
              aria-label="Chart timeframe"
            >
              {(Object.keys(TIMEFRAME_SUPPORT) as ScannerTimeframe[]).map((tf) => (
                <option key={tf} value={tf} disabled={!TIMEFRAME_SUPPORT[tf].supported}>
                  {TIMEFRAME_SUPPORT[tf].label} {!TIMEFRAME_SUPPORT[tf].supported ? '(MDP required)' : ''}
                </option>
              ))}
            </select>
            <div className="inline-flex rounded-lg border border-[#243554] bg-[#070B14] p-0.5">
              {(['candlestick', 'line'] as const).map((ct) => (
                <button
                  key={ct}
                  type="button"
                  onClick={() => setChartType(ct)}
                  className={`px-2.5 py-1 rounded-md capitalize ${
                    chartType === ct ? 'bg-[#2563EB] text-white' : 'text-[#94A3B8] hover:text-white'
                  }`}
                >
                  {ct}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setFullScreenSymbol(symbol)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#243554] bg-[#111A2E] text-[#CBD5E1] hover:text-white"
            >
              <Maximize2 className="w-3.5 h-3.5" />
              <span>Full Screen</span>
            </button>
          </div>
        </div>

        {/* Indicator Overlay Toggles */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {([
            ['sma20', 'SMA 20'],
            ['ema20', 'EMA 20'],
            ['ema50', 'EMA 50'],
            ['bb', 'Bollinger (20,2)'],
            ['volume', 'Volume'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setToggles((t) => ({ ...t, [key]: !t[key] }))}
              className={`px-2.5 py-1 rounded-md border transition-colors ${
                toggles[key]
                  ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                  : 'border-[#243554] bg-[#111A2E] text-[#94A3B8]'
              }`}
            >
              {label}
            </button>
          ))}
          <select
            value={toggles.oscillator}
            onChange={(e) => setToggles((t) => ({ ...t, oscillator: e.target.value as IndicatorToggles['oscillator'] }))}
            className="rounded-md border border-[#243554] bg-[#070B14] px-2 py-1 text-[#CBD5E1]"
            aria-label="Oscillator pane"
          >
            <option value="none">No Oscillator</option>
            <option value="rsi">RSI (14)</option>
            <option value="macd">MACD (12,26,9)</option>
            <option value="stoch">Stochastic (14,3)</option>
          </select>

          {chartReadout && (
            <div className="ml-auto flex flex-wrap gap-3 font-mono text-[11px] text-[#94A3B8]">
              <span>EMA20 <strong className="text-[#E6EDF7]">{chartReadout.ema20?.toFixed(2) ?? '—'}</strong></span>
              <span>RSI14 <strong className="text-[#E6EDF7]">{chartReadout.rsi14?.toFixed(1) ?? '—'}</strong></span>
              <span>MACD <strong className="text-[#E6EDF7]">{chartReadout.macd?.toFixed(2) ?? '—'}</strong></span>
            </div>
          )}
        </div>

        {/* Shared-Engine Chart Canvas */}
        <TradingChart bars={activeBars} chartType={chartType} indicators={toggles} height={360} />

        {/* Convert Chart Indicators into Scanner Rules */}
        <div className="rounded-lg border border-[#1E2D47] bg-[#070B14] p-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-[#E6EDF7]">Convert Chart Setup to Scanner Rules</span>
            <div className="flex items-center gap-2 text-xs">
              <div className="inline-flex rounded-md border border-[#243554] bg-[#0D1526] p-0.5">
                {(['AND', 'OR'] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setCombineLogic(l)}
                    className={`px-2 py-0.5 rounded font-mono ${combineLogic === l ? 'bg-[#2563EB] text-white' : 'text-[#94A3B8]'}`}
                  >
                    {l}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={runChartScan}
                disabled={selectedRuleIds.length === 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium disabled:opacity-40"
              >
                <Play className="w-3.5 h-3.5" />
                <span>Scan All Stocks from Chart</span>
              </button>
            </div>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CHART_RULES.map((rule) => {
              const active = selectedRuleIds.includes(rule.id);
              return (
                <button
                  key={rule.id}
                  type="button"
                  onClick={() => toggleRule(rule)}
                  className={`px-2.5 py-1 rounded-md border text-[11px] font-mono transition-colors ${
                    active
                      ? 'border-[#10B981] bg-[#10B981]/15 text-[#34D399]'
                      : 'border-[#243554] bg-[#111A2E] text-[#CBD5E1] hover:border-[#38BDF8]/60'
                  }`}
                >
                  {rule.label}
                </button>
              );
            })}
          </div>
          {compiledExpr && (
            <div className="text-[11px] font-mono text-[#94A3B8] break-all">
              Compiled Formula: <span className="text-[#38BDF8]">{compiledExpr}</span>
            </div>
          )}
        </div>
      </div>

      {/* Matching Results */}
      {hasScanned && (
        <div className="rounded-xl border border-[#1E2D47] bg-[#0D1526] overflow-hidden">
          <div className="px-4 py-2.5 border-b border-[#1E2D47] flex items-center justify-between text-xs">
            <span className="font-medium text-[#F8FAFC]">
              Matching Securities ({matches.length} / {stocks.length})
            </span>
            <span className="font-mono text-[#94A3B8]">{dataStatus}</span>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#0A1120] text-[#94A3B8] border-b border-[#1E2D47]">
                <tr>
                  <th className="py-2 px-3">Symbol</th>
                  <th className="py-2 px-3">Sector</th>
                  <th className="py-2 px-3 text-right">LTP</th>
                  <th className="py-2 px-3 text-right">Chg %</th>
                  <th className="py-2 px-3 text-right">EMA 20</th>
                  <th className="py-2 px-3 text-right">RSI 14</th>
                  <th className="py-2 px-3 text-right">MACD</th>
                  <th className="py-2 px-3 text-right">RVOL</th>
                  <th className="py-2 px-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#18243D]">
                {matches.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-8 text-center text-[#64748B]">
                      No securities currently match the selected chart conditions.
                    </td>
                  </tr>
                ) : (
                  matches.map((m) => (
                    <tr key={m.stock.symbol} className="hover:bg-[#111A2E]">
                      <td className="py-2 px-3 font-mono font-semibold text-[#38BDF8]">{m.stock.symbol}</td>
                      <td className="py-2 px-3 text-[#94A3B8]">{m.stock.sector}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[#F8FAFC]">{m.ltp.toFixed(2)}</td>
                      <td className="py-2 px-3 text-right"><MetricChange value={m.stock.changePercent} /></td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[#CBD5E1]">{m.ema20?.toFixed(2) ?? '—'}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[#CBD5E1]">{m.rsi?.toFixed(1) ?? '—'}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[#CBD5E1]">{m.macd?.toFixed(2) ?? '—'}</td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums text-[#CBD5E1]">{m.rvol ? `${m.rvol.toFixed(2)}x` : '—'}</td>
                      <td className="py-2 px-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSymbol(m.stock.symbol);
                            setFullScreenSymbol(m.stock.symbol);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#243554] bg-[#111A2E] text-[#38BDF8] hover:border-[#38BDF8]"
                        >
                          <Maximize2 className="w-3 h-3" />
                          <span>Open Chart</span>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Full-Screen Chart Modal */}
      {fullScreenStock && (
        <div className="fixed inset-0 z-50 bg-[#050912]/95 p-4 md:p-6 flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-[#1E2D47] pb-3">
            <div>
              <h3 className="text-base font-semibold text-[#F8FAFC]">
                {fullScreenStock.symbol} · {fullScreenStock.name}
              </h3>
              <p className="text-xs text-[#94A3B8]">
                {fullScreenStock.sector} · {timeframe} · {dataStatus} dataset
              </p>
            </div>
            <button
              type="button"
              onClick={() => setFullScreenSymbol(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#243554] bg-[#111A2E] text-[#E6EDF7] hover:border-[#38BDF8]"
            >
              <X className="w-4 h-4" />
              <span>Close</span>
            </button>
          </div>
          <div className="flex-1 overflow-auto">
            <TradingChart
              bars={resampleForScanner(fullScreenStock.history, timeframe)}
              chartType={chartType}
              indicators={toggles}
              height={540}
            />
          </div>
        </div>
      )}
    </div>
  );
};
