import { useEffect, type ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import i18n from '@/i18n';

const en = i18n.cloneInstance({ lng: 'en' });

/** Renders its subtree in English without touching the saved language. */
export function EnglishOnly({ children }: { children: ReactNode }) {
  useEffect(() => {
    document.documentElement.lang = 'en';
    return () => {
      document.documentElement.lang = i18n.language;
    };
  }, []);
  return <I18nextProvider i18n={en}>{children}</I18nextProvider>;
}
