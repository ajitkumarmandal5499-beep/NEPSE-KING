import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpDown,
  Bell,
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Columns3,
  Copy,
  Download,
  History,
  Pencil,
  Play,
  Save,
  Share2,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConditionBuilder } from '../components/ConditionBuilder';
import { AreaChartMini } from '../components/LightweightChart';
import { MetricChange } from '../components/MetricChange';
import { ChartBasedScanner } from '../components/scanners/ChartBasedScanner';
import { TechnicalAllStockScanner } from '../components/scanners/TechnicalAllStockScanner';
import { UniversalScannerView } from '../components/scanners/UniversalScannerView';
import type { StockSecurity } from '../types/market';
import type {
  ScannerAlertEvent,
  ScannerAlertRule,
  ScannerBacktestResult,
  ScannerDefinition,
  ScannerResultRow,
  ScannerRunHistoryItem,
  ScannerTimeframe,
  ScheduledScanJob,
} from '../types/scanner';
import { compileGroupToRuleAst, compileSafeExpression } from '../utils/expressionParser';
import { formatCompactNpr, formatNpr } from '../utils/nepseFees';
import {
  PREBUILT_SCANNERS,
  TIMEFRAME_SUPPORT,
  exportScanResultsCsv,
  normalizeExternalScannerJson,
  runScannerOverStocks,
} from '../utils/scannerEngine';

interface ScannerViewProps {
  stocks: StockSecurity[];
  onSelectStock: (symbol: string) => void;
}

type DashboardTab =
  | 'custom'
  | 'technical'
  | 'fundamental'
  | 'candlestick'
  | 'volume'
  | 'breakout'
  | 'trend'
  | 'momentum'
  | 'saved'
  | 'history'
  | 'alerts';

const DEFAULT_COLUMNS = ['symbol', 'sector', 'ltp', 'changePercent', 'rsi14', 'macdLine', 'ema20', 'relativeVolume', 'passed'];

const COLUMN_LABELS: Record<string, string> = {
  symbol: 'Symbol',
  sector: 'Sector',
  ltp: 'LTP',
  changePercent: 'Chg %',
  rsi14: 'RSI (14)',
  macdLine: 'MACD',
  ema20: 'EMA 20',
  sma50: 'SMA 50',
  volume: 'Volume',
  relativeVolume: 'Rel Vol',
  pe: 'P/E',
  roe: 'ROE %',
  passed: 'Conditions',
};

const TABS: Array<{ key: DashboardTab; label: string }> = [
  { key: 'custom', label: 'Custom Scanner' },
  { key: 'technical', label: 'Technical' },
  { key: 'fundamental', label: 'Fundamental' },
  { key: 'candlestick', label: 'Candlestick' },
  { key: 'volume', label: 'Volume' },
  { key: 'breakout', label: 'Breakout' },
  { key: 'trend', label: 'Trend' },
  { key: 'momentum', label: 'Momentum' },
  { key: 'saved', label: 'Saved Scanners' },
  { key: 'history', label: 'History' },
  { key: 'alerts', label: 'My Alerts' },
];

const INITIAL_DEF: ScannerDefinition = {
  id: 'custom-active',
  name: 'NEPSE KING Custom Scan',
  description: 'Dynamic technical, volume, candlestick, and fundamental scan.',
  category: 'custom',
  mode: 'builder',
  expression: 'CLOSE > EMA(20) AND RSI(14) > 45 AND VOLUME > SMA(Volume, 20) * 0.8',
  timeframe: '1D',
  rootGroup: {
    id: 'root',
    kind: 'group',
    logic: 'AND',
    enabled: true,
    children: [
      {
        id: 'c-1',
        kind: 'condition',
        enabled: true,
        indicator: 'CLOSE',
        period: 0,
        operator: 'gt',
        compareMode: 'indicator',
        value: 0,
        compareIndicator: 'EMA',
        comparePeriod: 20,
        compareMultiplier: 1,
        timeframe: '1D',
        offset: 0,
      },
      {
        id: 'c-2',
        kind: 'condition',
        enabled: true,
        indicator: 'RSI',
        period: 14,
        operator: 'gt',
        compareMode: 'value',
        value: 45,
        timeframe: '1D',
        offset: 0,
      },
    ],
  },
  universe: { scope: 'all', sectors: [], symbols: [] },
};

export const ScannerView: React.FC<ScannerViewProps> = ({ stocks, onSelectStock }) => {
  const [activeTab, setActiveTab] = useState<DashboardTab>('custom');
  const [definition, setDefinition] = useState<ScannerDefinition>(INITIAL_DEF);
  const [saveName, setSaveName] = useState('');
  const [includeUnmatched, setIncludeUnmatched] = useState(false);

  // Results & table state
  const [rows, setRows] = useState<ScannerResultRow[]>([]);
  const [scanMeta, setScanMeta] = useState<{
    dataStatus: string;
    notice: string;
    executedAt: string;
    durationMs: number;
    universeCount: number;
    matchedCount: number;
  } | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [expandedSymbol, setExpandedSymbol] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<string>('changePercent');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [visibleCols, setVisibleCols] = useState<string[]>(DEFAULT_COLUMNS);
  const [colMenuOpen, setColMenuOpen] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 10;

  const [scannerModule, setScannerModule] = useState<'all_stock' | 'custom' | 'chart' | 'universal'>('universal');
  const [schedules, setSchedules] = useState<ScheduledScanJob[]>([]);
  const [schedCadence, setSchedCadence] = useState<ScheduledScanJob['cadence']>('eod_daily');
  const [schedChannel, setSchedChannel] = useState<ScheduledScanJob['channel']>('in_app');
  const [showAst, setShowAst] = useState(false);

  // Saved scanners, history & alerts
  const [savedScanners, setSavedScanners] = useState<ScannerDefinition[]>([]);
  const [history, setHistory] = useState<ScannerRunHistoryItem[]>([]);
  const [alertRules, setAlertRules] = useState<ScannerAlertRule[]>([]);
  const [alertEvents, setAlertEvents] = useState<ScannerAlertEvent[]>([]);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  // Alert creation form
  const [alertName, setAlertName] = useState('');
  const [alertSymbol, setAlertSymbol] = useState('*');
  const [alertExpr, setAlertExpr] = useState('RSI(14) < 35');
  const [alertChannel, setAlertChannel] = useState<'in_app' | 'push'>('in_app');

  // Backtest panel
  const [btOpen, setBtOpen] = useState(false);
  const [btSymbol, setBtSymbol] = useState(stocks[0]?.symbol || 'NABIL');
  const [btHoldBars, setBtHoldBars] = useState(5);
  const [btFees, setBtFees] = useState(true);
  const [btResult, setBtResult] = useState<ScannerBacktestResult | null>(null);
  const [btError, setBtError] = useState<string | null>(null);

  // JSON import panel
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState(
    JSON.stringify(
      {
        name: 'NEPSE King Strong Buy Setup',
        timeframe: '1d',
        logic: 'AND',
        conditions: [
          { indicator: 'RSI', period: 14, operator: 'less_than', value: 35 },
          { indicator: 'MACD', operator: 'crosses_above', compareTo: 'MACD_SIGNAL' },
          { indicator: 'CLOSE', operator: 'greater_than', compareTo: 'EMA', period: 20 },
          { indicator: 'RELATIVE_VOLUME', operator: 'greater_than', value: 2 },
        ],
      },
      null,
      2,
    ),
  );
  const [importError, setImportError] = useState<string | null>(null);

  const sectors = useMemo(() => Array.from(new Set(stocks.map((s) => s.sector))), [stocks]);

  const exprValidation = useMemo(() => {
    if (definition.mode !== 'expression') return { ok: true, msg: '' };
    try {
      compileSafeExpression(definition.expression);
      return { ok: true, msg: 'Valid safe expression' };
    } catch (err: unknown) {
      return { ok: false, msg: err instanceof Error ? err.message : 'Invalid syntax' };
    }
  }, [definition.mode, definition.expression]);

  const compiledAstPreview = useMemo(() => {
    try {
      const ast =
        definition.mode === 'expression'
          ? compileSafeExpression(definition.expression).ast
          : compileGroupToRuleAst(definition.rootGroup);
      return { ok: true, json: JSON.stringify(ast, null, 2) };
    } catch (err: unknown) {
      return { ok: false, json: err instanceof Error ? err.message : 'Invalid rule' };
    }
  }, [definition.mode, definition.expression, definition.rootGroup]);

  const loadWorkspaceData = async () => {
    try {
      const [sRes, hRes, aRes, schRes] = await Promise.all([
        fetch('/api/scanner/saved'),
        fetch('/api/scanner/history'),
        fetch('/api/scanner/alerts'),
        fetch('/api/scanner/schedules'),
      ]);
      if (sRes.ok) setSavedScanners((await sRes.json()).items || []);
      if (hRes.ok) setHistory((await hRes.json()).items || []);
      if (schRes.ok) setSchedules((await schRes.json()).items || []);
      if (aRes.ok) {
        const ad = await aRes.json();
        setAlertRules(ad.rules || []);
        setAlertEvents(ad.events || []);
      }
    } catch {
      // Keep local state operational even if server endpoint unavailable
    }
  };

  useEffect(() => {
    loadWorkspaceData();
    executeScan(INITIAL_DEF, false);
  }, []);

  const executeScan = async (defToRun: ScannerDefinition = definition, showAll = includeUnmatched) => {
    setLoading(true);
    setScanError(null);
    setPage(1);
    try {
      const res = await fetch('/api/scanner/run', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          definition: defToRun,
          includeUnmatched: showAll,
          page: 1,
          pageSize: 100,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Scan failed');
      setRows(data.results || []);
      setScanMeta({
        dataStatus: data.dataStatus,
        notice: data.dataNotice,
        executedAt: data.executedAt,
        durationMs: data.durationMs,
        universeCount: data.universeCount,
        matchedCount: data.matchedCount,
      });
      fetch('/api/scanner/history')
        .then((r) => (r.ok ? r.json() : null))
        .then((h) => h && setHistory(h.items || []))
        .catch(() => undefined);
    } catch (err: unknown) {
      // Fallback to client-side engine only for non-syntax network errors
      if (err instanceof TypeError) {
        const local = runScannerOverStocks({
          stocks,
          definition: defToRun,
          dataStatus: 'DEMO',
          includeUnmatched: showAll,
        });
        if (local.error) setScanError(local.error);
        else {
          setRows(local.rows);
          setScanMeta({
            dataStatus: 'DEMO',
            notice: 'Demo dataset (local engine) · Connect licensed NEPSE feed for live scans.',
            executedAt: new Date().toISOString(),
            durationMs: local.durationMs,
            universeCount: local.universeCount,
            matchedCount: local.matchedCount,
          });
        }
      } else {
        setScanError(err instanceof Error ? err.message : 'Scan failed');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleSaveScanner = async () => {
    const name = saveName.trim() || definition.name;
    const payload = { ...definition, name };
    try {
      const res = await fetch('/api/scanner/saved', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Save failed');
      setSavedScanners((prev) => [data.item, ...prev.filter((i) => i.id !== data.item.id)]);
      setSaveName('');
      setStatusNotice(`Saved "${data.item.name}" successfully.`);
    } catch (err: unknown) {
      setScanError(err instanceof Error ? err.message : 'Could not save scanner');
    }
  };

  const handleDeleteSaved = async (id: string) => {
    await fetch(`/api/scanner/saved/${id}`, { method: 'DELETE' }).catch(() => undefined);
    setSavedScanners((prev) => prev.filter((s) => s.id !== id));
  };

  const handleCreateAlert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!alertName.trim()) return;
    try {
      const res = await fetch('/api/scanner/alerts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: alertName.trim(),
          symbol: alertSymbol,
          expression: alertExpr,
          timeframe: '1D',
          channel: alertChannel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Alert creation failed');
      setAlertRules((prev) => [data.rule, ...prev]);
      setAlertName('');
      setStatusNotice(`Alert "${data.rule.name}" created.`);
    } catch (err: unknown) {
      setScanError(err instanceof Error ? err.message : 'Invalid alert rule');
    }
  };

  const handleEvaluateAlerts = async () => {
    try {
      const res = await fetch('/api/scanner/alerts/evaluate', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Evaluation failed');
      setAlertEvents(data.events || []);
      setStatusNotice(
        data.triggeredCount > 0
          ? `${data.triggeredCount} new alert event(s) triggered (duplicates prevented).`
          : 'No new alerts triggered on the latest snapshot.',
      );
    } catch (err: unknown) {
      setScanError(err instanceof Error ? err.message : 'Evaluation failed');
    }
  };

  const handleRunBacktest = async () => {
    setBtError(null);
    try {
      const res = await fetch('/api/scanner/backtest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          symbol: btSymbol,
          expression: definition.mode === 'expression' ? definition.expression : 'CLOSE > EMA(20) AND RSI(14) > 50',
          holdingBars: btHoldBars,
          initialCapital: 500000,
          includeFees: btFees,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Backtest failed');
      setBtResult(data);
    } catch (err: unknown) {
      setBtError(err instanceof Error ? err.message : 'Backtest error');
    }
  };

  const handleExportCsv = () => {
    const csv = exportScanResultsCsv(processedRows);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nepse-king-scan-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = async (alsoSave: boolean) => {
    setImportError(null);
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(importText);
    } catch {
      setImportError('Invalid JSON syntax. Please check commas, quotes, and brackets.');
      return;
    }
    try {
      const normalized = normalizeExternalScannerJson(parsedJson);
      setDefinition(normalized);
      setActiveTab('custom');
      setImportOpen(false);
      setStatusNotice(`Imported "${normalized.name}" (${normalized.rootGroup.children.length} conditions).`);
      if (alsoSave) {
        const res = await fetch('/api/scanner/import?save=true&includeUnmatched=true', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(parsedJson),
        });
        if (res.ok) {
          const data = await res.json();
          setRows(data.results || []);
          setIncludeUnmatched(true);
          setScanMeta({
            dataStatus: data.dataStatus,
            notice: 'Imported & saved · Showing per-condition breakdown across universe.',
            executedAt: new Date().toISOString(),
            durationMs: data.durationMs,
            universeCount: data.universeCount,
            matchedCount: data.matchedCount,
          });
          loadWorkspaceData();
          return;
        }
      }
      executeScan(normalized, includeUnmatched);
    } catch (err: unknown) {
      setImportError(err instanceof Error ? err.message : 'Unable to parse scanner setup.');
    }
  };

  const processedRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = rows.filter(
      (r) =>
        !q ||
        r.symbol.toLowerCase().includes(q) ||
        r.name.toLowerCase().includes(q) ||
        r.sector.toLowerCase().includes(q),
    );
    const dir = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      const av = (a as unknown as Record<string, unknown>)[sortBy];
      const bv = (b as unknown as Record<string, unknown>)[sortBy];
      if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
      if (av === null) return 1;
      if (bv === null) return -1;
      return String(av ?? '').localeCompare(String(bv ?? '')) * dir;
    });
  }, [rows, searchQuery, sortBy, sortDir]);

  const totalPages = Math.max(1, Math.ceil(processedRows.length / pageSize));
  const pagedRows = processedRows.slice((page - 1) * pageSize, page * pageSize);

  const toggleSort = (col: string) => {
    if (sortBy === col) setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setSortBy(col);
      setSortDir('desc');
    }
  };

  const prebuiltForTab = useMemo(() => {
    if (['technical', 'fundamental', 'candlestick', 'volume', 'breakout', 'trend', 'momentum'].includes(activeTab)) {
      const matching = PREBUILT_SCANNERS.filter((p) => p.category === activeTab);
      return matching.length > 0 ? matching : PREBUILT_SCANNERS;
    }
    return PREBUILT_SCANNERS;
  }, [activeTab]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#F8FAFC]">NEPSE KING · Custom Market Scanner</h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            {scanMeta?.notice || 'Demo historical fixtures · Connect a licensed NEPSE data provider for live scanning.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <button
            type="button"
            onClick={() => setImportOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#243554] bg-[#111A2E] text-[#CBD5E1] hover:border-[#38BDF8]/60 whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>{importOpen ? 'Close Import' : 'Import JSON'}</span>
          </button>
          <button
            type="button"
            onClick={() => setBtOpen((v) => !v)}
            className="px-3 py-2 rounded-lg border border-[#243554] bg-[#111A2E] text-[#CBD5E1] hover:border-[#38BDF8]/60 whitespace-nowrap"
          >
            {btOpen ? 'Hide Backtest' : 'Historical Backtest'}
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            disabled={processedRows.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#243554] bg-[#111A2E] text-[#CBD5E1] hover:text-white disabled:opacity-50 whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => executeScan()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium disabled:opacity-60 whitespace-nowrap"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{loading ? 'Scanning...' : 'Run Scan'}</span>
          </button>
        </div>
      </div>

      {/* JSON Scanner Importer */}
      {importOpen && (
        <div className="rounded-xl border border-[#243554] bg-[#0D1526] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#F8FAFC]">Import Scanner JSON</h3>
              <p className="text-[11px] text-[#94A3B8]">
                Paste a scanner configuration (e.g. NEPSE King Strong Buy Setup) to load it into the visual builder, save, and run.
              </p>
            </div>
          </div>
          <textarea
            value={importText}
            onChange={(e) => setImportText(e.target.value)}
            rows={10}
            spellCheck={false}
            className="w-full rounded-lg border border-[#243554] bg-[#070B14] p-3 text-xs font-mono text-[#E6EDF7] focus:border-[#38BDF8] focus:outline-none"
          />
          {importError && <p className="text-xs text-[#F87171]">{importError}</p>}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <button
              type="button"
              onClick={() => handleImportJson(false)}
              className="px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium"
            >
              Import & Run
            </button>
            <button
              type="button"
              onClick={() => handleImportJson(true)}
              className="px-3.5 py-2 rounded-lg border border-[#243554] bg-[#111A2E] text-[#CBD5E1] hover:border-[#38BDF8]/60"
            >
              Import, Save & Show All Breakdown
            </button>
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="px-3 py-2 rounded-lg text-[#94A3B8] hover:text-white"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Top-Level 3-Module Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1E2D47] bg-[#0B1120] p-1.5">
        <div className="flex flex-wrap gap-1 text-xs">
          {([
            ['universal', 'Universal Plugin Scanner'],
            ['all_stock', 'Technical All-Stock Scanner'],
            ['custom', 'Custom Stock Scanner'],
            ['chart', 'Chart-Based Scanner'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setScannerModule(key)}
              className={`px-3.5 py-2 rounded-lg font-medium transition-colors whitespace-nowrap ${
                scannerModule === key
                  ? 'bg-[#2563EB] text-white'
                  : 'text-[#94A3B8] hover:text-[#F8FAFC] hover:bg-[#111A2E]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {scannerModule === 'custom' && (
          <button
            type="button"
            onClick={() => setShowAst((v) => !v)}
            className="px-2.5 py-1.5 rounded-lg border border-[#243554] bg-[#111A2E] text-[11px] font-mono text-[#94A3B8] hover:text-[#38BDF8]"
          >
            {showAst ? 'Hide Shared AST' : 'Inspect Shared AST'}
          </button>
        )}
      </div>

      {scannerModule === 'universal' && (
        <UniversalScannerView
          stocks={stocks}
          dataStatus={scanMeta?.dataStatus || 'DEMO'}
          onSelectStock={onSelectStock}
        />
      )}

      {scannerModule === 'all_stock' && (
        <TechnicalAllStockScanner
          stocks={stocks}
          dataStatus={scanMeta?.dataStatus || 'DEMO'}
          onSelectStock={onSelectStock}
        />
      )}

      {scannerModule === 'chart' && (
        <ChartBasedScanner
          stocks={stocks}
          dataStatus={scanMeta?.dataStatus || 'DEMO'}
        />
      )}

      {scannerModule === 'custom' && showAst && (
        <div className="rounded-xl border border-[#243554] bg-[#070B14] p-3 space-y-1.5">
          <div className="text-[11px] font-medium text-[#94A3B8]">
            Compiled Shared Rule AST ({definition.mode === 'expression' ? 'Formula Editor' : 'Visual Builder'} → Identical Engine Input)
          </div>
          <pre className="text-[11px] font-mono text-[#38BDF8] overflow-x-auto max-h-52">{compiledAstPreview.json}</pre>
        </div>
      )}

      {scannerModule === 'custom' && (
      <>
      {/* Dashboard Navigation Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto pb-1 border-b border-[#1E2D47]">
        {TABS.map((tb) => (
          <button
            key={tb.key}
            type="button"
            onClick={() => {
              setActiveTab(tb.key);
              if (tb.key === 'fundamental') {
                const fundDef: ScannerDefinition = {
                  ...INITIAL_DEF,
                  id: 'fund-preset',
                  name: 'Quality Fundamental Screen',
                  category: 'fundamental',
                  mode: 'expression',
                  expression: 'EPS > 15 AND ROE > 10 AND PE > 0 AND PE < 35',
                };
                setDefinition(fundDef);
                executeScan(fundDef);
              }
            }}
            className={`px-3 py-2 text-xs font-medium whitespace-nowrap border-b-2 transition-colors ${
              activeTab === tb.key
                ? 'border-[#38BDF8] text-[#F8FAFC]'
                : 'border-transparent text-[#94A3B8] hover:text-[#E6EDF7]'
            }`}
          >
            {tb.label}
          </button>
        ))}
      </div>

      {statusNotice && (
        <div className="rounded-lg border border-[#10B981]/30 bg-[#10B981]/10 px-4 py-2 text-xs text-[#6EE7B7]">
          {statusNotice}
        </div>
      )}
      {scanError && (
        <div className="rounded-lg border border-[#EF4444]/30 bg-[#EF4444]/10 px-4 py-2 text-xs text-[#FCA5A5]">
          {scanError}
        </div>
      )}

      {/* Historical Backtest Drawer */}
      {btOpen && (
        <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-semibold text-[#F1F5F9]">Historical Scanner Backtest (No Look-Ahead)</h3>
              <p className="text-xs text-[#94A3B8]">
                Evaluates signal at bar t close, enters at bar t+1 open, holds N bars. Distinct from live performance.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <select
                value={btSymbol}
                onChange={(e) => setBtSymbol(e.target.value)}
                className="rounded-lg border border-[#243554] bg-[#0B1120] px-2.5 py-1.5 font-mono text-[#F8FAFC]"
              >
                {stocks.map((s) => (
                  <option key={s.symbol} value={s.symbol}>{s.symbol}</option>
                ))}
              </select>
              <label className="flex items-center gap-1.5 text-[#CBD5E1]">
                Hold
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={btHoldBars}
                  onChange={(e) => setBtHoldBars(Number(e.target.value) || 5)}
                  className="w-14 rounded-lg border border-[#243554] bg-[#0B1120] px-2 py-1 font-mono"
                />
                bars
              </label>
              <label className="flex items-center gap-1.5 text-[#CBD5E1]">
                <input type="checkbox" checked={btFees} onChange={(e) => setBtFees(e.target.checked)} />
                NEPSE fees
              </label>
              <button
                type="button"
                onClick={handleRunBacktest}
                className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium"
              >
                Run Backtest
              </button>
            </div>
          </div>
          {btError && <div className="text-xs text-[#F87171]">{btError}</div>}
          {btResult && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
                <div className="rounded-lg border border-[#1E2D47] bg-[#0E1628] p-3">
                  <div className="text-[#94A3B8]">Signals</div>
                  <div className="font-mono text-base font-semibold text-[#F8FAFC] mt-0.5">{btResult.signalCount}</div>
                </div>
                <div className="rounded-lg border border-[#1E2D47] bg-[#0E1628] p-3">
                  <div className="text-[#94A3B8]">Win Rate</div>
                  <div className="font-mono text-base font-semibold text-[#F8FAFC] mt-0.5">{btResult.winRatePct.toFixed(1)}%</div>
                </div>
                <div className="rounded-lg border border-[#1E2D47] bg-[#0E1628] p-3">
                  <div className="text-[#94A3B8]">Avg Return</div>
                  <div className="mt-0.5"><MetricChange value={btResult.avgReturnPct} className="text-sm font-semibold" /></div>
                </div>
                <div className="rounded-lg border border-[#1E2D47] bg-[#0E1628] p-3">
                  <div className="text-[#94A3B8]">Max Drawdown</div>
                  <div className="font-mono text-base font-semibold text-[#F87171] mt-0.5">-{btResult.maxDrawdownPct.toFixed(2)}%</div>
                </div>
                <div className="rounded-lg border border-[#1E2D47] bg-[#0E1628] p-3">
                  <div className="text-[#94A3B8]">Profit Factor</div>
                  <div className="font-mono text-base font-semibold text-[#F8FAFC] mt-0.5">{btResult.profitFactor.toFixed(2)}</div>
                </div>
              </div>
              {btResult.equityCurve.length > 1 && (
                <AreaChartMini
                  data={btResult.equityCurve}
                  height={190}
                  positive={btResult.totalReturnPct >= 0}
                />
              )}
              <div className="text-[11px] text-[#94A3B8]">
                {btResult.disclaimer} Final equity: <strong className="font-mono text-[#E6EDF7]">{formatNpr(btResult.finalEquity)}</strong>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB: Saved Scanners */}
      {activeTab === 'saved' && (
        <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 space-y-3">
          <h3 className="text-base font-semibold text-[#F1F5F9]">Saved Scanners ({savedScanners.length})</h3>
          {savedScanners.length === 0 ? (
            <p className="text-sm text-[#94A3B8]">
              No saved scanners yet. Build a rule in Custom Scanner and click Save.
            </p>
          ) : (
            <div className="space-y-2.5">
              {savedScanners.map((sc) => (
                <div
                  key={sc.id}
                  className="rounded-lg border border-[#1E2D47] bg-[#0E1628] p-3.5 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-[#F8FAFC]">{sc.name}</div>
                    <div className="text-xs font-mono text-[#94A3B8] mt-0.5">
                      {sc.mode === 'expression' ? sc.expression : `${sc.rootGroup.children.length} rule(s)`} · {sc.timeframe}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setDefinition(sc);
                        setActiveTab('custom');
                        executeScan(sc);
                      }}
                      className="px-3 py-1.5 rounded-md bg-[#2563EB] text-white"
                    >
                      Rerun
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setDefinition(sc);
                        setActiveTab('custom');
                        setStatusNotice(`Editing "${sc.name}".`);
                      }}
                      className="p-1.5 rounded-md border border-[#243554] text-[#CBD5E1] hover:text-white"
                      title="Edit scanner"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await fetch(`/api/scanner/saved/${sc.id}/duplicate`, { method: 'POST' });
                        if (res.ok) {
                          const data = await res.json();
                          setSavedScanners((prev) => [data.item, ...prev]);
                          setStatusNotice(`Duplicated "${sc.name}".`);
                        }
                      }}
                      className="p-1.5 rounded-md border border-[#243554] text-[#CBD5E1] hover:text-[#38BDF8]"
                      title="Duplicate scanner"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const json = JSON.stringify(sc);
                        navigator.clipboard?.writeText(json).catch(() => undefined);
                        setStatusNotice(`Copied private config JSON for "${sc.name}".`);
                      }}
                      className="p-1.5 rounded-md border border-[#243554] text-[#CBD5E1]"
                      title="Copy share JSON"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteSaved(sc.id)}
                      className="p-1.5 rounded-md text-[#94A3B8] hover:text-[#F87171]"
                      title="Delete saved scanner"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* TAB: History */}
      {activeTab === 'history' && (
        <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] overflow-hidden">
          <div className="px-5 py-3 border-b border-[#1E2D47] flex items-center gap-2">
            <History className="w-4 h-4 text-[#38BDF8]" />
            <h3 className="text-base font-semibold text-[#F1F5F9]">Scanner Run History ({history.length})</h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-[#1E2D47] text-[#94A3B8]">
                  <th className="text-left px-5 py-2.5">Scanner</th>
                  <th className="text-left px-3 py-2.5">Timeframe</th>
                  <th className="text-right px-3 py-2.5">Matched</th>
                  <th className="text-right px-3 py-2.5">Duration</th>
                  <th className="text-left px-3 py-2.5">Status</th>
                  <th className="text-right px-5 py-2.5">Action</th>
                </tr>
              </thead>
              <tbody>
                {history.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-8 text-center text-[#94A3B8]">No scan runs recorded yet.</td>
                  </tr>
                ) : (
                  history.map((h) => (
                    <tr key={h.runId} className="border-b border-[#1A2742]/70 last:border-b-0">
                      <td className="px-5 py-2.5 text-[#F1F5F9] font-medium">{h.scannerName}</td>
                      <td className="px-3 py-2.5 font-mono text-[#CBD5E1]">{h.timeframe}</td>
                      <td className="text-right px-3 py-2.5 font-mono text-[#22C55E]">{h.matchedCount}/{h.universeCount}</td>
                      <td className="text-right px-3 py-2.5 font-mono text-[#94A3B8]">{h.durationMs}ms</td>
                      <td className="px-3 py-2.5 text-[#94A3B8]">{h.dataStatus}</td>
                      <td className="text-right px-5 py-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            setDefinition(h.definition);
                            setActiveTab('custom');
                            executeScan(h.definition);
                          }}
                          className="text-[#38BDF8] hover:underline"
                        >
                          Rerun
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* TAB: My Alerts */}
      {activeTab === 'alerts' && (
        <div className="space-y-5">
          <form onSubmit={handleCreateAlert} className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Bell className="w-4 h-4 text-[#38BDF8]" />
                <h3 className="text-sm font-semibold text-[#F1F5F9]">Create Indicator / Price Alert</h3>
              </div>
              <button
                type="button"
                onClick={handleEvaluateAlerts}
                className="px-3 py-1.5 rounded-lg border border-[#38BDF8]/50 bg-[#38BDF8]/10 text-xs text-[#38BDF8]"
              >
                Evaluate Alerts Now
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5 text-xs">
              <input
                required
                value={alertName}
                onChange={(e) => setAlertName(e.target.value)}
                placeholder="Alert name"
                className="rounded-lg border border-[#243554] bg-[#0B1120] px-3 py-2 text-[#F8FAFC]"
              />
              <select
                value={alertSymbol}
                onChange={(e) => setAlertSymbol(e.target.value)}
                className="rounded-lg border border-[#243554] bg-[#0B1120] px-3 py-2 font-mono text-[#F8FAFC]"
              >
                <option value="*">All Securities (*)</option>
                {stocks.map((s) => (
                  <option key={s.symbol} value={s.symbol}>{s.symbol}</option>
                ))}
              </select>
              <input
                required
                value={alertExpr}
                onChange={(e) => setAlertExpr(e.target.value)}
                placeholder="e.g. RSI(14) < 35"
                className="sm:col-span-2 rounded-lg border border-[#243554] bg-[#0B1120] px-3 py-2 font-mono text-[#38BDF8]"
              />
              <button type="submit" className="rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium py-2">
                Create Alert
              </button>
            </div>
            <div className="flex items-center gap-4 text-[11px] text-[#94A3B8]">
              <label className="flex items-center gap-1.5">
                <input type="radio" checked={alertChannel === 'in_app'} onChange={() => setAlertChannel('in_app')} />
                In-App
              </label>
              <label className="flex items-center gap-1.5">
                <input type="radio" checked={alertChannel === 'push'} onChange={() => setAlertChannel('push')} />
                Push (requires FCM in production)
              </label>
              <span>Duplicate alerts on the same symbol &amp; bar date are automatically suppressed.</span>
            </div>
          </form>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-4 space-y-2">
              <h4 className="text-xs font-semibold text-[#CBD5E1]">Active Rules ({alertRules.length})</h4>
              {alertRules.length === 0 ? (
                <p className="text-xs text-[#94A3B8]">No alert rules created yet.</p>
              ) : (
                alertRules.map((r) => (
                  <div key={r.id} className="flex items-center justify-between py-2 border-b border-[#1A2742] last:border-b-0 text-xs">
                    <div>
                      <div className="font-medium text-[#F8FAFC]">{r.name} · <span className="font-mono text-[#38BDF8]">{r.symbol}</span></div>
                      <div className="font-mono text-[#94A3B8]">{r.expression}</div>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/scanner/alerts/${r.id}`, { method: 'DELETE' }).catch(() => undefined);
                        setAlertRules((prev) => prev.filter((x) => x.id !== r.id));
                      }}
                      className="text-[#94A3B8] hover:text-[#F87171]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </section>

            <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-4 space-y-2">
              <h4 className="text-xs font-semibold text-[#CBD5E1]">Triggered Events ({alertEvents.length})</h4>
              {alertEvents.length === 0 ? (
                <p className="text-xs text-[#94A3B8]">No triggered events yet. Click Evaluate Alerts Now.</p>
              ) : (
                alertEvents.map((ev) => (
                  <div key={ev.id} className="py-2 border-b border-[#1A2742] last:border-b-0 text-xs">
                    <div className="text-[#22C55E] font-medium">{ev.alertName} · {ev.symbol}</div>
                    <div className="text-[#CBD5E1]">{ev.message}</div>
                  </div>
                ))
              )}
            </section>
          </div>
          <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CalendarClock className="w-4 h-4 text-[#38BDF8]" />
                <h4 className="text-xs font-semibold text-[#F1F5F9]">Scheduled Scan Execution</h4>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={schedCadence}
                  onChange={(e) => setSchedCadence(e.target.value as ScheduledScanJob['cadence'])}
                  className="rounded-md border border-[#243554] bg-[#0B1120] px-2 py-1 text-[#E6EDF7]"
                >
                  <option value="eod_daily">Daily EOD (15:15 NPT)</option>
                  <option value="hourly">Hourly (MDP hours)</option>
                  <option value="15m">Every 15m (MDP hours)</option>
                  <option value="weekly">Weekly Thu</option>
                </select>
                <select
                  value={schedChannel}
                  onChange={(e) => setSchedChannel(e.target.value as ScheduledScanJob['channel'])}
                  className="rounded-md border border-[#243554] bg-[#0B1120] px-2 py-1 text-[#E6EDF7]"
                >
                  <option value="in_app">In-App</option>
                  <option value="push">Push</option>
                  <option value="email">Email</option>
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    const target = savedScanners[0] || PREBUILT_SCANNERS[0];
                    const res = await fetch('/api/scanner/schedules', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        scannerId: target.id,
                        scannerName: target.name,
                        cadence: schedCadence,
                        channel: schedChannel,
                      }),
                    });
                    if (res.ok) {
                      const data = await res.json();
                      setSchedules((prev) => [data.item, ...prev]);
                      setStatusNotice(`Scheduled "${target.name}" (${data.item.nextRunLabel}).`);
                    }
                  }}
                  className="px-3 py-1 rounded-md bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium"
                >
                  Schedule Latest
                </button>
              </div>
            </div>
            {schedules.length === 0 ? (
              <p className="text-xs text-[#94A3B8]">No scheduled scan jobs configured yet.</p>
            ) : (
              <div className="divide-y divide-[#1A2742]">
                {schedules.map((job) => (
                  <div key={job.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                    <div>
                      <div className="text-[#F8FAFC] font-medium">{job.scannerName}</div>
                      <div className="text-[11px] text-[#94A3B8]">
                        {job.nextRunLabel} · Notify: {job.channel}
                        {job.lastRunAt ? ` · Last matched: ${job.lastMatchedCount ?? 0}` : ''}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await fetch(`/api/scanner/schedules/${job.id}/run`, { method: 'POST' });
                          if (res.ok) {
                            const data = await res.json();
                            setSchedules((prev) => prev.map((x) => (x.id === job.id ? data.item : x)));
                            setStatusNotice(`Executed "${job.scannerName}" — ${data.matchedCount} matched.`);
                          }
                        }}
                        className="px-2.5 py-1 rounded border border-[#243554] text-[#38BDF8]"
                      >
                        Run Now
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/scanner/schedules/${job.id}`, { method: 'DELETE' }).catch(() => undefined);
                          setSchedules((prev) => prev.filter((x) => x.id !== job.id));
                        }}
                        className="text-[#94A3B8] hover:text-[#F87171]"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SCANNER BUILDER & PRESETS (Shown on Custom + Category Tabs) */}
      {!['saved', 'history', 'alerts'].includes(activeTab) && (
        <>
          {/* Prebuilt Scanner Quick Chips */}
          <div className="flex flex-wrap gap-1.5">
            {prebuiltForTab.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setDefinition(preset);
                  executeScan(preset);
                }}
                className={`px-2.5 py-1.5 rounded-lg border text-xs whitespace-nowrap transition-colors ${
                  definition.id === preset.id
                    ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#38BDF8]'
                    : 'border-[#1E2D47] bg-[#111A2E] text-[#CBD5E1] hover:border-[#38BDF8]/40'
                }`}
              >
                {preset.name}
              </button>
            ))}
          </div>

          {/* Condition Builder / Expression Box */}
          <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 bg-[#0B1120] p-1 rounded-lg border border-[#1E2D47] text-xs">
                <button
                  type="button"
                  onClick={() => setDefinition((d) => ({ ...d, mode: 'builder' }))}
                  className={`px-3 py-1 rounded-md ${definition.mode === 'builder' ? 'bg-[#1E2D47] text-[#F8FAFC]' : 'text-[#94A3B8]'}`}
                >
                  Visual Builder
                </button>
                <button
                  type="button"
                  onClick={() => setDefinition((d) => ({ ...d, mode: 'expression' }))}
                  className={`px-3 py-1 rounded-md ${definition.mode === 'expression' ? 'bg-[#1E2D47] text-[#F8FAFC]' : 'text-[#94A3B8]'}`}
                >
                  Safe Formula
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <select
                  value={definition.timeframe}
                  onChange={(e) => setDefinition((d) => ({ ...d, timeframe: e.target.value as ScannerTimeframe }))}
                  aria-label="Scan timeframe"
                  className="rounded-lg border border-[#243554] bg-[#0B1120] px-2.5 py-1.5 font-mono text-[#F8FAFC]"
                >
                  {(Object.keys(TIMEFRAME_SUPPORT) as ScannerTimeframe[]).map((tf) => (
                    <option key={tf} value={tf} disabled={!TIMEFRAME_SUPPORT[tf].supported}>
                      {TIMEFRAME_SUPPORT[tf].label}
                      {TIMEFRAME_SUPPORT[tf].supported ? '' : ' (Intraday unavailable)'}
                    </option>
                  ))}
                </select>
                <select
                  value={definition.universe.scope}
                  onChange={(e) =>
                    setDefinition((d) => ({
                      ...d,
                      universe: { ...d.universe, scope: e.target.value as 'all' | 'sectors' | 'symbols' },
                    }))
                  }
                  aria-label="Universe scope"
                  className="rounded-lg border border-[#243554] bg-[#0B1120] px-2.5 py-1.5 text-[#CBD5E1]"
                >
                  <option value="all">All Securities ({stocks.length})</option>
                  <option value="sectors">By Sector</option>
                  <option value="symbols">Custom Symbols</option>
                </select>
                {definition.universe.scope === 'sectors' && (
                  <select
                    value={definition.universe.sectors[0] || ''}
                    onChange={(e) =>
                      setDefinition((d) => ({
                        ...d,
                        universe: { ...d.universe, sectors: e.target.value ? [e.target.value] : [] },
                      }))
                    }
                    className="rounded-lg border border-[#243554] bg-[#0B1120] px-2.5 py-1.5 text-[#F8FAFC]"
                  >
                    <option value="">All Sectors</option>
                    {sectors.map((sec) => (
                      <option key={sec} value={sec}>{sec}</option>
                    ))}
                  </select>
                )}
                {definition.universe.scope === 'symbols' && (
                  <input
                    value={definition.universe.symbols.join(',')}
                    onChange={(e) =>
                      setDefinition((d) => ({
                        ...d,
                        universe: {
                          ...d.universe,
                          symbols: e.target.value
                            .split(',')
                            .map((x) => x.trim().toUpperCase())
                            .filter(Boolean),
                        },
                      }))
                    }
                    placeholder="NABIL,CHCL"
                    className="w-32 rounded-lg border border-[#243554] bg-[#0B1120] px-2.5 py-1.5 font-mono text-[#F8FAFC]"
                  />
                )}
                <input
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                  placeholder="Save name..."
                  className="w-32 rounded-lg border border-[#243554] bg-[#0B1120] px-2.5 py-1.5 text-[#F8FAFC]"
                />
                <button
                  type="button"
                  onClick={handleSaveScanner}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[#243554] bg-[#152036] text-[#E6EDF7] hover:border-[#38BDF8]"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>Save</span>
                </button>
              </div>
            </div>

            {definition.mode === 'builder' ? (
              <ConditionBuilder
                group={definition.rootGroup}
                onChange={(nextGroup) => setDefinition((d) => ({ ...d, rootGroup: nextGroup }))}
              />
            ) : (
              <div className="space-y-2">
                <textarea
                  rows={2}
                  value={definition.expression}
                  onChange={(e) => setDefinition((d) => ({ ...d, expression: e.target.value }))}
                  placeholder="Example: CLOSE > EMA(20) AND RSI(14) < 60 AND VOLUME > SMA(Volume, 20) * 1.5"
                  className="w-full rounded-lg border border-[#243554] bg-[#0B1120] p-3 font-mono text-sm text-[#38BDF8]"
                />
                <div className={`text-xs ${exprValidation.ok ? 'text-[#22C55E]' : 'text-[#F87171]'}`}>
                  {exprValidation.msg}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={includeUnmatched}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setIncludeUnmatched(next);
                    executeScan(definition, next);
                  }}
                />
                <span>Show unmatched securities (inspect pass/fail breakdown)</span>
              </label>
              {scanMeta && (
                <span className="font-mono">
                  Matched <strong className="text-[#22C55E]">{scanMeta.matchedCount}</strong> / {scanMeta.universeCount} · {scanMeta.durationMs}ms · {scanMeta.dataStatus}
                </span>
              )}
            </div>
          </section>

          {/* Results Table */}
          <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] overflow-hidden">
            <div className="px-4 py-3 border-b border-[#1E2D47] flex flex-wrap items-center justify-between gap-3 text-xs">
              <input
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="Filter results by symbol, name, or sector..."
                className="w-full sm:w-64 rounded-lg border border-[#243554] bg-[#0B1120] px-3 py-1.5 text-[#F8FAFC]"
              />
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setColMenuOpen((o) => !o)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#243554] bg-[#152036] text-[#CBD5E1]"
                >
                  <Columns3 className="w-3.5 h-3.5" />
                  <span>Columns</span>
                </button>
                {colMenuOpen && (
                  <div className="absolute right-0 mt-1 w-44 rounded-lg border border-[#243554] bg-[#0E1628] p-2 z-20 space-y-1">
                    {Object.entries(COLUMN_LABELS).map(([k, lbl]) => (
                      <label key={k} className="flex items-center gap-2 px-2 py-1 text-xs text-[#CBD5E1] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={visibleCols.includes(k)}
                          onChange={() =>
                            setVisibleCols((prev) =>
                              prev.includes(k) ? prev.filter((c) => c !== k) : [...prev, k],
                            )
                          }
                        />
                        <span>{lbl}</span>
                      </label>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-[#1E2D47] text-xs text-[#94A3B8]">
                    {visibleCols.map((col) => (
                      <th
                        key={col}
                        onClick={() => toggleSort(col)}
                        className={`px-3 py-2.5 font-medium cursor-pointer hover:text-white whitespace-nowrap ${
                          col === 'symbol' || col === 'sector' || col === 'passed' ? 'text-left' : 'text-right'
                        }`}
                      >
                        <span className="inline-flex items-center gap-1">
                          {COLUMN_LABELS[col]}
                          <ArrowUpDown className="w-3 h-3 opacity-50" />
                        </span>
                      </th>
                    ))}
                    <th className="px-3 py-2.5 text-right font-medium">Chart</th>
                  </tr>
                </thead>
                <tbody>
                  {pagedRows.length === 0 ? (
                    <tr>
                      <td colSpan={visibleCols.length + 1} className="px-5 py-10 text-center text-sm text-[#94A3B8]">
                        No securities matched this scan. Toggle &quot;Show unmatched securities&quot; to inspect why each rule passed or failed.
                      </td>
                    </tr>
                  ) : (
                    pagedRows.map((r) => {
                      const isOpen = expandedSymbol === r.symbol;
                      return (
                        <React.Fragment key={r.symbol}>
                          <tr className="border-b border-[#1A2742]/70 hover:bg-[#162238] transition-colors">
                            {visibleCols.map((col) => {
                              if (col === 'symbol') {
                                return (
                                  <td key={col} className="px-3 py-2.5">
                                    <button
                                      type="button"
                                      onClick={() => setExpandedSymbol(isOpen ? null : r.symbol)}
                                      className="inline-flex items-center gap-1.5 text-left"
                                    >
                                      {isOpen ? (
                                        <ChevronDown className="w-3.5 h-3.5 text-[#38BDF8]" />
                                      ) : (
                                        <ChevronRight className="w-3.5 h-3.5 text-[#64748B]" />
                                      )}
                                      <div>
                                        <div className="font-mono font-semibold text-[#F8FAFC]">{r.symbol}</div>
                                        <div className="text-[11px] text-[#94A3B8] truncate max-w-[155px]">{r.name}</div>
                                      </div>
                                    </button>
                                  </td>
                                );
                              }
                              if (col === 'sector') return <td key={col} className="px-3 py-2.5 text-xs text-[#CBD5E1] whitespace-nowrap">{r.sector}</td>;
                              if (col === 'ltp') return <td key={col} className="px-3 py-2.5 text-right font-mono tabular-nums text-[#F8FAFC]">{r.ltp.toFixed(2)}</td>;
                              if (col === 'changePercent') return <td key={col} className="px-3 py-2.5 text-right"><MetricChange value={r.changePercent} className="text-xs" /></td>;
                              if (col === 'rsi14') return <td key={col} className="px-3 py-2.5 text-right font-mono tabular-nums text-xs">{r.rsi14 ?? '—'}</td>;
                              if (col === 'macdLine') return <td key={col} className="px-3 py-2.5 text-right font-mono tabular-nums text-xs">{r.macdLine ?? '—'}</td>;
                              if (col === 'ema20') return <td key={col} className="px-3 py-2.5 text-right font-mono tabular-nums text-xs">{r.ema20 ?? '—'}</td>;
                              if (col === 'sma50') return <td key={col} className="px-3 py-2.5 text-right font-mono tabular-nums text-xs">{r.sma50 ?? '—'}</td>;
                              if (col === 'volume') return <td key={col} className="px-3 py-2.5 text-right font-mono tabular-nums text-xs">{r.volume.toLocaleString()}</td>;
                              if (col === 'relativeVolume') return <td key={col} className="px-3 py-2.5 text-right font-mono tabular-nums text-xs">{r.relativeVolume.toFixed(2)}x</td>;
                              if (col === 'pe') return <td key={col} className="px-3 py-2.5 text-right font-mono tabular-nums text-xs">{r.pe || 'N/M'}</td>;
                              if (col === 'roe') return <td key={col} className="px-3 py-2.5 text-right font-mono tabular-nums text-xs">{r.roe.toFixed(1)}%</td>;
                              return (
                                <td key={col} className="px-3 py-2.5 text-xs font-mono">
                                  <span className={r.matched ? 'text-[#22C55E]' : 'text-[#F87171]'}>
                                    {r.passedCount}/{r.totalCount} {r.matched ? 'PASS' : 'FAIL'}
                                  </span>
                                </td>
                              );
                            })}
                            <td className="px-3 py-2.5 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => onSelectStock(r.symbol)}
                                className="text-xs text-[#38BDF8] hover:underline"
                              >
                                View
                              </button>
                            </td>
                          </tr>
                          {isOpen && (
                            <tr className="bg-[#0B1120] border-b border-[#1E2D47]">
                              <td colSpan={visibleCols.length + 1} className="px-5 py-3 space-y-2 text-xs">
                                <div className="flex flex-wrap gap-3 text-[#94A3B8]">
                                  <span>Turnover: <strong className="font-mono text-[#E6EDF7]">{formatCompactNpr(r.turnover)}</strong></span>
                                  <span>EPS: <strong className="font-mono text-[#E6EDF7]">{r.eps}</strong></span>
                                  <span>P/B: <strong className="font-mono text-[#E6EDF7]">{r.pb}</strong></span>
                                  {r.patterns.length > 0 && <span>Patterns: <strong className="text-[#38BDF8]">{r.patterns.join(', ')}</strong></span>}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  {r.details.map((d) => (
                                    <div key={d.id} className="flex items-center justify-between gap-2 rounded-md border border-[#1E2D47] bg-[#111A2E] px-3 py-1.5">
                                      <span className="font-mono text-[#CBD5E1] truncate">{d.label}</span>
                                      <span className={`font-mono whitespace-nowrap ${d.passed ? 'text-[#22C55E]' : 'text-[#F87171]'}`}>
                                        {d.lhs ?? '—'} {d.passed ? 'PASS' : 'FAIL'}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {totalPages > 1 && (
              <div className="px-4 py-3 border-t border-[#1E2D47] flex items-center justify-between text-xs text-[#94A3B8]">
                <span>Page {page} of {totalPages} ({processedRows.length} rows)</span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                    className="px-3 py-1 rounded-md border border-[#243554] disabled:opacity-40"
                  >
                    Previous
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="px-3 py-1 rounded-md border border-[#243554] disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </section>
        </>
      )}
      </>
      )}
    </div>
  );
};
