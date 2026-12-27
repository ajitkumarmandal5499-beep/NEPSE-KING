import React, { useMemo, useState } from 'react';
import {
  Blocks,
  Download,
  FlaskConical,
  Layers,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import { MetricChange } from '../MetricChange';
import type { StockSecurity } from '../../types/market';
import type { ScannerTimeframe } from '../../types/scanner';
import {
  UNIVERSAL_CATEGORIES,
  evaluateUniversalGroup,
  indicatorRegistry,
  type CustomIndicatorSpec,
  type IndicatorPlugin,
  type UniversalCategory,
  type UniversalCondition,
  type UniversalEvalDetail,
  type UniversalGroup,
  type UniversalOperator,
} from '../../utils/indicatorRegistry';
import { TIMEFRAME_SUPPORT, resampleForScanner } from '../../utils/scannerEngine';

interface UniversalScannerViewProps {
  stocks: StockSecurity[];
  dataStatus: string;
  onSelectStock: (symbol: string) => void;
}

const OPERATORS: Array<{ value: UniversalOperator; label: string }> = [
  { value: 'gt', label: '>' },
  { value: 'lt', label: '<' },
  { value: 'gte', label: '>=' },
  { value: 'lte', label: '<=' },
  { value: 'eq', label: '==' },
  { value: 'neq', label: '!=' },
  { value: 'crosses_above', label: 'Crosses Above' },
  { value: 'crosses_below', label: 'Crosses Below' },
  { value: 'between', label: 'Between' },
  { value: 'outside', label: 'Outside' },
  { value: 'rising', label: 'Rising' },
  { value: 'falling', label: 'Falling' },
  { value: 'increasing', label: 'Increasing' },
  { value: 'decreasing', label: 'Decreasing' },
];

const UNARY_OPS = new Set<UniversalOperator>(['rising', 'falling', 'increasing', 'decreasing']);

function makeId(prefix: string) {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 9999)}`;
}

function defaultParamsFor(plugin?: IndicatorPlugin): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of plugin?.parameters || []) out[p.key] = p.default;
  return out;
}

function makeUniversalCond(pluginId = 'RSI'): UniversalCondition {
  const plugin = indicatorRegistry.get(pluginId) || indicatorRegistry.listScannerCompatible()[0];
  return {
    id: makeId('uc'),
    kind: 'condition',
    enabled: true,
    pluginId: plugin.id,
    outputKey: plugin.outputs[0]?.key || 'value',
    params: defaultParamsFor(plugin),
    operator: plugin.id === 'RSI' ? 'lt' : 'gt',
    compareMode: 'value',
    value: plugin.id === 'RSI' ? 40 : 0,
    priceField: 'close',
    comparePluginId: 'EMA',
    compareOutputKey: 'value',
    compareParams: { period: 20 },
    offset: 0,
  };
}

interface UniversalScanRow {
  stock: StockSecurity;
  ltp: number;
  timestamp: string;
  matched: boolean;
  details: UniversalEvalDetail[];
}

export const UniversalScannerView: React.FC<UniversalScannerViewProps> = ({
  stocks,
  dataStatus,
  onSelectStock,
}) => {
  const [subTab, setSubTab] = useState<'scanner' | 'registry' | 'builder'>('scanner');
  const [registryRev, setRegistryRev] = useState(0);

  // Registry browser filters
  const [catFilter, setCatFilter] = useState<UniversalCategory | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'implemented' | 'heuristic' | 'planned' | 'unavailable' | 'custom'>('ALL');
  const [regSearch, setRegSearch] = useState('');

  // Scanner state
  const [timeframe, setTimeframe] = useState<ScannerTimeframe>('1D');
  const [scope, setScope] = useState<'all' | 'sector' | 'symbols'>('all');
  const [sectorPick, setSectorPick] = useState<string>(stocks[0]?.sector || '');
  const [symbolsText, setSymbolsText] = useState('');
  const [onlyMatched, setOnlyMatched] = useState(false);
  const [rootGroup, setRootGroup] = useState<UniversalGroup>({
    id: 'uroot',
    kind: 'group',
    logic: 'AND',
    enabled: true,
    children: [
      {
        id: 'uc-init-1',
        kind: 'condition',
        enabled: true,
        pluginId: 'EMA',
        outputKey: 'value',
        params: { period: 20 },
        operator: 'lt',
        compareMode: 'price',
        value: 0,
        priceField: 'close',
        offset: 0,
      },
    ],
  });
  const [scanning, setScanning] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [scanRows, setScanRows] = useState<UniversalScanRow[]>([]);
  const [scanError, setScanError] = useState<string | null>(null);
  const [scanSummary, setScanSummary] = useState<string | null>(null);

  // Custom Indicator Builder state
  const [customId, setCustomId] = useState('MY_MOM_BAND');
  const [customName, setCustomName] = useState('Custom Momentum Spread');
  const [customDesc, setCustomDesc] = useState('Fast EMA minus Slow EMA normalized band.');
  const [customParams, setCustomParams] = useState<CustomIndicatorSpec['parameters']>([
    { key: 'fast', label: 'Fast Period', type: 'number', default: 10, min: 2, max: 200 },
    { key: 'slow', label: 'Slow Period', type: 'number', default: 26, min: 5, max: 300 },
  ]);
  const [customOutputs, setCustomOutputs] = useState<CustomIndicatorSpec['outputs']>([
    { key: 'spread', label: 'Spread', formula: 'EMA(fast) - EMA(slow)' },
    { key: 'ratio', label: 'Ratio', formula: 'EMA(fast) / EMA(slow)' },
  ]);
  const [previewSymbol, setPreviewSymbol] = useState(stocks[0]?.symbol || 'NABIL');
  const [builderMsg, setBuilderMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const counts = useMemo(() => indicatorRegistry.getCounts(), [registryRev]);
  const allPlugins = useMemo(() => indicatorRegistry.listAll(), [registryRev]);
  const compatiblePlugins = useMemo(() => indicatorRegistry.listScannerCompatible(), [registryRev]);
  const sectors = useMemo(() => Array.from(new Set(stocks.map((s) => s.sector))), [stocks]);

  const filteredPlugins = useMemo(() => {
    const q = regSearch.trim().toLowerCase();
    return allPlugins.filter((pl) => {
      if (catFilter !== 'ALL' && pl.category !== catFilter) return false;
      if (statusFilter === 'custom' && pl.source !== 'custom_user') return false;
      if (statusFilter !== 'ALL' && statusFilter !== 'custom' && pl.status !== statusFilter) return false;
      if (q && !pl.name.toLowerCase().includes(q) && !pl.id.toLowerCase().includes(q) && !pl.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [allPlugins, catFilter, statusFilter, regSearch]);

  const addPluginToScanner = (plugin: IndicatorPlugin) => {
    const cond = makeUniversalCond(plugin.id);
    setRootGroup((prev) => ({ ...prev, children: [...prev.children, cond] }));
    setSubTab('scanner');
  };

  const runUniversalScan = async () => {
    setScanError(null);
    if (!TIMEFRAME_SUPPORT[timeframe].supported) {
      setScanError(`Timeframe ${timeframe} is unavailable without an authorized MDP intraday feed.`);
      return;
    }
    const universe = stocks.filter((s) => {
      if (scope === 'sector') return s.sector === sectorPick;
      if (scope === 'symbols') {
        const set = new Set(symbolsText.split(/[,\s]+/).map((x) => x.trim().toUpperCase()).filter(Boolean));
        return set.size === 0 || set.has(s.symbol);
      }
      return true;
    });

    setScanning(true);
    setProgress({ done: 0, total: universe.length });
    const start = performance.now();
    const out: UniversalScanRow[] = [];

    try {
      for (let i = 0; i < universe.length; i++) {
        const s = universe[i];
        const bars = resampleForScanner(s.history, timeframe);
        if (bars.length > 0) {
          const res = evaluateUniversalGroup(rootGroup, bars, bars.length - 1, s);
          out.push({
            stock: s,
            ltp: bars[bars.length - 1].close,
            timestamp: bars[bars.length - 1].time,
            matched: res.passed,
            details: res.details,
          });
        }
        if (i % 4 === 3 || i === universe.length - 1) {
          setProgress({ done: i + 1, total: universe.length });
          await new Promise((r) => setTimeout(r, 10));
        }
      }
      setScanRows(out);
      const matched = out.filter((r) => r.matched).length;
      setScanSummary(`Scanned ${out.length} stocks in ${Math.round(performance.now() - start)}ms · ${matched} matched · ${dataStatus}`);
    } catch (err: unknown) {
      setScanError(err instanceof Error ? err.message : 'Scan failed.');
    } finally {
      setScanning(false);
    }
  };

  const handleRegisterCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    setBuilderMsg(null);
    const spec: CustomIndicatorSpec = {
      id: customId,
      name: customName,
      description: customDesc,
      version: '1.0.0',
      parameters: customParams,
      outputs: customOutputs,
    };
    try {
      const registered = indicatorRegistry.registerCustomIndicator(spec);
      // Persist to server registry as well
      const res = await fetch('/api/scanner/plugins/custom', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(spec),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Server rejected custom indicator.');
      }
      setRegistryRev((r) => r + 1);
      const stock = stocks.find((s) => s.symbol === previewSymbol) || stocks[0];
      let sampleText = '';
      if (stock) {
        const computed = registered.compute(stock.history, defaultParamsFor(registered), stock);
        const lastIdx = stock.history.length - 1;
        sampleText = registered.outputs
          .map((o) => `${o.label}=${computed[o.key]?.[lastIdx]?.toFixed(3) ?? 'n/a'}`)
          .join(', ');
      }
      setBuilderMsg({
        ok: true,
        text: `Registered "${registered.id}" (${registered.outputs.length} outputs). Preview on ${previewSymbol}: ${sampleText || 'ready'}.`,
      });
    } catch (err: unknown) {
      setBuilderMsg({ ok: false, text: err instanceof Error ? err.message : 'Invalid custom formula.' });
    }
  };

  const visibleRows = useMemo(
    () => (onlyMatched ? scanRows.filter((r) => r.matched) : scanRows),
    [scanRows, onlyMatched],
  );

  const exportCsv = () => {
    const header = ['symbol', 'sector', 'ltp', 'matched', 'timestamp', 'details'];
    const lines = visibleRows.map((r) =>
      [
        r.stock.symbol,
        r.stock.sector,
        r.ltp.toFixed(2),
        r.matched,
        r.timestamp,
        `"${r.details.map((d) => `${d.label}:${d.passed ? 'PASS' : 'FAIL'}`).join(' | ')}"`,
      ].join(','),
    );
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nepse-king-universal-scan-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderGroup = (group: UniversalGroup, onUpdate: (next: UniversalGroup) => void, depth = 0, onDelete?: () => void) => (
    <div
      key={group.id}
      className={`rounded-xl border border-[#1E2D47] ${depth === 0 ? 'bg-[#0E1628] p-3.5' : 'bg-[#111A2E] p-2.5'} space-y-2.5`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="inline-flex rounded-lg border border-[#243554] bg-[#070B14] p-0.5">
          {(['AND', 'OR', 'NOT'] as const).map((logic) => (
            <button
              key={logic}
              type="button"
              onClick={() => onUpdate({ ...group, logic })}
              className={`px-2.5 py-1 rounded-md font-mono font-medium ${
                group.logic === logic
                  ? logic === 'NOT'
                    ? 'bg-[#DC2626] text-white'
                    : 'bg-[#2563EB] text-white'
                  : 'text-[#94A3B8] hover:text-white'
              }`}
            >
              {logic}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onUpdate({ ...group, children: [...group.children, makeUniversalCond()] })}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#243554] bg-[#152036] text-[#E6EDF7] hover:border-[#38BDF8]"
          >
            <Plus className="w-3 h-3" /> Condition
          </button>
          {depth < 8 && (
            <button
              type="button"
              onClick={() =>
                onUpdate({
                  ...group,
                  children: [
                    ...group.children,
                    { id: makeId('ug'), kind: 'group', logic: 'OR', enabled: true, children: [makeUniversalCond('MACD')] },
                  ],
                })
              }
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#243554] bg-[#152036] text-[#CBD5E1] hover:border-[#38BDF8]"
            >
              <Plus className="w-3 h-3" /> Group
            </button>
          )}
          {onDelete && (
            <button type="button" onClick={onDelete} className="p-1 text-[#94A3B8] hover:text-[#F87171]">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="space-y-2">
        {group.children.map((ch, idx) => {
          if (ch.kind === 'group') {
            return renderGroup(
              ch,
              (nextSub) => {
                const copy = [...group.children];
                copy[idx] = nextSub;
                onUpdate({ ...group, children: copy });
              },
              depth + 1,
              () => onUpdate({ ...group, children: group.children.filter((_, i) => i !== idx) }),
            );
          }

          const plugin = indicatorRegistry.get(ch.pluginId) || compatiblePlugins[0];
          const isUnary = UNARY_OPS.has(ch.operator);
          const isRange = ch.operator === 'between' || ch.operator === 'outside';
          const cmpPlugin = ch.comparePluginId ? indicatorRegistry.get(ch.comparePluginId) : undefined;

          const updateCond = (patch: Partial<UniversalCondition>) => {
            const copy = [...group.children];
            copy[idx] = { ...ch, ...patch };
            onUpdate({ ...group, children: copy });
          };

          return (
            <div key={ch.id} className={`rounded-lg border border-[#1E2D47] bg-[#0B1120] p-2.5 flex flex-wrap items-center gap-2 text-xs ${ch.enabled ? '' : 'opacity-50'}`}>
              <input type="checkbox" checked={ch.enabled} onChange={(e) => updateCond({ enabled: e.target.checked })} />
              <select
                value={ch.pluginId}
                onChange={(e) => {
                  const np = indicatorRegistry.get(e.target.value);
                  updateCond({
                    pluginId: e.target.value,
                    outputKey: np?.outputs[0]?.key || 'value',
                    params: defaultParamsFor(np),
                  });
                }}
                className="rounded border border-[#243554] bg-[#070B14] px-2 py-1 text-[#F1F5F9] max-w-[180px]"
              >
                {UNIVERSAL_CATEGORIES.map((cat) => {
                  const items = compatiblePlugins.filter((pl) => pl.category === cat);
                  if (!items.length) return null;
                  return (
                    <optgroup key={cat} label={cat}>
                      {items.map((pl) => (
                        <option key={pl.id} value={pl.id}>
                          {pl.name} {pl.status === 'heuristic' ? '(Heuristic)' : ''}
                        </option>
                      ))}
                    </optgroup>
                  );
                })}
              </select>

              {plugin.outputs.length > 1 && (
                <select
                  value={ch.outputKey}
                  onChange={(e) => updateCond({ outputKey: e.target.value })}
                  className="rounded border border-[#243554] bg-[#070B14] px-1.5 py-1 font-mono text-[#38BDF8]"
                  title="Output line"
                >
                  {plugin.outputs.map((o) => (
                    <option key={o.key} value={o.key}>{o.label}</option>
                  ))}
                </select>
              )}

              {plugin.parameters.map((prm) => (
                <input
                  key={prm.key}
                  type="number"
                  min={prm.min}
                  max={prm.max}
                  step={prm.step ?? 1}
                  value={ch.params[prm.key] ?? prm.default}
                  onChange={(e) => updateCond({ params: { ...ch.params, [prm.key]: Number(e.target.value) || prm.default } })}
                  title={prm.label}
                  className="w-14 rounded border border-[#243554] bg-[#070B14] px-1.5 py-1 font-mono text-[#F8FAFC]"
                />
              ))}

              <select
                value={ch.operator}
                onChange={(e) => updateCond({ operator: e.target.value as UniversalOperator })}
                className="rounded border border-[#243554] bg-[#070B14] px-1.5 py-1 text-[#38BDF8]"
              >
                {OPERATORS.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>

              {!isUnary && (
                isRange ? (
                  <>
                    <input type="number" step="any" value={ch.value} onChange={(e) => updateCond({ value: Number(e.target.value) || 0 })} className="w-16 rounded border border-[#243554] bg-[#070B14] px-1.5 py-1 font-mono text-[#F8FAFC]" />
                    <span className="text-[#64748B]">to</span>
                    <input type="number" step="any" value={ch.valueHigh ?? ch.value} onChange={(e) => updateCond({ valueHigh: Number(e.target.value) || 0 })} className="w-16 rounded border border-[#243554] bg-[#070B14] px-1.5 py-1 font-mono text-[#F8FAFC]" />
                  </>
                ) : (
                  <>
                    <select
                      value={ch.compareMode}
                      onChange={(e) => updateCond({ compareMode: e.target.value as UniversalCondition['compareMode'] })}
                      className="rounded border border-[#243554] bg-[#070B14] px-1.5 py-1 text-[#CBD5E1]"
                    >
                      <option value="value">Value</option>
                      <option value="price">Price</option>
                      <option value="plugin">Indicator</option>
                    </select>
                    {ch.compareMode === 'value' && (
                      <input type="number" step="any" value={ch.value} onChange={(e) => updateCond({ value: Number(e.target.value) || 0 })} className="w-20 rounded border border-[#243554] bg-[#070B14] px-1.5 py-1 font-mono text-[#F8FAFC]" />
                    )}
                    {ch.compareMode === 'price' && (
                      <select value={ch.priceField || 'close'} onChange={(e) => updateCond({ priceField: e.target.value as UniversalCondition['priceField'] })} className="rounded border border-[#243554] bg-[#070B14] px-1.5 py-1 font-mono text-[#E6EDF7]">
                        <option value="close">Close</option>
                        <option value="open">Open</option>
                        <option value="high">High</option>
                        <option value="low">Low</option>
                      </select>
                    )}
                    {ch.compareMode === 'plugin' && (
                      <>
                        <select
                          value={ch.comparePluginId || 'EMA'}
                          onChange={(e) => {
                            const np = indicatorRegistry.get(e.target.value);
                            updateCond({ comparePluginId: e.target.value, compareOutputKey: np?.outputs[0]?.key || 'value', compareParams: defaultParamsFor(np) });
                          }}
                          className="rounded border border-[#243554] bg-[#070B14] px-1.5 py-1 text-[#E6EDF7] max-w-[140px]"
                        >
                          {compatiblePlugins.map((pl) => <option key={pl.id} value={pl.id}>{pl.id}</option>)}
                        </select>
                        {cmpPlugin && cmpPlugin.outputs.length > 1 && (
                          <select value={ch.compareOutputKey || cmpPlugin.outputs[0].key} onChange={(e) => updateCond({ compareOutputKey: e.target.value })} className="rounded border border-[#243554] bg-[#070B14] px-1.5 py-1 font-mono text-[#38BDF8]">
                            {cmpPlugin.outputs.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
                          </select>
                        )}
                      </>
                    )}
                  </>
                )
              )}

              <input
                type="number"
                min={0}
                max={50}
                value={ch.offset}
                onChange={(e) => updateCond({ offset: Math.max(0, Number(e.target.value) || 0) })}
                className="w-12 rounded border border-[#243554] bg-[#070B14] px-1.5 py-1 font-mono text-[#94A3B8]"
                title="Bar offset (0 = latest)"
              />

              <button type="button" onClick={() => onUpdate({ ...group, children: group.children.filter((_, i) => i !== idx) })} className="ml-auto p-1 text-[#94A3B8] hover:text-[#F87171]">
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );

  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="space-y-4">
      {/* Honest Registry Counts */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[#1E2D47] bg-[#0D1526] p-3">
          <div className="text-[11px] text-[#94A3B8]">Fully Implemented</div>
          <div className="text-xl font-mono font-semibold text-[#10B981] mt-0.5">{counts.fullyImplemented}</div>
          <div className="text-[10px] text-[#64748B]">+{counts.heuristicStudies} heuristic studies</div>
        </div>
        <div className="rounded-xl border border-[#1E2D47] bg-[#0D1526] p-3">
          <div className="text-[11px] text-[#94A3B8]">Fully Tested</div>
          <div className="text-xl font-mono font-semibold text-[#38BDF8] mt-0.5">{counts.fullyTested}</div>
          <div className="text-[10px] text-[#64748B]">Unit-verified plugins</div>
        </div>
        <div className="rounded-xl border border-[#1E2D47] bg-[#0D1526] p-3">
          <div className="text-[11px] text-[#94A3B8]">Scanner-Compatible</div>
          <div className="text-xl font-mono font-semibold text-[#F8FAFC] mt-0.5">{counts.scannerCompatible}</div>
          <div className="text-[10px] text-[#64748B]">{counts.customUserCount} custom user plugins</div>
        </div>
        <div className="rounded-xl border border-[#1E2D47] bg-[#0D1526] p-3">
          <div className="text-[11px] text-[#94A3B8]">Planned / Unavailable</div>
          <div className="text-xl font-mono font-semibold text-[#F59E0B] mt-0.5">{counts.plannedOrUnavailable}</div>
          <div className="text-[10px] text-[#64748B]">Requires MDP breadth/tick feed</div>
        </div>
      </div>

      {/* Sub-navigation */}
      <div className="flex flex-wrap gap-2 text-xs">
        {([
          ['scanner', 'Universal Scanner', Layers],
          ['registry', 'Indicator Registry (20 Categories)', Blocks],
          ['builder', 'Custom Indicator Builder', FlaskConical],
        ] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border font-medium transition-colors ${
              subTab === key
                ? 'border-[#38BDF8] bg-[#38BDF8]/15 text-[#F8FAFC]'
                : 'border-[#1E2D47] bg-[#0D1526] text-[#94A3B8] hover:text-white'
            }`}
          >
            <Icon className="w-3.5 h-3.5" />
            <span>{label}</span>
          </button>
        ))}
      </div>

      {/* SUBTAB 1: UNIVERSAL SCANNER */}
      {subTab === 'scanner' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[#1E2D47] bg-[#0D1526] p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <select value={timeframe} onChange={(e) => setTimeframe(e.target.value as ScannerTimeframe)} className="rounded-lg border border-[#243554] bg-[#070B14] px-2.5 py-1.5 font-mono text-[#E6EDF7]">
                  {(Object.keys(TIMEFRAME_SUPPORT) as ScannerTimeframe[]).map((tf) => (
                    <option key={tf} value={tf} disabled={!TIMEFRAME_SUPPORT[tf].supported}>
                      {TIMEFRAME_SUPPORT[tf].label} {!TIMEFRAME_SUPPORT[tf].supported ? '(MDP required)' : ''}
                    </option>
                  ))}
                </select>
                <select value={scope} onChange={(e) => setScope(e.target.value as typeof scope)} className="rounded-lg border border-[#243554] bg-[#070B14] px-2.5 py-1.5 text-[#E6EDF7]">
                  <option value="all">All Active Stocks ({stocks.length})</option>
                  <option value="sector">Selected Sector</option>
                  <option value="symbols">Custom Symbol Group</option>
                </select>
                {scope === 'sector' && (
                  <select value={sectorPick} onChange={(e) => setSectorPick(e.target.value)} className="rounded-lg border border-[#243554] bg-[#070B14] px-2.5 py-1.5 text-[#E6EDF7]">
                    {sectors.map((sec) => <option key={sec} value={sec}>{sec}</option>)}
                  </select>
                )}
                {scope === 'symbols' && (
                  <input value={symbolsText} onChange={(e) => setSymbolsText(e.target.value)} placeholder="NABIL, SCB, NICA" className="rounded-lg border border-[#243554] bg-[#070B14] px-2.5 py-1.5 font-mono text-[#F8FAFC] w-44" />
                )}
              </div>
              <button
                type="button"
                onClick={() => void runUniversalScan()}
                disabled={scanning}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                <span>{scanning ? `Scanning ${pct}%` : 'Run Universal Scan'}</span>
              </button>
            </div>

            {renderGroup(rootGroup, setRootGroup)}

            {scanError && <p className="text-xs text-[#F87171]">{scanError}</p>}
            {(scanning || scanSummary) && (
              <div className="space-y-1">
                <div className="h-1.5 w-full rounded-full bg-[#152036] overflow-hidden">
                  <div className="h-full bg-[#38BDF8] transition-all duration-150" style={{ width: `${scanning ? pct : 100}%` }} />
                </div>
                <div className="text-[11px] font-mono text-[#94A3B8]">
                  {scanning ? `Batch scanning ${progress.done} / ${progress.total} stocks...` : scanSummary}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-xl border border-[#1E2D47] bg-[#0D1526] overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-[#1E2D47] text-xs">
              <label className="inline-flex items-center gap-1.5 text-[#CBD5E1] cursor-pointer">
                <input type="checkbox" checked={onlyMatched} onChange={(e) => setOnlyMatched(e.target.checked)} />
                <span>Matched only</span>
              </label>
              <button type="button" onClick={exportCsv} disabled={visibleRows.length === 0} className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#243554] text-[#CBD5E1] disabled:opacity-40">
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-[#0A1120] text-[#94A3B8] border-b border-[#1E2D47]">
                  <tr>
                    <th className="py-2 px-3">Symbol</th>
                    <th className="py-2 px-3">Sector</th>
                    <th className="py-2 px-3 text-right">LTP</th>
                    <th className="py-2 px-3 text-right">Chg %</th>
                    <th className="py-2 px-3">Status</th>
                    <th className="py-2 px-3">Condition Outputs</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#18243D]">
                  {visibleRows.length === 0 ? (
                    <tr><td colSpan={6} className="py-8 text-center text-[#64748B]">Click Run Universal Scan to evaluate registered plugins across securities.</td></tr>
                  ) : (
                    visibleRows.map((r) => (
                      <tr key={r.stock.symbol} className="hover:bg-[#111A2E]">
                        <td className="py-2 px-3 font-mono font-semibold text-[#38BDF8]">
                          <button type="button" onClick={() => onSelectStock(r.stock.symbol)} className="hover:underline">{r.stock.symbol}</button>
                        </td>
                        <td className="py-2 px-3 text-[#94A3B8]">{r.stock.sector}</td>
                        <td className="py-2 px-3 text-right font-mono tabular-nums text-[#F8FAFC]">{r.ltp.toFixed(2)}</td>
                        <td className="py-2 px-3 text-right"><MetricChange value={r.stock.changePercent} /></td>
                        <td className="py-2 px-3 font-mono text-[11px]">
                          <span className={r.matched ? 'text-[#34D399]' : 'text-[#64748B]'}>{r.matched ? 'MATCH' : 'NO MATCH'}</span>
                        </td>
                        <td className="py-2 px-3">
                          <div className="flex flex-wrap gap-1.5">
                            {r.details.map((d) => (
                              <span key={d.id} className={`text-[10px] font-mono px-1.5 py-0.5 rounded ${d.passed ? 'bg-[#10B981]/15 text-[#34D399]' : 'bg-[#EF4444]/10 text-[#F87171]'}`}>
                                {d.label} ({d.lhs ?? 'n/a'})
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 2: PLUGIN REGISTRY BROWSER */}
      {subTab === 'registry' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <input value={regSearch} onChange={(e) => setRegSearch(e.target.value)} placeholder="Search plugins or formulas..." className="rounded-lg border border-[#243554] bg-[#070B14] px-3 py-1.5 text-[#E6EDF7] w-56" />
            <select value={catFilter} onChange={(e) => setCatFilter(e.target.value as UniversalCategory | 'ALL')} className="rounded-lg border border-[#243554] bg-[#070B14] px-2.5 py-1.5 text-[#CBD5E1]">
              <option value="ALL">All 20 Categories</option>
              {UNIVERSAL_CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
            </select>
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="rounded-lg border border-[#243554] bg-[#070B14] px-2.5 py-1.5 text-[#CBD5E1]">
              <option value="ALL">All Statuses</option>
              <option value="implemented">Fully Implemented</option>
              <option value="heuristic">Heuristic (with confidence)</option>
              <option value="planned">Planned</option>
              <option value="unavailable">Unavailable</option>
              <option value="custom">Custom User Plugins</option>
            </select>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredPlugins.map((pl) => (
              <div key={pl.id} className="rounded-xl border border-[#1E2D47] bg-[#0D1526] p-3.5 space-y-2 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-semibold text-[#F8FAFC]">{pl.name} <span className="font-mono text-[10px] text-[#64748B]">v{pl.version}</span></div>
                    <div className="text-[11px] text-[#94A3B8]">{pl.category} · ID: <span className="font-mono text-[#CBD5E1]">{pl.id}</span></div>
                  </div>
                  <span className={`px-2 py-0.5 rounded font-mono text-[10px] uppercase ${
                    pl.status === 'implemented' ? 'bg-[#10B981]/15 text-[#34D399]' :
                    pl.status === 'heuristic' ? 'bg-[#38BDF8]/15 text-[#38BDF8]' :
                    'bg-[#F59E0B]/15 text-[#FBBF24]'
                  }`}>
                    {pl.status}
                  </span>
                </div>
                <p className="text-[#CBD5E1] text-[11px]">{pl.description}</p>
                <div className="font-mono text-[10px] text-[#38BDF8] bg-[#070B14] rounded px-2 py-1 break-all">{pl.formula}</div>
                <div className="flex flex-wrap gap-3 text-[10px] text-[#94A3B8]">
                  <span>Min Bars: {pl.requiredHistory}</span>
                  <span>Outputs: {pl.outputs.map((o) => o.label).join(', ')}</span>
                  <span>Tested: {pl.tested ? 'Yes' : 'No'}</span>
                </div>
                {(pl.confidenceNote || pl.limitations) && (
                  <p className="text-[10px] text-[#FBBF24] bg-[#F59E0B]/10 rounded px-2 py-1">
                    {pl.confidenceNote ? `${pl.confidenceNote} ` : ''}{pl.limitations || ''}
                  </p>
                )}
                <div className="flex items-center gap-2 pt-1">
                  {pl.scannerCompatible && (pl.status === 'implemented' || pl.status === 'heuristic') && (
                    <button type="button" onClick={() => addPluginToScanner(pl)} className="px-2.5 py-1 rounded bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[11px]">
                      Add to Scanner
                    </button>
                  )}
                  {pl.source === 'custom_user' && (
                    <button
                      type="button"
                      onClick={async () => {
                        indicatorRegistry.unregisterCustom(pl.id);
                        await fetch(`/api/scanner/plugins/custom/${pl.id}`, { method: 'DELETE' }).catch(() => undefined);
                        setRegistryRev((r) => r + 1);
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[#243554] text-[#F87171] text-[11px]"
                    >
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* SUBTAB 3: CUSTOM INDICATOR BUILDER */}
      {subTab === 'builder' && (
        <form onSubmit={handleRegisterCustom} className="rounded-xl border border-[#1E2D47] bg-[#0D1526] p-4 space-y-4 text-xs">
          <div>
            <h3 className="text-sm font-semibold text-[#F8FAFC]">Custom Indicator Builder (Safe Formula DSL)</h3>
            <p className="text-[11px] text-[#94A3B8]">
              Define multi-output custom indicators using parameters, OHLCV series, offsets (e.g. CLOSE[1]), and allowlisted indicator functions. Never uses eval/exec.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input required value={customId} onChange={(e) => setCustomId(e.target.value)} placeholder="Plugin ID (e.g. MY_IND)" className="rounded-lg border border-[#243554] bg-[#070B14] px-3 py-2 font-mono text-[#F8FAFC]" />
            <input required value={customName} onChange={(e) => setCustomName(e.target.value)} placeholder="Display Name" className="rounded-lg border border-[#243554] bg-[#070B14] px-3 py-2 text-[#F8FAFC]" />
            <select value={previewSymbol} onChange={(e) => setPreviewSymbol(e.target.value)} className="rounded-lg border border-[#243554] bg-[#070B14] px-3 py-2 font-mono text-[#E6EDF7]">
              {stocks.map((s) => <option key={s.symbol} value={s.symbol}>Preview on {s.symbol}</option>)}
            </select>
          </div>
          <input value={customDesc} onChange={(e) => setCustomDesc(e.target.value)} placeholder="Description / methodology" className="w-full rounded-lg border border-[#243554] bg-[#070B14] px-3 py-2 text-[#E6EDF7]" />

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-medium text-[#CBD5E1]">Input Parameters</span>
              <button type="button" onClick={() => setCustomParams((p) => [...p, { key: `p${p.length + 1}`, label: `Param ${p.length + 1}`, type: 'number', default: 14, min: 1, max: 300 }])} className="text-[#38BDF8] hover:underline">+ Add Parameter</button>
            </div>
            {customParams.map((prm, i) => (
              <div key={i} className="grid grid-cols-4 gap-2">
                <input value={prm.key} onChange={(e) => { const c = [...customParams]; c[i] = { ...prm, key: e.target.value }; setCustomParams(c); }} placeholder="key" className="rounded border border-[#243554] bg-[#070B14] px-2 py-1.5 font-mono text-[#F8FAFC]" />
                <input value={prm.label} onChange={(e) => { const c = [...customParams]; c[i] = { ...prm, label: e.target.value }; setCustomParams(c); }} placeholder="label" className="rounded border border-[#243554] bg-[#070B14] px-2 py-1.5 text-[#E6EDF7]" />
                <input type="number" value={prm.default} onChange={(e) => { const c = [...customParams]; c[i] = { ...prm, default: Number(e.target.value) || 1 }; setCustomParams(c); }} placeholder="default" className="rounded border border-[#243554] bg-[#070B14] px-2 py-1.5 font-mono text-[#F8FAFC]" />
                <button type="button" onClick={() => setCustomParams((p) => p.filter((_, x) => x !== i))} className="text-[#94A3B8] hover:text-[#F87171] text-left px-2">Remove</button>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-medium text-[#CBD5E1]">Output Series &amp; Safe Formulas</span>
              <button type="button" onClick={() => setCustomOutputs((o) => [...o, { key: `out${o.length + 1}`, label: `Output ${o.length + 1}`, formula: 'CLOSE - EMA(fast)' }])} className="text-[#38BDF8] hover:underline">+ Add Output</button>
            </div>
            {customOutputs.map((out, i) => (
              <div key={i} className="grid grid-cols-1 sm:grid-cols-6 gap-2">
                <input value={out.key} onChange={(e) => { const c = [...customOutputs]; c[i] = { ...out, key: e.target.value }; setCustomOutputs(c); }} placeholder="key" className="rounded border border-[#243554] bg-[#070B14] px-2 py-1.5 font-mono text-[#F8FAFC]" />
                <input value={out.label} onChange={(e) => { const c = [...customOutputs]; c[i] = { ...out, label: e.target.value }; setCustomOutputs(c); }} placeholder="label" className="rounded border border-[#243554] bg-[#070B14] px-2 py-1.5 text-[#E6EDF7]" />
                <input value={out.formula} onChange={(e) => { const c = [...customOutputs]; c[i] = { ...out, formula: e.target.value }; setCustomOutputs(c); }} placeholder="e.g. EMA(fast) - EMA(slow)" className="sm:col-span-3 rounded border border-[#243554] bg-[#070B14] px-2 py-1.5 font-mono text-[#38BDF8]" />
                <button type="button" onClick={() => setCustomOutputs((o) => o.filter((_, x) => x !== i))} className="text-[#94A3B8] hover:text-[#F87171] text-left px-2">Remove</button>
              </div>
            ))}
          </div>

          {builderMsg && (
            <p className={`text-xs ${builderMsg.ok ? 'text-[#34D399]' : 'text-[#F87171]'}`}>{builderMsg.text}</p>
          )}
          <button type="submit" className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-medium">
            Validate, Preview &amp; Register Plugin
          </button>
        </form>
      )}
    </div>
  );
};
