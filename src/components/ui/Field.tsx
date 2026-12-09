import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Icon } from '@/components/Icon';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: ReactNode;
  required?: boolean;
  /** Server validation message — shown under the field (§5). */
  error?: string;
  /** Short help under the input, hidden while an error shows. */
  hint?: string;
  className?: string;
  /** Render something other than <input> (e.g. a Select) inside the label. */
  control?: ReactNode;
}

/** Label + input + inline error. Red * for required; no client rules beyond what the server returns. */
export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  { label, required, error, hint, className = '', control, id, ...input },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const errId = `${inputId}-err`;
  const hintId = `${inputId}-hint`;
  const isPw = input.type === 'password';
  const [showPw, setShowPw] = useState(false);
  const { t } = useTranslation();
  const field = (
    <input
      ref={ref}
      id={inputId}
      className={`input${error ? ' is-invalid' : ''}`}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? errId : hint ? hintId : undefined}
      aria-required={required || undefined}
      {...input}
      type={isPw && showPw ? 'text' : input.type}
    />
  );
  return (
    <div className={`field ${className}`}>
      <label htmlFor={inputId}>
        {label}
        {required && (
          <span className="rq" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {control ??
        (isPw ? (
          <span className="pw-wrap">
            {field}
            <button type="button" className="pw-eye" onClick={() => setShowPw((x) => !x)} aria-label={showPw ? t('actions.hidePassword') : t('actions.showPassword')} aria-pressed={showPw}>
              <Icon name={showPw ? 'eyeOff' : 'eye'} size={16} strokeWidth={1.8} />
            </button>
          </span>
        ) : (
          field
        ))}
      {error ? <FieldError id={errId}>{error}</FieldError> : hint && <span className="fhint" id={hintId}>{hint}</span>}
    </div>
  );
});

export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <span className="ferr" id={id} role="alert">
      <Icon name="info" size={13} strokeWidth={2} />
      {children}
    </span>
  );
}

/** Focus the first invalid control inside a container (call after setting errors). */
export function focusFirstInvalid(root: HTMLElement | null) {
  requestAnimationFrame(() => root?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
}
