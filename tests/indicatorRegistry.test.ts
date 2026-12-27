import test from 'node:test';
import assert from 'node:assert/strict';
import type { OhlcBar } from '../src/types/market';
import {
  UNIVERSAL_CATEGORIES,
  evaluateUniversalGroup,
  indicatorRegistry,
  type UniversalGroup,
} from '../src/utils/indicatorRegistry';

function makeBars(count: number, start = 100, step = 1.2, vol = 2500): OhlcBar[] {
  return Array.from({ length: count }, (_, i) => {
    const wave = Math.sin(i / 4) * 5;
    const close = Math.max(10, start + i * step + wave);
    const open = close - step * 0.4;
    return {
      time: `2025-02-${String((i % 28) + 1).padStart(2, '0')}`,
      open,
      high: Math.max(open, close) + 3,
      low: Math.min(open, close) - 3,
      close,
      volume: vol + (i % 5) * 300,
    };
  });
}

test('Every scanner-compatible indicator plugin executes cleanly and returns expected outputs', () => {
  const bars = makeBars(80);
  const compatible = indicatorRegistry.listScannerCompatible();
  assert.ok(compatible.length >= 30);

  for (const plugin of compatible) {
    const params: Record<string, number> = {};
    for (const prm of plugin.parameters) params[prm.key] = prm.default;

    assert.equal(plugin.validateParams(params).valid, true, `Default params failed for ${plugin.id}`);
    const out = plugin.compute(bars, params);
    for (const o of plugin.outputs) {
      assert.ok(Array.isArray(out[o.key]), `Missing output ${o.key} on ${plugin.id}`);
      assert.equal(out[o.key].length, bars.length, `Length mismatch on ${plugin.id}.${o.key}`);
      const last = out[o.key][bars.length - 1];
      if (last !== null) {
        assert.ok(Number.isFinite(last), `Non-finite output on ${plugin.id}.${o.key}`);
      }
    }
  }
});

test('Parameter validation, empty bars, zero volume, and insufficient history handled safely', () => {
  const rsi = indicatorRegistry.get('RSI')!;
  assert.equal(rsi.validateParams({ period: -1 }).valid, false);
  assert.equal(rsi.validateParams({ period: 14 }).valid, true);

  const empty = rsi.compute([], { period: 14 });
  assert.equal(empty.value.length, 0);

  const shortBars = makeBars(5);
  const fib = indicatorRegistry.get('FIB_RETRACE')!;
  assert.equal(fib.compute(shortBars, { period: 50 }).fib_618[4], null);

  const zeroVolBars = makeBars(40).map((b) => ({ ...b, volume: 0 }));
  const vp = indicatorRegistry.get('VOL_PROFILE')!;
  assert.equal(vp.compute(zeroVolBars, { period: 30 }).poc[39], null);
  const rvol = indicatorRegistry.get('RVOL')!;
  assert.equal(rvol.compute(zeroVolBars, { period: 20 }).value[39], null);
});

test('Registry covers all 20 requested categories and reports honest separate counts', () => {
  assert.equal(UNIVERSAL_CATEGORIES.length, 20);
  const counts = indicatorRegistry.getCounts();
  assert.ok(counts.fullyImplemented > 0);
  assert.ok(counts.heuristicStudies > 0);
  assert.ok(counts.fullyTested > 0);
  assert.ok(counts.scannerCompatible > 0);
  assert.ok(counts.plannedOrUnavailable > 0);
  assert.equal(
    counts.fullyImplemented + counts.heuristicStudies + counts.plannedOrUnavailable,
    counts.totalRegistered,
  );
  // Planned breadth plugin must NOT be marked scanner-compatible
  const advDec = indicatorRegistry.get('ADV_DEC_LINE')!;
  assert.equal(advDec.scannerCompatible, false);
  assert.equal(advDec.tested, false);
});

test('Custom multi-output indicator DSL registers safely, rejects eval, and works in scanner', () => {
  assert.throws(() =>
    indicatorRegistry.registerCustomIndicator({
      id: 'BAD_EVAL',
      name: 'Unsafe',
      description: '',
      parameters: [],
      outputs: [{ key: 'x', label: 'X', formula: 'eval("1+1")' }],
    }),
  );

  const custom = indicatorRegistry.registerCustomIndicator({
    id: 'TEST_SPREAD',
    name: 'Test EMA Spread',
    description: 'Fast minus slow EMA',
    parameters: [
      { key: 'fast', label: 'Fast', type: 'number', default: 5, min: 2, max: 100 },
      { key: 'slow', label: 'Slow', type: 'number', default: 15, min: 3, max: 200 },
    ],
    outputs: [
      { key: 'spread', label: 'Spread', formula: 'EMA(fast) - EMA(slow)' },
      { key: 'ratio', label: 'Ratio', formula: 'EMA(fast) / EMA(slow)' },
    ],
  });

  const bars = makeBars(50, 100, 2);
  const res = custom.compute(bars, { fast: 5, slow: 15 });
  assert.ok((res.spread[49] ?? 0) > 0);
  assert.ok((res.ratio[49] ?? 0) > 1);

  const group: UniversalGroup = {
    id: 'ug-test',
    kind: 'group',
    logic: 'AND',
    enabled: true,
    children: [
      {
        id: 'uc1',
        kind: 'condition',
        enabled: true,
        pluginId: 'TEST_SPREAD',
        outputKey: 'spread',
        params: { fast: 5, slow: 15 },
        operator: 'gt',
        compareMode: 'value',
        value: 0,
        offset: 0,
      },
      {
        id: 'uc2',
        kind: 'condition',
        enabled: true,
        pluginId: 'RSI',
        outputKey: 'value',
        params: { period: 14 },
        operator: 'outside',
        compareMode: 'value',
        value: 30,
        valueHigh: 50,
        offset: 0,
      },
    ],
  };

  const ev = evaluateUniversalGroup(group, bars, 49);
  assert.equal(ev.passed, true);
  assert.equal(indicatorRegistry.unregisterCustom('TEST_SPREAD'), true);
});
