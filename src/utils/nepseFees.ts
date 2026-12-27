import type { HoldingSummary, StockSecurity, TradeRecord } from '../types/market';

export interface FeeBreakdown {
  grossAmount: number;
  brokerageRate: number;
  brokerageFee: number;
  sebonFee: number;
  dpCharge: number;
  capitalGainsTax: number;
  totalCharges: number;
  netPayable: number; // for BUY: cost outflow; for SELL: cash proceeds
}

/**
 * Standard SEBON-mandated NEPSE equity brokerage commission tiers (approximate research calculator).
 * Verify final settlement charges against your licensed broker's contract note.
 */
export function getBrokerageRate(grossAmount: number): number {
  if (grossAmount <= 50_000) return 0.0036;
  if (grossAmount <= 500_000) return 0.0033;
  if (grossAmount <= 2_000_000) return 0.0031;
  if (grossAmount <= 10_000_000) return 0.0027;
  return 0.0024;
}

export const SEBON_FEE_RATE = 0.00015; // 0.015%
export const DP_CHARGE_NPR = 25;
export const CGT_SHORT_TERM_RATE = 0.075; // 7.5% (holding <= 365 days)
export const CGT_LONG_TERM_RATE = 0.05; // 5% (holding > 365 days)

export function calculateTradeFees(params: {
  side: 'BUY' | 'SELL' | 'BONUS' | 'RIGHT';
  quantity: number;
  price: number;
  waccForSale?: number;
  holdingPeriod?: 'short' | 'long';
}): FeeBreakdown {
  const { side, quantity, price, waccForSale = 0, holdingPeriod = 'short' } = params;
  const safeQty = Math.max(0, quantity);
  const safePrice = Math.max(0, price);
  const grossAmount = safeQty * safePrice;

  if (side === 'BONUS' || side === 'RIGHT') {
    return {
      grossAmount,
      brokerageRate: 0,
      brokerageFee: 0,
      sebonFee: 0,
      dpCharge: 0,
      capitalGainsTax: 0,
      totalCharges: 0,
      netPayable: side === 'RIGHT' ? grossAmount : 0,
    };
  }

  const brokerageRate = getBrokerageRate(grossAmount);
  const brokerageFee = grossAmount > 0 ? Math.max(10, grossAmount * brokerageRate) : 0;
  const sebonFee = grossAmount * SEBON_FEE_RATE;
  const dpCharge = grossAmount > 0 ? DP_CHARGE_NPR : 0;

  let capitalGainsTax = 0;
  if (side === 'SELL' && waccForSale > 0) {
    const costBasis = waccForSale * safeQty;
    const netBeforeTax = grossAmount - brokerageFee - sebonFee - dpCharge;
    const gain = netBeforeTax - costBasis;
    if (gain > 0) {
      capitalGainsTax = gain * (holdingPeriod === 'long' ? CGT_LONG_TERM_RATE : CGT_SHORT_TERM_RATE);
    }
  }

  const totalCharges = brokerageFee + sebonFee + dpCharge + capitalGainsTax;
  const netPayable = side === 'BUY' ? grossAmount + totalCharges : Math.max(0, grossAmount - totalCharges);

  return {
    grossAmount,
    brokerageRate,
    brokerageFee,
    sebonFee,
    dpCharge,
    capitalGainsTax,
    totalCharges,
    netPayable,
  };
}

export function computePortfolioHoldings(
  trades: TradeRecord[],
  stocks: StockSecurity[],
): {
  holdings: HoldingSummary[];
  realizedPnl: number;
  totalFeesPaid: number;
  totalInvested: number;
  totalCurrentValue: number;
  totalUnrealizedPnl: number;
} {
  const stockMap = new Map(stocks.map((s) => [s.symbol, s]));
  const sorted = [...trades].sort((a, b) => a.date.localeCompare(b.date));

  const lots = new Map<string, { qty: number; totalCost: number }>();
  let realizedPnl = 0;
  let totalFeesPaid = 0;

  for (const t of sorted) {
    const sym = t.symbol.toUpperCase();
    const cur = lots.get(sym) ?? { qty: 0, totalCost: 0 };
    const fees = (t.brokerFee || 0) + (t.sebonFee || 0) + (t.dpCharge || 0) + (t.cgt || 0);
    totalFeesPaid += fees;

    if (t.side === 'BUY') {
      cur.qty += t.quantity;
      cur.totalCost += t.quantity * t.price + t.brokerFee + t.sebonFee + t.dpCharge;
    } else if (t.side === 'BONUS') {
      cur.qty += t.quantity;
      // Bonus shares dilute WACC at zero acquisition cost
    } else if (t.side === 'RIGHT') {
      cur.qty += t.quantity;
      cur.totalCost += t.quantity * t.price; // typically NPR 100 face value
    } else if (t.side === 'SELL') {
      if (cur.qty > 0) {
        const wacc = cur.totalCost / cur.qty;
        const soldQty = Math.min(cur.qty, t.quantity);
        const proceeds = soldQty * t.price - (t.brokerFee + t.sebonFee + t.dpCharge + t.cgt);
        realizedPnl += proceeds - soldQty * wacc;
        cur.qty -= soldQty;
        cur.totalCost = Math.max(0, cur.qty * wacc);
      }
    }
    lots.set(sym, cur);
  }

  let totalCurrentValue = 0;
  let totalInvested = 0;

  const rawHoldings: HoldingSummary[] = [];
  for (const [symbol, state] of lots.entries()) {
    if (state.qty <= 0) continue;
    const stock = stockMap.get(symbol);
    const wacc = state.totalCost / state.qty;
    const ltp = stock?.ltp ?? wacc;
    const currentValue = state.qty * ltp;
    const invested = state.totalCost;
    const unrealizedPnl = currentValue - invested;
    const unrealizedPnlPercent = invested > 0 ? (unrealizedPnl / invested) * 100 : 0;

    totalCurrentValue += currentValue;
    totalInvested += invested;

    rawHoldings.push({
      symbol,
      name: stock?.name ?? symbol,
      sector: stock?.sector ?? 'Other',
      quantity: state.qty,
      wacc,
      ltp,
      invested,
      currentValue,
      unrealizedPnl,
      unrealizedPnlPercent,
      weightPercent: 0,
    });
  }

  const holdings = rawHoldings
    .map((h) => ({
      ...h,
      weightPercent: totalCurrentValue > 0 ? (h.currentValue / totalCurrentValue) * 100 : 0,
    }))
    .sort((a, b) => b.currentValue - a.currentValue);

  return {
    holdings,
    realizedPnl,
    totalFeesPaid,
    totalInvested,
    totalCurrentValue,
    totalUnrealizedPnl: totalCurrentValue - totalInvested,
  };
}

export function formatNpr(value: number, decimals = 0): string {
  const abs = Math.abs(value);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return value < 0 ? `-NPR ${formatted}` : `NPR ${formatted}`;
}

export function formatCompactNpr(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000_000) return `${sign}NPR ${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `${sign}NPR ${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000) return `${sign}NPR ${(abs / 1_000).toFixed(1)}K`;
  return `${sign}NPR ${abs.toFixed(0)}`;
}
