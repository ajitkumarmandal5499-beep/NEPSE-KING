export type Language = 'en' | 'ne';
export type CalendarMode = 'ad' | 'bs';
export type DataFeedMode = 'simulated' | 'delayed' | 'offline';
export type UserRole = 'investor' | 'analyst' | 'admin';

export interface OhlcBar {
  time: string; // YYYY-MM-DD for daily/weekly/monthly or unix string/number
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface QuarterlyResult {
  quarter: string;
  revenue: number; // NPR millions
  netProfit: number; // NPR millions
  eps: number;
}

export interface DividendRecord {
  fiscalYear: string;
  bonusPercent: number;
  cashPercent: number;
  totalPercent: number;
  bookCloseDate: string; // AD YYYY-MM-DD
}

export interface Fundamentals {
  eps: number;
  peRatio: number;
  pbRatio: number;
  bvps: number;
  roe: number;
  roa: number;
  dividendYield: number;
  debtToEquity: number;
  paidUpCapital: number; // NPR billions
  marketCap: number; // NPR billions
  revenueQuarterly: number; // NPR millions
  netProfitQuarterly: number; // NPR millions
  quarters: QuarterlyResult[];
  dividends: DividendRecord[];
}

export interface StockSecurity {
  symbol: string;
  name: string;
  nameNe: string;
  sector: string;
  sectorNe: string;
  ltp: number;
  open: number;
  high: number;
  low: number;
  prevClose: number;
  change: number;
  changePercent: number;
  volume: number;
  avgVolume: number;
  turnover: number; // NPR
  high52w: number;
  low52w: number;
  sharesOutstanding: number; // millions
  listedDate: string;
  website: string;
  description: string;
  fundamentals: Fundamentals;
  history: OhlcBar[];
  dataTag: 'SIMULATED';
}

export interface MarketIndex {
  id: string;
  name: string;
  nameNe: string;
  value: number;
  change: number;
  changePercent: number;
  turnover: number;
  volume: number;
  history: OhlcBar[];
}

export interface SectorSummary {
  sector: string;
  sectorNe: string;
  indexValue: number;
  changePercent: number;
  turnover: number; // NPR
  advancers: number;
  decliners: number;
  unchanged: number;
  topSymbol: string;
}

export interface AnnouncementItem {
  id: string;
  symbol: string;
  title: string;
  category: 'Dividend' | 'AGM' | 'Earnings' | 'Rights' | 'Regulatory' | 'IPO';
  date: string; // AD YYYY-MM-DD
  summary: string;
}

export interface FloorsheetRow {
  id: string;
  symbol: string;
  buyerBroker: number;
  sellerBroker: number;
  quantity: number;
  rate: number;
  amount: number;
  time: string;
}

export interface BrokerStat {
  brokerId: number;
  name: string;
  buyTurnover: number;
  sellTurnover: number;
  netTurnover: number;
  buyVolume: number;
  sellVolume: number;
  netVolume: number;
  topBought: string;
  topSold: string;
}

export interface IpoItem {
  id: string;
  symbol: string;
  companyName: string;
  sector: string;
  type: 'IPO' | 'FPO' | 'Right Share' | 'Auction';
  issueUnits: number;
  pricePerUnit: number;
  openDate: string;
  closeDate: string;
  issueManager: string;
  status: 'Open' | 'Upcoming' | 'Closed';
  rating?: string;
}

export interface TradeRecord {
  id: string;
  symbol: string;
  side: 'BUY' | 'SELL' | 'BONUS' | 'RIGHT';
  quantity: number;
  price: number;
  date: string; // YYYY-MM-DD
  brokerFee: number;
  sebonFee: number;
  dpCharge: number;
  cgt: number;
  totalAmount: number; // net cash impact
  holdingPeriod?: 'short' | 'long';
  notes?: string;
}

export interface HoldingSummary {
  symbol: string;
  name: string;
  sector: string;
  quantity: number;
  wacc: number;
  ltp: number;
  invested: number;
  currentValue: number;
  unrealizedPnl: number;
  unrealizedPnlPercent: number;
  weightPercent: number;
}

export interface Watchlist {
  id: string;
  name: string;
  symbols: string[];
}

export interface PriceAlert {
  id: string;
  symbol: string;
  condition: 'above' | 'below' | 'volume_spike';
  targetValue: number;
  active: boolean;
  createdAt: string;
  triggered?: boolean;
}

export interface PaperOrder {
  id: string;
  symbol: string;
  side: 'BUY' | 'SELL';
  orderType: 'MARKET' | 'LIMIT';
  quantity: number;
  price: number;
  fees: number;
  cgt: number;
  netAmount: number;
  status: 'FILLED' | 'PENDING' | 'CANCELLED';
  timestamp: string;
}

export interface PaperPosition {
  symbol: string;
  quantity: number;
  avgPrice: number;
}

export interface StrategyConfig {
  id: string;
  type: 'ema_crossover' | 'rsi_reversion' | 'momentum_breakout';
  symbol: string;
  initialCapital: number;
  stopLossPercent: number;
  targetPercent: number;
  includeFees: boolean;
  fastPeriod: number;
  slowPeriod: number;
  rsiBuy: number;
  rsiSell: number;
}

export interface BacktestTrade {
  entryDate: string;
  exitDate: string;
  entryPrice: number;
  exitPrice: number;
  shares: number;
  pnl: number;
  pnlPercent: number;
  reason: 'Target' | 'Stop Loss' | 'Signal' | 'End of Period';
}

export interface BacktestResult {
  finalEquity: number;
  totalReturnPercent: number;
  maxDrawdownPercent: number;
  winRatePercent: number;
  totalTrades: number;
  profitFactor: number;
  equityCurve: { time: string; value: number }[];
  trades: BacktestTrade[];
}

export interface NewsArticle {
  id: string;
  title: string;
  source: string;
  category: 'Market' | 'Economy' | 'Policy' | 'Corporate' | 'Hydropower';
  date: string;
  readTime: string;
  summary: string;
  relatedSymbols: string[];
}

export interface GlossaryItem {
  term: string;
  termNe: string;
  category: string;
  definition: string;
}

export interface UserSession {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  plan: 'Free' | 'Pro' | 'Premium';
  verified: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actor: string;
  action: string;
  resource: string;
  outcome: 'Allowed' | 'Denied' | 'Updated';
}

export type NavRoute =
  | 'dashboard'
  | 'markets'
  | 'fundamentals'
  | 'scanner'
  | 'strategies'
  | 'portfolio'
  | 'brokers'
  | 'ipo'
  | 'watchlist'
  | 'paper'
  | 'assistant'
  | 'news'
  | 'plans'
  | 'admin';

export interface MarketDataProvider {
  providerName: string;
  mode: DataFeedMode;
  getIndices(): MarketIndex[];
  getStocks(): StockSecurity[];
  getStockBySymbol(symbol: string): StockSecurity | undefined;
  getSectors(): SectorSummary[];
  getAnnouncements(): AnnouncementItem[];
  getFloorsheet(): FloorsheetRow[];
  getBrokerStats(): BrokerStat[];
  getIpos(): IpoItem[];
  getNews(): NewsArticle[];
  getGlossary(): GlossaryItem[];
}
