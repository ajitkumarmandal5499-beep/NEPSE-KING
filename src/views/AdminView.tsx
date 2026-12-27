import React, { useEffect, useState } from 'react';
import { Database, RefreshCw, Server, ShieldAlert } from 'lucide-react';
import type { AuditLogEntry, DataFeedMode, UserSession } from '../types/market';

interface AdminViewProps {
  feedMode: DataFeedMode;
  onChangeFeedMode: (mode: DataFeedMode) => void;
  authToken: string | null;
  currentUser: UserSession | null;
  onOpenAuth: () => void;
}

const DB_TABLES = [
  'users', 'roles', 'subscriptions', 'payments', 'companies', 'securities',
  'market_prices', 'historical_prices', 'indices', 'sectors', 'fundamentals',
  'dividends', 'corporate_actions', 'announcements', 'watchlists', 'watchlist_items',
  'portfolios', 'holdings', 'trades', 'transactions', 'broker_data', 'signals',
  'alerts', 'notifications', 'paper_orders', 'strategies', 'backtest_results', 'audit_logs',
];

export const AdminView: React.FC<AdminViewProps> = ({
  feedMode,
  onChangeFeedMode,
  authToken,
  currentUser,
  onOpenAuth,
}) => {
  const [tab, setTab] = useState<'operations' | 'architecture'>('operations');
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [users, setUsers] = useState<UserSession[]>([]);
  const [adminError, setAdminError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const fetchOverview = async () => {
    if (!authToken) {
      setAuditLogs([]);
      setUsers([]);
      setAdminError(null);
      return;
    }
    setLoading(true);
    setAdminError(null);
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Access denied');
      setAuditLogs(data.auditLogs || []);
      setUsers(data.registeredUsers || []);
    } catch (err: unknown) {
      setAdminError(err instanceof Error ? err.message : 'Unable to fetch admin overview');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOverview();
  }, [authToken]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#F1F5F9]">Admin Console & Architecture</h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Monitor data provider adapters, inspect RBAC-protected audit logs, and review the full multi-stack blueprint.
          </p>
        </div>

        <div className="flex items-center gap-1 bg-[#111A2E] p-1 rounded-lg border border-[#1E2D47] text-xs">
          <button
            type="button"
            onClick={() => setTab('operations')}
            className={`px-3 py-1.5 rounded-md font-medium ${tab === 'operations' ? 'bg-[#1E2D47] text-[#F8FAFC]' : 'text-[#94A3B8]'}`}
          >
            Operations
          </button>
          <button
            type="button"
            onClick={() => setTab('architecture')}
            className={`px-3 py-1.5 rounded-md font-medium ${tab === 'architecture' ? 'bg-[#1E2D47] text-[#F8FAFC]' : 'text-[#94A3B8]'}`}
          >
            Stack Blueprint
          </button>
        </div>
      </div>

      {tab === 'operations' ? (
        <div className="space-y-6">
          {/* Adapter Health Simulator */}
          <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#F1F5F9]">Market Data Provider Adapter</h3>
                <p className="text-xs text-[#94A3B8] mt-0.5">
                  Test how NEPSE PRO labels simulated data or degrades gracefully during an upstream provider outage.
                </p>
              </div>
              <div className="flex items-center gap-1.5 text-xs">
                {(['simulated', 'delayed', 'offline'] as DataFeedMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => onChangeFeedMode(m)}
                    className={`px-3 py-1.5 rounded-lg border capitalize transition-colors ${
                      feedMode === m
                        ? 'bg-[#38BDF8]/15 border-[#38BDF8] text-[#38BDF8]'
                        : 'bg-[#0E1628] border-[#243554] text-[#94A3B8]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 text-xs">
              <div className="rounded-lg border border-[#1E2D47] bg-[#0E1628] p-3.5">
                <div className="text-[#94A3B8]">Active Adapter</div>
                <div className="font-mono text-sm text-[#F8FAFC] mt-1">SimulatedMarketAdapter</div>
              </div>
              <div className="rounded-lg border border-[#1E2D47] bg-[#0E1628] p-3.5">
                <div className="text-[#94A3B8]">Data Classification</div>
                <div className="font-mono text-sm text-[#38BDF8] mt-1 uppercase">{feedMode}</div>
              </div>
              <div className="rounded-lg border border-[#1E2D47] bg-[#0E1628] p-3.5">
                <div className="text-[#94A3B8]">Licensed Feed Env</div>
                <div className="font-mono text-sm text-[#CBD5E1] mt-1">NEPSE_DATA_PROVIDER_URL</div>
              </div>
            </div>
          </section>

          {/* RBAC Audit & Users */}
          <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] overflow-hidden">
            <div className="px-5 py-4 border-b border-[#1E2D47] flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-semibold text-[#F1F5F9]">Users & Server Audit Logs</h3>
                <p className="text-xs text-[#94A3B8]">Protected by server-side Bearer authentication and Admin role check.</p>
              </div>
              {currentUser ? (
                <button
                  type="button"
                  onClick={fetchOverview}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#243554] bg-[#152036] text-xs text-[#CBD5E1]"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  <span>Refresh</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onOpenAuth}
                  className="px-3.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-xs font-medium text-white"
                >
                  Sign In to Inspect
                </button>
              )}
            </div>

            {!currentUser ? (
              <div className="px-5 py-10 text-center space-y-2">
                <ShieldAlert className="w-6 h-6 text-[#F59E0B] mx-auto" />
                <p className="text-sm text-[#CBD5E1]">Register the first account (assigned Admin role) or sign in to view live server audit logs.</p>
              </div>
            ) : adminError ? (
              <div className="px-5 py-6 text-sm text-[#F87171]">{adminError}</div>
            ) : (
              <div className="p-5 space-y-6">
                <div>
                  <h4 className="text-xs font-semibold text-[#CBD5E1] mb-2">Registered Accounts ({users.length})</h4>
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-[#1E2D47] text-[#94A3B8]">
                          <th className="text-left py-2">Name</th>
                          <th className="text-left py-2">Email</th>
                          <th className="text-left py-2">Role</th>
                          <th className="text-left py-2">Verified</th>
                        </tr>
                      </thead>
                      <tbody>
                        {users.map((u) => (
                          <tr key={u.id} className="border-b border-[#1A2742]/60 last:border-b-0">
                            <td className="py-2 text-[#F1F5F9]">{u.name}</td>
                            <td className="py-2 font-mono text-[#CBD5E1]">{u.email}</td>
                            <td className="py-2 text-[#38BDF8] capitalize">{u.role}</td>
                            <td className="py-2 text-[#94A3B8]">{u.verified ? 'Yes' : 'Pending'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div>
                  <h4 className="text-xs font-semibold text-[#CBD5E1] mb-2">Recent Audit Events ({auditLogs.length})</h4>
                  <div className="overflow-x-auto max-h-[260px]">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-[#1E2D47] text-[#94A3B8]">
                          <th className="text-left py-2">Time</th>
                          <th className="text-left py-2">Actor</th>
                          <th className="text-left py-2">Action</th>
                          <th className="text-left py-2">Outcome</th>
                        </tr>
                      </thead>
                      <tbody>
                        {auditLogs.map((log) => (
                          <tr key={log.id} className="border-b border-[#1A2742]/60 last:border-b-0">
                            <td className="py-2 font-mono text-[#94A3B8] whitespace-nowrap pr-3">
                              {new Date(log.timestamp).toLocaleTimeString()}
                            </td>
                            <td className="py-2 font-mono text-[#CBD5E1] pr-3">{log.actor}</td>
                            <td className="py-2 font-mono text-[#E6EDF7] pr-3">{log.action}</td>
                            <td
                              className={`py-2 font-medium ${
                                log.outcome === 'Allowed'
                                  ? 'text-[#22C55E]'
                                  : log.outcome === 'Denied'
                                    ? 'text-[#F87171]'
                                    : 'text-[#38BDF8]'
                              }`}
                            >
                              {log.outcome}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="space-y-6">
          <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Server className="w-4 h-4 text-[#38BDF8]" />
              <h3 className="text-base font-semibold text-[#F1F5F9]">Multi-Stack Reference Deliverables</h3>
            </div>
            <p className="text-sm text-[#CBD5E1] leading-relaxed">
              This live preview runs as a React + Vite + Express full-stack web app inside AI Studio. Complete reference blueprints for your target production stack (FastAPI backend, PostgreSQL schema, Redis caching, Docker Compose, Flutter mobile starter, and architecture docs) are included in the repository under <code className="font-mono text-[#38BDF8]">/docs</code>, <code className="font-mono text-[#38BDF8]">/backend</code>, and <code className="font-mono text-[#38BDF8]">/mobile</code>.
            </p>
          </section>

          <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[#10B981]" />
              <h3 className="text-base font-semibold text-[#F1F5F9]">PostgreSQL Relational Schema ({DB_TABLES.length} Tables)</h3>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs font-mono text-[#CBD5E1]">
              {DB_TABLES.map((tbl) => (
                <div key={tbl} className="rounded-lg border border-[#1E2D47] bg-[#0E1628] px-3 py-2">
                  {tbl}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
