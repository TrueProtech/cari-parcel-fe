// Kept free of @/ imports so scripts/check-dates.mjs can run it under plain Node.
import { format, type Locale } from 'date-fns';
import { enGB, ms } from 'date-fns/locale';
import type { Lang } from './lang';

export type DateStyle = 'day' | 'dayShort' | 'month' | 'monthShort' | 'weekdayDay' | 'monthName';

const PATTERNS: Record<Lang, Record<DateStyle, string>> = {
  en: { day: 'MMM d, yyyy', dayShort: 'MMM d', month: 'MMMM yyyy', monthShort: 'MMM yyyy', weekdayDay: 'EEE, d MMM', monthName: 'MMMM' },
  ms: { day: 'd MMM yyyy', dayShort: 'd MMM', month: 'MMMM yyyy', monthShort: 'MMM yyyy', weekdayDay: 'EEE, d MMM', monthName: 'MMMM' },
};

export const DATE_LOCALES: Record<Lang, Locale> = { en: enGB, ms };

export function formatDate(d: Date, style: DateStyle, lng: Lang): string {
  return format(d, PATTERNS[lng][style], { locale: DATE_LOCALES[lng] });
}

/** Day ranges: "Sep 1–30, 2026" / "1–30 Sep 2026". Month ranges: "July – August 2026". */
export function formatRange(a: Date, b: Date, unit: 'day' | 'month', lng: Lang): string {
  const f = (d: Date, p: string) => format(d, p, { locale: DATE_LOCALES[lng] });
  const sameMonth = f(a, 'yyyy-MM') === f(b, 'yyyy-MM');
  if (unit === 'month') {
    if (sameMonth) return f(a, 'MMMM yyyy');
    return f(a, 'yyyy') === f(b, 'yyyy') ? `${f(a, 'MMMM')} – ${f(b, 'MMMM yyyy')}` : `${f(a, 'MMMM yyyy')} – ${f(b, 'MMMM yyyy')}`;
  }
  if (lng === 'ms') return sameMonth ? `${f(a, 'd')}–${f(b, 'd MMM yyyy')}` : `${f(a, 'd MMM')} – ${f(b, 'd MMM yyyy')}`;
  return sameMonth ? `${f(a, 'MMM d')}–${f(b, 'd, yyyy')}` : `${f(a, 'MMM d')} – ${f(b, 'MMM d, yyyy')}`;
}
