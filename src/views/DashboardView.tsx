import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AreaChartMini } from '../components/LightweightChart';
import { MetricChange } from '../components/MetricChange';
import type {
  AnnouncementItem,
  CalendarMode,
  DataFeedMode,
  Language,
  MarketIndex,
  SectorSummary,
  StockSecurity,
} from '../types/market';
import { formatMarketDate } from '../utils/bsCalendar';
import { t } from '../utils/i18n';
import { formatCompactNpr } from '../utils/nepseFees';

interface DashboardViewProps {
  indices: MarketIndex[];
  stocks: StockSecurity[];
  sectors: SectorSummary[];
  announcements: AnnouncementItem[];
  language: Language;
  calendarMode: CalendarMode;
  feedMode: DataFeedMode;
  onSelectStock: (symbol: string) => void;
}

type MoverTab = 'gainers' | 'losers' | 'turnover' | 'volume';

export const DashboardView: React.FC<DashboardViewProps> = ({
  indices,
  stocks,
  sectors,
  announcements,
  language,
  calendarMode,
  feedMode,
  onSelectStock,
}) => {
  const [selectedIndexId, setSelectedIndexId] = useState(indices[0]?.id || 'NEPSE');
  const [moverTab, setMoverTab] = useState<MoverTab>('gainers');

  const activeIndex = useMemo(
    () => indices.find((i) => i.id === selectedIndexId) ?? indices[0],
    [indices, selectedIndexId],
  );

  const breadth = useMemo(() => {
    const adv = stocks.filter((s) => s.change > 0).length;
    const dec = stocks.filter((s) => s.change < 0).length;
    const unc = stocks.length - adv - dec;
    const total = Math.max(1, stocks.length);
    return { adv, dec, unc, advPct: (adv / total) * 100, decPct: (dec / total) * 100 };
  }, [stocks]);

  const totalMarketCap = useMemo(
    () => stocks.reduce((s, x) => s + x.fundamentals.marketCap * 1_000_000_000, 0),
    [stocks],
  );

  const movers = useMemo(() => {
    const list = [...stocks];
    if (moverTab === 'gainers') return list.sort((a, b) => b.changePercent - a.changePercent).slice(0, 7);
    if (moverTab === 'losers') return list.sort((a, b) => a.changePercent - b.changePercent).slice(0, 7);
    if (moverTab === 'turnover') return list.sort((a, b) => b.turnover - a.turnover).slice(0, 7);
    return list.sort((a, b) => b.volume - a.volume).slice(0, 7);
  }, [stocks, moverTab]);

  const sectorChartData = useMemo(
    () =>
      sectors.map((s) => ({
        name: s.sector.replace('Commercial ', '').replace('Development ', 'Dev. ').replace(' Insurance', ' Ins.'),
        change: s.changePercent,
      })),
    [sectors],
  );

  const indexSeries = useMemo(
    () => (activeIndex?.history ?? []).slice(-90).map((b) => ({ time: b.time, value: b.close })),
    [activeIndex],
  );

  return (
    <div className="space-y-6">
      {feedMode === 'offline' && (
        <div className="rounded-lg border border-[#F59E0B]/30 bg-[#F59E0B]/10 px-4 py-3 text-sm text-[#FCD34D]">
          {t(language, 'offlineNotice')}
        </div>
      )}

      {/* Top KPI Indices Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {indices.map((idx) => {
          const isActive = idx.id === activeIndex?.id;
          return (
            <button
              key={idx.id}
              type="button"
              onClick={() => setSelectedIndexId(idx.id)}
              className={`text-left rounded-xl border p-4 transition-colors ${
                isActive
                  ? 'bg-[#152036] border-[#38BDF8]/60'
                  : 'bg-[#111A2E] border-[#1E2D47] hover:border-[#2C4166]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-[#94A3B8]">
                  {language === 'ne' ? idx.nameNe : idx.name}
                </span>
                <span className="text-[11px] text-[#64748B]">Simulated</span>
              </div>
              <div className="mt-2 flex items-baseline justify-between gap-2">
                <span className="text-2xl font-semibold font-mono tabular-nums text-[#F8FAFC]">
                  {idx.value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
                <MetricChange value={idx.changePercent} className="text-xs font-medium" />
              </div>
              <div className="mt-2 flex items-center justify-between text-xs text-[#94A3B8] font-mono tabular-nums">
                <span>
                  {idx.change >= 0 ? '+' : ''}
                  {idx.change.toFixed(2)} pts
                </span>
                <span>{formatCompactNpr(idx.turnover)}</span>
              </div>
            </button>
          );
        })}
      </div>

      {/* Main Chart + Market Breadth & Snapshot */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
        <section className="lg:col-span-2 rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 flex flex-col">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-4">
            <div>
              <h2 className="text-base font-semibold text-[#F1F5F9]">
                {language === 'ne' ? activeIndex.nameNe : activeIndex.name} · 90D Trend
              </h2>
              <p className="text-xs text-[#94A3B8] mt-0.5">
                {t(language, 'exchangeSession')} · {formatMarketDate('2026-12-24', calendarMode, language)}
              </p>
            </div>
            <div className="flex items-center gap-3 font-mono tabular-nums text-xs text-[#CBD5E1]">
              <span>
                {t(language, 'turnover')}: <strong className="text-[#F8FAFC]">{formatCompactNpr(activeIndex.turnover)}</strong>
              </span>
              <span aria-hidden="true" className="text-[#334A73]">·</span>
              <span>
                {t(language, 'marketCap')}: <strong className="text-[#F8FAFC]">{formatCompactNpr(totalMarketCap)}</strong>
              </span>
            </div>
          </div>
          <div className="flex-1 min-h-[250px]">
            <AreaChartMini data={indexSeries} height={260} positive={activeIndex.change >= 0} />
          </div>
        </section>

        <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 flex flex-col justify-between gap-5">
          <div>
            <h2 className="text-base font-semibold text-[#F1F5F9]">{t(language, 'marketBreadth')}</h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">Tracked securities snapshot ({stocks.length} symbols)</p>

            <div className="mt-4 h-3 w-full rounded-full overflow-hidden flex bg-[#1A2742]">
              <div
                style={{ width: `${breadth.advPct}%` }}
                className="bg-[#10B981] h-full transition-all"
                title={`Advancers: ${breadth.adv}`}
              />
              <div
                style={{ width: `${breadth.decPct}%` }}
                className="bg-[#EF4444] h-full transition-all"
                title={`Decliners: ${breadth.dec}`}
              />
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 text-xs font-mono tabular-nums">
              <div>
                <div className="text-[#94A3B8] font-sans">{t(language, 'advancers')}</div>
                <div className="text-lg font-semibold text-[#22C55E] mt-0.5">{breadth.adv}</div>
              </div>
              <div className="text-center">
                <div className="text-[#94A3B8] font-sans">{t(language, 'unchanged')}</div>
                <div className="text-lg font-semibold text-[#CBD5E1] mt-0.5">{breadth.unc}</div>
              </div>
              <div className="text-right">
                <div className="text-[#94A3B8] font-sans">{t(language, 'decliners')}</div>
                <div className="text-lg font-semibold text-[#F87171] mt-0.5">{breadth.dec}</div>
              </div>
            </div>
          </div>

          <div className="pt-4 border-t border-[#1E2D47] space-y-2.5">
            <h3 className="text-xs font-semibold text-[#CBD5E1]">Latest Announcements (Sample)</h3>
            {announcements.slice(0, 3).map((ann) => (
              <button
                key={ann.id}
                type="button"
                onClick={() => onSelectStock(ann.symbol)}
                className="w-full text-left py-1.5 group block"
              >
                <div className="flex items-center gap-2 text-xs text-[#94A3B8]">
                  <span className="font-mono font-semibold text-[#38BDF8] group-hover:underline">
                    {ann.symbol}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>{ann.category}</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatMarketDate(ann.date, calendarMode, language)}</span>
                </div>
                <div className="text-xs text-[#E6EDF7] mt-0.5 truncate">{ann.title}</div>
              </button>
            ))}
          </div>
        </section>
      </div>

      {/* Movers + Sector Performance */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] overflow-hidden">
          <div className="px-5 pt-4 pb-3 border-b border-[#1E2D47] flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-[#F1F5F9]">Market Movers</h2>
            <div className="flex items-center gap-1 bg-[#0E1628] p-1 rounded-lg border border-[#1E2D47]">
              {([
                ['gainers', t(language, 'topGainers')],
                ['losers', t(language, 'topLosers')],
                ['turnover', t(language, 'topTurnover')],
                ['volume', t(language, 'topVolume')],
              ] as [MoverTab, string][]).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMoverTab(key)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap transition-colors ${
                    moverTab === key
                      ? 'bg-[#1E2D47] text-[#F8FAFC]'
                      : 'text-[#94A3B8] hover:text-[#E6EDF7]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-[#1E2D47] text-xs text-[#94A3B8]">
                  <th className="text-left font-medium px-5 py-2.5">Symbol</th>
                  <th className="text-right font-medium px-3 py-2.5">LTP</th>
                  <th className="text-right font-medium px-3 py-2.5">Change</th>
                  <th className="text-right font-medium px-5 py-2.5">
                    {moverTab === 'volume' ? 'Volume' : 'Turnover'}
                  </th>
                </tr>
              </thead>
              <tbody>
                {movers.map((s) => (
                  <tr
                    key={s.symbol}
                    onClick={() => onSelectStock(s.symbol)}
                    className="border-b border-[#1A2742]/70 last:border-b-0 hover:bg-[#162238] cursor-pointer transition-colors"
                  >
                    <td className="px-5 py-2.5">
                      <div className="font-mono font-semibold text-[#F1F5F9]">{s.symbol}</div>
                      <div className="text-xs text-[#94A3B8] truncate max-w-[200px]">
                        {language === 'ne' ? s.nameNe : s.name}
                      </div>
                    </td>
                    <td className="text-right px-3 py-2.5 font-mono tabular-nums text-[#E6EDF7]">
                      {s.ltp.toFixed(2)}
                    </td>
                    <td className="text-right px-3 py-2.5">
                      <MetricChange value={s.changePercent} className="text-xs" />
                    </td>
                    <td className="text-right px-5 py-2.5 font-mono tabular-nums text-xs text-[#CBD5E1]">
                      {moverTab === 'volume' ? s.volume.toLocaleString() : formatCompactNpr(s.turnover)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 flex flex-col">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-[#F1F5F9]">{t(language, 'sectorPerformance')}</h2>
            <p className="text-xs text-[#94A3B8] mt-0.5">Average daily % change across simulated sector baskets</p>
          </div>
          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={sectorChartData} layout="vertical" margin={{ left: 10, right: 16, top: 0, bottom: 0 }}>
                <XAxis
                  type="number"
                  tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }}
                  axisLine={{ stroke: '#1E2D47' }}
                  tickLine={false}
                  tickFormatter={(v) => `${v}%`}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={106}
                  tick={{ fill: '#CBD5E1', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#0E1628',
                    border: '1px solid #243554',
                    borderRadius: 8,
                    fontSize: 12,
                    color: '#F1F5F9',
                  }}
                  formatter={(v) => [`${Number(v).toFixed(2)}%`, 'Change']}
                />
                <Bar dataKey="change" radius={[0, 4, 4, 0]}>
                  {sectorChartData.map((entry) => (
                    <Cell key={entry.name} fill={entry.change >= 0 ? '#10B981' : '#EF4444'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>
    </div>
  );
};
