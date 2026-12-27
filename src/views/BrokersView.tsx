import React, { useMemo, useState } from 'react';
import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { BrokerStat, FloorsheetRow } from '../types/market';
import { formatCompactNpr, formatNpr } from '../utils/nepseFees';

interface BrokersViewProps {
  brokers: BrokerStat[];
  floorsheet: FloorsheetRow[];
  onSelectStock: (symbol: string) => void;
}

export const BrokersView: React.FC<BrokersViewProps> = ({ brokers, floorsheet, onSelectStock }) => {
  const [symbolFilter, setSymbolFilter] = useState('');
  const [brokerFilter, setBrokerFilter] = useState('All');

  const filteredSheet = useMemo(() => {
    const q = symbolFilter.trim().toUpperCase();
    return floorsheet.filter((row) => {
      if (q && !row.symbol.includes(q)) return false;
      if (brokerFilter !== 'All') {
        const bId = Number(brokerFilter);
        if (row.buyerBroker !== bId && row.sellerBroker !== bId) return false;
      }
      return true;
    });
  }, [floorsheet, symbolFilter, brokerFilter]);

  const chartData = useMemo(
    () =>
      brokers.map((b) => ({
        label: `#${b.brokerId}`,
        net: Math.round(b.netTurnover / 1000), // NPR thousands
      })),
    [brokers],
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-[#F1F5F9]">Broker Analytics & Floorsheet</h2>
        <p className="text-xs text-[#94A3B8] mt-0.5">
          Simulated floorsheet fixture demonstrating authorized adapter analytics. Broker flow is informational and never a trade recommendation.
        </p>
      </div>

      {/* Net Flow Chart */}
      <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5">
        <h3 className="text-base font-semibold text-[#F1F5F9]">Net Broker Accumulation / Distribution (NPR Thousands)</h3>
        <div className="h-[260px] mt-4">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData}>
              <XAxis dataKey="label" tick={{ fill: '#CBD5E1', fontSize: 12, fontFamily: 'JetBrains Mono' }} axisLine={{ stroke: '#1E2D47' }} tickLine={false} />
              <YAxis tick={{ fill: '#94A3B8', fontSize: 11, fontFamily: 'JetBrains Mono' }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ backgroundColor: '#0E1628', border: '1px solid #243554', borderRadius: 8, fontSize: 12 }}
                formatter={(v) => [`NPR ${Number(v).toLocaleString()}K`, 'Net Turnover']}
              />
              <Bar dataKey="net" radius={[4, 4, 0, 0]}>
                {chartData.map((d) => (
                  <Cell key={d.label} fill={d.net >= 0 ? '#10B981' : '#EF4444'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Broker Summary Table */}
      <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] overflow-hidden">
        <div className="px-5 py-3 border-b border-[#1E2D47]">
          <h3 className="text-base font-semibold text-[#F1F5F9]">Broker Summary</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#1E2D47] text-xs text-[#94A3B8]">
                <th className="text-left font-medium px-5 py-2.5">Broker</th>
                <th className="text-right font-medium px-3 py-2.5">Buy Turnover</th>
                <th className="text-right font-medium px-3 py-2.5">Sell Turnover</th>
                <th className="text-right font-medium px-3 py-2.5">Net Position</th>
                <th className="text-left font-medium px-5 py-2.5">Top Bought / Sold</th>
              </tr>
            </thead>
            <tbody>
              {brokers.map((b) => (
                <tr key={b.brokerId} className="border-b border-[#1A2742]/70 last:border-b-0">
                  <td className="px-5 py-2.5">
                    <span className="font-mono font-semibold text-[#38BDF8] mr-2">#{b.brokerId}</span>
                    <span className="text-[#E6EDF7]">{b.name}</span>
                  </td>
                  <td className="text-right px-3 py-2.5 font-mono tabular-nums text-xs text-[#CBD5E1]">{formatCompactNpr(b.buyTurnover)}</td>
                  <td className="text-right px-3 py-2.5 font-mono tabular-nums text-xs text-[#CBD5E1]">{formatCompactNpr(b.sellTurnover)}</td>
                  <td className={`text-right px-3 py-2.5 font-mono tabular-nums text-xs font-medium ${b.netTurnover >= 0 ? 'text-[#22C55E]' : 'text-[#F87171]'}`}>
                    {b.netTurnover >= 0 ? '+' : ''}
                    {formatCompactNpr(b.netTurnover)}
                  </td>
                  <td className="px-5 py-2.5 text-xs font-mono text-[#94A3B8]">
                    <button type="button" onClick={() => onSelectStock(b.topBought)} className="text-[#22C55E] hover:underline">{b.topBought}</button>
                    {' / '}
                    <button type="button" onClick={() => onSelectStock(b.topSold)} className="text-[#F87171] hover:underline">{b.topSold}</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Floorsheet Filter + Table */}
      <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] overflow-hidden">
        <div className="px-5 py-3 border-b border-[#1E2D47] flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-semibold text-[#F1F5F9]">Floorsheet Sample ({filteredSheet.length})</h3>
          <div className="flex flex-wrap gap-2 text-xs">
            <input
              value={symbolFilter}
              onChange={(e) => setSymbolFilter(e.target.value)}
              placeholder="Filter symbol..."
              className="rounded-lg border border-[#243554] bg-[#0E1628] px-3 py-1.5 font-mono text-[#F8FAFC]"
            />
            <select
              value={brokerFilter}
              onChange={(e) => setBrokerFilter(e.target.value)}
              className="rounded-lg border border-[#243554] bg-[#0E1628] px-3 py-1.5 font-mono text-[#F8FAFC]"
            >
              <option value="All">All Brokers</option>
              {brokers.map((b) => (
                <option key={b.brokerId} value={b.brokerId}>
                  Broker #{b.brokerId}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="overflow-x-auto max-h-[380px]">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-[#111A2E]">
              <tr className="border-b border-[#1E2D47] text-xs text-[#94A3B8]">
                <th className="text-left font-medium px-5 py-2.5">Contract ID</th>
                <th className="text-left font-medium px-3 py-2.5">Symbol</th>
                <th className="text-right font-medium px-3 py-2.5">Buyer</th>
                <th className="text-right font-medium px-3 py-2.5">Seller</th>
                <th className="text-right font-medium px-3 py-2.5">Qty</th>
                <th className="text-right font-medium px-3 py-2.5">Rate</th>
                <th className="text-right font-medium px-5 py-2.5">Amount</th>
              </tr>
            </thead>
            <tbody>
              {filteredSheet.map((row) => (
                <tr key={row.id} className="border-b border-[#1A2742]/70 last:border-b-0">
                  <td className="px-5 py-2 font-mono text-xs text-[#94A3B8]">{row.id}</td>
                  <td className="px-3 py-2">
                    <button type="button" onClick={() => onSelectStock(row.symbol)} className="font-mono font-semibold text-[#38BDF8] hover:underline">
                      {row.symbol}
                    </button>
                  </td>
                  <td className="text-right px-3 py-2 font-mono tabular-nums text-xs text-[#22C55E]">#{row.buyerBroker}</td>
                  <td className="text-right px-3 py-2 font-mono tabular-nums text-xs text-[#F87171]">#{row.sellerBroker}</td>
                  <td className="text-right px-3 py-2 font-mono tabular-nums text-xs">{row.quantity}</td>
                  <td className="text-right px-3 py-2 font-mono tabular-nums text-xs">{row.rate.toFixed(1)}</td>
                  <td className="text-right px-5 py-2 font-mono tabular-nums text-xs text-[#E6EDF7]">{formatNpr(row.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
