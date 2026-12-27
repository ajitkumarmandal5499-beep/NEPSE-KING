import React from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import type {
  ConditionOperator,
  ScannerCondition,
  ScannerGroup,
  ScannerTimeframe,
} from '../types/scanner';
import { TIMEFRAME_SUPPORT } from '../utils/scannerEngine';
import { INDICATOR_CATALOG } from '../utils/scannerIndicators';

const OPERATORS: Array<{ value: ConditionOperator; label: string }> = [
  { value: 'gt', label: '>' },
  { value: 'lt', label: '<' },
  { value: 'gte', label: '>=' },
  { value: 'lte', label: '<=' },
  { value: 'eq', label: '==' },
  { value: 'neq', label: '!=' },
  { value: 'crosses_above', label: 'Crosses Above' },
  { value: 'crosses_below', label: 'Crosses Below' },
  { value: 'between', label: 'Between' },
  { value: 'rising', label: 'Rising' },
  { value: 'falling', label: 'Falling' },
  { value: 'increasing', label: 'Increasing' },
  { value: 'decreasing', label: 'Decreasing' },
];

const UNARY_OPS = new Set<ConditionOperator>(['rising', 'falling', 'increasing', 'decreasing']);

const CATEGORIES = Array.from(new Set(INDICATOR_CATALOG.map((i) => i.category)));

function makeId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 9999)}`;
}

function createDefaultCondition(): ScannerCondition {
  return {
    id: makeId('c'),
    kind: 'condition',
    enabled: true,
    indicator: 'RSI',
    period: 14,
    operator: 'lt',
    compareMode: 'value',
    value: 35,
    timeframe: '1D',
    offset: 0,
  };
}

function createDefaultGroup(): ScannerGroup {
  return {
    id: makeId('g'),
    kind: 'group',
    logic: 'OR',
    enabled: true,
    children: [createDefaultCondition()],
  };
}

interface ConditionBuilderProps {
  group: ScannerGroup;
  onChange: (next: ScannerGroup) => void;
  depth?: number;
  onDeleteGroup?: () => void;
}

export const ConditionBuilder: React.FC<ConditionBuilderProps> = ({
  group,
  onChange,
  depth = 0,
  onDeleteGroup,
}) => {
  const updateChild = (idx: number, nextChild: ScannerCondition | ScannerGroup) => {
    const next = [...group.children];
    next[idx] = nextChild;
    onChange({ ...group, children: next });
  };

  const duplicateChild = (idx: number) => {
    const target = group.children[idx];
    const cloned = JSON.parse(JSON.stringify(target)) as ScannerCondition | ScannerGroup;
    cloned.id = makeId(target.kind === 'group' ? 'g' : 'c');
    const next = [...group.children];
    next.splice(idx + 1, 0, cloned);
    onChange({ ...group, children: next });
  };

  const deleteChild = (idx: number) => {
    onChange({ ...group, children: group.children.filter((_, i) => i !== idx) });
  };

  return (
    <div
      className={`rounded-xl border border-[#1E2D47] ${
        depth === 0 ? 'bg-[#0E1628] p-4' : 'bg-[#111A2E] p-3'
      } space-y-3`}
    >
      {/* Group Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs">
          <div className="inline-flex rounded-lg border border-[#243554] bg-[#0B1120] p-0.5">
            {(['AND', 'OR', 'NOT'] as const).map((logic) => (
              <button
                key={logic}
                type="button"
                onClick={() => onChange({ ...group, logic })}
                className={`px-2.5 py-1 rounded-md font-mono font-medium transition-colors ${
                  group.logic === logic
                    ? logic === 'NOT'
                      ? 'bg-[#DC2626] text-white'
                      : 'bg-[#2563EB] text-white'
                    : 'text-[#94A3B8] hover:text-[#E6EDF7]'
                }`}
              >
                {logic}
              </button>
            ))}
          </div>
          <span className="text-[#94A3B8]">
            {depth === 0 ? 'Match conditions' : 'Nested group'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => onChange({ ...group, children: [...group.children, createDefaultCondition()] })}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#243554] bg-[#152036] text-[#E6EDF7] hover:border-[#38BDF8]/60 whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Condition</span>
          </button>
          {depth < 8 && (
            <button
              type="button"
              onClick={() => onChange({ ...group, children: [...group.children, createDefaultGroup()] })}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#243554] bg-[#152036] text-[#CBD5E1] hover:border-[#38BDF8]/60 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Group</span>
            </button>
          )}
          {onDeleteGroup && (
            <button
              type="button"
              onClick={onDeleteGroup}
              className="p-1.5 rounded-md text-[#94A3B8] hover:text-[#F87171]"
              aria-label="Remove nested group"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Children */}
      <div className="space-y-2.5">
        {group.children.length === 0 ? (
          <div className="text-xs text-[#64748B] py-2">
            No conditions in this group — matches all securities in universe.
          </div>
        ) : (
          group.children.map((child, idx) => {
            if (child.kind === 'group') {
              return (
                <ConditionBuilder
                  key={child.id}
                  group={child}
                  depth={depth + 1}
                  onChange={(nextGroup) => updateChild(idx, nextGroup)}
                  onDeleteGroup={() => deleteChild(idx)}
                />
              );
            }

            const def = INDICATOR_CATALOG.find((i) => i.id === child.indicator);
            const rhsDef = INDICATOR_CATALOG.find((i) => i.id === child.compareIndicator);
            const isUnary = UNARY_OPS.has(child.operator);

            return (
              <div
                key={child.id}
                className={`rounded-lg border border-[#1E2D47] bg-[#111A2E] p-2.5 flex flex-wrap items-center gap-2 text-xs ${
                  child.enabled ? '' : 'opacity-50'
                }`}
              >
                <input
                  type="checkbox"
                  checked={child.enabled}
                  onChange={(e) => updateChild(idx, { ...child, enabled: e.target.checked })}
                  aria-label="Enable condition"
                  className="rounded border-[#243554]"
                />

                {/* Indicator */}
                <select
                  value={child.indicator}
                  onChange={(e) => {
                    const nextDef = INDICATOR_CATALOG.find((i) => i.id === e.target.value);
                    updateChild(idx, {
                      ...child,
                      indicator: e.target.value,
                      period: nextDef?.hasPeriod ? nextDef.defaultPeriod ?? 14 : 0,
                    });
                  }}
                  aria-label="Indicator"
                  className="rounded-md border border-[#243554] bg-[#0B1120] px-2 py-1.5 text-[#F1F5F9] max-w-[165px]"
                >
                  {CATEGORIES.map((cat) => (
                    <optgroup key={cat} label={cat}>
                      {INDICATOR_CATALOG.filter((i) => i.category === cat).map((ind) => (
                        <option key={ind.id} value={ind.id}>
                          {ind.label}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>

                {/* Period */}
                {def?.hasPeriod && (
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={child.period}
                    onChange={(e) => updateChild(idx, { ...child, period: Number(e.target.value) || 1 })}
                    className="w-16 rounded-md border border-[#243554] bg-[#0B1120] px-2 py-1.5 font-mono text-[#F8FAFC]"
                    title="Indicator period"
                    aria-label="Indicator period"
                  />
                )}

                {/* Operator */}
                <select
                  value={child.operator}
                  onChange={(e) => updateChild(idx, { ...child, operator: e.target.value as ConditionOperator })}
                  aria-label="Operator"
                  className="rounded-md border border-[#243554] bg-[#0B1120] px-2 py-1.5 text-[#38BDF8]"
                >
                  {OPERATORS.map((op) => (
                    <option key={op.value} value={op.value}>
                      {op.label}
                    </option>
                  ))}
                </select>

                {/* Comparison Target */}
                {!isUnary && (
                  <>
                    <select
                      value={child.compareMode}
                      onChange={(e) =>
                        updateChild(idx, {
                          ...child,
                          compareMode: e.target.value as 'value' | 'indicator',
                          compareIndicator: child.compareIndicator || 'EMA',
                          comparePeriod: child.comparePeriod ?? 20,
                          compareMultiplier: child.compareMultiplier ?? 1,
                        })
                      }
                      aria-label="Comparison type"
                      className="rounded-md border border-[#243554] bg-[#0B1120] px-2 py-1.5 text-[#CBD5E1]"
                    >
                      <option value="value">Value</option>
                      <option value="indicator">Indicator</option>
                    </select>

                    {child.compareMode === 'value' ? (
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          step="any"
                          value={child.value}
                          onChange={(e) => updateChild(idx, { ...child, value: Number(e.target.value) || 0 })}
                          className="w-20 rounded-md border border-[#243554] bg-[#0B1120] px-2 py-1.5 font-mono text-[#F8FAFC]"
                          aria-label="Comparison value"
                        />
                        {child.operator === 'between' && (
                          <input
                            type="number"
                            step="any"
                            value={child.valueHigh ?? child.value}
                            onChange={(e) => updateChild(idx, { ...child, valueHigh: Number(e.target.value) || 0 })}
                            className="w-20 rounded-md border border-[#243554] bg-[#0B1120] px-2 py-1.5 font-mono text-[#F8FAFC]"
                            aria-label="Upper bound value"
                          />
                        )}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1">
                        <select
                          value={child.compareIndicator || 'EMA'}
                          onChange={(e) => {
                            const nd = INDICATOR_CATALOG.find((i) => i.id === e.target.value);
                            updateChild(idx, {
                              ...child,
                              compareIndicator: e.target.value,
                              comparePeriod: nd?.hasPeriod ? nd.defaultPeriod ?? 20 : 0,
                            });
                          }}
                          aria-label="Comparison indicator"
                          className="rounded-md border border-[#243554] bg-[#0B1120] px-2 py-1.5 text-[#F1F5F9] max-w-[145px]"
                        >
                          {CATEGORIES.map((cat) => (
                            <optgroup key={cat} label={cat}>
                              {INDICATOR_CATALOG.filter((i) => i.category === cat).map((ind) => (
                                <option key={ind.id} value={ind.id}>
                                  {ind.label}
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </select>
                        {rhsDef?.hasPeriod && (
                          <input
                            type="number"
                            min={1}
                            max={500}
                            value={child.comparePeriod ?? 20}
                            onChange={(e) =>
                              updateChild(idx, { ...child, comparePeriod: Number(e.target.value) || 1 })
                            }
                            className="w-14 rounded-md border border-[#243554] bg-[#0B1120] px-2 py-1.5 font-mono text-[#F8FAFC]"
                            aria-label="Comparison period"
                          />
                        )}
                        <input
                          type="number"
                          step="0.1"
                          value={child.compareMultiplier ?? 1}
                          onChange={(e) =>
                            updateChild(idx, { ...child, compareMultiplier: Number(e.target.value) || 1 })
                          }
                          className="w-14 rounded-md border border-[#243554] bg-[#0B1120] px-2 py-1.5 font-mono text-[#CBD5E1]"
                          title="Multiplier (e.g. 2 for 2x volume)"
                          aria-label="Multiplier"
                        />
                      </div>
                    )}
                  </>
                )}

                {/* Timeframe */}
                <select
                  value={child.timeframe}
                  onChange={(e) => updateChild(idx, { ...child, timeframe: e.target.value as ScannerTimeframe })}
                  aria-label="Condition timeframe"
                  className="rounded-md border border-[#243554] bg-[#0B1120] px-2 py-1.5 font-mono text-[#94A3B8]"
                >
                  {(Object.keys(TIMEFRAME_SUPPORT) as ScannerTimeframe[]).map((tf) => (
                    <option key={tf} value={tf} disabled={!TIMEFRAME_SUPPORT[tf].supported}>
                      {tf}
                      {TIMEFRAME_SUPPORT[tf].supported ? '' : ' (N/A)'}
                    </option>
                  ))}
                </select>

                {/* Candle offset */}
                <input
                  type="number"
                  min={0}
                  max={50}
                  value={child.offset}
                  onChange={(e) => updateChild(idx, { ...child, offset: Math.max(0, Number(e.target.value) || 0) })}
                  className="w-14 rounded-md border border-[#243554] bg-[#0B1120] px-2 py-1.5 font-mono text-[#94A3B8]"
                  title="Candle offset (0 = latest)"
                  aria-label="Candle offset"
                />

                <div className="ml-auto flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => duplicateChild(idx)}
                    className="p-1.5 text-[#94A3B8] hover:text-[#38BDF8]"
                    title="Duplicate condition"
                    aria-label="Duplicate condition"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => deleteChild(idx)}
                    className="p-1.5 text-[#94A3B8] hover:text-[#F87171]"
                    title="Delete condition"
                    aria-label="Delete condition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
