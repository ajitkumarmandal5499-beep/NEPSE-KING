import React, { useMemo, useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
import type { Language, StockSecurity, TradeRecord } from '../types/market';
import { computePortfolioHoldings } from '../utils/nepseFees';

interface AssistantViewProps {
  stocks: StockSecurity[];
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  trades: TradeRecord[];
  language: Language;
  authToken: string | null;
}

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'error';
  content: string;
  symbol?: string;
}

const QUICK_PROMPTS = [
  'Explain this company’s P/E, P/B, ROE, and debt-to-equity ratios in simple terms.',
  'Summarize the quarterly revenue and net profit trend from the fixture data and highlight key risks.',
  'What does the 52-week price position and volume trend tell us about volatility risk?',
  'Review my current portfolio sector concentration and explain diversification concepts.',
];

export const AssistantView: React.FC<AssistantViewProps> = ({
  stocks,
  selectedSymbol,
  onSelectSymbol,
  trades,
  language,
  authToken,
}) => {
  const [prompt, setPrompt] = useState('');
  const [includePortfolio, setIncludePortfolio] = useState(true);
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const portfolioSummary = useMemo(() => {
    const res = computePortfolioHoldings(trades, stocks);
    if (res.holdings.length === 0) return '';
    return `User Local Portfolio Holdings (simulated LTP): ${res.holdings
      .map((h) => `${h.symbol} (${h.sector}): ${h.quantity} units, WACC ${h.wacc.toFixed(1)}, Weight ${h.weightPercent.toFixed(1)}%`)
      .join('; ')}`;
  }, [trades, stocks]);

  const sendQuestion = async (questionText: string) => {
    const clean = questionText.trim();
    if (!clean || loading) return;

    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', content: clean, symbol: selectedSymbol },
    ]);
    setPrompt('');
    setLoading(true);

    try {
      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(authToken ? { Authorization: `Bearer ${authToken}` } : {}),
        },
        body: JSON.stringify({
          question: clean,
          language,
          symbol: selectedSymbol,
          contextSummary: includePortfolio ? portfolioSummary : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Request failed');

      setMessages((prev) => [
        ...prev,
        { id: `a-${Date.now()}`, role: 'assistant', content: data.answer, symbol: data.symbol },
      ]);
    } catch (err: unknown) {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'error',
          content: err instanceof Error ? err.message : 'Unable to reach AI research service.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#F1F5F9]">AI Research Assistant</h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Educational analysis of ratios, quarterly trends, and risk factors. Never promises returns or provides investment advice.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <select
            value={selectedSymbol}
            onChange={(e) => onSelectSymbol(e.target.value)}
            aria-label="Context stock symbol"
            className="rounded-lg border border-[#243554] bg-[#111A2E] px-3 py-2 font-mono text-[#F8FAFC]"
          >
            {stocks.map((s) => (
              <option key={s.symbol} value={s.symbol}>
                Context: {s.symbol}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-2 text-[#CBD5E1] cursor-pointer">
            <input
              type="checkbox"
              checked={includePortfolio}
              onChange={(e) => setIncludePortfolio(e.target.checked)}
              className="rounded border-[#243554]"
            />
            <span>Include local portfolio</span>
          </label>
        </div>
      </div>

      {/* Quick Prompts */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {QUICK_PROMPTS.map((qp) => (
          <button
            key={qp}
            type="button"
            onClick={() => sendQuestion(qp)}
            disabled={loading}
            className="text-left rounded-xl border border-[#1E2D47] bg-[#111A2E] hover:border-[#38BDF8]/50 px-4 py-3 text-xs text-[#CBD5E1] transition-colors disabled:opacity-50"
          >
            {qp}
          </button>
        ))}
      </div>

      {/* Conversation Area */}
      <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] flex flex-col min-h-[380px]">
        <div className="flex-1 p-5 space-y-4 overflow-y-auto max-h-[500px]">
          {messages.length === 0 ? (
            <div className="py-12 text-center space-y-2">
              <Sparkles className="w-6 h-6 text-[#38BDF8] mx-auto" />
              <p className="text-sm text-[#CBD5E1]">
                Ask about <strong className="font-mono text-[#F8FAFC]">{selectedSymbol}</strong> financials, ratio formulas, or portfolio risks.
              </p>
              <p className="text-xs text-[#94A3B8]">
                Responses use the active language ({language === 'ne' ? 'Nepali' : 'English'}) and clearly note simulated fixture inputs.
              </p>
            </div>
          ) : (
            messages.map((m) => (
              <div
                key={m.id}
                className={`rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  m.role === 'user'
                    ? 'bg-[#1A2742] text-[#F1F5F9] ml-auto max-w-[85%]'
                    : m.role === 'error'
                      ? 'bg-[#EF4444]/10 border border-[#EF4444]/30 text-[#FCA5A5]'
                      : 'bg-[#0E1628] border border-[#1E2D47] text-[#E6EDF7] max-w-[92%]'
                }`}
              >
                {m.role === 'assistant' && m.symbol && (
                  <div className="text-[11px] font-mono text-[#38BDF8] mb-1.5">
                    {m.symbol} · Educational Analysis (Simulated Fixture Context)
                  </div>
                )}
                {m.content}
              </div>
            ))
          )}
          {loading && (
            <div className="text-xs text-[#94A3B8]">Analyzing financial context...</div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendQuestion(prompt);
          }}
          className="p-4 border-t border-[#1E2D47] flex gap-2"
        >
          <input
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder={`Ask about ${selectedSymbol}, financial ratios, or risks...`}
            className="flex-1 rounded-lg border border-[#243554] bg-[#0E1628] px-3.5 py-2.5 text-sm text-[#F8FAFC]"
          />
          <button
            type="submit"
            disabled={loading || !prompt.trim()}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 text-sm font-medium text-white whitespace-nowrap"
          >
            <Send className="w-4 h-4" />
            <span>Analyze</span>
          </button>
        </form>
      </section>
    </div>
  );
};
