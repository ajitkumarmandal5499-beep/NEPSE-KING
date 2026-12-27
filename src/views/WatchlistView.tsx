import React, { useMemo, useState } from 'react';
import { Bell, Plus, Trash2 } from 'lucide-react';
import { MetricChange } from '../components/MetricChange';
import type { PriceAlert, StockSecurity, Watchlist } from '../types/market';

interface WatchlistViewProps {
  stocks: StockSecurity[];
  watchlists: Watchlist[];
  onCreateWatchlist: (name: string) => void;
  onDeleteWatchlist: (id: string) => void;
  onToggleSymbol: (watchlistId: string, symbol: string) => void;
  alerts: PriceAlert[];
  onAddAlert: (alert: PriceAlert) => void;
  onDeleteAlert: (id: string) => void;
  onSelectStock: (symbol: string) => void;
}

export const WatchlistView: React.FC<WatchlistViewProps> = ({
  stocks,
  watchlists,
  onCreateWatchlist,
  onDeleteWatchlist,
  onToggleSymbol,
  alerts,
  onAddAlert,
  onDeleteAlert,
  onSelectStock,
}) => {
  const [activeId, setActiveId] = useState(watchlists[0]?.id || '');
  const [newListName, setNewListName] = useState('');
  const [addSym, setAddSym] = useState(stocks[0]?.symbol || 'NABIL');

  const [alertSym, setAlertSym] = useState(stocks[0]?.symbol || 'NABIL');
  const [alertCond, setAlertCond] = useState<PriceAlert['condition']>('above');
  const [alertVal, setAlertVal] = useState(String((stocks[0]?.ltp || 500) + 10));

  const activeList = useMemo(
    () => watchlists.find((w) => w.id === activeId) ?? watchlists[0],
    [watchlists, activeId],
  );

  const stockMap = useMemo(() => new Map(stocks.map((s) => [s.symbol, s])), [stocks]);

  const handleCreateList = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newListName.trim();
    if (!trimmed) return;
    onCreateWatchlist(trimmed);
    setNewListName('');
  };

  const handleCreateAlert = (e: React.FormEvent) => {
    e.preventDefault();
    const val = Number(alertVal);
    if (!val || val <= 0) return;
    onAddAlert({
      id: `alt-${Date.now()}`,
      symbol: alertSym,
      condition: alertCond,
      targetValue: val,
      active: true,
      createdAt: new Date().toISOString().slice(0, 10),
    });
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-[#F1F5F9]">Watchlists & Price Alerts</h2>
        <p className="text-xs text-[#94A3B8] mt-0.5">
          Organize multiple symbol lists and track local threshold alerts against the active data snapshot. Push delivery requires Firebase Cloud Messaging in deployment.
        </p>
      </div>

      {/* Watchlist Selector */}
      <div className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {watchlists.map((w) => (
              <div key={w.id} className="inline-flex items-center">
                <button
                  type="button"
                  onClick={() => setActiveId(w.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap transition-colors ${
                    w.id === activeList?.id
                      ? 'bg-[#38BDF8]/15 border-[#38BDF8]/70 text-[#38BDF8]'
                      : 'bg-[#0E1628] border-[#1E2D47] text-[#94A3B8] hover:text-[#E6EDF7]'
                  }`}
                >
                  {w.name} ({w.symbols.length})
                </button>
                {watchlists.length > 1 && w.id === activeList?.id && (
                  <button
                    type="button"
                    onClick={() => onDeleteWatchlist(w.id)}
                    className="ml-1 p-1.5 text-[#94A3B8] hover:text-[#F87171]"
                    aria-label={`Delete watchlist ${w.name}`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <form onSubmit={handleCreateList} className="flex items-center gap-2 text-xs">
            <input
              value={newListName}
              onChange={(e) => setNewListName(e.target.value)}
              placeholder="New list name..."
              className="rounded-lg border border-[#243554] bg-[#0E1628] px-3 py-1.5 text-[#F8FAFC]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#1A2742] hover:bg-[#243554] text-[#F8FAFC] whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Create</span>
            </button>
          </form>
        </div>

        {activeList && (
          <>
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#1E2D47] text-xs">
              <select
                value={addSym}
                onChange={(e) => setAddSym(e.target.value)}
                className="rounded-lg border border-[#243554] bg-[#0E1628] px-3 py-1.5 font-mono text-[#F8FAFC]"
              >
                {stocks.map((s) => (
                  <option key={s.symbol} value={s.symbol}>
                    {s.symbol} — {s.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  if (!activeList.symbols.includes(addSym)) {
                    onToggleSymbol(activeList.id, addSym);
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium"
              >
                Add Symbol
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#1E2D47] text-xs text-[#94A3B8]">
                    <th className="text-left font-medium py-2.5 pr-4">Symbol</th>
                    <th className="text-right font-medium py-2.5 px-3">LTP</th>
                    <th className="text-right font-medium py-2.5 px-3">Change</th>
                    <th className="text-right font-medium py-2.5 px-3">Volume</th>
                    <th className="text-right font-medium py-2.5 pl-3">Remove</th>
                  </tr>
                </thead>
                <tbody>
                  {activeList.symbols.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-xs text-[#94A3B8]">
                        No symbols in this watchlist yet.
                      </td>
                    </tr>
                  ) : (
                    activeList.symbols.map((sym) => {
                      const s = stockMap.get(sym);
                      if (!s) return null;
                      return (
                        <tr key={sym} className="border-b border-[#1A2742]/70 last:border-b-0">
                          <td className="py-2.5 pr-4">
                            <button
                              type="button"
                              onClick={() => onSelectStock(sym)}
                              className="text-left group"
                            >
                              <div className="font-mono font-semibold text-[#38BDF8] group-hover:underline">{s.symbol}</div>
                              <div className="text-xs text-[#94A3B8]">{s.name}</div>
                            </button>
                          </td>
                          <td className="text-right py-2.5 px-3 font-mono tabular-nums">{s.ltp.toFixed(2)}</td>
                          <td className="text-right py-2.5 px-3"><MetricChange value={s.changePercent} className="text-xs" /></td>
                          <td className="text-right py-2.5 px-3 font-mono tabular-nums text-xs text-[#CBD5E1]">{s.volume.toLocaleString()}</td>
                          <td className="text-right py-2.5 pl-3">
                            <button
                              type="button"
                              onClick={() => onToggleSymbol(activeList.id, sym)}
                              className="p-1 text-[#94A3B8] hover:text-[#F87171]"
                              aria-label={`Remove ${sym}`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Price & Volume Alerts */}
      <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 space-y-4">
        <div className="flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#38BDF8]" />
          <h3 className="text-base font-semibold text-[#F1F5F9]">Custom Alerts</h3>
        </div>

        <form onSubmit={handleCreateAlert} className="grid grid-cols-1 sm:grid-cols-4 gap-3 text-xs">
          <select
            value={alertSym}
            onChange={(e) => setAlertSym(e.target.value)}
            className="rounded-lg border border-[#243554] bg-[#0E1628] px-3 py-2 font-mono text-[#F8FAFC]"
          >
            {stocks.map((s) => (
              <option key={s.symbol} value={s.symbol}>{s.symbol}</option>
            ))}
          </select>
          <select
            value={alertCond}
            onChange={(e) => setAlertCond(e.target.value as PriceAlert['condition'])}
            className="rounded-lg border border-[#243554] bg-[#0E1628] px-3 py-2 text-[#F8FAFC]"
          >
            <option value="above">Price Above (NPR)</option>
            <option value="below">Price Below (NPR)</option>
            <option value="volume_spike">Volume Above (Units)</option>
          </select>
          <input
            type="number"
            value={alertVal}
            onChange={(e) => setAlertVal(e.target.value)}
            className="rounded-lg border border-[#243554] bg-[#0E1628] px-3 py-2 font-mono text-[#F8FAFC]"
          />
          <button
            type="submit"
            className="rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium py-2 px-3"
          >
            Set Alert
          </button>
        </form>

        <div className="space-y-2">
          {alerts.length === 0 ? (
            <p className="text-xs text-[#94A3B8]">No alerts configured yet.</p>
          ) : (
            alerts.map((a) => {
              const s = stockMap.get(a.symbol);
              const triggered = s
                ? a.condition === 'above'
                  ? s.ltp >= a.targetValue
                  : a.condition === 'below'
                    ? s.ltp <= a.targetValue
                    : s.volume >= a.targetValue
                : false;
              return (
                <div
                  key={a.id}
                  className="flex items-center justify-between gap-3 py-2.5 px-3 rounded-lg border border-[#1E2D47] bg-[#0E1628] text-xs"
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-[#F1F5F9]">{a.symbol}</span>
                    <span className="text-[#94A3B8]">
                      {a.condition === 'above' ? 'Price ≥' : a.condition === 'below' ? 'Price ≤' : 'Volume ≥'}
                    </span>
                    <span className="font-mono text-[#E6EDF7]">{a.targetValue.toLocaleString()}</span>
                    <span className={triggered ? 'text-[#22C55E] font-medium' : 'text-[#94A3B8]'}>
                      · {triggered ? 'Condition met on snapshot' : 'Watching'}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteAlert(a.id)}
                    className="p-1 text-[#94A3B8] hover:text-[#F87171]"
                    aria-label="Delete alert"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
