import type {
  AnnouncementItem,
  BrokerStat,
  FloorsheetRow,
  GlossaryItem,
  IpoItem,
  MarketDataProvider,
  MarketIndex,
  NewsArticle,
  OhlcBar,
  SectorSummary,
  StockSecurity,
} from '../types/market';

function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function generateTradingDates(count: number, endDateStr = '2026-12-24'): string[] {
  const dates: string[] = [];
  const d = new Date(`${endDateStr}T00:00:00Z`);
  while (dates.length < count) {
    const day = d.getUTCDay();
    // NEPSE trades Sunday (0) through Thursday (4)
    if (day !== 5 && day !== 6) {
      dates.push(d.toISOString().slice(0, 10));
    }
    d.setUTCDate(d.getUTCDate() - 1);
  }
  return dates.reverse();
}

const TRADING_DATES = generateTradingDates(260);

function generateOhlcSeries(basePrice: number, seed: number, volatility: number, drift = 0.0004): OhlcBar[] {
  const rand = seededRandom(seed);
  const bars: OhlcBar[] = [];
  let price = basePrice * 0.86;

  for (let i = 0; i < TRADING_DATES.length; i++) {
    const shock = (rand() - 0.485) * volatility;
    const open = price;
    const close = Math.max(10, open * (1 + shock + drift));
    const spread = Math.max(open, close) * (0.006 + rand() * volatility * 0.65);
    const high = Math.max(open, close) + spread * rand();
    const low = Math.max(5, Math.min(open, close) - spread * rand());
    const volume = Math.round(8000 + rand() * 85000);
    bars.push({
      time: TRADING_DATES[i],
      open: Number(open.toFixed(2)),
      high: Number(high.toFixed(2)),
      low: Number(low.toFixed(2)),
      close: Number(close.toFixed(2)),
      volume,
    });
    price = close;
  }

  // Scale series gently so final close aligns with declared fixture reference price
  const last = bars[bars.length - 1].close || 1;
  const factor = basePrice / last;
  return bars.map((b) => ({
    ...b,
    open: Number((b.open * factor).toFixed(2)),
    high: Number((b.high * factor).toFixed(2)),
    low: Number((b.low * factor).toFixed(2)),
    close: Number((b.close * factor).toFixed(2)),
  }));
}

interface StockSeedSpec {
  symbol: string;
  name: string;
  nameNe: string;
  sector: string;
  sectorNe: string;
  refPrice: number;
  volatility: number;
  seed: number;
  eps: number;
  bvps: number;
  roe: number;
  roa: number;
  divYield: number;
  debtToEq: number;
  paidUpBillion: number;
  sharesM: number;
  website: string;
  description: string;
}

const STOCK_SPECS: StockSeedSpec[] = [
  {
    symbol: 'NABIL',
    name: 'Nabil Bank Limited',
    nameNe: 'नबिल बैंक लिमिटेड',
    sector: 'Commercial Banks',
    sectorNe: 'वाणिज्य बैंक',
    refPrice: 542,
    volatility: 0.022,
    seed: 101,
    eps: 26.4,
    bvps: 218.5,
    roe: 12.1,
    roa: 1.45,
    divYield: 2.8,
    debtToEq: 0.85,
    paidUpBillion: 27.06,
    sharesM: 270.6,
    website: 'https://www.nabilbank.com',
    description: 'Illustrative fixture profile for Commercial Banking sector analysis and WACC simulation.',
  },
  {
    symbol: 'SCB',
    name: 'Standard Chartered Bank Nepal',
    nameNe: 'स्ट्यान्डर्ड चार्टर्ड बैंक नेपाल',
    sector: 'Commercial Banks',
    sectorNe: 'वाणिज्य बैंक',
    refPrice: 618,
    volatility: 0.018,
    seed: 102,
    eps: 34.8,
    bvps: 232.1,
    roe: 15.0,
    roa: 1.98,
    divYield: 3.1,
    debtToEq: 0.62,
    paidUpBillion: 9.43,
    sharesM: 94.3,
    website: 'https://www.sc.com/np',
    description: 'Illustrative fixture profile representing a low-leverage commercial banking institution.',
  },
  {
    symbol: 'GBIME',
    name: 'Global IME Bank Limited',
    nameNe: 'ग्लोबल आइएमई बैंक लिमिटेड',
    sector: 'Commercial Banks',
    sectorNe: 'वाणिज्य बैंक',
    refPrice: 236,
    volatility: 0.024,
    seed: 103,
    eps: 18.2,
    bvps: 172.4,
    roe: 10.6,
    roa: 1.12,
    divYield: 2.3,
    debtToEq: 0.94,
    paidUpBillion: 36.12,
    sharesM: 361.2,
    website: 'https://www.globalimebank.com',
    description: 'Illustrative fixture profile representing a large-cap branch network commercial bank.',
  },
  {
    symbol: 'EBL',
    name: 'Everest Bank Limited',
    nameNe: 'एभरेष्ट बैंक लिमिटेड',
    sector: 'Commercial Banks',
    sectorNe: 'वाणिज्य बैंक',
    refPrice: 644,
    volatility: 0.021,
    seed: 104,
    eps: 31.6,
    bvps: 241.0,
    roe: 13.1,
    roa: 1.61,
    divYield: 2.4,
    debtToEq: 0.72,
    paidUpBillion: 11.76,
    sharesM: 117.6,
    website: 'https://www.everestbankltd.com',
    description: 'Illustrative fixture profile for banking valuation comparison and dividend yield analysis.',
  },
  {
    symbol: 'CHCL',
    name: 'Chilime Hydropower Company',
    nameNe: 'चिलिमे जलविद्युत कम्पनी',
    sector: 'Hydropower',
    sectorNe: 'जलविद्युत',
    refPrice: 518,
    volatility: 0.032,
    seed: 201,
    eps: 11.8,
    bvps: 146.3,
    roe: 8.1,
    roa: 5.4,
    divYield: 1.9,
    debtToEq: 0.41,
    paidUpBillion: 7.98,
    sharesM: 79.8,
    website: 'https://www.chilime.com.np',
    description: 'Illustrative fixture profile for hydropower generation and subsidy subsidiary tracking.',
  },
  {
    symbol: 'SHPC',
    name: 'Sanima Mai Hydropower',
    nameNe: 'सानिमा माई हाइड्रोपावर',
    sector: 'Hydropower',
    sectorNe: 'जलविद्युत',
    refPrice: 446,
    volatility: 0.035,
    seed: 202,
    eps: 14.5,
    bvps: 134.8,
    roe: 10.8,
    roa: 6.2,
    divYield: 2.1,
    debtToEq: 0.55,
    paidUpBillion: 3.39,
    sharesM: 33.9,
    website: 'https://www.sanima.com.np',
    description: 'Illustrative fixture profile representing a mid-cap hydropower operator.',
  },
  {
    symbol: 'UPPER',
    name: 'Upper Tamakoshi Hydropower',
    nameNe: 'माथिल्लो तामाकोशी जलविद्युत',
    sector: 'Hydropower',
    sectorNe: 'जलविद्युत',
    refPrice: 214,
    volatility: 0.038,
    seed: 203,
    eps: -4.2,
    bvps: 88.4,
    roe: -4.7,
    roa: -0.9,
    divYield: 0,
    debtToEq: 2.84,
    paidUpBillion: 21.18,
    sharesM: 211.8,
    website: 'https://www.utkhpl.org.np',
    description: 'Illustrative fixture profile for testing leveraged utility debt-to-equity risk metrics.',
  },
  {
    symbol: 'NLIC',
    name: 'Nepal Life Insurance',
    nameNe: 'नेपाल लाइफ इन्स्योरेन्स',
    sector: 'Life Insurance',
    sectorNe: 'जीवन बीमा',
    refPrice: 765,
    volatility: 0.025,
    seed: 301,
    eps: 22.4,
    bvps: 194.2,
    roe: 11.5,
    roa: 2.1,
    divYield: 1.8,
    debtToEq: 0.18,
    paidUpBillion: 8.21,
    sharesM: 82.1,
    website: 'https://www.nepallife.com.np',
    description: 'Illustrative fixture profile representing the Life Insurance sector.',
  },
  {
    symbol: 'LICN',
    name: 'Life Insurance Corporation Nepal',
    nameNe: 'लाइफ इन्स्योरेन्स कर्पोरेशन नेपाल',
    sector: 'Life Insurance',
    sectorNe: 'जीवन बीमा',
    refPrice: 1290,
    volatility: 0.029,
    seed: 302,
    eps: 28.9,
    bvps: 256.4,
    roe: 11.3,
    roa: 1.8,
    divYield: 1.2,
    debtToEq: 0.14,
    paidUpBillion: 2.65,
    sharesM: 26.5,
    website: 'https://www.licnepal.com.np',
    description: 'Illustrative fixture profile for higher-price insurance securities and volatility tests.',
  },
  {
    symbol: 'SICL',
    name: 'Shikhar Insurance Company',
    nameNe: 'शिखर इन्स्योरेन्स कम्पनी',
    sector: 'Non-Life Insurance',
    sectorNe: 'निर्जीवन बीमा',
    refPrice: 812,
    volatility: 0.026,
    seed: 303,
    eps: 24.1,
    bvps: 205.7,
    roe: 11.7,
    roa: 4.3,
    divYield: 1.6,
    debtToEq: 0.21,
    paidUpBillion: 2.65,
    sharesM: 26.5,
    website: 'https://www.shikharinsurance.com',
    description: 'Illustrative fixture profile for non-life general insurance comparisons.',
  },
  {
    symbol: 'CBBL',
    name: 'Chhimek Laghubitta Bittiya Sanstha',
    nameNe: 'छिमेक लघुवित्त वित्तीय संस्था',
    sector: 'Microfinance',
    sectorNe: 'लघुवित्त',
    refPrice: 985,
    volatility: 0.027,
    seed: 401,
    eps: 42.5,
    bvps: 248.0,
    roe: 17.1,
    roa: 2.8,
    divYield: 2.5,
    debtToEq: 3.1,
    paidUpBillion: 2.97,
    sharesM: 29.7,
    website: 'https://www.chhimekbank.org',
    description: 'Illustrative fixture profile for microfinance ROE and dividend consistency screening.',
  },
  {
    symbol: 'NUBL',
    name: 'Nirdhan Utthan Laghubitta',
    nameNe: 'निर्धन उत्थान लघुवित्त',
    sector: 'Microfinance',
    sectorNe: 'लघुवित्त',
    refPrice: 678,
    volatility: 0.031,
    seed: 402,
    eps: 21.3,
    bvps: 212.9,
    roe: 10.0,
    roa: 1.6,
    divYield: 1.5,
    debtToEq: 3.4,
    paidUpBillion: 2.61,
    sharesM: 26.1,
    website: 'https://www.nirdhan.com.np',
    description: 'Illustrative fixture profile for microfinance margin recovery analysis.',
  },
  {
    symbol: 'SHL',
    name: 'Soaltee Hotel Limited',
    nameNe: 'सोल्टी होटल लिमिटेड',
    sector: 'Hotels & Tourism',
    sectorNe: 'होटल तथा पर्यटन',
    refPrice: 492,
    volatility: 0.03,
    seed: 501,
    eps: 9.8,
    bvps: 42.6,
    roe: 23.0,
    roa: 11.4,
    divYield: 2.2,
    debtToEq: 0.25,
    paidUpBillion: 0.92,
    sharesM: 92.8,
    website: 'https://www.soaltee.com',
    description: 'Illustrative fixture profile representing hospitality and tourism demand trends.',
  },
  {
    symbol: 'SHIVM',
    name: 'Shivam Cements Limited',
    nameNe: 'शिवम् सिमेन्ट्स लिमिटेड',
    sector: 'Manufacturing',
    sectorNe: 'उत्पादन तथा प्रशोधन',
    refPrice: 576,
    volatility: 0.034,
    seed: 601,
    eps: 16.4,
    bvps: 196.2,
    roe: 8.4,
    roa: 4.9,
    divYield: 1.9,
    debtToEq: 0.38,
    paidUpBillion: 5.03,
    sharesM: 50.3,
    website: 'https://www.shivamcement.com',
    description: 'Illustrative fixture profile representing manufacturing and infrastructure cement output.',
  },
  {
    symbol: 'NTC',
    name: 'Nepal Telecom',
    nameNe: 'नेपाल दूरसञ्चार कम्पनी',
    sector: 'Others',
    sectorNe: 'अन्य',
    refPrice: 896,
    volatility: 0.016,
    seed: 701,
    eps: 44.2,
    bvps: 518.4,
    roe: 8.5,
    roa: 6.1,
    divYield: 4.5,
    debtToEq: 0.04,
    paidUpBillion: 18.0,
    sharesM: 180.0,
    website: 'https://www.ntc.net.np',
    description: 'Illustrative fixture profile for low-beta high-dividend telecom analysis.',
  },
  {
    symbol: 'CIT',
    name: 'Citizen Investment Trust',
    nameNe: 'नागरिक लगानी कोष',
    sector: 'Investment',
    sectorNe: 'लगानी',
    refPrice: 2045,
    volatility: 0.025,
    seed: 801,
    eps: 32.1,
    bvps: 312.8,
    roe: 10.3,
    roa: 5.8,
    divYield: 1.1,
    debtToEq: 0.08,
    paidUpBillion: 5.31,
    sharesM: 53.1,
    website: 'https://www.nlk.org.np',
    description: 'Illustrative fixture profile for institutional fund management comparison.',
  },
  {
    symbol: 'MNBBL',
    name: 'Muktinath Bikas Bank',
    nameNe: 'मुक्तिनाथ विकास बैंक',
    sector: 'Development Banks',
    sectorNe: 'विकास बैंक',
    refPrice: 398,
    volatility: 0.026,
    seed: 901,
    eps: 20.5,
    bvps: 158.9,
    roe: 12.9,
    roa: 1.32,
    divYield: 2.0,
    debtToEq: 0.88,
    paidUpBillion: 7.05,
    sharesM: 70.5,
    website: 'https://www.muktinathbank.com.np',
    description: 'Illustrative fixture profile representing national-level development banks.',
  },
  {
    symbol: 'GFCL',
    name: 'Goodwill Finance Limited',
    nameNe: 'गुडविल फाइनान्स लिमिटेड',
    sector: 'Finance',
    sectorNe: 'वित्त',
    refPrice: 632,
    volatility: 0.044,
    seed: 951,
    eps: 13.7,
    bvps: 164.2,
    roe: 8.3,
    roa: 1.05,
    divYield: 1.0,
    debtToEq: 0.92,
    paidUpBillion: 0.95,
    sharesM: 9.5,
    website: 'https://www.goodwillfinance.com.np',
    description: 'Illustrative fixture profile for higher-beta finance company volatility testing.',
  },
];

function buildStocks(): StockSecurity[] {
  return STOCK_SPECS.map((spec) => {
    const history = generateOhlcSeries(spec.refPrice, spec.seed, spec.volatility);
    const last = history[history.length - 1];
    const prev = history[history.length - 2] ?? last;
    const rand = seededRandom(spec.seed + 77);
    const change = Number((last.close - prev.close).toFixed(2));
    const changePercent = Number(((change / (prev.close || 1)) * 100).toFixed(2));
    const high52w = Math.max(...history.map((b) => b.high));
    const low52w = Math.min(...history.map((b) => b.low));
    const avgVolume = Math.round(history.slice(-20).reduce((s, b) => s + b.volume, 0) / 20);
    const peRatio = spec.eps > 0 ? Number((last.close / spec.eps).toFixed(1)) : 0;
    const pbRatio = Number((last.close / spec.bvps).toFixed(2));
    const marketCap = Number(((last.close * spec.sharesM) / 1000).toFixed(2));

    const baseRev = Math.max(400, Math.round(spec.paidUpBillion * 160 * (0.85 + rand() * 0.4)));
    const baseNp = Math.round((spec.eps * spec.sharesM) / 4);
    const quarters = ['Q1 FY81', 'Q2 FY81', 'Q3 FY81', 'Q4 FY81', 'Q1 FY82'].map((q, idx) => ({
      quarter: q,
      revenue: Math.round(baseRev * (0.9 + idx * 0.04 + (rand() - 0.5) * 0.08)),
      netProfit: Math.round(baseNp * (0.82 + idx * 0.06 + (rand() - 0.5) * 0.14)),
      eps: Number((spec.eps * (0.86 + idx * 0.04)).toFixed(2)),
    }));

    const dividends = [
      {
        fiscalYear: 'FY 2081/82',
        bonusPercent: Math.round(spec.divYield * 2.2),
        cashPercent: Number((spec.divYield * 1.4).toFixed(1)),
        totalPercent: Number((Math.round(spec.divYield * 2.2) + spec.divYield * 1.4).toFixed(1)),
        bookCloseDate: '2025-11-18',
      },
      {
        fiscalYear: 'FY 2080/81',
        bonusPercent: Math.round(spec.divYield * 2.6),
        cashPercent: Number((spec.divYield * 1.1).toFixed(1)),
        totalPercent: Number((Math.round(spec.divYield * 2.6) + spec.divYield * 1.1).toFixed(1)),
        bookCloseDate: '2024-11-24',
      },
      {
        fiscalYear: 'FY 2079/80',
        bonusPercent: Math.round(spec.divYield * 1.9),
        cashPercent: Number((spec.divYield * 1.6).toFixed(1)),
        totalPercent: Number((Math.round(spec.divYield * 1.9) + spec.divYield * 1.6).toFixed(1)),
        bookCloseDate: '2023-12-03',
      },
    ];

    return {
      symbol: spec.symbol,
      name: spec.name,
      nameNe: spec.nameNe,
      sector: spec.sector,
      sectorNe: spec.sectorNe,
      ltp: last.close,
      open: last.open,
      high: last.high,
      low: last.low,
      prevClose: prev.close,
      change,
      changePercent,
      volume: last.volume,
      avgVolume,
      turnover: Math.round(last.volume * last.close),
      high52w: Number(high52w.toFixed(2)),
      low52w: Number(low52w.toFixed(2)),
      sharesOutstanding: spec.sharesM,
      listedDate: '2006-05-14',
      website: spec.website,
      description: spec.description,
      fundamentals: {
        eps: spec.eps,
        peRatio,
        pbRatio,
        bvps: spec.bvps,
        roe: spec.roe,
        roa: spec.roa,
        dividendYield: spec.divYield,
        debtToEquity: spec.debtToEq,
        paidUpCapital: spec.paidUpBillion,
        marketCap,
        revenueQuarterly: quarters[quarters.length - 1].revenue,
        netProfitQuarterly: quarters[quarters.length - 1].netProfit,
        quarters,
        dividends,
      },
      history,
      dataTag: 'SIMULATED',
    };
  });
}

const SIMULATED_STOCKS = buildStocks();

const SIMULATED_INDICES: MarketIndex[] = [
  {
    id: 'NEPSE',
    name: 'NEPSE Index',
    nameNe: 'नेप्से परिसूचक',
    value: 2684.42,
    change: 24.18,
    changePercent: 0.91,
    turnover: 6_420_000_000,
    volume: 14_820_000,
    history: generateOhlcSeries(2684.42, 991, 0.013, 0.0006),
  },
  {
    id: 'SENSITIVE',
    name: 'Sensitive Index',
    nameNe: 'सेन्सेटिभ परिसूचक',
    value: 472.16,
    change: 3.84,
    changePercent: 0.82,
    turnover: 2_310_000_000,
    volume: 4_120_000,
    history: generateOhlcSeries(472.16, 992, 0.012, 0.0005),
  },
  {
    id: 'FLOAT',
    name: 'Float Index',
    nameNe: 'फ्लोट परिसूचक',
    value: 184.95,
    change: -0.64,
    changePercent: -0.34,
    turnover: 1_940_000_000,
    volume: 3_680_000,
    history: generateOhlcSeries(184.95, 993, 0.014, 0.0003),
  },
  {
    id: 'SENFLOAT',
    name: 'Sensitive Float',
    nameNe: 'सेन्सेटिभ फ्लोट',
    value: 162.38,
    change: 1.12,
    changePercent: 0.69,
    turnover: 1_120_000_000,
    volume: 2_050_000,
    history: generateOhlcSeries(162.38, 994, 0.012, 0.0004),
  },
];

function buildSectors(): SectorSummary[] {
  const bySector = new Map<string, StockSecurity[]>();
  for (const s of SIMULATED_STOCKS) {
    const arr = bySector.get(s.sector) ?? [];
    arr.push(s);
    bySector.set(s.sector, arr);
  }
  const results: SectorSummary[] = [];
  let idx = 1;
  for (const [sector, items] of bySector.entries()) {
    const avgPct = items.reduce((s, i) => s + i.changePercent, 0) / items.length;
    const turnover = items.reduce((s, i) => s + i.turnover, 0);
    const advancers = items.filter((i) => i.change > 0).length;
    const decliners = items.filter((i) => i.change < 0).length;
    const unchanged = items.length - advancers - decliners;
    const top = [...items].sort((a, b) => b.changePercent - a.changePercent)[0];
    results.push({
      sector,
      sectorNe: items[0].sectorNe,
      indexValue: Number((1850 + idx * 340 + avgPct * 22).toFixed(2)),
      changePercent: Number(avgPct.toFixed(2)),
      turnover,
      advancers,
      decliners,
      unchanged,
      topSymbol: top.symbol,
    });
    idx++;
  }
  return results.sort((a, b) => b.changePercent - a.changePercent);
}

const SIMULATED_SECTORS = buildSectors();

const SIMULATED_ANNOUNCEMENTS: AnnouncementItem[] = [
  {
    id: 'ann-1',
    symbol: 'NABIL',
    title: 'Sample Q1 unaudited financial summary published (fixture)',
    category: 'Earnings',
    date: '2026-12-22',
    summary: 'Illustrative quarterly earnings record for testing financial table and AI summary features.',
  },
  {
    id: 'ann-2',
    symbol: 'CHCL',
    title: 'Sample AGM notice & proposed dividend record (fixture)',
    category: 'AGM',
    date: '2026-12-19',
    summary: 'Placeholder corporate action used to demonstrate AD/BS book-close date formatting.',
  },
  {
    id: 'ann-3',
    symbol: 'SHPC',
    title: 'Hydropower monthly generation notice (fixture)',
    category: 'Regulatory',
    date: '2026-12-16',
    summary: 'Sample operational disclosure for testing announcement filtering and symbol linking.',
  },
  {
    id: 'ann-4',
    symbol: 'NLIC',
    title: 'Sample actuarial valuation update notice (fixture)',
    category: 'Dividend',
    date: '2026-12-14',
    summary: 'Placeholder dividend pipeline entry. Always verify against official NEPSE/company disclosures.',
  },
  {
    id: 'ann-5',
    symbol: 'UPPER',
    title: 'Right share book-close reminder sample (fixture)',
    category: 'Rights',
    date: '2026-12-10',
    summary: 'Illustrative corporate action fixture for rights-share WACC calculation demonstrations.',
  },
];

const BROKER_NAMES: Record<number, string> = {
  58: 'Naasa Securities',
  45: 'Imperial Securities',
  34: 'Vision Securities',
  42: 'Sani Securities',
  28: 'Shree Krishna Securities',
  49: 'Online Securities',
  17: 'ABC Securities',
  19: 'Nepal Investment Securities',
};

function buildFloorsheetAndBrokers(): { floorsheet: FloorsheetRow[]; brokers: BrokerStat[] } {
  const rand = seededRandom(555);
  const brokerIds = Object.keys(BROKER_NAMES).map(Number);
  const rows: FloorsheetRow[] = [];
  const agg = new Map<number, { buyTurn: number; sellTurn: number; buyVol: number; sellVol: number }>();

  for (const id of brokerIds) {
    agg.set(id, { buyTurn: 0, sellTurn: 0, buyVol: 0, sellVol: 0 });
  }

  for (let i = 0; i < 64; i++) {
    const stock = SIMULATED_STOCKS[Math.floor(rand() * SIMULATED_STOCKS.length)];
    const buyer = brokerIds[Math.floor(rand() * brokerIds.length)];
    let seller = brokerIds[Math.floor(rand() * brokerIds.length)];
    if (seller === buyer) seller = brokerIds[(brokerIds.indexOf(buyer) + 1) % brokerIds.length];
    const qty = Math.round(50 + rand() * 1450);
    const rate = Number((stock.ltp * (0.992 + rand() * 0.016)).toFixed(1));
    const amount = Math.round(qty * rate);
    const hh = 11 + Math.floor(rand() * 3);
    const mm = String(Math.floor(rand() * 60)).padStart(2, '0');
    const ss = String(Math.floor(rand() * 60)).padStart(2, '0');

    rows.push({
      id: `FS-${100000 + i}`,
      symbol: stock.symbol,
      buyerBroker: buyer,
      sellerBroker: seller,
      quantity: qty,
      rate,
      amount,
      time: `${hh}:${mm}:${ss}`,
    });

    const b = agg.get(buyer)!;
    b.buyTurn += amount;
    b.buyVol += qty;
    const s = agg.get(seller)!;
    s.sellTurn += amount;
    s.sellVol += qty;
  }

  const brokers: BrokerStat[] = brokerIds
    .map((id) => {
      const a = agg.get(id)!;
      return {
        brokerId: id,
        name: BROKER_NAMES[id],
        buyTurnover: a.buyTurn,
        sellTurnover: a.sellTurn,
        netTurnover: a.buyTurn - a.sellTurn,
        buyVolume: a.buyVol,
        sellVolume: a.sellVol,
        netVolume: a.buyVol - a.sellVol,
        topBought: SIMULATED_STOCKS[id % SIMULATED_STOCKS.length].symbol,
        topSold: SIMULATED_STOCKS[(id + 3) % SIMULATED_STOCKS.length].symbol,
      };
    })
    .sort((a, b) => Math.abs(b.netTurnover) - Math.abs(a.netTurnover));

  return { floorsheet: rows, brokers };
}

const { floorsheet: SIMULATED_FLOORSHEET, brokers: SIMULATED_BROKERS } = buildFloorsheetAndBrokers();

const SIMULATED_IPOS: IpoItem[] = [
  {
    id: 'ipo-1',
    symbol: 'KHPL (Sample)',
    companyName: 'Koshi Hydropower Project Ltd. (Fixture)',
    sector: 'Hydropower',
    type: 'IPO',
    issueUnits: 3_200_000,
    pricePerUnit: 100,
    openDate: '2026-12-28',
    closeDate: '2027-01-02',
    issueManager: 'Licensed Merchant Bank A',
    status: 'Upcoming',
    rating: 'CARE-NP BB',
  },
  {
    id: 'ipo-2',
    symbol: 'SMFL (Sample)',
    companyName: 'Sagarmatha Manufacturing Ltd. (Fixture)',
    sector: 'Manufacturing',
    type: 'FPO',
    issueUnits: 1_500_000,
    pricePerUnit: 245,
    openDate: '2026-12-24',
    closeDate: '2026-12-29',
    issueManager: 'Licensed Merchant Bank B',
    status: 'Open',
    rating: 'ICRA-NP BBB-',
  },
  {
    id: 'ipo-3',
    symbol: 'UPPER (Sample)',
    companyName: 'Upper Tamakoshi Hydropower (Fixture)',
    sector: 'Hydropower',
    type: 'Right Share',
    issueUnits: 10_590_000,
    pricePerUnit: 100,
    openDate: '2026-12-20',
    closeDate: '2027-01-10',
    issueManager: 'Licensed Merchant Bank C',
    status: 'Open',
  },
  {
    id: 'ipo-4',
    symbol: 'CBBL (Sample)',
    companyName: 'Promoter Share Auction Lot (Fixture)',
    sector: 'Microfinance',
    type: 'Auction',
    issueUnits: 420_000,
    pricePerUnit: 350,
    openDate: '2026-12-10',
    closeDate: '2026-12-18',
    issueManager: 'Licensed Merchant Bank A',
    status: 'Closed',
  },
];

const SIMULATED_NEWS: NewsArticle[] = [
  {
    id: 'news-1',
    title: 'Sample brief: How liquidity conditions shape commercial bank valuations',
    source: 'NEPSE PRO Research Desk (Fixture)',
    category: 'Economy',
    date: '2026-12-25',
    readTime: '4 min read',
    summary:
      'Educational briefing explaining deposit-to-credit ratios, base rate movements, and why banking P/B ratios expand or contract across cycles.',
    relatedSymbols: ['NABIL', 'SCB', 'GBIME'],
  },
  {
    id: 'news-2',
    title: 'Sample brief: Dry-season hydrology and Q3 hydropower earnings variability',
    source: 'NEPSE PRO Research Desk (Fixture)',
    category: 'Hydropower',
    date: '2026-12-23',
    readTime: '5 min read',
    summary:
      'Overview of run-of-river generation seasonality, debt service coverage ratio (DSCR), and interest-rate sensitivity for hydro issuers.',
    relatedSymbols: ['CHCL', 'SHPC', 'UPPER'],
  },
  {
    id: 'news-3',
    title: 'Understanding SEBON fee slabs, DP charges, and Capital Gains Tax in Nepal',
    source: 'Academy Guide',
    category: 'Policy',
    date: '2026-12-20',
    readTime: '3 min read',
    summary:
      'Step-by-step walkthrough of how brokerage commission brackets, 0.015% SEBON fees, NPR 25 DP fees, and 5% vs 7.5% CGT affect realized returns.',
    relatedSymbols: [],
  },
  {
    id: 'news-4',
    title: 'Why WACC adjustments matter after bonus and right share book closures',
    source: 'Academy Guide',
    category: 'Market',
    date: '2026-12-17',
    readTime: '4 min read',
    summary:
      'Bonus shares lower average cost basis without adding cash outflow, while right shares add NPR 100 per subscribed unit.',
    relatedSymbols: ['NLIC', 'CBBL'],
  },
];

const GLOSSARY: GlossaryItem[] = [
  {
    term: 'WACC',
    termNe: 'भारित औसत लागत मूल्य',
    category: 'Portfolio',
    definition:
      'Weighted Average Cost of Capital/Purchase — average price paid per share including brokerage, SEBON fee, DP charge, and bonus/right dilutions.',
  },
  {
    term: 'EPS',
    termNe: 'प्रति शेयर आम्दानी',
    category: 'Fundamental',
    definition:
      'Earnings Per Share — net profit attributable to equity holders divided by weighted average shares outstanding.',
  },
  {
    term: 'P/E Ratio',
    termNe: 'मूल्य आम्दानी अनुपात',
    category: 'Valuation',
    definition:
      'Price-to-Earnings ratio comparing Last Traded Price (LTP) to trailing or annualized EPS. Useful within the same sector.',
  },
  {
    term: 'P/B Ratio',
    termNe: 'मूल्य किताबी मूल्य अनुपात',
    category: 'Valuation',
    definition:
      'Price-to-Book value comparing LTP against Book Value Per Share (BVPS), commonly used for banks and insurance companies.',
  },
  {
    term: 'CGT',
    termNe: 'पूँजीगत लाभकर',
    category: 'Tax',
    definition:
      'Capital Gains Tax deducted at settlement for net profitable equity sales (7.5% for holding ≤ 365 days; 5% for > 365 days for individuals in Nepal).',
  },
  {
    term: 'Floorsheet',
    termNe: 'फ्लोरसिट',
    category: 'Market',
    definition:
      'Transaction-level log showing contract ID, symbol, buying broker, selling broker, quantity, and execution rate.',
  },
  {
    term: 'RSI (14)',
    termNe: 'सापेक्षिक शक्ति सूचकांक',
    category: 'Technical',
    definition:
      'Momentum oscillator ranging 0–100 measuring speed and change of price movements. Above 70 often indicates overbought; below 30 oversold.',
  },
  {
    term: 'Circuit Breaker',
    termNe: 'सर्किट ब्रेकर',
    category: 'Regulation',
    definition:
      'Exchange volatility control mechanism that pauses trading or caps intraday price moves when index or stock thresholds are hit.',
  },
];

export class SimulatedMarketAdapter implements MarketDataProvider {
  providerName = 'Simulated Research Adapter';
  mode = 'simulated' as const;

  getIndices(): MarketIndex[] {
    return SIMULATED_INDICES;
  }

  getStocks(): StockSecurity[] {
    return SIMULATED_STOCKS;
  }

  getStockBySymbol(symbol: string): StockSecurity | undefined {
    const upper = symbol.toUpperCase();
    return SIMULATED_STOCKS.find((s) => s.symbol === upper);
  }

  getSectors(): SectorSummary[] {
    return SIMULATED_SECTORS;
  }

  getAnnouncements(): AnnouncementItem[] {
    return SIMULATED_ANNOUNCEMENTS;
  }

  getFloorsheet(): FloorsheetRow[] {
    return SIMULATED_FLOORSHEET;
  }

  getBrokerStats(): BrokerStat[] {
    return SIMULATED_BROKERS;
  }

  getIpos(): IpoItem[] {
    return SIMULATED_IPOS;
  }

  getNews(): NewsArticle[] {
    return SIMULATED_NEWS;
  }

  getGlossary(): GlossaryItem[] {
    return GLOSSARY;
  }
}

export const marketAdapter: MarketDataProvider = new SimulatedMarketAdapter();
