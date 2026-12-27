import React, { useMemo, useState } from 'react';
import { BookOpen, Newspaper, Search } from 'lucide-react';
import type { CalendarMode, GlossaryItem, Language, NewsArticle } from '../types/market';
import { formatMarketDate } from '../utils/bsCalendar';

interface NewsLearningViewProps {
  news: NewsArticle[];
  glossary: GlossaryItem[];
  calendarMode: CalendarMode;
  language: Language;
  onSelectStock: (symbol: string) => void;
}

const COURSES = [
  {
    title: '01. Reading Financial Statements',
    duration: '15 min',
    summary: 'Break down EPS, net interest margin, paid-up capital, reserves, and BVPS for Nepali banks and insurers.',
  },
  {
    title: '02. Technical Charting Fundamentals',
    duration: '20 min',
    summary: 'Understand candlestick structure, support/resistance zones, EMA crossovers, RSI divergence, and volume confirmation.',
  },
  {
    title: '03. NEPSE Fees, WACC & Capital Gains Tax',
    duration: '12 min',
    summary: 'Calculate real break-even prices after tiered brokerage slabs, SEBON regulatory fees, DP charges, and short vs long-term CGT.',
  },
  {
    title: '04. Risk Management & Position Sizing',
    duration: '18 min',
    summary: 'Manage sector concentration, drawdown limits, liquidity risk, and why paper trading helps test hypotheses first.',
  },
];

export const NewsLearningView: React.FC<NewsLearningViewProps> = ({
  news,
  glossary,
  calendarMode,
  language,
  onSelectStock,
}) => {
  const [tab, setTab] = useState<'news' | 'academy' | 'glossary'>('news');
  const [query, setQuery] = useState('');

  const filteredNews = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return news;
    return news.filter(
      (n) =>
        n.title.toLowerCase().includes(q) ||
        n.summary.toLowerCase().includes(q) ||
        n.category.toLowerCase().includes(q),
    );
  }, [news, query]);

  const filteredGlossary = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return glossary;
    return glossary.filter(
      (g) =>
        g.term.toLowerCase().includes(q) ||
        g.termNe.includes(q) ||
        g.definition.toLowerCase().includes(q),
    );
  }, [glossary, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#F1F5F9]">News, Academy & Glossary</h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Sample educational briefings and bilingual Nepal capital market terminology.
          </p>
        </div>

        <div className="flex items-center gap-1 bg-[#111A2E] p-1 rounded-lg border border-[#1E2D47]">
          <button
            type="button"
            onClick={() => setTab('news')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${
              tab === 'news' ? 'bg-[#1E2D47] text-[#F8FAFC]' : 'text-[#94A3B8]'
            }`}
          >
            <Newspaper className="w-3.5 h-3.5" />
            <span>Market News</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('academy')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium ${
              tab === 'academy' ? 'bg-[#1E2D47] text-[#F8FAFC]' : 'text-[#94A3B8]'
            }`}
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span>Courses</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('glossary')}
            className={`px-3 py-1.5 rounded-md text-xs font-medium ${
              tab === 'glossary' ? 'bg-[#1E2D47] text-[#F8FAFC]' : 'text-[#94A3B8]'
            }`}
          >
            Glossary
          </button>
        </div>
      </div>

      {tab !== 'academy' && (
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={tab === 'news' ? 'Search news & briefings...' : 'Search glossary terms...'}
            className="w-full rounded-lg border border-[#243554] bg-[#111A2E] pl-9 pr-3 py-2 text-sm text-[#F8FAFC]"
          />
        </div>
      )}

      {tab === 'news' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredNews.map((n) => (
            <article key={n.id} className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 space-y-2.5">
              <div className="text-xs text-[#94A3B8]">
                {n.category} · {formatMarketDate(n.date, calendarMode, language)} · {n.readTime}
              </div>
              <h3 className="text-base font-semibold text-[#F1F5F9] leading-snug">{n.title}</h3>
              <p className="text-sm text-[#CBD5E1] leading-relaxed">{n.summary}</p>
              <div className="pt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#94A3B8]">
                <span>{n.source}</span>
                {n.relatedSymbols.length > 0 && (
                  <div className="flex gap-2">
                    {n.relatedSymbols.map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => onSelectStock(sym)}
                        className="font-mono text-[#38BDF8] hover:underline"
                      >
                        {sym}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {tab === 'academy' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {COURSES.map((c) => (
            <article key={c.title} className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 space-y-2">
              <div className="text-xs text-[#38BDF8]">{c.duration} · Structured Guide</div>
              <h3 className="text-base font-semibold text-[#F1F5F9]">{c.title}</h3>
              <p className="text-sm text-[#CBD5E1] leading-relaxed">{c.summary}</p>
            </article>
          ))}
        </div>
      )}

      {tab === 'glossary' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredGlossary.map((g) => (
            <div key={g.term} className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 space-y-1.5">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-base font-semibold text-[#F1F5F9]">{g.term}</h3>
                <span className="text-xs text-[#94A3B8]">{g.category}</span>
              </div>
              <div className="text-xs text-[#38BDF8]">{g.termNe}</div>
              <p className="text-sm text-[#CBD5E1] leading-relaxed pt-1">{g.definition}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
