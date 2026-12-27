import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'NEPSE PRO — Nepal Stock Market Intelligence',
  description: 'Market dashboards, technical charting, portfolio WACC tracking, and research tools for NEPSE.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#0B1120] text-[#E6EDF7] antialiased">{children}</body>
    </html>
  );
}
