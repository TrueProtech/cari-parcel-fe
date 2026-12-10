import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import { LANGS, type Lang } from '@/i18n/lang';
import { common as enCommon } from '@/i18n/locales/en/common';
import { auth as enAuth } from '@/i18n/locales/en/auth';
import { tracker as enTracker } from '@/i18n/locales/en/tracker';
import { dashboard as enDashboard } from '@/i18n/locales/en/dashboard';
import { parcels as enParcels } from '@/i18n/locales/en/parcels';
import { report as enReport } from '@/i18n/locales/en/report';
import { billing as enBilling } from '@/i18n/locales/en/billing';
import { users as enUsers } from '@/i18n/locales/en/users';
import { config as enConfig } from '@/i18n/locales/en/config';
import { common as msCommon } from '@/i18n/locales/ms/common';
import { auth as msAuth } from '@/i18n/locales/ms/auth';
import { tracker as msTracker } from '@/i18n/locales/ms/tracker';
import { dashboard as msDashboard } from '@/i18n/locales/ms/dashboard';
import { parcels as msParcels } from '@/i18n/locales/ms/parcels';
import { report as msReport } from '@/i18n/locales/ms/report';
import { billing as msBilling } from '@/i18n/locales/ms/billing';
import { users as msUsers } from '@/i18n/locales/ms/users';
import { config as msConfig } from '@/i18n/locales/ms/config';

export { LANGS, type Lang } from '@/i18n/lang';

const KEY = 'pms-lang';

export const resources = {
  en: { common: enCommon, auth: enAuth, tracker: enTracker, dashboard: enDashboard, parcels: enParcels, report: enReport, billing: enBilling, users: enUsers, config: enConfig },
  ms: { common: msCommon, auth: msAuth, tracker: msTracker, dashboard: msDashboard, parcels: msParcels, report: msReport, billing: msBilling, users: msUsers, config: msConfig },
};

export function savedLanguage(): Lang {
  try {
    const v = localStorage.getItem(KEY);
    return LANGS.includes(v as Lang) ? (v as Lang) : 'en';
  } catch {
    return 'en';
  }
}

/** The user's choice: saved and applied. Forcing English (EnglishOnly) never goes through here. */
export function setLanguage(lng: Lang) {
  try {
    localStorage.setItem(KEY, lng);
  } catch {
    // storage blocked: the choice lasts for this tab only
  }
  void i18n.changeLanguage(lng);
}

i18n.on('languageChanged', (lng) => {
  document.documentElement.lang = lng;
});

void i18n.use(initReactI18next).init({
  resources,
  lng: savedLanguage(),
  fallbackLng: 'en',
  supportedLngs: LANGS,
  defaultNS: 'common',
  ns: Object.keys(resources.en),
  interpolation: { escapeValue: false },
  saveMissing: import.meta.env.DEV,
  missingKeyHandler: (_lngs, ns, key) => console.warn(`[i18n] missing ${ns}:${key}`),
});

export default i18n;
