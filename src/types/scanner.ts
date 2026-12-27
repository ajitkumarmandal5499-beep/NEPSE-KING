export type ScannerTimeframe = '1m' | '5m' | '15m' | '30m' | '1h' | '1D' | '1W' | '1M';

export type DataAvailabilityStatus =
  | 'LIVE'
  | 'DELAYED'
  | 'HISTORICAL'
  | 'DEMO'
  | 'STALE'
  | 'UNAVAILABLE';

export type ConditionOperator =
  | 'gt'
  | 'lt'
  | 'eq'
  | 'neq'
  | 'gte'
  | 'lte'
  | 'crosses_above'
  | 'crosses_below'
  | 'between'
  | 'rising'
  | 'falling'
  | 'increasing'
  | 'decreasing';

export interface IndicatorDefinition {
  id: string;
  label: string;
  category:
    | 'Moving Average'
    | 'Trend'
    | 'Momentum'
    | 'Volatility'
    | 'Volume'
    | 'Price Action'
    | 'Candlestick'
    | 'Fundamental';
  defaultPeriod?: number;
  hasPeriod: boolean;
  description: string;
  seriesKey?: string;
}

export interface ScannerCondition {
  id: string;
  kind: 'condition';
  enabled: boolean;
  indicator: string;
  period: number;
  operator: ConditionOperator;
  compareMode: 'value' | 'indicator';
  value: number;
  valueHigh?: number; // used for 'between'
  compareIndicator?: string;
  comparePeriod?: number;
  compareMultiplier?: number;
  timeframe: ScannerTimeframe;
  offset: number; // 0 = latest bar, 1 = previous bar, etc.
}

export interface ScannerGroup {
  id: string;
  kind: 'group';
  logic: 'AND' | 'OR' | 'NOT';
  enabled: boolean;
  children: Array<ScannerCondition | ScannerGroup>;
}

/**
 * Shared validated Rule AST compiled identically from both the Visual Condition Builder
 * and the Safe Formula Code Editor. Executed by the single backend/shared engine.
 */
export type RuleAstNode =
  | { kind: 'num'; value: number }
  | { kind: 'var'; name: string; offset: number }
  | { kind: 'call'; name: string; args: RuleAstNode[]; argIdent?: string; offset: number }
  | { kind: 'unary'; op: '-' | 'NOT'; expr: RuleAstNode }
  | { kind: 'bin'; op: string; left: RuleAstNode; right: RuleAstNode }
  | { kind: 'between'; expr: RuleAstNode; low: number; high: number }
  | { kind: 'trend'; op: 'RISING' | 'FALLING'; expr: RuleAstNode }
  | { kind: 'bool'; value: boolean };

export interface ScheduledScanJob {
  id: string;
  scannerId: string;
  scannerName: string;
  cadence: '15m' | 'hourly' | 'eod_daily' | 'weekly';
  channel: 'in_app' | 'push' | 'email';
  active: boolean;
  lastRunAt?: string;
  lastMatchedCount?: number;
  nextRunLabel: string;
  createdAt: string;
}

export interface ScannerUniverseFilter {
  scope: 'all' | 'sectors' | 'symbols' | 'watchlist';
  sectors: string[];
  symbols: string[];
  watchlistId?: string;
  minPrice?: number;
  maxPrice?: number;
  minMarketCapB?: number;
  maxMarketCapB?: number;
  minVolume?: number;
}

export interface ScannerDefinition {
  id: string;
  name: string;
  description: string;
  category:
    | 'custom'
    | 'technical'
    | 'fundamental'
    | 'candlestick'
    | 'volume'
    | 'breakout'
    | 'trend'
    | 'momentum';
  mode: 'builder' | 'expression';
  rootGroup: ScannerGroup;
  expression: string;
  timeframe: ScannerTimeframe;
  universe: ScannerUniverseFilter;
  isPrebuilt?: boolean;
  shareToken?: string;
  updatedAt?: string;
}

export interface ConditionEvalDetail {
  id: string;
  label: string;
  passed: boolean;
  lhs: number | null;
  rhs: number | null;
  note?: string;
}

export interface ScannerResultRow {
  symbol: string;
  name: string;
  sector: string;
  ltp: number;
  prevClose: number;
  change: number;
  changePercent: number;
  volume: number;
  relativeVolume: number;
  turnover: number;
  marketCapB: number;
  rsi14: number | null;
  macdLine: number | null;
  macdSignal: number | null;
  ema20: number | null;
  sma50: number | null;
  supertrendDir: number | null;
  patterns: string[];
  eps: number;
  pe: number;
  pb: number;
  roe: number;
  matched: boolean;
  passedCount: number;
  totalCount: number;
  details: ConditionEvalDetail[];
  dataStatus: DataAvailabilityStatus;
}

export interface ScannerRunResponse {
  runId: string;
  scannerName: string;
  timeframe: ScannerTimeframe;
  dataStatus: DataAvailabilityStatus;
  dataNotice: string;
  executedAt: string;
  durationMs: number;
  universeCount: number;
  matchedCount: number;
  totalPages: number;
  page: number;
  pageSize: number;
  results: ScannerResultRow[];
  error?: string;
}

export interface ScannerRunHistoryItem {
  runId: string;
  scannerName: string;
  category: string;
  timeframe: ScannerTimeframe;
  universeCount: number;
  matchedCount: number;
  durationMs: number;
  executedAt: string;
  dataStatus: DataAvailabilityStatus;
  definition: ScannerDefinition;
}

export interface ScannerAlertRule {
  id: string;
  name: string;
  symbol: string; // specific symbol or '*' for scanner alert
  expression: string;
  timeframe: ScannerTimeframe;
  channel: 'in_app' | 'push';
  active: boolean;
  createdAt: string;
  lastTriggeredKey?: string;
}

export interface ScannerAlertEvent {
  id: string;
  alertId: string;
  alertName: string;
  symbol: string;
  message: string;
  triggeredAt: string;
  dedupKey: string;
  read: boolean;
}

export interface ScannerBacktestConfig {
  symbol: string;
  expression: string;
  holdingBars: number;
  initialCapital: number;
  includeFees: boolean;
}

export interface ScannerBacktestTrade {
  signalDate: string;
  entryDate: string;
  exitDate: string;
  entryPrice: number;
  exitPrice: number;
  returnPct: number;
  pnlNpr: number;
}

export interface ScannerBacktestResult {
  symbol: string;
  expression: string;
  holdingBars: number;
  signalCount: number;
  winRatePct: number;
  avgReturnPct: number;
  totalReturnPct: number;
  maxDrawdownPct: number;
  profitFactor: number;
  finalEquity: number;
  equityCurve: { time: string; value: number }[];
  trades: ScannerBacktestTrade[];
  disclaimer: string;
}
