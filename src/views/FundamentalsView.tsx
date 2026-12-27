import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { CalendarMode, Language, StockSecurity } from '../types/market';
import { formatMarketDate } from '../utils/bsCalendar';

interface FundamentalsViewProps {
  stocks: StockSecurity[];
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  calendarMode: CalendarMode;
  language: Language;
}

export const FundamentalsView: React.FC<FundamentalsViewProps> = ({
  stocks,
  selectedSymbol,
  onSelectSymbol,
  calendarMode,
  language,
}) => {
  const [compareSymbol, setCompareSymbol] = useState(
    stocks.find((s) => s.symbol !== selectedSymbol)?.symbol || 'SCB',
  );

  const primary = useMemo(
    () => stocks.find((s) => s.symbol === selectedSymbol) ?? stocks[0],
    [stocks, selectedSymbol],
  );
  const peer = useMemo(
    () => stocks.find((s) => s.symbol === compareSymbol) ?? stocks[1],
    [stocks, compareSymbol],
  );

  const f = primary.fundamentals;
  const metricRows = [
    { label: 'EPS (Annualized)', p: `NPR ${f.eps.toFixed(2)}`, c: `NPR ${peer.fundamentals.eps.toFixed(2)}` },
    { label: 'P/E Ratio', p: f.peRatio > 0 ? `${f.peRatio.toFixed(1)}x` : 'N/M', c: peer.fundamentals.peRatio > 0 ? `${peer.fundamentals.peRatio.toFixed(1)}x` : 'N/M' },
    { label: 'P/B Ratio', p: `${f.pbRatio.toFixed(2)}x`, c: `${peer.fundamentals.pbRatio.toFixed(2)}x` },
    { label: 'BVPS', p: `NPR ${f.bvps.toFixed(2)}`, c: `NPR ${peer.fundamentals.bvps.toFixed(2)}` },
    { label: 'ROE', p: `${f.roe.toFixed(1)}%`, c: `${peer.fundamentals.roe.toFixed(1)}%` },
    { label: 'ROA', p: `${f.roa.toFixed(2)}%`, c: `${peer.fundamentals.roa.toFixed(2)}%` },
    { label: 'Dividend Yield', p: `${f.dividendYield.toFixed(1)}%`, c: `${peer.fundamentals.dividendYield.toFixed(1)}%` },
    { label: 'Debt / Equity', p: `${f.debtToEquity.toFixed(2)}x`, c: `${peer.fundamentals.debtToEquity.toFixed(2)}x` },
    { label: 'Market Cap', p: `NPR ${f.marketCap.toFixed(2)}B`, c: `NPR ${peer.fundamentals.marketCap.toFixed(2)}B` },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#F1F5F9]">Fundamental Valuation</h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Simulated fixture metrics · Verify official figures against audited quarterly filings
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={primary.symbol}
            onChange={(e) => onSelectSymbol(e.target.value)}
            aria-label="Primary company"
            className="rounded-lg border border-[#243554] bg-[#111A2E] px-3 py-2 font-mono text-[#F8FAFC]"
          >
            {stocks.map((s) => (
              <option key={s.symbol} value={s.symbol}>
                Primary: {s.symbol}
              </option>
            ))}
          </select>
          <select
            value={peer.symbol}
            onChange={(e) => setCompareSymbol(e.target.value)}
            aria-label="Compare company"
            className="rounded-lg border border-[#243554] bg-[#111A2E] px-3 py-2 font-mono text-[#F8FAFC]"
          >
            {stocks.map((s) => (
              <option key={s.symbol} value={s.symbol}>
                Compare: {s.symbol}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Headline ratios */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          ['EPS', `NPR ${f.eps.toFixed(1)}`],
          ['P/E', f.peRatio > 0 ? `${f.peRatio.toFixed(1)}x` : 'N/M'],
          ['P/B', `${f.pbRatio.toFixed(2)}x`],
          ['BVPS', `NPR ${f.bvps.toFixed(1)}`],
          ['ROE', `${f.roe.toFixed(1)}%`],
          ['Div. Yield', `${f.dividendYield.toFixed(1)}%`],
        ].map(([label, val]) => (
          <div key={label} className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-4">
            <div className="text-xs text-[#94A3B8]">{label}</div>
            <div className="mt-1.5 text-lg font-semibold font-mono tabular-nums text-[#F8FAFC]">{val}</div>
          </div>
        ))}
      </div>

      {/* Quarterly Revenue / Net Profit Chart + Comparison Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5">
          <h3 className="text-base font-semibold text-[#F1F5F9]">
            {primary.symbol} · Quarterly Revenue & Net Profit (NPR M)
          </h3>
          <p className="text-xs text-[#94A3B8] mt-0.5 mb-4">Illustrative quarterly progression fixture</p>
          <div className="h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={f.quarters} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#1A2742" strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="quarter" tick={{ fill: '#94A3B8', fontSize: 11 }} axisLine={{ stroke: '#1E2D47' }} tickLine={false} />
                <YAxis tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#0E1628', border: '1px solid #243554', borderRadius: 8, fontSize: 12 }}
                />
                <Legend wrapperStyle={{ fontSize: 12 }} />
                <Bar dataKey="revenue" name="Revenue" fill="#38BDF8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="netProfit" name="Net Profit" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] overflow-hidden">
          <div className="px-5 py-4 border-b border-[#1E2D47]">
            <h3 className="text-base font-semibold text-[#F1F5F9]">Valuation Comparison</h3>
            <p className="text-xs text-[#94A3B8] mt-0.5">
              {primary.symbol} ({primary.sector}) vs {peer.symbol} ({peer.sector})
            </p>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#1E2D47] text-xs text-[#94A3B8]">
                <th className="text-left font-medium px-5 py-2.5">Metric</th>
                <th className="text-right font-medium px-4 py-2.5 font-mono text-[#38BDF8]">{primary.symbol}</th>
                <th className="text-right font-medium px-5 py-2.5 font-mono text-[#CBD5E1]">{peer.symbol}</th>
              </tr>
            </thead>
            <tbody>
              {metricRows.map((row) => (
                <tr key={row.label} className="border-b border-[#1A2742]/70 last:border-b-0">
                  <td className="px-5 py-2.5 text-[#CBD5E1]">{row.label}</td>
                  <td className="text-right px-4 py-2.5 font-mono tabular-nums text-[#F8FAFC]">{row.p}</td>
                  <td className="text-right px-5 py-2.5 font-mono tabular-nums text-[#94A3B8]">{row.c}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </div>

      {/* Dividend History */}
      <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] overflow-hidden">
        <div className="px-5 py-4 border-b border-[#1E2D47]">
          <h3 className="text-base font-semibold text-[#F1F5F9]">{primary.symbol} · Dividend History (Sample)</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#1E2D47] text-xs text-[#94A3B8]">
                <th className="text-left font-medium px-5 py-2.5">Fiscal Year</th>
                <th className="text-right font-medium px-4 py-2.5">Bonus %</th>
                <th className="text-right font-medium px-4 py-2.5">Cash %</th>
                <th className="text-right font-medium px-4 py-2.5">Total %</th>
                <th className="text-right font-medium px-5 py-2.5">Book Close</th>
              </tr>
            </thead>
            <tbody>
              {f.dividends.map((d) => (
                <tr key={d.fiscalYear} className="border-b border-[#1A2742]/70 last:border-b-0">
                  <td className="px-5 py-2.5 font-mono text-[#F1F5F9]">{d.fiscalYear}</td>
                  <td className="text-right px-4 py-2.5 font-mono tabular-nums text-[#E6EDF7]">{d.bonusPercent}%</td>
                  <td className="text-right px-4 py-2.5 font-mono tabular-nums text-[#E6EDF7]">{d.cashPercent.toFixed(1)}%</td>
                  <td className="text-right px-4 py-2.5 font-mono tabular-nums text-[#22C55E]">{d.totalPercent.toFixed(1)}%</td>
                  <td className="text-right px-5 py-2.5 text-xs text-[#94A3B8]">
                    {formatMarketDate(d.bookCloseDate, calendarMode, language)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
