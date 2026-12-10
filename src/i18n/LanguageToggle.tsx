import { useTranslation } from 'react-i18next';
import { LANGS, setLanguage } from '@/i18n';

const SHORT = { en: 'EN', ms: 'BM' } as const;

/** EN | BM switch for pages without the sidebar (login, tracker). */
export function LanguageToggle({ className = '' }: { className?: string }) {
  const { t, i18n } = useTranslation();
  return (
    <div className={`lang-toggle ${className}`} role="group" aria-label={t('language.label')}>
      {LANGS.map((l) => (
        <button key={l} type="button" aria-pressed={i18n.language === l} aria-label={t(`language.${l}`)} onClick={() => setLanguage(l)}>
          {SHORT[l]}
        </button>
      ))}
    </div>
  );
}
