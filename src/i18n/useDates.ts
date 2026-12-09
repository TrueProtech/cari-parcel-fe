import { useTranslation } from 'react-i18next';
import { DATE_LOCALES, formatDate, type DateStyle } from '@/i18n/dates';
import type { Lang } from '@/i18n/lang';

/** Date formatting in the language of the nearest i18n provider (respects EnglishOnly). */
export function useDates() {
  const lng = (useTranslation().i18n.language === 'ms' ? 'ms' : 'en') as Lang;
  return { lng, locale: DATE_LOCALES[lng], fmt: (d: Date, style: DateStyle) => formatDate(d, style, lng) };
}
