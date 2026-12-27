import React from 'react';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

interface MetricChangeProps {
  value: number;
  suffix?: string;
  decimals?: number;
  className?: string;
  showIcon?: boolean;
}

export const MetricChange: React.FC<MetricChangeProps> = ({
  value,
  suffix = '%',
  decimals = 2,
  className = '',
  showIcon = true,
}) => {
  const isPos = value > 0.0001;
  const isNeg = value < -0.0001;
  const color = isPos ? 'text-[#22C55E]' : isNeg ? 'text-[#F87171]' : 'text-[#94A3B8]';
  const sign = isPos ? '+' : '';
  return (
    <span className={`inline-flex items-center gap-0.5 font-mono tabular-nums whitespace-nowrap ${color} ${className}`}>
      {showIcon &&
        (isPos ? (
          <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        ) : isNeg ? (
          <ArrowDownRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        ) : (
          <Minus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        ))}
      <span>
        {sign}
        {value.toFixed(decimals)}
        {suffix}
      </span>
    </span>
  );
};
