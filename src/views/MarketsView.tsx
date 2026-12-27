import React, { useMemo, useState } from 'react';
import { Bookmark, BookmarkCheck, ExternalLink, Sparkles } from 'lucide-react';
import { TradingChart, type IndicatorToggles } from '../components/LightweightChart';
import { MetricChange } from '../components/MetricChange';
import type { AnnouncementItem, CalendarMode, Language, StockSecurity } from '../types/market';
import { formatMarketDate } from '../utils/bsCalendar';
import { analyzeTechnicals, resampleBars } from '../utils/indicators';
import { formatCompactNpr } from '../utils/nepseFees';

interface MarketsViewProps {
  stocks: StockSecurity[];
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  announcements: AnnouncementItem[];
  language: Language;
  calendarMode: CalendarMode;
  isWatchlisted: boolean;
  onToggleWatchlist: (symbol: string) => void;
  onAskAi: (symbol: string) => void;
  onQuickTrade: (symbol: string) => void;
}

const TIMEFRAMES: Array<'15m' | '1H' | '1D' | '1W' | '1M'> = ['15m', '1H', '1D', '1W', '1M'];

export const MarketsView: React.FC<MarketsViewProps> = ({
  stocks,
  selectedSymbol,
  onSelectSymbol,
  announcements,
  language,
  calendarMode,
  isWatchlisted,
  onToggleWatchlist,
  onAskAi,
  onQuickTrade,
}) => {
  const [timeframe, setTimeframe] = useState<'15m' | '1H' | '1D' | '1W' | '1M'>('1D');
  const [chartType, setChartType] = useState<'candlestick' | 'line'>('candlestick');
  const [indicators, setIndicators] = useState<IndicatorToggles>({
    sma20: false,
    ema20: true,
    ema50: true,
    bb: false,
    volume: true,
    oscillator: 'rsi',
  });

  const stock = useMemo(
    () => stocks.find((s) => s.symbol === selectedSymbol) ?? stocks[0],
    [stocks, selectedSymbol],
  );

  const bars = useMemo(() => resampleBars(stock.history, timeframe), [stock.history, timeframe]);
  const tech = useMemo(() => analyzeTechnicals(stock.history), [stock.history]);
  const rangePct = useMemo(() => {
    const span = Math.max(0.01, stock.high52w - stock.low52w);
    return Math.min(100, Math.max(0, ((stock.ltp - stock.low52w) / span) * 100));
  }, [stock]);

  const relatedAnn = useMemo(
    () => announcements.filter((a) => a.symbol === stock.symbol),
    [announcements, stock.symbol],
  );

  const toggleInd = (key: 'sma20' | 'ema20' | 'ema50' | 'bb' | 'volume') => {
    setIndicators((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="space-y-6">
      {/* Stock Header Summary */}
      <div className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2.5">
              <select
                value={stock.symbol}
                onChange={(e) => onSelectSymbol(e.target.value)}
                aria-label="Select security symbol"
                className="rounded-lg border border-[#243554] bg-[#0E1628] px-3 py-1.5 text-base font-mono font-semibold text-[#F8FAFC]"
              >
                {stocks.map((s) => (
                  <option key={s.symbol} value={s.symbol}>
                    {s.symbol} — {s.name}
                  </option>
                ))}
              </select>
              <span className="text-xs text-[#94A3B8]">
                {language === 'ne' ? stock.sectorNe : stock.sector} · Simulated Research Fixture
              </span>
            </div>

            <div className="flex flex-wrap items-baseline gap-3 pt-1">
              <span className="text-3xl font-semibold font-mono tabular-nums text-[#F8FAFC]">
                NPR {stock.ltp.toFixed(2)}
              </span>
              <MetricChange value={stock.change} suffix="" className="text-sm font-medium" />
              <MetricChange value={stock.changePercent} suffix="%" className="text-sm font-medium" />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleWatchlist(stock.symbol)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium whitespace-nowrap transition-colors ${
                isWatchlisted
                  ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                  : 'border-[#243554] bg-[#152036] text-[#E6EDF7] hover:border-[#38BDF8]/50'
              }`}
            >
              {isWatchlisted ? <BookmarkCheck className="w-3.5 h-3.5" /> : <Bookmark className="w-3.5 h-3.5" />}
              <span>{isWatchlisted ? 'Watchlisted' : 'Watchlist'}</span>
            </button>
            <button
              type="button"
              onClick={() => onAskAi(stock.symbol)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#243554] bg-[#152036] text-xs font-medium text-[#E6EDF7] hover:border-[#38BDF8]/50 whitespace-nowrap transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span>AI Analysis</span>
            </button>
            <button
              type="button"
              onClick={() => onQuickTrade(stock.symbol)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white whitespace-nowrap transition-colors"
            >
              Paper Trade {stock.symbol}
            </button>
          </div>
        </div>

        {/* Key intraday stats strip */}
        <div className="mt-5 pt-4 border-t border-[#1E2D47] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4 text-xs">
          <div>
            <div className="text-[#94A3B8]">Open</div>
            <div className="font-mono tabular-nums text-sm text-[#E6EDF7] mt-0.5">{stock.open.toFixed(2)}</div>
          </div>
          <div>
            <div className="text-[#94A3B8]">Day High / Low</div>
            <div className="font-mono tabular-nums text-sm text-[#E6EDF7] mt-0.5">
              {stock.high.toFixed(1)} / {stock.low.toFixed(1)}
            </div>
          </div>
          <div>
            <div className="text-[#94A3B8]">Prev Close</div>
            <div className="font-mono tabular-nums text-sm text-[#E6EDF7] mt-0.5">{stock.prevClose.toFixed(2)}</div>
          </div>
          <div>
            <div className="text-[#94A3B8]">Volume</div>
            <div className="font-mono tabular-nums text-sm text-[#E6EDF7] mt-0.5">{stock.volume.toLocaleString()}</div>
          </div>
          <div>
            <div className="text-[#94A3B8]">Turnover</div>
            <div className="font-mono tabular-nums text-sm text-[#E6EDF7] mt-0.5">{formatCompactNpr(stock.turnover)}</div>
          </div>
          <div>
            <div className="text-[#94A3B8]">52W Range ({rangePct.toFixed(0)}%)</div>
            <div className="font-mono tabular-nums text-[11px] text-[#CBD5E1] mt-0.5 flex justify-between">
              <span>{stock.low52w.toFixed(0)}</span>
              <span>{stock.high52w.toFixed(0)}</span>
            </div>
            <div className="h-1.5 rounded-full bg-[#1A2742] mt-1 relative">
              <div
                className="h-2.5 w-1 bg-[#38BDF8] rounded-sm absolute -top-0.5"
                style={{ left: `calc(${rangePct}% - 2px)` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* Chart Toolbar + Lightweight Chart */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6">
        <section className="xl:col-span-3 rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1 bg-[#0E1628] p-1 rounded-lg border border-[#1E2D47]">
              {TIMEFRAMES.map((tf) => (
                <button
                  key={tf}
                  type="button"
                  onClick={() => setTimeframe(tf)}
                  className={`px-2.5 py-1 rounded-md text-xs font-mono transition-colors ${
                    timeframe === tf ? 'bg-[#1E2D47] text-[#F8FAFC]' : 'text-[#94A3B8] hover:text-[#E6EDF7]'
                  }`}
                >
                  {tf}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setChartType((c) => (c === 'candlestick' ? 'line' : 'candlestick'))}
                className="px-2.5 py-1 rounded-md border border-[#243554] bg-[#152036] text-xs text-[#CBD5E1] hover:border-[#38BDF8]/50 whitespace-nowrap"
              >
                {chartType === 'candlestick' ? 'Candles' : 'Line'}
              </button>
              {(
                [
                  ['sma20', 'SMA 20'],
                  ['ema20', 'EMA 20'],
                  ['ema50', 'EMA 50'],
                  ['bb', 'BB'],
                  ['volume', 'Vol'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => toggleInd(key)}
                  className={`px-2.5 py-1 rounded-md border text-xs whitespace-nowrap transition-colors ${
                    indicators[key]
                      ? 'border-[#38BDF8]/70 bg-[#38BDF8]/15 text-[#38BDF8]'
                      : 'border-[#243554] bg-[#0E1628] text-[#94A3B8] hover:text-[#E6EDF7]'
                  }`}
                >
                  {label}
                </button>
              ))}
              <select
                value={indicators.oscillator}
                onChange={(e) =>
                  setIndicators((prev) => ({
                    ...prev,
                    oscillator: e.target.value as IndicatorToggles['oscillator'],
                  }))
                }
                aria-label="Oscillator pane"
                className="px-2.5 py-1 rounded-md border border-[#243554] bg-[#0E1628] text-xs text-[#CBD5E1]"
              >
                <option value="none">Sub-pane: Off</option>
                <option value="rsi">RSI (14)</option>
                <option value="macd">MACD (12,26,9)</option>
                <option value="stoch">Stochastic (14,3)</option>
              </select>
            </div>
          </div>

          <TradingChart bars={bars} chartType={chartType} indicators={indicators} height={410} />
          {(timeframe === '15m' || timeframe === '1H') && (
            <p className="text-[11px] text-[#94A3B8]">
              Intraday views zoom into recent bars on simulated fixtures. Connect a licensed intraday tick provider for true 15m/1H candles.
            </p>
          )}
        </section>

        {/* Technical Analysis Summary */}
        <aside className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 space-y-5">
          <div>
            <h2 className="text-base font-semibold text-[#F1F5F9]">Technical Summary</h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">Computed on daily bars · Educational signal only</p>
          </div>

          <div className="space-y-3 text-sm">
            <div className="flex justify-between py-2 border-b border-[#1E2D47]">
              <span className="text-[#94A3B8]">Trend</span>
              <span
                className={`font-medium ${
                  tech.trend === 'Uptrend'
                    ? 'text-[#22C55E]'
                    : tech.trend === 'Downtrend'
                      ? 'text-[#F87171]'
                      : 'text-[#CBD5E1]'
                }`}
              >
                {tech.trend}
              </span>
            </div>
            <div className="flex justify-between py-2 border-b border-[#1E2D47]">
              <span className="text-[#94A3B8]">RSI (14)</span>
              <span className="font-mono tabular-nums text-[#F1F5F9]">{tech.rsi.toFixed(1)}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-[#1E2D47]">
              <span className="text-[#94A3B8]">MACD Hist</span>
              <MetricChange value={tech.macdHist} suffix="" showIcon={false} className="text-sm" />
            </div>
            <div className="flex justify-between py-2 border-b border-[#1E2D47]">
              <span className="text-[#94A3B8]">ADX (14)</span>
              <span className="font-mono tabular-nums text-[#F1F5F9]">{tech.adx.toFixed(1)}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-[#1E2D47]">
              <span className="text-[#94A3B8]">Stochastic %K</span>
              <span className="font-mono tabular-nums text-[#F1F5F9]">{tech.stochK.toFixed(1)}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-[#1E2D47]">
              <span className="text-[#94A3B8]">Crossover</span>
              <span className="text-xs text-[#E6EDF7]">{tech.crossover}</span>
            </div>
            <div className="flex justify-between py-2 border-b border-[#1E2D47]">
              <span className="text-[#94A3B8]">Breakout</span>
              <span className="text-xs text-[#E6EDF7]">{tech.breakout}</span>
            </div>
            <div className="py-1">
              <div className="text-xs text-[#94A3B8] mb-1">Candle Patterns</div>
              <div className="text-xs text-[#E6EDF7]">{tech.patterns.join(' · ')}</div>
            </div>
          </div>

          <div className="pt-3 border-t border-[#1E2D47]">
            <h3 className="text-xs font-semibold text-[#CBD5E1] mb-2">Pivot Support & Resistance</h3>
            <div className="space-y-1.5 text-xs font-mono tabular-nums">
              <div className="flex justify-between"><span className="text-[#F87171]">R2</span><span>{tech.pivots.r2.toFixed(2)}</span></div>
              <div className="flex justify-between"><span className="text-[#F87171]">R1</span><span>{tech.pivots.r1.toFixed(2)}</span></div>
              <div className="flex justify-between"><span className="text-[#94A3B8]">Pivot</span><span>{tech.pivots.pivot.toFixed(2)}</span></div>
              <div className="flex justify-between"><span className="text-[#22C55E]">S1</span><span>{tech.pivots.s1.toFixed(2)}</span></div>
              <div className="flex justify-between"><span className="text-[#22C55E]">S2</span><span>{tech.pivots.s2.toFixed(2)}</span></div>
            </div>
          </div>
        </aside>
      </div>

      {/* Company Profile & Announcements */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#F1F5F9]">Company Profile</h2>
          <p className="text-sm text-[#CBD5E1] leading-relaxed">{stock.description}</p>
          <div className="grid grid-cols-2 gap-3 pt-2 text-xs">
            <div>
              <span className="text-[#94A3B8] block">Shares Outstanding</span>
              <span className="font-mono text-[#E6EDF7]">{stock.sharesOutstanding.toFixed(1)}M units</span>
            </div>
            <div>
              <span className="text-[#94A3B8] block">Paid-Up Capital</span>
              <span className="font-mono text-[#E6EDF7]">NPR {stock.fundamentals.paidUpCapital.toFixed(2)}B</span>
            </div>
            <div>
              <span className="text-[#94A3B8] block">Listed Date (Fixture)</span>
              <span className="text-[#E6EDF7]">{formatMarketDate(stock.listedDate, calendarMode, language)}</span>
            </div>
            <div>
              <span className="text-[#94A3B8] block">Reference Link</span>
              <a
                href={stock.website}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[#38BDF8] hover:underline"
              >
                <span>Issuer website</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#F1F5F9]">Announcements & Corporate Actions</h2>
          {relatedAnn.length === 0 ? (
            <p className="text-sm text-[#94A3B8]">
              No sample announcements attached to {stock.symbol}. Connect a licensed corporate-action feed for official notices.
            </p>
          ) : (
            <div className="space-y-3">
              {relatedAnn.map((ann) => (
                <div key={ann.id} className="pb-3 border-b border-[#1E2D47] last:border-b-0 last:pb-0">
                  <div className="text-xs text-[#94A3B8]">
                    {ann.category} · {formatMarketDate(ann.date, calendarMode, language)}
                  </div>
                  <div className="text-sm font-medium text-[#F1F5F9] mt-0.5">{ann.title}</div>
                  <p className="text-xs text-[#CBD5E1] mt-1">{ann.summary}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
