import Link from 'next/link';
import { IndexSummaryCard } from '@/components/IndexSummaryCard';

interface SnapshotIndex {
  code: string;
  name: string;
  value: number;
  change_pct: number;
  data_tag: string;
}

async function loadSnapshot(): Promise<{ data_tag: string; indices: SnapshotIndex[] }> {
  const apiUrl = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';
  try {
    const res = await fetch(`${apiUrl}/v1/market/snapshot`, { cache: 'no-store' });
    if (res.ok) return (await res.json()) as { data_tag: string; indices: SnapshotIndex[] };
  } catch {
    // Graceful simulated fallback when FastAPI backend is offline during static preview
  }
  return {
    data_tag: 'SIMULATED',
    indices: [
      { code: 'NEPSE', name: 'NEPSE Index', value: 2684.42, change_pct: 0.91, data_tag: 'SIMULATED' },
      { code: 'SENSITIVE', name: 'Sensitive Index', value: 472.16, change_pct: 0.82, data_tag: 'SIMULATED' },
      { code: 'FLOAT', name: 'Float Index', value: 184.95, change_pct: -0.34, data_tag: 'SIMULATED' },
    ],
  };
}

export default async function HomePage() {
  const snapshot = await loadSnapshot();

  return (
    <main className="mx-auto max-w-6xl px-6 py-10 space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1E2D47] pb-5">
        <span className="text-xl font-bold tracking-tight text-[#F8FAFC]">NEPSE PRO</span>
        <nav className="flex items-center gap-6 text-sm text-[#94A3B8]">
          <Link href="/" className="hover:text-white">Overview</Link>
          <Link href="/dashboard" className="hover:text-white">Dashboard</Link>
          <Link href="/admin" className="hover:text-white">Admin</Link>
        </nav>
      </header>

      <div className="space-y-1">
        <p className="text-xs text-[#94A3B8]">Data classification: {snapshot.data_tag} · Connect licensed NEPSE feed for live quotes.</p>
        <h1 className="text-3xl font-semibold text-[#F8FAFC]">Nepal Market Snapshot</h1>
      </div>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {snapshot.indices.map((idx) => (
          <IndexSummaryCard key={idx.code} name={idx.name} value={idx.value} changePct={idx.change_pct} dataTag={idx.data_tag} />
        ))}
      </section>
    </main>
  );
}
