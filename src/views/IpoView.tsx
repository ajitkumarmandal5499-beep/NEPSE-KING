import React, { useMemo, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { CalendarMode, IpoItem, Language } from '../types/market';
import { formatMarketDate } from '../utils/bsCalendar';

interface IpoViewProps {
  ipos: IpoItem[];
  calendarMode: CalendarMode;
  language: Language;
}

export const IpoView: React.FC<IpoViewProps> = ({ ipos, calendarMode, language }) => {
  const [typeFilter, setTypeFilter] = useState<'All' | IpoItem['type']>('All');

  const filtered = useMemo(
    () => (typeFilter === 'All' ? ipos : ipos.filter((i) => i.type === typeFilter)),
    [ipos, typeFilter],
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-[#F1F5F9]">IPO, FPO & Corporate Issue Center</h2>
          <p className="text-xs text-[#94A3B8] mt-0.5">
            Sample issue calendar with {calendarMode === 'bs' ? 'Bikram Sambat (BS)' : 'Gregorian (AD)'} dates. Connect an authorized CDSC/SEBON source for live filings.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1 bg-[#111A2E] p-1 rounded-lg border border-[#1E2D47]">
          {(['All', 'IPO', 'FPO', 'Right Share', 'Auction'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setTypeFilter(tab)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium whitespace-nowrap transition-colors ${
                typeFilter === tab ? 'bg-[#1E2D47] text-[#F8FAFC]' : 'text-[#94A3B8] hover:text-[#E6EDF7]'
              }`}
            >
              {tab}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((item) => (
          <article key={item.id} className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-xs text-[#94A3B8]">
                  {item.type} · {item.sector} · {item.status}
                </div>
                <h3 className="text-base font-semibold text-[#F1F5F9] mt-0.5">{item.companyName}</h3>
                <div className="text-xs font-mono text-[#38BDF8] mt-0.5">{item.symbol}</div>
              </div>
              <div className="text-right font-mono tabular-nums">
                <div className="text-sm font-semibold text-[#F8FAFC]">NPR {item.pricePerUnit}</div>
                <div className="text-[11px] text-[#94A3B8]">per unit</div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-3 border-t border-[#1E2D47] text-xs">
              <div>
                <span className="text-[#94A3B8] block">Issue Size</span>
                <span className="font-mono tabular-nums text-[#E6EDF7]">{item.issueUnits.toLocaleString()} units</span>
              </div>
              <div>
                <span className="text-[#94A3B8] block">Issue Manager</span>
                <span className="text-[#E6EDF7]">{item.issueManager}</span>
              </div>
              <div>
                <span className="text-[#94A3B8] block">Opens</span>
                <span className="text-[#E6EDF7]">{formatMarketDate(item.openDate, calendarMode, language)}</span>
              </div>
              <div>
                <span className="text-[#94A3B8] block">Closes</span>
                <span className="text-[#E6EDF7]">{formatMarketDate(item.closeDate, calendarMode, language)}</span>
              </div>
            </div>
            {item.rating && (
              <div className="text-xs text-[#94A3B8]">Credit rating (sample): {item.rating}</div>
            )}
          </article>
        ))}
      </div>

      {/* Allotment compliance card */}
      <section className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-[#10B981] shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h3 className="text-sm font-semibold text-[#F1F5F9]">Official Allotment Check Guidance</h3>
          <p className="text-xs text-[#CBD5E1] leading-relaxed">
            For account safety, NEPSE PRO never collects or stores MeroShare passwords, CRN numbers, or TMS credentials. When checking final IPO/FPO allotments, use only official CDSC portals or an authorized read-only allotment API adapter.
          </p>
        </div>
      </section>
    </div>
  );
};
