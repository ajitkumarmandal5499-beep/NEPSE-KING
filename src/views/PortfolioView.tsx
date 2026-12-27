import React, { useMemo, useRef, useState } from 'react';
import { Download, Plus, Trash2, Upload } from 'lucide-react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { MetricChange } from '../components/MetricChange';
import type { CalendarMode, Language, StockSecurity, TradeRecord } from '../types/market';
import { formatMarketDate } from '../utils/bsCalendar';
import {
  calculateTradeFees,
  computePortfolioHoldings,
  formatCompactNpr,
  formatNpr,
} from '../utils/nepseFees';

interface PortfolioViewProps {
  stocks: StockSecurity[];
  trades: TradeRecord[];
  onAddTrade: (trade: TradeRecord) => void;
  onImportTrades: (trades: TradeRecord[]) => void;
  onDeleteTrade: (id: string) => void;
  calendarMode: CalendarMode;
  language: Language;
  onSelectStock: (symbol: string) => void;
}

const PIE_COLORS = ['#38BDF8', '#10B981', '#F59E0B', '#A78BFA', '#F43F5E', '#64748B', '#2DD4BF'];

export const PortfolioView: React.FC<PortfolioViewProps> = ({
  stocks,
  trades,
  onAddTrade,
  onImportTrades,
  onDeleteTrade,
  calendarMode,
  language,
  onSelectStock,
}) => {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [symbol, setSymbol] = useState(stocks[0]?.symbol || 'NABIL');
  const [side, setSide] = useState<TradeRecord['side']>('BUY');
  const [quantity, setQuantity] = useState('100');
  const [price, setPrice] = useState(String(stocks[0]?.ltp || 500));
  const [date, setDate] = useState('2026-12-20');
  const [holdingPeriod, setHoldingPeriod] = useState<'short' | 'long'>('short');
  const [csvMsg, setCsvMsg] = useState<string | null>(null);

  const summary = useMemo(() => computePortfolioHoldings(trades, stocks), [trades, stocks]);

  const currentHolding = useMemo(
    () => summary.holdings.find((h) => h.symbol === symbol),
    [summary.holdings, symbol],
  );

  const previewFees = useMemo(
    () =>
      calculateTradeFees({
        side,
        quantity: Number(quantity) || 0,
        price: side === 'BONUS' ? 0 : side === 'RIGHT' ? Number(price) || 100 : Number(price) || 0,
        waccForSale: currentHolding?.wacc ?? 0,
        holdingPeriod,
      }),
    [side, quantity, price, currentHolding, holdingPeriod],
  );

  const sectorData = useMemo(() => {
    const map = new Map<string, number>();
    for (const h of summary.holdings) {
      map.set(h.sector, (map.get(h.sector) ?? 0) + h.currentValue);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value: Math.round(value) }))
      .sort((a, b) => b.value - a.value);
  }, [summary.holdings]);

  const topWeight = summary.holdings[0]?.weightPercent ?? 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Math.floor(Number(quantity));
    const px = side === 'BONUS' ? 0 : Number(price);
    if (!qty || qty <= 0 || (side !== 'BONUS' && px <= 0)) return;

    const record: TradeRecord = {
      id: `tr-${Date.now()}`,
      symbol,
      side,
      quantity: qty,
      price: px,
      date,
      brokerFee: Number(previewFees.brokerageFee.toFixed(2)),
      sebonFee: Number(previewFees.sebonFee.toFixed(2)),
      dpCharge: previewFees.dpCharge,
      cgt: Number(previewFees.capitalGainsTax.toFixed(2)),
      totalAmount: Number(previewFees.netPayable.toFixed(2)),
      holdingPeriod,
    };
    onAddTrade(record);
    setCsvMsg(`Added ${side} ${qty} ${symbol} to local portfolio ledger.`);
  };

  const handleExportCsv = () => {
    const header = 'date,symbol,side,quantity,price,broker_fee,sebon_fee,dp_charge,cgt,net_amount';
    const lines = trades.map((t) =>
      [t.date, t.symbol, t.side, t.quantity, t.price, t.brokerFee, t.sebonFee, t.dpCharge, t.cgt, t.totalAmount].join(','),
    );
    const blob = new Blob([[header, ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'nepse-pro-portfolio.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadSample = () => {
    const sample = [
      'date,symbol,side,quantity,price',
      '2026-11-12,NABIL,BUY,50,515',
      '2026-11-28,CHCL,BUY,100,490',
      '2026-12-08,NABIL,BONUS,5,0',
    ].join('\n');
    const blob = new Blob([sample], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'sample-broker-statement.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleFileImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const text = String(reader.result || '');
      const rows = text.split(/\r?\n/).map((r) => r.trim()).filter(Boolean);
      const imported: TradeRecord[] = [];
      for (let i = 1; i < rows.length; i++) {
        const cols = rows[i].split(',').map((c) => c.trim());
        if (cols.length < 5) continue;
        const [rDate, rSym, rSide, rQty, rPx] = cols;
        const qty = Math.floor(Number(rQty));
        const px = Number(rPx);
        const sideNorm = (rSide.toUpperCase() as TradeRecord['side']);
        if (!rSym || !qty || qty <= 0 || !['BUY', 'SELL', 'BONUS', 'RIGHT'].includes(sideNorm)) continue;
        const fee = calculateTradeFees({ side: sideNorm, quantity: qty, price: Number.isNaN(px) ? 0 : px });
        imported.push({
          id: `csv-${Date.now()}-${i}`,
          symbol: rSym.toUpperCase(),
          side: sideNorm,
          quantity: qty,
          price: Number.isNaN(px) ? 0 : px,
          date: /^\d{4}-\d{2}-\d{2}$/.test(rDate) ? rDate : '2026-12-01',
          brokerFee: Number(fee.brokerageFee.toFixed(2)),
          sebonFee: Number(fee.sebonFee.toFixed(2)),
          dpCharge: fee.dpCharge,
          cgt: Number(fee.capitalGainsTax.toFixed(2)),
          totalAmount: Number(fee.netPayable.toFixed(2)),
        });
      }
      if (imported.length > 0) {
        onImportTrades(imported);
        setCsvMsg(`Imported ${imported.length} trade rows from broker CSV.`);
      } else {
        setCsvMsg('No valid CSV rows found. Expected columns: date,symbol,side,quantity,price');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const unrealPct =
    summary.totalInvested > 0 ? (summary.totalUnrealizedPnl / summary.totalInvested) * 100 : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#F1F5F9]">Portfolio & WACC Tracker</h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Stored locally in this browser · Never upload MeroShare or TMS credentials.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input ref={fileRef} type="file" accept=".csv" onChange={handleFileImport} className="hidden" />
          <button
            type="button"
            onClick={handleDownloadSample}
            className="px-3 py-2 rounded-lg border border-[#243554] bg-[#111A2E] text-[#CBD5E1] hover:text-white whitespace-nowrap"
          >
            Sample CSV
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#243554] bg-[#152036] text-[#E6EDF7] hover:border-[#38BDF8]/50 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import CSV</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#243554] bg-[#152036] text-[#E6EDF7] hover:border-[#38BDF8]/50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {csvMsg && (
        <div className="rounded-lg border border-[#38BDF8]/30 bg-[#38BDF8]/10 px-4 py-2 text-xs text-[#BAE6FD]">
          {csvMsg}
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-4">
          <div className="text-xs text-[#94A3B8]">Portfolio Value (Simulated LTP)</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#F8FAFC]">
            {formatNpr(summary.totalCurrentValue)}
          </div>
          <div className="text-xs text-[#94A3B8] font-mono tabular-nums mt-1">
            Invested: {formatCompactNpr(summary.totalInvested)}
          </div>
        </div>
        <div className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-4">
          <div className="text-xs text-[#94A3B8]">Unrealized P/L</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-semibold">
            <MetricChange value={summary.totalUnrealizedPnl} suffix="" showIcon={false} />
          </div>
          <div className="mt-1">
            <MetricChange value={unrealPct} className="text-xs" />
          </div>
        </div>
        <div className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-4">
          <div className="text-xs text-[#94A3B8]">Realized P/L</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-semibold">
            <MetricChange value={summary.realizedPnl} suffix="" showIcon={false} />
          </div>
          <div className="text-xs text-[#94A3B8] font-mono tabular-nums mt-1">
            Fees & CGT: {formatNpr(summary.totalFeesPaid, 0)}
          </div>
        </div>
        <div className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-4">
          <div className="text-xs text-[#94A3B8]">Concentration Risk</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#F8FAFC]">
            {topWeight.toFixed(1)}%
          </div>
          <div className="text-xs text-[#94A3B8] mt-1">
            {summary.holdings[0]
              ? `Top holding: ${summary.holdings[0].symbol}`
              : 'Add trades to measure risk'}
          </div>
        </div>
      </div>

      {/* Add Trade + Sector Allocation */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-2 rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 space-y-4"
        >
          <h3 className="text-base font-semibold text-[#F1F5F9]">Record Manual Transaction</h3>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3 text-xs">
            <div>
              <label className="block text-[#94A3B8] mb-1">Symbol</label>
              <select
                value={symbol}
                onChange={(e) => {
                  const sym = e.target.value;
                  setSymbol(sym);
                  const found = stocks.find((s) => s.symbol === sym);
                  if (found) setPrice(String(found.ltp));
                }}
                className="w-full rounded-lg border border-[#243554] bg-[#0E1628] px-2.5 py-2 font-mono text-[#F8FAFC]"
              >
                {stocks.map((s) => (
                  <option key={s.symbol} value={s.symbol}>
                    {s.symbol}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Type</label>
              <select
                value={side}
                onChange={(e) => setSide(e.target.value as TradeRecord['side'])}
                className="w-full rounded-lg border border-[#243554] bg-[#0E1628] px-2.5 py-2 text-[#F8FAFC]"
              >
                <option value="BUY">BUY</option>
                <option value="SELL">SELL</option>
                <option value="BONUS">BONUS</option>
                <option value="RIGHT">RIGHT</option>
              </select>
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Quantity</label>
              <input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="w-full rounded-lg border border-[#243554] bg-[#0E1628] px-2.5 py-2 font-mono text-[#F8FAFC]"
              />
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Rate (NPR)</label>
              <input
                type="number"
                step="0.1"
                disabled={side === 'BONUS'}
                value={side === 'BONUS' ? '0' : price}
                onChange={(e) => setPrice(e.target.value)}
                className="w-full rounded-lg border border-[#243554] bg-[#0E1628] px-2.5 py-2 font-mono text-[#F8FAFC] disabled:opacity-50"
              />
            </div>
            <div>
              <label className="block text-[#94A3B8] mb-1">Date (AD)</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-lg border border-[#243554] bg-[#0E1628] px-2.5 py-2 font-mono text-[#F8FAFC]"
              />
            </div>
            {side === 'SELL' ? (
              <div>
                <label className="block text-[#94A3B8] mb-1">CGT Tier</label>
                <select
                  value={holdingPeriod}
                  onChange={(e) => setHoldingPeriod(e.target.value as 'short' | 'long')}
                  className="w-full rounded-lg border border-[#243554] bg-[#0E1628] px-2.5 py-2 text-[#F8FAFC]"
                >
                  <option value="short">7.5% (&le;1 yr)</option>
                  <option value="long">5.0% (&gt;1 yr)</option>
                </select>
              </div>
            ) : (
              <div className="flex items-end">
                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-1 py-2 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] font-medium text-white transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#1E2D47] text-xs font-mono tabular-nums text-[#94A3B8]">
            <span>Brokerage ({(previewFees.brokerageRate * 100).toFixed(2)}%): NPR {previewFees.brokerageFee.toFixed(2)}</span>
            <span>SEBON: NPR {previewFees.sebonFee.toFixed(2)}</span>
            <span>DP: NPR {previewFees.dpCharge}</span>
            {side === 'SELL' && <span>Est. CGT: NPR {previewFees.capitalGainsTax.toFixed(2)}</span>}
            <span className="text-[#F8FAFC] font-semibold">
              Net: {formatNpr(previewFees.netPayable, 2)}
            </span>
          </div>
          {side === 'SELL' && (
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 py-2 px-4 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Record Sell Transaction</span>
            </button>
          )}
        </form>

        <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 flex flex-col">
          <h3 className="text-base font-semibold text-[#F1F5F9]">Sector Allocation</h3>
          {sectorData.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-xs text-[#94A3B8]">
              No holdings yet
            </div>
          ) : (
            <>
              <div className="h-[190px] w-full mt-2">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={sectorData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={48}
                      outerRadius={76}
                      paddingAngle={2}
                    >
                      {sectorData.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0E1628', border: '1px solid #243554', borderRadius: 8, fontSize: 12 }}
                      formatter={(v) => formatNpr(Number(v))}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1 text-xs mt-2">
                {sectorData.slice(0, 5).map((item, i) => (
                  <div key={item.name} className="flex items-center justify-between text-[#CBD5E1]">
                    <span className="flex items-center gap-2 truncate">
                      <span className="w-2.5 h-2.5 rounded-sm shrink-0" style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }} />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="font-mono tabular-nums text-[#94A3B8]">
                      {summary.totalCurrentValue > 0 ? ((item.value / summary.totalCurrentValue) * 100).toFixed(1) : '0.0'}%
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Holdings Table */}
      <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] overflow-hidden">
        <div className="px-5 py-3 border-b border-[#1E2D47]">
          <h3 className="text-base font-semibold text-[#F1F5F9]">Current Holdings</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#1E2D47] text-xs text-[#94A3B8]">
                <th className="text-left font-medium px-5 py-2.5">Symbol</th>
                <th className="text-right font-medium px-3 py-2.5">Units</th>
                <th className="text-right font-medium px-3 py-2.5">WACC</th>
                <th className="text-right font-medium px-3 py-2.5">LTP (Sim)</th>
                <th className="text-right font-medium px-3 py-2.5">Value</th>
                <th className="text-right font-medium px-3 py-2.5">Unrealized P/L</th>
                <th className="text-right font-medium px-5 py-2.5">Weight</th>
              </tr>
            </thead>
            <tbody>
              {summary.holdings.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-[#94A3B8]">
                    Your portfolio is empty. Record a buy/bonus transaction or import a broker CSV above.
                  </td>
                </tr>
              ) : (
                summary.holdings.map((h) => (
                  <tr
                    key={h.symbol}
                    onClick={() => onSelectStock(h.symbol)}
                    className="border-b border-[#1A2742]/70 last:border-b-0 hover:bg-[#162238] cursor-pointer"
                  >
                    <td className="px-5 py-2.5">
                      <div className="font-mono font-semibold text-[#F1F5F9]">{h.symbol}</div>
                      <div className="text-xs text-[#94A3B8]">{h.sector}</div>
                    </td>
                    <td className="text-right px-3 py-2.5 font-mono tabular-nums">{h.quantity.toLocaleString()}</td>
                    <td className="text-right px-3 py-2.5 font-mono tabular-nums text-[#CBD5E1]">{h.wacc.toFixed(2)}</td>
                    <td className="text-right px-3 py-2.5 font-mono tabular-nums text-[#F8FAFC]">{h.ltp.toFixed(2)}</td>
                    <td className="text-right px-3 py-2.5 font-mono tabular-nums text-[#F8FAFC]">{formatNpr(h.currentValue)}</td>
                    <td className="text-right px-3 py-2.5">
                      <MetricChange value={h.unrealizedPnlPercent} className="text-xs" />
                    </td>
                    <td className="text-right px-5 py-2.5 font-mono tabular-nums text-xs text-[#CBD5E1]">
                      {h.weightPercent.toFixed(1)}%
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Transaction Ledger */}
      <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] overflow-hidden">
        <div className="px-5 py-3 border-b border-[#1E2D47]">
          <h3 className="text-base font-semibold text-[#F1F5F9]">Transaction History ({trades.length})</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-[#1E2D47] text-xs text-[#94A3B8]">
                <th className="text-left font-medium px-5 py-2.5">Date</th>
                <th className="text-left font-medium px-3 py-2.5">Symbol</th>
                <th className="text-left font-medium px-3 py-2.5">Side</th>
                <th className="text-right font-medium px-3 py-2.5">Qty</th>
                <th className="text-right font-medium px-3 py-2.5">Rate</th>
                <th className="text-right font-medium px-3 py-2.5">Charges</th>
                <th className="text-right font-medium px-5 py-2.5">Action</th>
              </tr>
            </thead>
            <tbody>
              {trades.map((tr) => (
                <tr key={tr.id} className="border-b border-[#1A2742]/70 last:border-b-0">
                  <td className="px-5 py-2 text-xs text-[#CBD5E1]">{formatMarketDate(tr.date, calendarMode, language)}</td>
                  <td className="px-3 py-2 font-mono font-semibold text-[#F1F5F9]">{tr.symbol}</td>
                  <td className={`px-3 py-2 text-xs font-medium ${tr.side === 'SELL' ? 'text-[#F87171]' : 'text-[#22C55E]'}`}>{tr.side}</td>
                  <td className="text-right px-3 py-2 font-mono tabular-nums">{tr.quantity}</td>
                  <td className="text-right px-3 py-2 font-mono tabular-nums">{tr.price.toFixed(2)}</td>
                  <td className="text-right px-3 py-2 font-mono tabular-nums text-xs text-[#94A3B8]">
                    NPR {(tr.brokerFee + tr.sebonFee + tr.dpCharge + tr.cgt).toFixed(0)}
                  </td>
                  <td className="text-right px-5 py-2">
                    <button
                      type="button"
                      onClick={() => onDeleteTrade(tr.id)}
                      className="p-1 text-[#94A3B8] hover:text-[#F87171]"
                      aria-label={`Remove ${tr.symbol} transaction`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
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
