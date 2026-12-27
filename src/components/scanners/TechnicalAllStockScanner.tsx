import React, { useMemo, useState } from 'react';
import { ArrowUpDown, Download, Play, RotateCcw } from 'lucide-react';
import { MetricChange } from '../MetricChange';
import type { StockSecurity } from '../../types/market';
import type { ConditionOperator, ScannerTimeframe } from '../../types/scanner';
import { TIMEFRAME_SUPPORT, resampleForScanner } from '../../utils/scannerEngine';
import { INDICATOR_CATALOG, SecurityIndicatorContext } from '../../utils/scannerIndicators';

interface TechnicalAllStockScannerProps {
  stocks: StockSecurity[];
  dataStatus: string;
  onSelectStock: (symbol: string) => void;
}

const TECH_CATEGORIES = [
  'Moving Average',
  'Trend',
  'Momentum',
  'Volatility',
  'Volume',
  'Price Action',
  'Candlestick',
] as const;

type TechCategory = (typeof TECH_CATEGORIES)[number];

interface SelectedIndicatorRule {
  id: string;
  enabled: boolean;
  period: number;
  operator: ConditionOperator;
  value: number;
  compareTo?: string;
  comparePeriod?: number;
}

interface AllStockRow {
  symbol: string;
  name: string;
  sector: string;
  ltp: number;
  changePercent: number;
  volume: number;
  relativeVolume: number;
  dataTimestamp: string;
  values: Record<string, number | null>;
  matchedRules: string[];
  allMatched: boolean;
}

const PRESETS: Array<{ key: string; label: string; rules: SelectedIndicatorRule[] }> = [
  {
    key: 'rsi_oversold',
    label: 'RSI Oversold',
    rules: [{ id: 'RSI', enabled: true, period: 14, operator: 'lt', value: 35 }],
  },
  {
    key: 'macd_cross',
    label: 'MACD Crossover',
    rules: [{ id: 'MACD_LINE', enabled: true, period: 0, operator: 'crosses_above', value: 0, compareTo: 'MACD_SIGNAL', comparePeriod: 0 }],
  },
  {
    key: 'supertrend_bull',
    label: 'Supertrend Bullish',
    rules: [{ id: 'SUPERTREND_DIR', enabled: true, period: 10, operator: 'eq', value: 1 }],
  },
  {
    key: 'ema_cross',
    label: 'EMA Crossover (20/50)',
    rules: [{ id: 'EMA', enabled: true, period: 20, operator: 'gt', value: 0, compareTo: 'EMA', comparePeriod: 50 }],
  },
  {
    key: 'bb_breakout',
    label: 'Bollinger Breakout',
    rules: [{ id: 'CLOSE', enabled: true, period: 0, operator: 'gt', value: 0, compareTo: 'BB_UPPER', comparePeriod: 20 }],
  },
  {
    key: 'vol_breakout',
    label: 'Volume Breakout',
    rules: [{ id: 'RVOL', enabled: true, period: 20, operator: 'gt', value: 1.5 }],
  },
  {
    key: 'candle_bull',
    label: 'Candlestick Patterns',
    rules: [
      { id: 'PAT_BULL_ENGULFING', enabled: true, period: 0, operator: 'eq', value: 1 },
      { id: 'PAT_HAMMER', enabled: true, period: 0, operator: 'eq', value: 1 },
    ],
  },
];

function evalRule(
  rule: SelectedIndicatorRule,
  ctx: SecurityIndicatorContext,
  idx: number,
): { passed: boolean; lhs: number | null; label: string } {
  const lhs = ctx.getValueAt(rule.id, rule.period || undefined, idx);
  const rhs = rule.compareTo
    ? ctx.getValueAt(rule.compareTo, rule.comparePeriod || undefined, idx)
    : rule.value;
  const lhsLabel = rule.period > 0 ? `${rule.id}(${rule.period})` : rule.id;
  const rhsLabel = rule.compareTo
    ? `${rule.compareTo}${rule.comparePeriod ? `(${rule.comparePeriod})` : ''}`
    : String(rule.value);
  const label = `${lhsLabel} ${rule.operator.replace(/_/g, ' ')} ${rhsLabel}`;
  if (lhs === null) return { passed: false, lhs: null, label };

  let passed = false;
  if (rule.operator === 'gt') passed = rhs !== null && lhs > rhs;
  else if (rule.operator === 'lt') passed = rhs !== null && lhs < rhs;
  else if (rule.operator === 'gte') passed = rhs !== null && lhs >= rhs;
  else if (rule.operator === 'lte') passed = rhs !== null && lhs <= rhs;
  else if (rule.operator === 'eq') passed = rhs !== null && Math.abs(lhs - rhs) < 1e-4;
  else if (rule.operator === 'neq') passed = rhs !== null && Math.abs(lhs - rhs) >= 1e-4;
  else if (rule.operator === 'crosses_above') {
    const lp = ctx.getValueAt(rule.id, rule.period || undefined, idx - 1);
    const rp = rule.compareTo
      ? ctx.getValueAt(rule.compareTo, rule.comparePeriod || undefined, idx - 1)
      : rule.value;
    passed = lp !== null && rp !== null && rhs !== null && lp <= rp && lhs > rhs;
  } else if (rule.operator === 'crosses_below') {
    const lp = ctx.getValueAt(rule.id, rule.period || undefined, idx - 1);
    const rp = rule.compareTo
      ? ctx.getValueAt(rule.compareTo, rule.comparePeriod || undefined, idx - 1)
      : rule.value;
    passed = lp !== null && rp !== null && rhs !== null && lp >= rp && lhs < rhs;
  } else if (rule.operator === 'rising' || rule.operator === 'increasing') {
    const lp = ctx.getValueAt(rule.id, rule.period || undefined, idx - 1);
    passed = lp !== null && lhs > lp;
  } else if (rule.operator === 'falling' || rule.operator === 'decreasing') {
    const lp = ctx.getValueAt(rule.id, rule.period || undefined, idx - 1);
    passed = lp !== null && lhs < lp;
  }
  return { passed, lhs, label };
}

export const TechnicalAllStockScanner: React.FC<TechnicalAllStockScannerProps> = ({
  stocks,
  dataStatus,
  onSelectStock,
}) => {
  const [activeCat, setActiveCat] = useState<TechCategory>('Moving Average');
  const [timeframe, setTimeframe] = useState<ScannerTimeframe>('1D');
  const [matchMode, setMatchMode] = useState<'ALL' | 'ANY'>('ANY');
  const [selected, setSelected] = useState<Record<string, SelectedIndicatorRule>>({
    EMA: { id: 'EMA', enabled: true, period: 20, operator: 'gt', value: 0 },
    RSI: { id: 'RSI', enabled: true, period: 14, operator: 'lt', value: 65 },
    RVOL: { id: 'RVOL', enabled: true, period: 20, operator: 'gt', value: 0.8 },
  });
  const [onlyMatched, setOnlyMatched] = useState(true);
  const [sectorFilter, setSectorFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'symbol' | 'ltp' | 'changePercent' | 'volume' | 'relativeVolume' | 'matched'>('matched');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [rows, setRows] = useState<AllStockRow[]>([]);
  const [lastRunMeta, setLastRunMeta] = useState<{ ts: string; durationMs: number; matched: number; total: number } | null>(null);

  const sectors = useMemo(() => ['ALL', ...Array.from(new Set(stocks.map((s) => s.sector)))], [stocks]);
  const catIndicators = useMemo(
    () => INDICATOR_CATALOG.filter((i) => i.category === activeCat),
    [activeCat],
  );
  const activeRules = useMemo(
    () => Object.values(selected).filter((r) => r.enabled),
    [selected],
  );

  const toggleIndicator = (id: string) => {
    setSelected((prev) => {
      if (prev[id]) {
        const next = { ...prev };
        delete next[id];
        return next;
      }
      const def = INDICATOR_CATALOG.find((i) => i.id === id);
      return {
        ...prev,
        [id]: {
          id,
          enabled: true,
          period: def?.hasPeriod ? def.defaultPeriod ?? 14 : 0,
          operator: id.startsWith('PAT_') ? 'eq' : id === 'RSI' ? 'lt' : 'gt',
          value: id.startsWith('PAT_') ? 1 : id === 'RSI' ? 35 : id === 'SUPERTREND_DIR' ? 1 : 0,
        },
      };
    });
  };

  const runScan = async (rulesOverride?: SelectedIndicatorRule[]) => {
    const rulesToUse = rulesOverride ?? activeRules;
    if (rulesToUse.length === 0) return;
    if (!TIMEFRAME_SUPPORT[timeframe].supported) return;

    const start = performance.now();
    setScanning(true);
    setProgress({ done: 0, total: stocks.length });
    setPage(1);

    const out: AllStockRow[] = [];
    for (let i = 0; i < stocks.length; i++) {
      const s = stocks[i];
      const bars = resampleForScanner(s.history, timeframe);
      if (bars.length > 0) {
        const ctx = new SecurityIndicatorContext(bars, s);
        const lastIdx = bars.length - 1;
        const values: Record<string, number | null> = {};
        const matchedRules: string[] = [];

        for (const r of rulesToUse) {
          const res = evalRule(r, ctx, lastIdx);
          const colKey = r.period > 0 ? `${r.id}(${r.period})` : r.id;
          values[colKey] = res.lhs !== null ? Number(res.lhs.toFixed(2)) : null;
          if (res.passed) matchedRules.push(res.label);
        }

        const isMatch = matchMode === 'ALL' ? matchedRules.length === rulesToUse.length : matchedRules.length > 0;
        out.push({
          symbol: s.symbol,
          name: s.name,
          sector: s.sector,
          ltp: bars[lastIdx].close,
          changePercent: s.changePercent,
          volume: bars[lastIdx].volume,
          relativeVolume: Number((ctx.getValueAt('RVOL', 20, lastIdx) ?? 0).toFixed(2)),
          dataTimestamp: bars[lastIdx].time,
          values,
          matchedRules,
          allMatched: isMatch,
        });
      }

      if (i % 4 === 3 || i === stocks.length - 1) {
        setProgress({ done: i + 1, total: stocks.length });
        // Yield a frame so progress bar animates visibly for large universes
        await new Promise((r) => setTimeout(r, 12));
      }
    }

    setRows(out);
    setLastRunMeta({
      ts: new Date().toLocaleTimeString(),
      durationMs: Math.round(performance.now() - start),
      matched: out.filter((r) => r.allMatched).length,
      total: out.length,
    });
    setScanning(false);
  };

  const applyPreset = (presetKey: string) => {
    const preset = PRESETS.find((p) => p.key === presetKey);
    if (!preset) return;
    const map: Record<string, SelectedIndicatorRule> = {};
    for (const r of preset.rules) map[r.id] = r;
    setSelected(map);
    setMatchMode(presetKey === 'candle_bull' ? 'ANY' : 'ALL');
    void runScan(preset.rules);
  };

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = rows.filter((r) => {
      if (onlyMatched && !r.allMatched) return false;
      if (sectorFilter !== 'ALL' && r.sector !== sectorFilter) return false;
      if (q && !r.symbol.toLowerCase().includes(q) && !r.name.toLowerCase().includes(q)) return false;
      return true;
    });
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortBy === 'symbol') return a.symbol.localeCompare(b.symbol) * dir;
      if (sortBy === 'matched') return (a.matchedRules.length - b.matchedRules.length) * dir;
      return ((a[sortBy] as number) - (b[sortBy] as number)) * dir;
    });
  }, [rows, onlyMatched, sectorFilter, search, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / pageSize));
  const pagedRows = filteredRows.slice((page - 1) * pageSize, page * pageSize);

  const exportCsv = () => {
    const valueCols = Object.keys(filteredRows[0]?.values || {});
    const header = ['symbol', 'company', 'sector', 'ltp', 'change_pct', 'volume', 'rvol', 'timestamp', 'matched_rules', ...valueCols];
    const lines = filteredRows.map((r) =>
      [
        r.symbol,
        `"${r.name.replace(/"/g, '""')}"`,
        r.sector,
        r.ltp.toFixed(2),
        r.changePercent.toFixed(2),
        r.volume,
        r.relativeVolume,
        r.dataTimestamp,
        `"${r.matchedRules.join('; ')}"`,
        ...valueCols.map((k) => r.values[k] ?? ''),
      ].join(','),
    );
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nepse-king-all-stock-scan-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Presets + Controls */}
      <div className="rounded-xl border border-[#1E2D47] bg-[#0D1526] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-semibold text-[#F8FAFC]">Technical All-Stock Scanner</h3>
            <p className="text-[11px] text-[#94A3B8]">
              Select any indicators across 7 categories and scan every active security ({dataStatus} dataset).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <select
              value={timeframe}
              onChange={(e) => setTimeframe(e.target.value as ScannerTimeframe)}
              className="rounded-lg border border-[#243554] bg-[#070B14] px-2.5 py-1.5 font-mono text-[#E6EDF7]"
              aria-label="All-stock scanner timeframe"
            >
              {(Object.keys(TIMEFRAME_SUPPORT) as ScannerTimeframe[]).map((tf) => (
                <option key={tf} value={tf} disabled={!TIMEFRAME_SUPPORT[tf].supported}>
                  {TIMEFRAME_SUPPORT[tf].label} {!TIMEFRAME_SUPPORT[tf].supported ? '(MDP required)' : ''}
                </option>
              ))}
            </select>
            <select
              value={matchMode}
              onChange={(e) => setMatchMode(e.target.value as 'ALL' | 'ANY')}
              className="rounded-lg border border-[#243554] bg-[#070B14] px-2.5 py-1.5 text-[#E6EDF7]"
              aria-label="Match mode"
            >
              <option value="ANY">Match ANY rule</option>
              <option value="ALL">Match ALL rules</option>
            </select>
            <button
              type="button"
              onClick={() => setSelected({})}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#243554] bg-[#111A2E] text-[#CBD5E1] hover:text-white"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Clear</span>
            </button>
            <button
              type="button"
              onClick={() => void runScan()}
              disabled={scanning || activeRules.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium disabled:opacity-50"
            >
              <Play className="w-3.5 h-3.5" />
              <span>{scanning ? `Scanning ${pct}%` : `Scan All (${activeRules.length})`}</span>
            </button>
          </div>
        </div>

        {/* Preset Quick Chips */}
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.key}
              type="button"
              onClick={() => applyPreset(p.key)}
              className="px-2.5 py-1 rounded-md border border-[#243554] bg-[#111A2E] text-[11px] text-[#CBD5E1] hover:border-[#38BDF8] hover:text-white transition-colors"
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Category Tabs */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-[#1E2D47] pb-1">
          {TECH_CATEGORIES.map((cat) => {
            const count = INDICATOR_CATALOG.filter((i) => i.category === cat && selected[i.id]).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCat(cat)}
                className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${
                  activeCat === cat
                    ? 'border-[#38BDF8] text-[#F8FAFC]'
                    : 'border-transparent text-[#94A3B8] hover:text-[#E6EDF7]'
                }`}
              >
                {cat}
                {count > 0 ? ` (${count})` : ''}
              </button>
            );
          })}
        </div>

        {/* Indicator Selector Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
          {catIndicators.map((ind) => {
            const rule = selected[ind.id];
            return (
              <div
                key={ind.id}
                className={`rounded-lg border p-2.5 text-xs transition-colors ${
                  rule
                    ? 'border-[#38BDF8]/60 bg-[#13203A]'
                    : 'border-[#1E2D47] bg-[#0B1120]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(rule)}
                      onChange={() => toggleIndicator(ind.id)}
                      className="rounded border-[#243554]"
                    />
                    <span className="font-medium text-[#F1F5F9]">{ind.label}</span>
                  </label>
                  <span className="text-[10px] font-mono text-[#64748B]">{ind.id}</span>
                </div>
                <p className="text-[11px] text-[#64748B] mt-0.5 pl-6">{ind.description}</p>
                {rule && (
                  <div className="flex flex-wrap items-center gap-1.5 mt-2 pl-6">
                    {ind.hasPeriod && (
                      <input
                        type="number"
                        min={1}
                        max={500}
                        value={rule.period}
                        onChange={(e) =>
                          setSelected((prev) => ({
                            ...prev,
                            [ind.id]: { ...prev[ind.id], period: Math.max(1, Number(e.target.value) || 1) },
                          }))
                        }
                        className="w-14 rounded border border-[#243554] bg-[#070B14] px-1.5 py-1 font-mono text-[#F8FAFC]"
                        title="Period"
                      />
                    )}
                    <select
                      value={rule.operator}
                      onChange={(e) =>
                        setSelected((prev) => ({
                          ...prev,
                          [ind.id]: { ...prev[ind.id], operator: e.target.value as ConditionOperator },
                        }))
                      }
                      className="rounded border border-[#243554] bg-[#070B14] px-1.5 py-1 text-[#38BDF8]"
                    >
                      <option value="gt">&gt;</option>
                      <option value="lt">&lt;</option>
                      <option value="gte">&gt;=</option>
                      <option value="lte">&lt;=</option>
                      <option value="eq">=</option>
                      <option value="crosses_above">Cross Above</option>
                      <option value="crosses_below">Cross Below</option>
                      <option value="rising">Rising</option>
                      <option value="falling">Falling</option>
                    </select>
                    {!['rising', 'falling'].includes(rule.operator) && !rule.compareTo && (
                      <input
                        type="number"
                        step="any"
                        value={rule.value}
                        onChange={(e) =>
                          setSelected((prev) => ({
                            ...prev,
                            [ind.id]: { ...prev[ind.id], value: Number(e.target.value) || 0 },
                          }))
                        }
                        className="w-16 rounded border border-[#243554] bg-[#070B14] px-1.5 py-1 font-mono text-[#F8FAFC]"
                      />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Scan Progress Bar */}
        {(scanning || lastRunMeta) && (
          <div className="space-y-1.5 pt-1">
            <div className="h-1.5 w-full rounded-full bg-[#152036] overflow-hidden">
              <div
                className="h-full bg-[#38BDF8] transition-all duration-150"
                style={{ width: `${scanning ? pct : 100}%` }}
              />
            </div>
            <div className="flex flex-wrap items-center justify-between text-[11px] font-mono text-[#94A3B8]">
              <span>
                {scanning
                  ? `Scanning ${progress.done} / ${progress.total} active securities...`
                  : lastRunMeta
                    ? `Completed ${lastRunMeta.total} symbols in ${lastRunMeta.durationMs}ms · ${lastRunMeta.matched} matched`
                    : ''}
              </span>
              {lastRunMeta && <span>As of {lastRunMeta.ts} · {dataStatus}</span>}
            </div>
          </div>
        )}
      </div>

      {/* Results Toolbar + Table */}
      <div className="rounded-xl border border-[#1E2D47] bg-[#0D1526] overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 p-3 border-b border-[#1E2D47] text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              placeholder="Search symbol or company..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-[#243554] bg-[#070B14] px-2.5 py-1.5 text-[#E6EDF7] w-48"
            />
            <select
              value={sectorFilter}
              onChange={(e) => {
                setSectorFilter(e.target.value);
                setPage(1);
              }}
              className="rounded-lg border border-[#243554] bg-[#070B14] px-2.5 py-1.5 text-[#CBD5E1]"
            >
              {sectors.map((sec) => (
                <option key={sec} value={sec}>
                  {sec === 'ALL' ? 'All Sectors' : sec}
                </option>
              ))}
            </select>
            <label className="inline-flex items-center gap-1.5 text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={onlyMatched}
                onChange={(e) => {
                  setOnlyMatched(e.target.checked);
                  setPage(1);
                }}
                className="rounded border-[#243554]"
              />
              <span>Matched only</span>
            </label>
          </div>
          <button
            type="button"
            onClick={exportCsv}
            disabled={filteredRows.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#243554] bg-[#111A2E] text-[#CBD5E1] hover:text-white disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#0A1120] text-[#94A3B8] border-b border-[#1E2D47]">
              <tr>
                <th className="py-2.5 px-3">
                  <button type="button" onClick={() => toggleSort('symbol')} className="inline-flex items-center gap-1 hover:text-white">
                    Symbol <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3">Company / Sector</th>
                <th className="py-2.5 px-3 text-right">
                  <button type="button" onClick={() => toggleSort('ltp')} className="inline-flex items-center gap-1 hover:text-white">
                    Price <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button type="button" onClick={() => toggleSort('changePercent')} className="inline-flex items-center gap-1 hover:text-white">
                    Chg % <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button type="button" onClick={() => toggleSort('volume')} className="inline-flex items-center gap-1 hover:text-white">
                    Volume <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">
                  <button type="button" onClick={() => toggleSort('relativeVolume')} className="inline-flex items-center gap-1 hover:text-white">
                    RVOL <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3">
                  <button type="button" onClick={() => toggleSort('matched')} className="inline-flex items-center gap-1 hover:text-white">
                    Matched Rules <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#18243D]">
              {pagedRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-[#64748B]">
                    {rows.length === 0
                      ? 'Select indicators above or pick a preset, then click Scan All.'
                      : 'No securities matched the current filters.'}
                  </td>
                </tr>
              ) : (
                pagedRows.map((r) => (
                  <tr key={r.symbol} className="hover:bg-[#111A2E] transition-colors">
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#38BDF8]">
                      <button type="button" onClick={() => onSelectStock(r.symbol)} className="hover:underline">
                        {r.symbol}
                      </button>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="text-[#E6EDF7] truncate max-w-[180px]">{r.name}</div>
                      <div className="text-[11px] text-[#64748B]">{r.sector}</div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#F8FAFC]">
                      {r.ltp.toFixed(2)}
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <MetricChange value={r.changePercent} />
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#CBD5E1]">
                      {r.volume.toLocaleString()}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-[#CBD5E1]">
                      {r.relativeVolume.toFixed(2)}x
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="flex flex-wrap gap-1 max-w-[260px]">
                        {r.matchedRules.length === 0 ? (
                          <span className="text-[11px] text-[#64748B]">0 matched</span>
                        ) : (
                          r.matchedRules.map((mr) => (
                            <span
                              key={mr}
                              className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#10B981]/15 text-[#34D399]"
                            >
                              {mr}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-[11px] text-[#94A3B8]">
                      {r.dataTimestamp}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-3 py-2 border-t border-[#1E2D47] text-xs text-[#94A3B8]">
            <span>
              Page {page} of {totalPages} ({filteredRows.length} rows)
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => p - 1)}
                className="px-2.5 py-1 rounded border border-[#243554] bg-[#111A2E] disabled:opacity-40"
              >
                Prev
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="px-2.5 py-1 rounded border border-[#243554] bg-[#111A2E] disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
