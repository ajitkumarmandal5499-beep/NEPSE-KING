import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Bookmark,
  Briefcase,
  CandlestickChart,
  CreditCard,
  Filter,
  Landmark,
  LayoutDashboard,
  Menu,
  Newspaper,
  Search,
  Settings,
  Shield,
  Sparkles,
  TrendingUp,
  UserCircle,
  Wallet,
  X,
} from 'lucide-react';
import { AuthModal } from './components/AuthModal';
import { BrandLogo } from './components/BrandLogo';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PWAInstallButton } from './components/PWAInstallButton';
import { marketAdapter } from './data/simulatedMarket';
import type {
  CalendarMode,
  DataFeedMode,
  Language,
  NavRoute,
  PaperOrder,
  PaperPosition,
  PriceAlert,
  TradeRecord,
  UserSession,
  Watchlist,
} from './types/market';
import { t, type TranslationKey } from './utils/i18n';
import { calculateTradeFees } from './utils/nepseFees';
import { AdminView } from './views/AdminView';
import { AssistantView } from './views/AssistantView';
import { BrokersView } from './views/BrokersView';
import { DashboardView } from './views/DashboardView';
import { FundamentalsView } from './views/FundamentalsView';
import { IpoView } from './views/IpoView';
import { MarketsView } from './views/MarketsView';
import { NewsLearningView } from './views/NewsLearningView';
import { PaperTradingView } from './views/PaperTradingView';
import { PlansView } from './views/PlansView';
import { PortfolioView } from './views/PortfolioView';
import { ScannerView } from './views/ScannerView';
import { StrategyView } from './views/StrategyView';
import { WatchlistView } from './views/WatchlistView';

const STORAGE_KEYS = {
  trades: 'nepse_pro_trades_v1',
  watchlists: 'nepse_pro_watchlists_v1',
  alerts: 'nepse_pro_alerts_v1',
  paper: 'nepse_pro_paper_v1',
  prefs: 'nepse_pro_prefs_v1',
};

const SEED_TRADES: TradeRecord[] = [
  {
    id: 'seed-1',
    symbol: 'NABIL',
    side: 'BUY',
    quantity: 120,
    price: 518,
    date: '2026-09-14',
    brokerFee: 205.13,
    sebonFee: 9.32,
    dpCharge: 25,
    cgt: 0,
    totalAmount: 62399.45,
  },
  {
    id: 'seed-2',
    symbol: 'CHCL',
    side: 'BUY',
    quantity: 150,
    price: 492,
    date: '2026-10-06',
    brokerFee: 243.54,
    sebonFee: 11.07,
    dpCharge: 25,
    cgt: 0,
    totalAmount: 74079.61,
  },
  {
    id: 'seed-3',
    symbol: 'NTC',
    side: 'BUY',
    quantity: 60,
    price: 874,
    date: '2026-11-02',
    brokerFee: 173.05,
    sebonFee: 7.87,
    dpCharge: 25,
    cgt: 0,
    totalAmount: 52645.92,
  },
];

const SEED_WATCHLISTS: Watchlist[] = [
  { id: 'wl-core', name: 'Core Banking & Hydro', symbols: ['NABIL', 'SCB', 'CHCL', 'NLIC', 'NTC'] },
  { id: 'wl-momentum', name: 'High Beta Watch', symbols: ['SHPC', 'GFCL', 'SHIVM'] },
];

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

interface NavGroup {
  labelKey: TranslationKey;
  items: { route: NavRoute; labelKey: TranslationKey; icon: React.ComponentType<{ className?: string }> }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    labelKey: 'groupMarket',
    items: [
      { route: 'dashboard', labelKey: 'navOverview', icon: LayoutDashboard },
      { route: 'markets', labelKey: 'navMarkets', icon: CandlestickChart },
      { route: 'brokers', labelKey: 'navBrokers', icon: Activity },
      { route: 'ipo', labelKey: 'navIpo', icon: Landmark },
    ],
  },
  {
    labelKey: 'groupAnalytics',
    items: [
      { route: 'fundamentals', labelKey: 'navFundamentals', icon: BarChart3 },
      { route: 'scanner', labelKey: 'navScanner', icon: Filter },
      { route: 'strategies', labelKey: 'navStrategies', icon: TrendingUp },
      { route: 'assistant', labelKey: 'navAssistant', icon: Sparkles },
    ],
  },
  {
    labelKey: 'groupWealth',
    items: [
      { route: 'portfolio', labelKey: 'navPortfolio', icon: Briefcase },
      { route: 'paper', labelKey: 'navPaper', icon: Wallet },
      { route: 'watchlist', labelKey: 'navWatchlist', icon: Bookmark },
    ],
  },
  {
    labelKey: 'groupPlatform',
    items: [
      { route: 'news', labelKey: 'navNews', icon: Newspaper },
      { route: 'plans', labelKey: 'navPlans', icon: CreditCard },
      { route: 'admin', labelKey: 'navAdmin', icon: Settings },
    ],
  },
];

export default function App() {
  const indices = useMemo(() => marketAdapter.getIndices(), []);
  const stocks = useMemo(() => marketAdapter.getStocks(), []);
  const sectors = useMemo(() => marketAdapter.getSectors(), []);
  const announcements = useMemo(() => marketAdapter.getAnnouncements(), []);
  const floorsheet = useMemo(() => marketAdapter.getFloorsheet(), []);
  const brokers = useMemo(() => marketAdapter.getBrokerStats(), []);
  const ipos = useMemo(() => marketAdapter.getIpos(), []);
  const news = useMemo(() => marketAdapter.getNews(), []);
  const glossary = useMemo(() => marketAdapter.getGlossary(), []);

  const savedPrefs = useMemo(
    () => readJson<{ language: Language; calendarMode: CalendarMode }>(STORAGE_KEYS.prefs, {
      language: 'en',
      calendarMode: 'ad',
    }),
    [],
  );

  const [route, setRoute] = useState<NavRoute>('dashboard');
  const [selectedSymbol, setSelectedSymbol] = useState('NABIL');
  const [language, setLanguage] = useState<Language>(savedPrefs.language);
  const [calendarMode, setCalendarMode] = useState<CalendarMode>(savedPrefs.calendarMode);
  const [feedMode, setFeedMode] = useState<DataFeedMode>('simulated');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);

  // Auth session strictly in React memory (never persisted to localStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserSession | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);

  // Local client persistence for user workspace state
  const [trades, setTrades] = useState<TradeRecord[]>(() => readJson(STORAGE_KEYS.trades, SEED_TRADES));
  const [watchlists, setWatchlists] = useState<Watchlist[]>(() =>
    readJson(STORAGE_KEYS.watchlists, SEED_WATCHLISTS),
  );
  const [alerts, setAlerts] = useState<PriceAlert[]>(() =>
    readJson(STORAGE_KEYS.alerts, [
      { id: 'alt-seed', symbol: 'NABIL', condition: 'above', targetValue: 550, active: true, createdAt: '2026-12-20' },
    ]),
  );

  const savedPaper = useMemo(
    () =>
      readJson<{ cash: number; positions: PaperPosition[]; orders: PaperOrder[] }>(STORAGE_KEYS.paper, {
        cash: 1_000_000,
        positions: [],
        orders: [],
      }),
    [],
  );
  const [virtualCash, setVirtualCash] = useState(savedPaper.cash);
  const [paperPositions, setPaperPositions] = useState<PaperPosition[]>(savedPaper.positions);
  const [paperOrders, setPaperOrders] = useState<PaperOrder[]>(savedPaper.orders);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.prefs, JSON.stringify({ language, calendarMode }));
  }, [language, calendarMode]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.trades, JSON.stringify(trades));
  }, [trades]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.watchlists, JSON.stringify(watchlists));
  }, [watchlists]);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.alerts, JSON.stringify(alerts));
  }, [alerts]);

  useEffect(() => {
    localStorage.setItem(
      STORAGE_KEYS.paper,
      JSON.stringify({ cash: virtualCash, positions: paperPositions, orders: paperOrders }),
    );
  }, [virtualCash, paperPositions, paperOrders]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return stocks.slice(0, 6);
    return stocks
      .filter(
        (s) =>
          s.symbol.toLowerCase().includes(q) ||
          s.name.toLowerCase().includes(q) ||
          s.sector.toLowerCase().includes(q),
      )
      .slice(0, 6);
  }, [stocks, searchQuery]);

  const jumpToStock = (sym: string) => {
    setSelectedSymbol(sym);
    setRoute('markets');
    setSearchOpen(false);
    setSearchQuery('');
    setMobileMenuOpen(false);
  };

  const isWatchlisted = useMemo(
    () => watchlists.some((w) => w.symbols.includes(selectedSymbol)),
    [watchlists, selectedSymbol],
  );

  const toggleSymbolInWatchlist = (watchlistId: string, symbol: string) => {
    setWatchlists((prev) =>
      prev.map((w) =>
        w.id === watchlistId
          ? {
              ...w,
              symbols: w.symbols.includes(symbol)
                ? w.symbols.filter((s) => s !== symbol)
                : [...w.symbols, symbol],
            }
          : w,
      ),
    );
  };

  const handleExecutePaperOrder = (order: {
    symbol: string;
    side: 'BUY' | 'SELL';
    orderType: 'MARKET' | 'LIMIT';
    quantity: number;
    price: number;
  }): string | null => {
    const existing = paperPositions.find((p) => p.symbol === order.symbol);
    const fees = calculateTradeFees({
      side: order.side,
      quantity: order.quantity,
      price: order.price,
      waccForSale: existing?.avgPrice ?? 0,
    });

    if (order.side === 'BUY') {
      if (fees.netPayable > virtualCash) {
        return `Insufficient virtual cash. Required NPR ${fees.netPayable.toFixed(0)}.`;
      }
      setVirtualCash((c) => c - fees.netPayable);
      setPaperPositions((prev) => {
        if (!existing) {
          return [...prev, { symbol: order.symbol, quantity: order.quantity, avgPrice: order.price }];
        }
        const totalQty = existing.quantity + order.quantity;
        const avgPrice = (existing.quantity * existing.avgPrice + order.quantity * order.price) / totalQty;
        return prev.map((p) => (p.symbol === order.symbol ? { ...p, quantity: totalQty, avgPrice } : p));
      });
    } else {
      if (!existing || existing.quantity < order.quantity) {
        return `Insufficient ${order.symbol} units held for simulated sale.`;
      }
      setVirtualCash((c) => c + fees.netPayable);
      setPaperPositions((prev) => {
        const rem = existing.quantity - order.quantity;
        if (rem <= 0) return prev.filter((p) => p.symbol !== order.symbol);
        return prev.map((p) => (p.symbol === order.symbol ? { ...p, quantity: rem } : p));
      });
    }

    setPaperOrders((prev) => [
      {
        id: `po-${Date.now()}`,
        symbol: order.symbol,
        side: order.side,
        orderType: order.orderType,
        quantity: order.quantity,
        price: order.price,
        fees: fees.totalCharges,
        cgt: fees.capitalGainsTax,
        netAmount: fees.netPayable,
        status: 'FILLED',
        timestamp: new Date().toISOString(),
      },
      ...prev,
    ]);
    return null;
  };

  const handleLogout = async () => {
    if (authToken) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${authToken}` },
      }).catch(() => undefined);
    }
    setAuthToken(null);
    setCurrentUser(null);
  };

  const activeNavTitle = useMemo(() => {
    for (const g of NAV_GROUPS) {
      const found = g.items.find((i) => i.route === route);
      if (found) return t(language, found.labelKey);
    }
    return t(language, 'navOverview');
  }, [route, language]);

  const SidebarContent = (
    <div className="flex flex-col h-full">
      <div className="h-14 px-5 flex items-center justify-between border-b border-[#1E2D47] shrink-0">
        <button
          type="button"
          onClick={() => {
            setRoute('dashboard');
            setMobileMenuOpen(false);
          }}
          className="text-left"
        >
          <BrandLogo />
        </button>
        <button
          type="button"
          onClick={() => setMobileMenuOpen(false)}
          className="lg:hidden p-1.5 rounded-md text-[#94A3B8] hover:text-white"
          aria-label="Close navigation menu"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Primary navigation">
        {NAV_GROUPS.map((group) => (
          <div key={group.labelKey}>
            <div className="px-2.5 mb-1.5 text-[11px] font-medium text-[#64748B]">
              {t(language, group.labelKey)}
            </div>
            <div className="space-y-0.5">
              {group.items.map(({ route: r, labelKey, icon: Icon }) => {
                const active = route === r;
                return (
                  <button
                    key={r}
                    type="button"
                    onClick={() => {
                      setRoute(r);
                      setMobileMenuOpen(false);
                    }}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] whitespace-nowrap transition-colors ${
                      active
                        ? 'bg-[#1A2742] text-[#F8FAFC] font-medium'
                        : 'text-[#94A3B8] hover:bg-[#152036] hover:text-[#E6EDF7]'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#38BDF8]' : 'text-[#64748B]'}`} />
                    <span className="truncate">{t(language, labelKey)}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Language & Calendar toggles */}
      <div className="p-3 border-t border-[#1E2D47] space-y-2.5 shrink-0">
        <div className="grid grid-cols-2 gap-1.5 text-xs">
          <button
            type="button"
            onClick={() => setLanguage((l) => (l === 'en' ? 'ne' : 'en'))}
            className="py-1.5 px-2 rounded-md border border-[#243554] bg-[#0E1628] text-[#CBD5E1] hover:border-[#38BDF8]/60 whitespace-nowrap"
          >
            {language === 'en' ? 'EN / नेपाली' : 'नेपाली / EN'}
          </button>
          <button
            type="button"
            onClick={() => setCalendarMode((c) => (c === 'ad' ? 'bs' : 'ad'))}
            className="py-1.5 px-2 rounded-md border border-[#243554] bg-[#0E1628] text-[#CBD5E1] hover:border-[#38BDF8]/60 font-mono whitespace-nowrap"
          >
            {calendarMode === 'ad' ? 'AD / BS' : 'BS / AD'}
          </button>
        </div>
        <div className="flex items-start gap-1.5 px-1 text-[10px] leading-snug text-[#64748B]">
          <Shield className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#10B981]/80" />
          <span>{t(language, 'riskDisclosure')}</span>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#0B1120] text-[#E6EDF7] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 border-r border-[#1E2D47] bg-[#0E1628] z-30">
        {SidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/65" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative w-64 max-w-[82vw] bg-[#0E1628] border-r border-[#1E2D47] h-full z-10">
            {SidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 lg:pl-60 flex flex-col min-w-0">
        {/* Clean Single-Row Header */}
        <header className="sticky top-0 z-20 h-14 bg-[#0B1120]/95 backdrop-blur-sm border-b border-[#1E2D47] px-4 lg:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-[#94A3B8] hover:text-white"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <h1 className="text-sm sm:text-base font-semibold text-[#F1F5F9] truncate">
              {activeNavTitle}
            </h1>
          </div>

          {/* Search dropdown */}
          <div className="relative hidden md:block w-full max-w-xs">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onBlur={() => setTimeout(() => setSearchOpen(false), 160)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              placeholder={t(language, 'searchPlaceholder')}
              className="w-full rounded-lg border border-[#1E2D47] bg-[#111A2E] pl-9 pr-3 py-1.5 text-xs text-[#F1F5F9] placeholder-[#64748B]"
            />
            {searchOpen && (
              <div className="absolute top-full mt-1 left-0 right-0 rounded-lg border border-[#243554] bg-[#111A2E] overflow-hidden shadow-lg z-40">
                {searchResults.length === 0 ? (
                  <div className="px-3 py-2 text-xs text-[#94A3B8]">No matching symbol</div>
                ) : (
                  searchResults.map((s) => (
                    <button
                      key={s.symbol}
                      type="button"
                      onMouseDown={() => jumpToStock(s.symbol)}
                      className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-[#1A2742] text-xs"
                    >
                      <span>
                        <strong className="font-mono text-[#F8FAFC] mr-2">{s.symbol}</strong>
                        <span className="text-[#94A3B8] truncate">{s.name}</span>
                      </span>
                      <span className="font-mono tabular-nums text-[#CBD5E1]">{s.ltp.toFixed(1)}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#243554] bg-[#111A2E] hover:border-[#38BDF8]/60 text-xs font-medium text-[#E6EDF7] whitespace-nowrap shrink-0 transition-colors"
            >
              <UserCircle className="w-4 h-4 text-[#38BDF8]" />
              <span>{currentUser ? currentUser.name.split(' ')[0] : t(language, 'signIn')}</span>
            </button>
          </div>
        </header>

        {/* Main Viewport */}
        <main className="flex-1 px-4 lg:px-6 py-5 pb-20 lg:pb-8 max-w-[1440px] w-full mx-auto">
          <div className="mb-4 text-[11px] text-[#94A3B8] flex flex-wrap items-center justify-between gap-2">
            <span>
              {feedMode === 'offline' ? t(language, 'offlineNotice') : t(language, 'simulatedNotice')}
            </span>
            <span className="font-mono text-[#64748B]">
              {calendarMode === 'bs' ? 'Bikram Sambat (BS)' : 'Gregorian (AD)'}
            </span>
          </div>

          {route === 'dashboard' && (
            <DashboardView
              indices={indices}
              stocks={stocks}
              sectors={sectors}
              announcements={announcements}
              language={language}
              calendarMode={calendarMode}
              feedMode={feedMode}
              onSelectStock={jumpToStock}
            />
          )}

          {route === 'markets' && (
            <MarketsView
              stocks={stocks}
              selectedSymbol={selectedSymbol}
              onSelectSymbol={setSelectedSymbol}
              announcements={announcements}
              language={language}
              calendarMode={calendarMode}
              isWatchlisted={isWatchlisted}
              onToggleWatchlist={(sym) => {
                if (watchlists[0]) toggleSymbolInWatchlist(watchlists[0].id, sym);
              }}
              onAskAi={(sym) => {
                setSelectedSymbol(sym);
                setRoute('assistant');
              }}
              onQuickTrade={(sym) => {
                setSelectedSymbol(sym);
                setRoute('paper');
              }}
            />
          )}

          {route === 'fundamentals' && (
            <FundamentalsView
              stocks={stocks}
              selectedSymbol={selectedSymbol}
              onSelectSymbol={setSelectedSymbol}
              calendarMode={calendarMode}
              language={language}
            />
          )}

          {route === 'scanner' && <ScannerView stocks={stocks} onSelectStock={jumpToStock} />}

          {route === 'strategies' && (
            <StrategyView
              stocks={stocks}
              selectedSymbol={selectedSymbol}
              calendarMode={calendarMode}
              language={language}
            />
          )}

          {route === 'portfolio' && (
            <PortfolioView
              stocks={stocks}
              trades={trades}
              onAddTrade={(tr) => setTrades((prev) => [tr, ...prev])}
              onImportTrades={(imp) => setTrades((prev) => [...imp, ...prev])}
              onDeleteTrade={(id) => setTrades((prev) => prev.filter((tr) => tr.id !== id))}
              calendarMode={calendarMode}
              language={language}
              onSelectStock={jumpToStock}
            />
          )}

          {route === 'brokers' && (
            <BrokersView brokers={brokers} floorsheet={floorsheet} onSelectStock={jumpToStock} />
          )}

          {route === 'ipo' && <IpoView ipos={ipos} calendarMode={calendarMode} language={language} />}

          {route === 'watchlist' && (
            <WatchlistView
              stocks={stocks}
              watchlists={watchlists}
              onCreateWatchlist={(name) =>
                setWatchlists((prev) => [...prev, { id: `wl-${Date.now()}`, name, symbols: [] }])
              }
              onDeleteWatchlist={(id) => setWatchlists((prev) => prev.filter((w) => w.id !== id))}
              onToggleSymbol={toggleSymbolInWatchlist}
              alerts={alerts}
              onAddAlert={(a) => setAlerts((prev) => [a, ...prev])}
              onDeleteAlert={(id) => setAlerts((prev) => prev.filter((a) => a.id !== id))}
              onSelectStock={jumpToStock}
            />
          )}

          {route === 'paper' && (
            <PaperTradingView
              stocks={stocks}
              selectedSymbol={selectedSymbol}
              virtualCash={virtualCash}
              positions={paperPositions}
              orders={paperOrders}
              onExecuteOrder={handleExecutePaperOrder}
              onResetAccount={() => {
                setVirtualCash(1_000_000);
                setPaperPositions([]);
                setPaperOrders([]);
              }}
            />
          )}

          {route === 'assistant' && (
            <AssistantView
              stocks={stocks}
              selectedSymbol={selectedSymbol}
              onSelectSymbol={setSelectedSymbol}
              trades={trades}
              language={language}
              authToken={authToken}
            />
          )}

          {route === 'news' && (
            <NewsLearningView
              news={news}
              glossary={glossary}
              calendarMode={calendarMode}
              language={language}
              onSelectStock={jumpToStock}
            />
          )}

          {route === 'plans' && <PlansView />}

          {route === 'admin' && (
            <AdminView
              feedMode={feedMode}
              onChangeFeedMode={setFeedMode}
              authToken={authToken}
              currentUser={currentUser}
              onOpenAuth={() => setAuthModalOpen(true)}
            />
          )}
        </main>

        {/* Compact Mobile Bottom Navigation (<= 56px, well within 15% mobile height cap) */}
        <nav
          aria-label="Mobile quick navigation"
          className="lg:hidden fixed bottom-0 inset-x-0 h-14 bg-[#0E1628]/95 backdrop-blur-sm border-t border-[#1E2D47] grid grid-cols-5 z-20"
        >
          {(
            [
              ['dashboard', 'Home', LayoutDashboard],
              ['markets', 'Charts', CandlestickChart],
              ['scanner', 'Scan', Filter],
              ['portfolio', 'Portfolio', Briefcase],
              ['paper', 'Paper', Wallet],
            ] as const
          ).map(([r, label, Icon]) => {
            const active = route === r;
            return (
              <button
                key={r}
                type="button"
                onClick={() => setRoute(r)}
                className={`flex flex-col items-center justify-center gap-0.5 text-[10px] ${
                  active ? 'text-[#38BDF8]' : 'text-[#94A3B8]'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        currentUser={currentUser}
        onLogout={handleLogout}
        onAuthenticated={(token, user) => {
          setAuthToken(token);
          setCurrentUser(user);
        }}
      />
      <OfflineIndicator />
    </div>
  );
}
