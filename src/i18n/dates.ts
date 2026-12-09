// Kept free of @/ imports so scripts/check-dates.mjs can run it under plain Node.
import { format, type Locale } from 'date-fns';
import { enGB, ms } from 'date-fns/locale';
import type { Lang } from './lang';

export type DateStyle = 'day' | 'dayShort' | 'month' | 'monthShort' | 'weekdayDay';

const PATTERNS: Record<Lang, Record<DateStyle, string>> = {
  en: { day: 'MMM d, yyyy', dayShort: 'MMM d', month: 'MMMM yyyy', monthShort: 'MMM yyyy', weekdayDay: 'EEE, d MMM' },
  ms: { day: 'd MMM yyyy', dayShort: 'd MMM', month: 'MMMM yyyy', monthShort: 'MMM yyyy', weekdayDay: 'EEE, d MMM' },
};

export const DATE_LOCALES: Record<Lang, Locale> = { en: enGB, ms };

export function formatDate(d: Date, style: DateStyle, lng: Lang): string {
  return format(d, PATTERNS[lng][style], { locale: DATE_LOCALES[lng] });
}
