import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from 'react';
import { Icon } from '@/components/Icon';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: ReactNode;
  required?: boolean;
  /** Server (Laravel) validation message — shown under the field (§5). */
  error?: string;
  className?: string;
  /** Render something other than <input> (e.g. a Select) inside the label. */
  control?: ReactNode;
}

/** Label + input + inline error. Red * for required; no client rules beyond what the server returns. */
export const Field = forwardRef<HTMLInputElement, FieldProps>(function Field(
  { label, required, error, className = '', control, id, ...input },
  ref,
) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const errId = `${inputId}-err`;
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
      {control ?? (
        <input
          ref={ref}
          id={inputId}
          className={`input${error ? ' is-invalid' : ''}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errId : undefined}
          aria-required={required || undefined}
          {...input}
        />
      )}
      {error && <FieldError id={errId}>{error}</FieldError>}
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
