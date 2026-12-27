export interface IndexSummaryCardProps {
  name: string;
  value: number;
  changePct: number;
  dataTag: string;
}

export function IndexSummaryCard({ name, value, changePct, dataTag }: IndexSummaryCardProps) {
  const isPos = changePct >= 0;
  return (
    <div className="rounded-xl border border-[#1E2D47] bg-[#111A2E] p-5">
      <div className="flex items-center justify-between text-xs text-[#94A3B8]">
        <span>{name}</span>
        <span>{dataTag}</span>
      </div>
      <div className="mt-3 flex items-baseline justify-between font-mono tabular-nums">
        <span className="text-2xl font-semibold text-[#F8FAFC]">
          {value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
        </span>
        <span className={`text-sm font-medium ${isPos ? 'text-[#22C55E]' : 'text-[#F87171]'}`}>
          {isPos ? '+' : ''}
          {changePct.toFixed(2)}%
        </span>
      </div>
    </div>
  );
}
