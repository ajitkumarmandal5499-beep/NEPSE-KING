import type { Express, Request, Response } from 'express';
import crypto from 'node:crypto';
import { z } from 'zod';
import { marketAdapter } from '../src/data/simulatedMarket.ts';
import type {
  DataAvailabilityStatus,
  ScannerAlertEvent,
  ScannerAlertRule,
  ScannerDefinition,
  ScannerGroup,
  ScannerRunHistoryItem,
  ScannerTimeframe,
  ScheduledScanJob,
} from '../src/types/scanner.ts';
import { compileGroupToRuleAst, compileSafeExpression } from '../src/utils/expressionParser.ts';
import {
  INDICATOR_CATALOG,
  SecurityIndicatorContext,
} from '../src/utils/scannerIndicators.ts';
import { indicatorRegistry } from '../src/utils/indicatorRegistry.ts';
import {
  PREBUILT_SCANNERS,
  TIMEFRAME_SUPPORT,
  normalizeExternalScannerJson,
  resampleForScanner,
  runHistoricalScannerBacktest,
  runScannerOverStocks,
} from '../src/utils/scannerEngine.ts';

const savedScanners = new Map<string, ScannerDefinition>();
const scanHistory: ScannerRunHistoryItem[] = [];
const alertRules = new Map<string, ScannerAlertRule>();
const alertEvents: ScannerAlertEvent[] = [];
const dedupKeys = new Set<string>();
const scheduledJobs = new Map<string, ScheduledScanJob>();

// Simple TTL cache for computed scan responses to avoid redundant full-universe recalculations
const scanCache = new Map<string, { expiresAt: number; payload: unknown }>();

function getDataStatus(): DataAvailabilityStatus {
  return process.env.NEPSE_DATA_PROVIDER_URL && process.env.NEPSE_DATA_PROVIDER_API_KEY
    ? 'LIVE'
    : 'DEMO';
}

const scannerRunSchema = z.object({
  definition: z.object({
    id: z.string().max(80).default('custom'),
    name: z.string().min(1).max(120).default('Custom Scan'),
    description: z.string().max(300).default(''),
    category: z.enum([
      'custom', 'technical', 'fundamental', 'candlestick', 'volume', 'breakout', 'trend', 'momentum',
    ]).default('custom'),
    mode: z.enum(['builder', 'expression']).default('builder'),
    expression: z.string().max(1000).default('RSI(14) < 50'),
    timeframe: z.enum(['1m', '5m', '15m', '30m', '1h', '1D', '1W', '1M']).default('1D'),
    rootGroup: z.any(),
    universe: z.object({
      scope: z.enum(['all', 'sectors', 'symbols', 'watchlist']).default('all'),
      sectors: z.array(z.string()).default([]),
      symbols: z.array(z.string()).default([]),
      watchlistId: z.string().optional(),
      minPrice: z.number().optional(),
      maxPrice: z.number().optional(),
      minMarketCapB: z.number().optional(),
      maxMarketCapB: z.number().optional(),
      minVolume: z.number().optional(),
    }),
  }),
  watchlistSymbols: z.array(z.string()).optional(),
  includeUnmatched: z.boolean().optional(),
  sortBy: z.string().optional(),
  sortDir: z.enum(['asc', 'desc']).optional(),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(5).max(100).default(25),
});

const indicatorsReqSchema = z.object({
  symbol: z.string().min(1).max(16),
  timeframe: z.enum(['1m', '5m', '15m', '30m', '1h', '1D', '1W', '1M']).default('1D'),
  indicators: z.array(z.object({ id: z.string(), period: z.number().int().min(1).max(500).optional() })).min(1).max(20),
});

const backtestReqSchema = z.object({
  symbol: z.string().min(1).max(16),
  expression: z.string().min(1).max(1000),
  holdingBars: z.number().int().min(1).max(60).default(5),
  initialCapital: z.number().min(10000).max(100000000).default(500000),
  includeFees: z.boolean().default(true),
});

const alertCreateSchema = z.object({
  name: z.string().min(2).max(100),
  symbol: z.string().min(1).max(16).default('*'),
  expression: z.string().min(2).max(600),
  timeframe: z.enum(['1D', '1W', '1M']).default('1D'),
  channel: z.enum(['in_app', 'push']).default('in_app'),
});

export function registerScannerRoutes(app: Express) {
  app.get('/api/scanner/meta', (_req: Request, res: Response) => {
    const status = getDataStatus();
    res.json({
      brand: 'NEPSE KING',
      dataStatus: status,
      dataNotice:
        status === 'DEMO'
          ? 'Demo historical fixtures active. Connect a licensed NEPSE data provider via NEPSE_DATA_PROVIDER_URL and NEPSE_DATA_PROVIDER_API_KEY for live scanning.'
          : 'Licensed NEPSE data provider configured.',
      timeframes: TIMEFRAME_SUPPORT,
      indicators: INDICATOR_CATALOG,
      prebuilt: PREBUILT_SCANNERS,
      sectors: [...new Set(marketAdapter.getStocks().map((s) => s.sector))],
    });
  });

  app.post('/api/scanner/run', (req: Request, res: Response) => {
    const parsed = scannerRunSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid scanner request.' });
      return;
    }

    const { definition, watchlistSymbols, includeUnmatched, sortBy, sortDir, page, pageSize } = parsed.data;
    const dataStatus = getDataStatus();
    const cacheKey = crypto
      .createHash('sha256')
      .update(JSON.stringify({ definition, watchlistSymbols, includeUnmatched }))
      .digest('hex');

    let computed: ReturnType<typeof runScannerOverStocks>;
    const cached = scanCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      computed = cached.payload as ReturnType<typeof runScannerOverStocks>;
    } else {
      computed = runScannerOverStocks({
        stocks: marketAdapter.getStocks(),
        definition: definition as ScannerDefinition,
        dataStatus,
        watchlistSymbols,
        includeUnmatched,
      });
      if (computed.error) {
        res.status(400).json({ error: computed.error });
        return;
      }
      scanCache.set(cacheKey, { expiresAt: Date.now() + 15_000, payload: computed });
    }

    const rows = [...computed.rows];
    if (sortBy) {
      const dir = sortDir === 'asc' ? 1 : -1;
      rows.sort((a, b) => {
        const av = (a as unknown as Record<string, unknown>)[sortBy];
        const bv = (b as unknown as Record<string, unknown>)[sortBy];
        if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
        return String(av ?? '').localeCompare(String(bv ?? '')) * dir;
      });
    }

    const totalPages = Math.max(1, Math.ceil(rows.length / pageSize));
    const safePage = Math.min(page, totalPages);
    const paged = rows.slice((safePage - 1) * pageSize, safePage * pageSize);

    const runId = `run-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`;
    const executedAt = new Date().toISOString();

    scanHistory.unshift({
      runId,
      scannerName: definition.name,
      category: definition.category,
      timeframe: definition.timeframe as ScannerTimeframe,
      universeCount: computed.universeCount,
      matchedCount: computed.matchedCount,
      durationMs: computed.durationMs,
      executedAt,
      dataStatus,
      definition: definition as ScannerDefinition,
    });
    if (scanHistory.length > 50) scanHistory.pop();

    res.json({
      runId,
      scannerName: definition.name,
      timeframe: definition.timeframe,
      dataStatus,
      dataNotice:
        dataStatus === 'DEMO'
          ? 'Demo dataset · Results reflect historical fixture candles, not live NEPSE prices.'
          : 'Licensed feed snapshot.',
      executedAt,
      durationMs: computed.durationMs,
      universeCount: computed.universeCount,
      matchedCount: computed.matchedCount,
      page: safePage,
      pageSize,
      totalPages,
      results: paged,
    });
  });

  app.post('/api/scanner/indicators', (req: Request, res: Response) => {
    const parsed = indicatorsReqSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid indicator request.' });
      return;
    }
    const { symbol, timeframe, indicators } = parsed.data;
    if (!TIMEFRAME_SUPPORT[timeframe].supported) {
      res.status(400).json({ error: `Timeframe ${timeframe} is unavailable without a licensed intraday feed.` });
      return;
    }
    const stock = marketAdapter.getStockBySymbol(symbol);
    if (!stock) {
      res.status(404).json({ error: `Symbol ${symbol} not found.` });
      return;
    }
    const bars = resampleForScanner(stock.history, timeframe);
    const ctx = new SecurityIndicatorContext(bars, stock);
    const lastIdx = bars.length - 1;
    const values: Record<string, number | null> = {};
    for (const ind of indicators) {
      const key = ind.period ? `${ind.id}(${ind.period})` : ind.id;
      const v = ctx.getValueAt(ind.id, ind.period, lastIdx);
      values[key] = v !== null ? Number(v.toFixed(4)) : null;
    }
    res.json({
      symbol: stock.symbol,
      timeframe,
      dataStatus: getDataStatus(),
      asOf: bars[lastIdx]?.time,
      values,
      patterns: ctx.getDetectedPatternsAt(lastIdx),
    });
  });

  app.post('/api/scanner/backtest', (req: Request, res: Response) => {
    const parsed = backtestReqSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid backtest parameters.' });
      return;
    }
    const stock = marketAdapter.getStockBySymbol(parsed.data.symbol);
    if (!stock) {
      res.status(404).json({ error: `Symbol ${parsed.data.symbol} not found.` });
      return;
    }
    try {
      const result = runHistoricalScannerBacktest(stock, parsed.data);
      res.json(result);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Backtest failed.' });
    }
  });

  // Saved Scanners CRUD
  app.get('/api/scanner/saved', (_req: Request, res: Response) => {
    res.json({ items: Array.from(savedScanners.values()) });
  });

  app.post('/api/scanner/saved', (req: Request, res: Response) => {
    const body = req.body as Partial<ScannerDefinition>;
    if (!body?.name || typeof body.name !== 'string') {
      res.status(400).json({ error: 'Scanner name is required.' });
      return;
    }
    if (body.mode === 'expression' && body.expression) {
      try {
        compileSafeExpression(body.expression);
      } catch (err: unknown) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid expression.' });
        return;
      }
    }
    const id = body.id && !body.id.startsWith('prebuilt-') ? body.id : `sc-${crypto.randomUUID().slice(0, 8)}`;
    const record: ScannerDefinition = {
      ...(body as ScannerDefinition),
      id,
      isPrebuilt: false,
      shareToken: crypto.randomBytes(6).toString('hex'),
      updatedAt: new Date().toISOString(),
    };
    savedScanners.set(id, record);
    res.status(201).json({ item: record });
  });

  app.delete('/api/scanner/saved/:id', (req: Request, res: Response) => {
    const deleted = savedScanners.delete(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Saved scanner not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.patch('/api/scanner/saved/:id', (req: Request, res: Response) => {
    const existing = savedScanners.get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Saved scanner not found.' });
      return;
    }
    const body = req.body as Partial<ScannerDefinition>;
    if (body.mode === 'expression' && body.expression) {
      try {
        compileSafeExpression(body.expression);
      } catch (err: unknown) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid expression.' });
        return;
      }
    }
    const updated: ScannerDefinition = {
      ...existing,
      ...body,
      id: existing.id,
      name: typeof body.name === 'string' && body.name.trim() ? body.name.trim().slice(0, 120) : existing.name,
      isPrebuilt: false,
      updatedAt: new Date().toISOString(),
    };
    savedScanners.set(existing.id, updated);
    res.json({ item: updated });
  });

  app.post('/api/scanner/saved/:id/duplicate', (req: Request, res: Response) => {
    const existing = savedScanners.get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Saved scanner not found.' });
      return;
    }
    const copyId = `sc-${crypto.randomUUID().slice(0, 8)}`;
    const copy: ScannerDefinition = {
      ...(JSON.parse(JSON.stringify(existing)) as ScannerDefinition),
      id: copyId,
      name: `${existing.name} (Copy)`.slice(0, 120),
      isPrebuilt: false,
      shareToken: crypto.randomBytes(6).toString('hex'),
      updatedAt: new Date().toISOString(),
    };
    savedScanners.set(copyId, copy);
    res.status(201).json({ item: copy });
  });

  app.post('/api/scanner/ast', (req: Request, res: Response) => {
    try {
      const { mode, expression, rootGroup } = req.body as {
        mode?: 'builder' | 'expression';
        expression?: string;
        rootGroup?: ScannerGroup;
      };
      const ast =
        mode === 'expression'
          ? compileSafeExpression(String(expression || '')).ast
          : compileGroupToRuleAst(rootGroup as ScannerGroup);
      res.json({ ok: true, ast });
    } catch (err: unknown) {
      res.status(400).json({ ok: false, error: err instanceof Error ? err.message : 'AST compilation failed.' });
    }
  });

  app.get('/api/scanner/schedules', (_req: Request, res: Response) => {
    res.json({ items: Array.from(scheduledJobs.values()) });
  });

  app.post('/api/scanner/schedules', (req: Request, res: Response) => {
    const schema = z.object({
      scannerId: z.string().min(1),
      scannerName: z.string().min(1).max(120),
      cadence: z.enum(['15m', 'hourly', 'eod_daily', 'weekly']).default('eod_daily'),
      channel: z.enum(['in_app', 'push', 'email']).default('in_app'),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid schedule.' });
      return;
    }
    const nextLabel: Record<string, string> = {
      '15m': 'Every 15 min (MDP market hours)',
      hourly: 'Hourly (MDP market hours)',
      eod_daily: 'Daily 15:15 NPT (post-close)',
      weekly: 'Weekly Thu 15:30 NPT',
    };
    const job: ScheduledScanJob = {
      id: `sch-${crypto.randomUUID().slice(0, 8)}`,
      scannerId: parsed.data.scannerId,
      scannerName: parsed.data.scannerName,
      cadence: parsed.data.cadence,
      channel: parsed.data.channel,
      active: true,
      nextRunLabel: nextLabel[parsed.data.cadence],
      createdAt: new Date().toISOString(),
    };
    scheduledJobs.set(job.id, job);
    res.status(201).json({ item: job });
  });

  app.delete('/api/scanner/schedules/:id', (req: Request, res: Response) => {
    scheduledJobs.delete(req.params.id);
    res.json({ ok: true });
  });

  app.post('/api/scanner/schedules/:id/run', (req: Request, res: Response) => {
    const job = scheduledJobs.get(req.params.id);
    if (!job) {
      res.status(404).json({ error: 'Schedule not found.' });
      return;
    }
    const targetDef =
      savedScanners.get(job.scannerId) ||
      PREBUILT_SCANNERS.find((p) => p.id === job.scannerId);
    if (!targetDef) {
      res.status(404).json({ error: 'Linked scanner definition no longer exists.' });
      return;
    }
    const computed = runScannerOverStocks({
      stocks: marketAdapter.getStocks(),
      definition: targetDef,
      dataStatus: getDataStatus(),
    });
    job.lastRunAt = new Date().toISOString();
    job.lastMatchedCount = computed.matchedCount;
    scheduledJobs.set(job.id, job);
    res.json({ item: job, matchedCount: computed.matchedCount, dataStatus: getDataStatus() });
  });

  app.post('/api/scanner/import', (req: Request, res: Response) => {
    try {
      const normalized = normalizeExternalScannerJson(req.body);
      if (!TIMEFRAME_SUPPORT[normalized.timeframe].supported) {
        res.status(400).json({ error: `Timeframe ${normalized.timeframe} is unavailable without a licensed intraday feed.` });
        return;
      }
      const save = req.query.save === 'true';
      if (save) {
        normalized.shareToken = crypto.randomBytes(6).toString('hex');
        normalized.updatedAt = new Date().toISOString();
        savedScanners.set(normalized.id, normalized);
      }
      const computed = runScannerOverStocks({
        stocks: marketAdapter.getStocks(),
        definition: normalized,
        dataStatus: getDataStatus(),
        includeUnmatched: req.query.includeUnmatched === 'true',
      });
      res.status(save ? 201 : 200).json({
        definition: normalized,
        dataStatus: getDataStatus(),
        universeCount: computed.universeCount,
        matchedCount: computed.matchedCount,
        durationMs: computed.durationMs,
        results: computed.rows,
      });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid scanner JSON.' });
    }
  });

  app.get('/api/scanner/history', (_req: Request, res: Response) => {
    res.json({ items: scanHistory });
  });

  // Alerts CRUD & deduplicated evaluation
  app.get('/api/scanner/alerts', (_req: Request, res: Response) => {
    res.json({ rules: Array.from(alertRules.values()), events: alertEvents });
  });

  app.post('/api/scanner/alerts', (req: Request, res: Response) => {
    const parsed = alertCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid alert definition.' });
      return;
    }
    try {
      compileSafeExpression(parsed.data.expression);
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid alert expression.' });
      return;
    }
    const rule: ScannerAlertRule = {
      id: `alt-${crypto.randomUUID().slice(0, 8)}`,
      name: parsed.data.name,
      symbol: parsed.data.symbol.toUpperCase(),
      expression: parsed.data.expression,
      timeframe: parsed.data.timeframe,
      channel: parsed.data.channel,
      active: true,
      createdAt: new Date().toISOString(),
    };
    alertRules.set(rule.id, rule);
    res.status(201).json({ rule });
  });

  app.delete('/api/scanner/alerts/:id', (req: Request, res: Response) => {
    alertRules.delete(req.params.id);
    res.json({ ok: true });
  });

  app.post('/api/scanner/alerts/evaluate', (_req: Request, res: Response) => {
    const newlyTriggered: ScannerAlertEvent[] = [];
    const stocks = marketAdapter.getStocks();

    for (const rule of alertRules.values()) {
      if (!rule.active) continue;
      let compiled;
      try {
        compiled = compileSafeExpression(rule.expression);
      } catch {
        continue;
      }
      const targets = rule.symbol === '*' ? stocks : stocks.filter((s) => s.symbol === rule.symbol);
      for (const stock of targets) {
        const bars = resampleForScanner(stock.history, rule.timeframe);
        if (!bars.length) continue;
        const ctx = new SecurityIndicatorContext(bars, stock);
        const lastIdx = bars.length - 1;
        const evalRes = compiled.evaluate(ctx, lastIdx);
        if (evalRes.passed) {
          const dedupKey = `${rule.id}:${stock.symbol}:${bars[lastIdx].time}:${rule.expression}`;
          if (!dedupKeys.has(dedupKey)) {
            dedupKeys.add(dedupKey);
            const ev: ScannerAlertEvent = {
              id: `ev-${Date.now()}-${crypto.randomBytes(2).toString('hex')}`,
              alertId: rule.id,
              alertName: rule.name,
              symbol: stock.symbol,
              message: `${stock.symbol} matched "${rule.expression}" on ${bars[lastIdx].time} (${getDataStatus()})`,
              triggeredAt: new Date().toISOString(),
              dedupKey,
              read: false,
            };
            alertEvents.unshift(ev);
            newlyTriggered.push(ev);
            rule.lastTriggeredKey = dedupKey;
          }
        }
      }
    }
    res.json({ triggeredCount: newlyTriggered.length, newlyTriggered, events: alertEvents });
  });

  // Universal Extensible Indicator Plugin Registry endpoints
  app.get('/api/scanner/plugins', (_req: Request, res: Response) => {
    const items = indicatorRegistry.listAll().map((pl) => ({
      id: pl.id,
      name: pl.name,
      category: pl.category,
      description: pl.description,
      formula: pl.formula,
      inputs: pl.inputs,
      parameters: pl.parameters,
      requiredHistory: pl.requiredHistory,
      outputs: pl.outputs,
      supportedTimeframes: pl.supportedTimeframes,
      scannerCompatible: pl.scannerCompatible,
      tested: pl.tested,
      status: pl.status,
      source: pl.source,
      version: pl.version,
      confidenceNote: pl.confidenceNote,
      limitations: pl.limitations,
    }));
    res.json({
      counts: indicatorRegistry.getCounts(),
      plugins: items,
    });
  });

  const customPluginSchema = z.object({
    id: z.string().min(2).max(40),
    name: z.string().min(2).max(100),
    description: z.string().max(300).default(''),
    version: z.string().max(16).default('1.0.0'),
    parameters: z.array(z.object({
      key: z.string().min(1).max(24).regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/),
      label: z.string().min(1).max(40),
      type: z.literal('number').default('number'),
      default: z.number(),
      min: z.number(),
      max: z.number(),
    })).max(8).default([]),
    outputs: z.array(z.object({
      key: z.string().min(1).max(24).regex(/^[a-zA-Z_][a-zA-Z0-9_]*$/),
      label: z.string().min(1).max(40),
      formula: z.string().min(1).max(500),
    })).min(1).max(6),
  });

  app.post('/api/scanner/plugins/custom', (req: Request, res: Response) => {
    const parsed = customPluginSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid custom indicator specification.' });
      return;
    }
    try {
      const registered = indicatorRegistry.registerCustomIndicator(parsed.data);
      res.status(201).json({
        plugin: {
          id: registered.id,
          name: registered.name,
          category: registered.category,
          description: registered.description,
          formula: registered.formula,
          parameters: registered.parameters,
          outputs: registered.outputs,
          status: registered.status,
          source: registered.source,
          version: registered.version,
        },
        counts: indicatorRegistry.getCounts(),
      });
    } catch (err: unknown) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Failed to register custom indicator.' });
    }
  });

  app.delete('/api/scanner/plugins/custom/:id', (req: Request, res: Response) => {
    const ok = indicatorRegistry.unregisterCustom(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Custom indicator not found or cannot delete built-in plugin.' });
      return;
    }
    res.json({ ok: true, counts: indicatorRegistry.getCounts() });
  });
}
