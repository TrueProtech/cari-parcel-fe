import { type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';

const MAX = 999;
const clamp = (n: number) => Math.max(0, Math.min(MAX, n));

/**
 * Day count with a "days" suffix and ▲/▼ steppers (§6 Configuration):
 * digits only, 0–999, ↑/↓ keys step, empty becomes 0 on blur.
 * `value` is a string so the field can be empty while typing.
 */
export function DayInput({ value, onChange, label, describedBy }: {
  value: string;
  onChange: (v: string) => void;
  label: string;
  describedBy?: string;
}) {
  const { t } = useTranslation('config');
  const n = Number(value || 0);
  const step = (d: number) => onChange(String(clamp(n + d)));
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowUp') {
      e.preventDefault();
      step(1);
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      step(-1);
    }
  };
  return (
    <span className="day-input">
      <input
        type="text"
        inputMode="numeric"
        role="spinbutton"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={MAX}
        aria-valuenow={n}
        aria-describedby={describedBy}
        value={value}
        onChange={(e) => {
          const digits = e.target.value.replace(/\D/g, '').slice(0, 3);
          onChange(digits === '' ? '' : String(clamp(Number(digits))));
        }}
        onKeyDown={onKey}
        onBlur={() => value === '' && onChange('0')}
      />
      <span className="day-suffix">{t('day.suffix')}</span>
      <span className="stepper">
        <button type="button" tabIndex={-1} aria-label={t('day.increase', { label: label.toLowerCase() })} onClick={() => step(1)} disabled={n >= MAX}>
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg>
        </button>
        <button type="button" tabIndex={-1} aria-label={t('day.decrease', { label: label.toLowerCase() })} onClick={() => step(-1)} disabled={n <= 0}>
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
        </button>
      </span>
    </span>
  );
}
