import type { CalendarMode, Language } from '../types/market';

// Approximate BS month day counts for years 2079–2086 BS (covering 2022–2030 AD)
const BS_MONTH_DAYS: Record<number, number[]> = {
  2079: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 29, 31],
  2080: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 30],
  2081: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
  2082: [31, 31, 32, 32, 31, 30, 30, 29, 30, 29, 30, 30],
  2083: [31, 32, 31, 32, 31, 30, 30, 30, 29, 29, 30, 31],
  2084: [31, 31, 32, 31, 31, 30, 30, 30, 29, 30, 29, 31],
  2085: [31, 32, 31, 32, 31, 30, 30, 29, 30, 29, 30, 30],
  2086: [31, 31, 32, 31, 31, 31, 30, 29, 30, 29, 30, 30],
};

// Anchor: 2022-04-14 AD === 2079-01-01 BS
const ANCHOR_AD = Date.UTC(2022, 3, 14);
const START_BS_YEAR = 2079;

const BS_MONTHS_EN = [
  'Baisakh',
  'Jestha',
  'Ashadh',
  'Shrawan',
  'Bhadra',
  'Ashwin',
  'Kartik',
  'Mangsir',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
];

const BS_MONTHS_NE = [
  'वैशाख',
  'जेठ',
  'असार',
  'साउन',
  'भदौ',
  'असोज',
  'कात्तिक',
  'मंसिर',
  'पुस',
  'माघ',
  'फागुन',
  'चैत',
];

const AD_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const NEPALI_DIGITS = ['०', '१', '२', '३', '४', '५', '६', '७', '८', '९'];

export function toNepaliDigits(value: string | number): string {
  return String(value).replace(/\d/g, (d) => NEPALI_DIGITS[Number(d)] ?? d);
}

export function adToBs(adDateStr: string): { year: number; month: number; day: number } | null {
  const parts = adDateStr.slice(0, 10).split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const target = Date.UTC(parts[0], parts[1] - 1, parts[2]);
  let remainingDays = Math.floor((target - ANCHOR_AD) / 86_400_000);
  if (remainingDays < 0) return null;

  let bsYear = START_BS_YEAR;
  while (BS_MONTH_DAYS[bsYear]) {
    const months = BS_MONTH_DAYS[bsYear];
    const daysInYear = months.reduce((sum, d) => sum + d, 0);
    if (remainingDays < daysInYear) {
      for (let m = 0; m < 12; m++) {
        if (remainingDays < months[m]) {
          return { year: bsYear, month: m + 1, day: remainingDays + 1 };
        }
        remainingDays -= months[m];
      }
    }
    remainingDays -= daysInYear;
    bsYear++;
  }
  return null;
}

export function formatMarketDate(
  adDateStr: string,
  calendarMode: CalendarMode,
  lang: Language = 'en',
): string {
  if (!adDateStr) return '—';
  const clean = adDateStr.slice(0, 10);
  if (calendarMode === 'bs') {
    const bs = adToBs(clean);
    if (!bs) return clean;
    const monthName = lang === 'ne' ? BS_MONTHS_NE[bs.month - 1] : BS_MONTHS_EN[bs.month - 1];
    const formatted = `${monthName} ${bs.day}, ${bs.year} BS`;
    return lang === 'ne' ? toNepaliDigits(formatted) : formatted;
  }

  const [y, m, d] = clean.split('-').map(Number);
  if (!y || !m || !d) return clean;
  const text = `${AD_MONTHS_SHORT[m - 1]} ${d}, ${y}`;
  return lang === 'ne' ? toNepaliDigits(text) : text;
}
