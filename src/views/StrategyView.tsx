import React, { useMemo, useState } from 'react';
import { AreaChartMini } from '../components/LightweightChart';
import { MetricChange } from '../components/MetricChange';
import type { CalendarMode, Language, StockSecurity, StrategyConfig } from '../types/market';
import { formatMarketDate } from '../utils/bsCalendar';
import { runBacktest } from '../utils/indicators';
import { formatNpr } from '../utils/nepseFees';

interface StrategyViewProps {
  stocks: StockSecurity[];
  selectedSymbol: string;
  calendarMode: CalendarMode;
  language: Language;
}

export const StrategyView: React.FC<StrategyViewProps> = ({
  stocks,
  selectedSymbol,
  calendarMode,
  language,
}) => {
  const [config, setConfig] = useState<StrategyConfig>({
    id: 'strat-1',
    type: 'ema_crossover',
    symbol: selectedSymbol,
    initialCapital: 500_000,
    stopLossPercent: 6,
    targetPercent: 14,
    includeFees: true,
    fastPeriod: 12,
    slowPeriod: 26,
    rsiBuy: 35,
    rsiSell: 68,
  });

  const stock = useMemo(
    () => stocks.find((s) => s.symbol === config.symbol) ?? stocks[0],
    [stocks, config.symbol],
  );

  const result = useMemo(() => runBacktest(stock.history, config), [stock.history, config]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-[#F1F5F9]">Strategy Desk & Backtester</h2>
        <p className="text-xs text-[#94A3B8] mt-0.5">
          Transparent historical simulation over fixture bars with optional NEPSE brokerage, SEBON, DP, and CGT fees. Research only — past simulated returns never guarantee future performance.
        </p>
      </div>

      {/* Controls */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 rounded-xl border border-[#1E2D47] bg-[#111A2E] p-4 text-xs">
        <div>
          <label className="block text-[#94A3B8] mb-1">Strategy</label>
          <select
            value={config.type}
            onChange={(e) => setConfig((c) => ({ ...c, type: e.target.value as StrategyConfig['type'] }))}
            className="w-full rounded-lg border border-[#243554] bg-[#0E1628] px-3 py-2 text-[#F1F5F9]"
          >
            <option value="ema_crossover">EMA Crossover (Trend)</option>
            <option value="rsi_reversion">RSI Mean Reversion</option>
            <option value="momentum_breakout">20D Momentum Breakout</option>
          </select>
        </div>
        <div>
          <label className="block text-[#94A3B8] mb-1">Security</label>
          <select
            value={config.symbol}
            onChange={(e) => setConfig((c) => ({ ...c, symbol: e.target.value }))}
            className="w-full rounded-lg border border-[#243554] bg-[#0E1628] px-3 py-2 font-mono text-[#F1F5F9]"
          >
            {stocks.map((s) => (
              <option key={s.symbol} value={s.symbol}>
                {s.symbol}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-[#94A3B8] mb-1">Capital (NPR)</label>
          <input
            type="number"
            min={50000}
            step={25000}
            value={config.initialCapital}
            onChange={(e) =>
              setConfig((c) => ({ ...c, initialCapital: Math.max(50000, Number(e.target.value) || 50000) }))
            }
            className="w-full rounded-lg border border-[#243554] bg-[#0E1628] px-3 py-2 font-mono text-[#F1F5F9]"
          />
        </div>
        <div>
          <label className="block text-[#94A3B8] mb-1">Stop Loss / Target %</label>
          <div className="flex gap-2">
            <input
              type="number"
              min={1}
              max={30}
              value={config.stopLossPercent}
              onChange={(e) => setConfig((c) => ({ ...c, stopLossPercent: Number(e.target.value) || 5 }))}
              className="w-1/2 rounded-lg border border-[#243554] bg-[#0E1628] px-2.5 py-2 font-mono text-[#F87171]"
              aria-label="Stop loss percent"
            />
            <input
              type="number"
              min={2}
              max={60}
              value={config.targetPercent}
              onChange={(e) => setConfig((c) => ({ ...c, targetPercent: Number(e.target.value) || 12 }))}
              className="w-1/2 rounded-lg border border-[#243554] bg-[#0E1628] px-2.5 py-2 font-mono text-[#22C55E]"
              aria-label="Target percent"
            />
          </div>
        </div>
        <div className="flex items-end">
          <label className="flex items-center gap-2 text-[#CBD5E1] cursor-pointer py-2">
            <input
              type="checkbox"
              checked={config.includeFees}
              onChange={(e) => setConfig((c) => ({ ...c, includeFees: e.target.checked }))}
              className="rounded border-[#243554]"
            />
            <span>Include NEPSE fees & CGT</span>
          </label>
        </div>
      </div>

      {/* Metrics Strip */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <div className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-4">
          <div className="text-xs text-[#94A3B8]">Final Equity</div>
          <div className="mt-1 font-mono tabular-nums text-base font-semibold text-[#F8FAFC]">
            {formatNpr(result.finalEquity)}
          </div>
        </div>
        <div className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-4">
          <div className="text-xs text-[#94A3B8]">Net Return</div>
          <div className="mt-1 text-base font-semibold">
            <MetricChange value={result.totalReturnPercent} />
          </div>
        </div>
        <div className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-4">
          <div className="text-xs text-[#94A3B8]">Max Drawdown</div>
          <div className="mt-1 font-mono tabular-nums text-base font-semibold text-[#F87171]">
            -{result.maxDrawdownPercent.toFixed(2)}%
          </div>
        </div>
        <div className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-4">
          <div className="text-xs text-[#94A3B8]">Win Rate ({result.totalTrades} trades)</div>
          <div className="mt-1 font-mono tabular-nums text-base font-semibold text-[#F8FAFC]">
            {result.winRatePercent.toFixed(1)}%
          </div>
        </div>
        <div className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-4">
          <div className="text-xs text-[#94A3B8]">Profit Factor</div>
          <div className="mt-1 font-mono tabular-nums text-base font-semibold text-[#F8FAFC]">
            {result.profitFactor.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Equity Curve */}
      <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5">
        <h3 className="text-base font-semibold text-[#F1F5F9] mb-3">Simulated Equity Curve · {stock.symbol}</h3>
        <AreaChartMini data={result.equityCurve} height={270} positive={result.totalReturnPercent >= 0} />
      </section>

      {/* Trade Signal Log */}
      <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] overflow-hidden">
        <div className="px-5 py-3 border-b border-[#1E2D47]">
          <h3 className="text-base font-semibold text-[#F1F5F9]">Simulated Signal History</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#1E2D47] text-xs text-[#94A3B8]">
                <th className="text-left font-medium px-5 py-2.5">Entry Date</th>
                <th className="text-left font-medium px-3 py-2.5">Exit Date</th>
                <th className="text-right font-medium px-3 py-2.5">Entry</th>
                <th className="text-right font-medium px-3 py-2.5">Exit</th>
                <th className="text-right font-medium px-3 py-2.5">Shares</th>
                <th className="text-right font-medium px-3 py-2.5">P/L (NPR)</th>
                <th className="text-left font-medium px-5 py-2.5">Exit Reason</th>
              </tr>
            </thead>
            <tbody>
              {result.trades.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-sm text-[#94A3B8]">
                    No trades triggered under these rules. Try adjusting strategy type or stop-loss/target levels.
                  </td>
                </tr>
              ) : (
                result.trades.map((tr, i) => (
                  <tr key={`${tr.entryDate}-${i}`} className="border-b border-[#1A2742]/70 last:border-b-0">
                    <td className="px-5 py-2.5 text-xs text-[#CBD5E1]">{formatMarketDate(tr.entryDate, calendarMode, language)}</td>
                    <td className="px-3 py-2.5 text-xs text-[#CBD5E1]">{formatMarketDate(tr.exitDate, calendarMode, language)}</td>
                    <td className="text-right px-3 py-2.5 font-mono tabular-nums">{tr.entryPrice.toFixed(2)}</td>
                    <td className="text-right px-3 py-2.5 font-mono tabular-nums">{tr.exitPrice.toFixed(2)}</td>
                    <td className="text-right px-3 py-2.5 font-mono tabular-nums">{tr.shares}</td>
                    <td className="text-right px-3 py-2.5">
                      <MetricChange value={tr.pnl} suffix="" className="text-xs" />
                    </td>
                    <td className="px-5 py-2.5 text-xs text-[#94A3B8]">{tr.reason}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
