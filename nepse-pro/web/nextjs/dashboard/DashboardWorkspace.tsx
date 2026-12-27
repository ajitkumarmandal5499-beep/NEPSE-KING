export function DashboardWorkspace() {
  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-6">
        <h2 className="text-lg font-semibold text-[#F8FAFC]">Investor Dashboard</h2>
        <p className="mt-1 text-sm text-[#94A3B8]">
          Connect this Next.js workspace to the FastAPI backend (/v1/market, /v1/analytics/fees, /v1/signals/evaluate) and TradingView Lightweight Charts for live licensed data.
        </p>
      </div>
    </div>
  );
}
