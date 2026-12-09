import type { Messages } from '@/i18n/lang';
import type { common as en } from '@/i18n/locales/en/common';

export const common: Messages<typeof en> = {
  language: { label: 'Bahasa', en: 'English', ms: 'Bahasa Melayu' },
  actions: { cancel: 'Batal', ok: 'OK' },
  date: {
    date: 'Tarikh',
    range: 'Julat tarikh',
    period: 'Tempoh',
    to: 'hingga',
    prev: 'Sebelumnya',
    next: 'Seterusnya',
    prevMonth: 'Bulan sebelumnya',
    nextMonth: 'Bulan seterusnya',
    prevYear: 'Tahun sebelumnya',
    nextYear: 'Tahun seterusnya',
  },
};
