import React from 'react';

interface BrandLogoProps {
  compact?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width="28"
        height="28"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="32" height="32" rx="7" fill="#152036" stroke="#243554" />
        {/* Stylized mountain ridge + ascending candle bars */}
        <path
          d="M6 22L12.5 13L17.5 18.5L22.5 11L26 16"
          stroke="#38BDF8"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect x="8.5" y="19" width="2.5" height="6" rx="1" fill="#10B981" />
        <rect x="14.75" y="15" width="2.5" height="10" rx="1" fill="#E6EDF7" fillOpacity="0.88" />
        <rect x="21" y="11" width="2.5" height="14" rx="1" fill="#10B981" />
      </svg>
      {!compact && (
        <span className="text-[17px] font-bold tracking-tight text-[#F1F5F9] whitespace-nowrap shrink-0">
          NEPSE PRO
        </span>
      )}
    </div>
  );
};
