import React, { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { MetricChange } from '../components/MetricChange';
import type { PaperOrder, PaperPosition, StockSecurity } from '../types/market';
import { calculateTradeFees, formatNpr } from '../utils/nepseFees';

interface PaperTradingViewProps {
  stocks: StockSecurity[];
  selectedSymbol: string;
  virtualCash: number;
  positions: PaperPosition[];
  orders: PaperOrder[];
  onExecuteOrder: (order: {
    symbol: string;
    side: 'BUY' | 'SELL';
    orderType: 'MARKET' | 'LIMIT';
    quantity: number;
    price: number;
  }) => string | null;
  onResetAccount: () => void;
}

export const PaperTradingView: React.FC<PaperTradingViewProps> = ({
  stocks,
  selectedSymbol,
  virtualCash,
  positions,
  orders,
  onExecuteOrder,
  onResetAccount,
}) => {
  const [symbol, setSymbol] = useState(selectedSymbol);
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [orderType, setOrderType] = useState<'MARKET' | 'LIMIT'>('MARKET');
  const [quantity, setQuantity] = useState('50');
  const [limitPrice, setLimitPrice] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const stockMap = useMemo(() => new Map(stocks.map((s) => [s.symbol, s])), [stocks]);
  const activeStock = stockMap.get(symbol) ?? stocks[0];
  const heldPos = positions.find((p) => p.symbol === activeStock.symbol);
  const execPrice = orderType === 'MARKET' ? activeStock.ltp : Number(limitPrice) || activeStock.ltp;

  const feePreview = useMemo(
    () =>
      calculateTradeFees({
        side,
        quantity: Math.floor(Number(quantity) || 0),
        price: execPrice,
        waccForSale: heldPos?.avgPrice ?? 0,
      }),
    [side, quantity, execPrice, heldPos],
  );

  const positionsEquity = useMemo(
    () =>
      positions.reduce((sum, p) => {
        const s = stockMap.get(p.symbol);
        return sum + p.quantity * (s?.ltp ?? p.avgPrice);
      }, 0),
    [positions, stockMap],
  );

  const totalEquity = virtualCash + positionsEquity;
  const totalPnl = totalEquity - 1_000_000;

  const handleOrder = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = Math.floor(Number(quantity));
    if (!qty || qty <= 0) {
      setFeedback({ type: 'err', text: 'Enter a valid share quantity.' });
      return;
    }
    const err = onExecuteOrder({
      symbol: activeStock.symbol,
      side,
      orderType,
      quantity: qty,
      price: execPrice,
    });
    if (err) {
      setFeedback({ type: 'err', text: err });
    } else {
      setFeedback({
        type: 'ok',
        text: `Simulated ${side} order filled: ${qty} ${activeStock.symbol} @ NPR ${execPrice.toFixed(2)}.`,
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#F1F5F9]">Paper Trading Simulator</h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Virtual NPR funds only · No real exchange orders are routed. Real trading requires a licensed broker API and regulatory approval.
          </p>
        </div>
        <button
          type="button"
          onClick={onResetAccount}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#243554] bg-[#111A2E] text-xs text-[#CBD5E1] hover:text-white"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Reset NPR 10L Cash</span>
        </button>
      </div>

      {/* Virtual Equity Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-4">
          <div className="text-xs text-[#94A3B8]">Total Virtual Equity</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#F8FAFC]">
            {formatNpr(totalEquity)}
          </div>
          <div className="mt-1">
            <MetricChange value={totalPnl} suffix=" NPR" showIcon={false} className="text-xs" />
          </div>
        </div>
        <div className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-4">
          <div className="text-xs text-[#94A3B8]">Available Virtual Cash</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#F8FAFC]">
            {formatNpr(virtualCash)}
          </div>
        </div>
        <div className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-4">
          <div className="text-xs text-[#94A3B8]">Positions Market Value</div>
          <div className="mt-1 font-mono tabular-nums text-xl font-semibold text-[#F8FAFC]">
            {formatNpr(positionsEquity)}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        {/* Order Ticket */}
        <form onSubmit={handleOrder} className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 space-y-4">
          <h3 className="text-base font-semibold text-[#F1F5F9]">Simulated Order Ticket</h3>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0E1628] border border-[#1E2D47]">
            <button
              type="button"
              onClick={() => setSide('BUY')}
              className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                side === 'BUY' ? 'bg-[#10B981]/20 text-[#22C55E]' : 'text-[#94A3B8]'
              }`}
            >
              BUY
            </button>
            <button
              type="button"
              onClick={() => setSide('SELL')}
              className={`py-2 rounded-md text-xs font-semibold transition-colors ${
                side === 'SELL' ? 'bg-[#EF4444]/20 text-[#F87171]' : 'text-[#94A3B8]'
              }`}
            >
              SELL
            </button>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <label className="block text-[#94A3B8] mb-1">Security</label>
              <select
                value={symbol}
                onChange={(e) => {
                  setSymbol(e.target.value);
                  setLimitPrice('');
                }}
                className="w-full rounded-lg border border-[#243554] bg-[#0E1628] px-3 py-2 font-mono text-[#F8FAFC]"
              >
                {stocks.map((s) => (
                  <option key={s.symbol} value={s.symbol}>
                    {s.symbol} · NPR {s.ltp.toFixed(2)}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[#94A3B8] mb-1">Order Type</label>
                <select
                  value={orderType}
                  onChange={(e) => setOrderType(e.target.value as 'MARKET' | 'LIMIT')}
                  className="w-full rounded-lg border border-[#243554] bg-[#0E1628] px-3 py-2 text-[#F8FAFC]"
                >
                  <option value="MARKET">Market</option>
                  <option value="LIMIT">Limit</option>
                </select>
              </div>
              <div>
                <label className="block text-[#94A3B8] mb-1">Quantity</label>
                <input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="w-full rounded-lg border border-[#243554] bg-[#0E1628] px-3 py-2 font-mono text-[#F8FAFC]"
                />
              </div>
            </div>
            {orderType === 'LIMIT' && (
              <div>
                <label className="block text-[#94A3B8] mb-1">Limit Price (NPR)</label>
                <input
                  type="number"
                  step="0.1"
                  value={limitPrice}
                  onChange={(e) => setLimitPrice(e.target.value)}
                  placeholder={activeStock.ltp.toFixed(2)}
                  className="w-full rounded-lg border border-[#243554] bg-[#0E1628] px-3 py-2 font-mono text-[#F8FAFC]"
                />
              </div>
            )}
          </div>

          <div className="pt-3 border-t border-[#1E2D47] space-y-1.5 text-xs font-mono tabular-nums text-[#94A3B8]">
            <div className="flex justify-between"><span>Gross</span><span className="text-[#E6EDF7]">{formatNpr(feePreview.grossAmount, 2)}</span></div>
            <div className="flex justify-between"><span>Est. Charges & Tax</span><span>{formatNpr(feePreview.totalCharges, 2)}</span></div>
            <div className="flex justify-between text-[#F8FAFC] font-semibold"><span>Net {side === 'BUY' ? 'Payable' : 'Proceeds'}</span><span>{formatNpr(feePreview.netPayable, 2)}</span></div>
            {heldPos && (
              <div className="flex justify-between text-[#38BDF8]"><span>Held Units</span><span>{heldPos.quantity}</span></div>
            )}
          </div>

          {feedback && (
            <p
              className={`text-xs rounded-lg px-3 py-2 border ${
                feedback.type === 'ok'
                  ? 'border-[#10B981]/30 bg-[#10B981]/10 text-[#6EE7B7]'
                  : 'border-[#EF4444]/30 bg-[#EF4444]/10 text-[#FCA5A5]'
              }`}
            >
              {feedback.text}
            </p>
          )}

          <button
            type="submit"
            className={`w-full py-2.5 rounded-lg text-sm font-medium text-white transition-colors ${
              side === 'BUY' ? 'bg-[#10B981] hover:bg-[#059669]' : 'bg-[#EF4444] hover:bg-[#DC2626]'
            }`}
          >
            Place Simulated {side} Order
          </button>
        </form>

        {/* Positions & History */}
        <div className="xl:col-span-2 space-y-6">
          <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] overflow-hidden">
            <div className="px-5 py-3 border-b border-[#1E2D47]">
              <h3 className="text-base font-semibold text-[#F1F5F9]">Open Paper Positions</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#1E2D47] text-xs text-[#94A3B8]">
                    <th className="text-left font-medium px-5 py-2.5">Symbol</th>
                    <th className="text-right font-medium px-3 py-2.5">Qty</th>
                    <th className="text-right font-medium px-3 py-2.5">Avg Cost</th>
                    <th className="text-right font-medium px-3 py-2.5">LTP</th>
                    <th className="text-right font-medium px-5 py-2.5">Unrealized P/L</th>
                  </tr>
                </thead>
                <tbody>
                  {positions.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-8 text-center text-xs text-[#94A3B8]">
                        No paper positions open yet.
                      </td>
                    </tr>
                  ) : (
                    positions.map((p) => {
                      const s = stockMap.get(p.symbol);
                      const ltp = s?.ltp ?? p.avgPrice;
                      const pnl = (ltp - p.avgPrice) * p.quantity;
                      return (
                        <tr key={p.symbol} className="border-b border-[#1A2742]/70 last:border-b-0">
                          <td className="px-5 py-2.5 font-mono font-semibold text-[#F1F5F9]">{p.symbol}</td>
                          <td className="text-right px-3 py-2.5 font-mono tabular-nums">{p.quantity}</td>
                          <td className="text-right px-3 py-2.5 font-mono tabular-nums">{p.avgPrice.toFixed(2)}</td>
                          <td className="text-right px-3 py-2.5 font-mono tabular-nums">{ltp.toFixed(2)}</td>
                          <td className="text-right px-5 py-2.5"><MetricChange value={pnl} suffix="" className="text-xs" /></td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] overflow-hidden">
            <div className="px-5 py-3 border-b border-[#1E2D47]">
              <h3 className="text-base font-semibold text-[#F1F5F9]">Order History ({orders.length})</h3>
            </div>
            <div className="overflow-x-auto max-h-[260px]">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#1E2D47] text-xs text-[#94A3B8]">
                    <th className="text-left font-medium px-5 py-2">Symbol</th>
                    <th className="text-left font-medium px-3 py-2">Side</th>
                    <th className="text-right font-medium px-3 py-2">Qty</th>
                    <th className="text-right font-medium px-3 py-2">Fill</th>
                    <th className="text-right font-medium px-5 py-2">Fees</th>
                  </tr>
                </thead>
                <tbody>
                  {orders.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-6 text-center text-xs text-[#94A3B8]">
                        No simulated orders placed yet.
                      </td>
                    </tr>
                  ) : (
                    orders.map((o) => (
                      <tr key={o.id} className="border-b border-[#1A2742]/70 last:border-b-0">
                        <td className="px-5 py-2 font-mono text-[#F1F5F9]">{o.symbol}</td>
                        <td className={`px-3 py-2 text-xs font-medium ${o.side === 'BUY' ? 'text-[#22C55E]' : 'text-[#F87171]'}`}>{o.side}</td>
                        <td className="text-right px-3 py-2 font-mono tabular-nums text-xs">{o.quantity}</td>
                        <td className="text-right px-3 py-2 font-mono tabular-nums text-xs">{o.price.toFixed(2)}</td>
                        <td className="text-right px-5 py-2 font-mono tabular-nums text-xs text-[#94A3B8]">NPR {o.fees.toFixed(0)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
