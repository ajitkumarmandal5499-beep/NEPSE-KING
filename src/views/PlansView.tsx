import React, { useState } from 'react';
import { Check } from 'lucide-react';

const PLANS = [
  {
    id: 'free',
    name: 'Free',
    audience: 'For getting started',
    monthly: 0,
    annual: 0,
    limits: [
      'Delayed / simulated market dashboard',
      '1 watchlist (up to 15 symbols)',
      'Basic candlestick chart + SMA/EMA',
      'Manual portfolio ledger & WACC calculator',
      'Paper trading simulator (NPR 10L virtual)',
    ],
  },
  {
    id: 'pro',
    name: 'Pro',
    audience: 'For active retail investors',
    monthly: 799,
    annual: 7990,
    featured: true,
    limits: [
      'Licensed live NEPSE feed (when connected)',
      '10 watchlists & 50 custom alerts',
      'Full indicator suite + drawing tools',
      'Stock scanner & CSV broker import',
      'Broker floorsheet analytics & AI research quota',
    ],
  },
  {
    id: 'premium',
    name: 'Premium',
    audience: 'For research desks & traders',
    monthly: 1999,
    annual: 19990,
    limits: [
      'Unlimited watchlists, alerts & portfolios',
      'Multi-strategy backtesting with fee modeling',
      'Priority FCM push notifications',
      'Extended AI quarterly & risk summaries',
      'CSV/PDF reports & API export access',
    ],
  },
];

export const PlansView: React.FC = () => {
  const [annual, setAnnual] = useState(true);
  const [selectedPlan, setSelectedPlan] = useState('free');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#F1F5F9]">Subscription Plans & Billing Preview</h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Sandbox pricing configuration. Production billing connects to authorized payment gateways (eSewa / Khalti / ConnectIPS / Stripe).
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg border border-[#1E2D47] bg-[#111A2E] text-xs">
          <button
            type="button"
            onClick={() => setAnnual(false)}
            className={`px-3 py-1.5 rounded-md font-medium ${!annual ? 'bg-[#1E2D47] text-[#F8FAFC]' : 'text-[#94A3B8]'}`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setAnnual(true)}
            className={`px-3 py-1.5 rounded-md font-medium ${annual ? 'bg-[#1E2D47] text-[#F8FAFC]' : 'text-[#94A3B8]'}`}
          >
            Annual (2 months free)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
        {PLANS.map((plan) => {
          const price = annual ? plan.annual : plan.monthly;
          const isCurrent = selectedPlan === plan.id;
          return (
            <div
              key={plan.id}
              className={`rounded-xl border p-6 flex flex-col justify-between ${
                plan.featured
                  ? 'bg-[#152036] border-[#38BDF8]/60'
                  : 'bg-[#111A2E] border-[#1E2D47]'
              }`}
            >
              <div>
                <div className="text-xs text-[#94A3B8]">{plan.audience}</div>
                <h3 className="text-xl font-semibold text-[#F8FAFC] mt-1">{plan.name}</h3>
                <div className="mt-4 flex items-baseline gap-1 font-mono tabular-nums">
                  <span className="text-3xl font-bold text-[#F8FAFC]">
                    {price === 0 ? 'Free' : `NPR ${price.toLocaleString()}`}
                  </span>
                  {price > 0 && (
                    <span className="text-xs text-[#94A3B8]">/{annual ? 'year' : 'month'}</span>
                  )}
                </div>

                <ul className="mt-5 space-y-2.5 text-sm text-[#CBD5E1]">
                  {plan.limits.map((lim) => (
                    <li key={lim} className="flex items-start gap-2">
                      <Check className="w-4 h-4 text-[#10B981] shrink-0 mt-0.5" />
                      <span>{lim}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <button
                type="button"
                onClick={() => setSelectedPlan(plan.id)}
                className={`mt-6 w-full py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  isCurrent
                    ? 'bg-[#1E2D47] text-[#38BDF8]'
                    : plan.featured
                      ? 'bg-[#2563EB] hover:bg-[#1D4ED8] text-white'
                      : 'bg-[#1A2742] hover:bg-[#243554] text-[#F1F5F9]'
                }`}
              >
                {isCurrent ? 'Selected Preview Tier' : `Preview ${plan.name}`}
              </button>
            </div>
          );
        })}
      </div>

      {/* Invoice history preview */}
      <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] overflow-hidden">
        <div className="px-5 py-3 border-b border-[#1E2D47]">
          <h3 className="text-base font-semibold text-[#F1F5F9]">Invoice History</h3>
        </div>
        <div className="px-5 py-8 text-center text-sm text-[#94A3B8]">
          No live payment invoices generated. Payments are disabled until a merchant gateway is configured in environment variables.
        </div>
      </section>
    </div>
  );
};
