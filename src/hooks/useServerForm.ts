import { useRef, useState } from 'react';
import { ApiError } from '@/api';
import { focusFirstInvalid, useToast } from '@/components/ui';

/**
 * Form state whose only validation is the server's (422 → inline field errors).
 * Editing a field clears its error; other failures show the error toast and keep the modal open.
 */
export function useServerForm<T extends object>(initial: T) {
  const [values, setValues] = useState<T>(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const toast = useToast();

  const set = <K extends keyof T>(key: K, value: T[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => {
      if (!(key as string in e)) return e;
      const { [key as string]: _drop, ...rest } = e;
      return rest;
    });
  };

  /** Runs `action`; returns true on success. */
  const submit = async (action: (v: T) => Promise<unknown>) => {
    setBusy(true);
    try {
      await action(values);
      setErrors({});
      return true;
    } catch (err) {
      if (err instanceof ApiError && err.status === 422 && Object.keys(err.fieldErrors).length) {
        setErrors(err.fieldErrors);
        focusFirstInvalid(ref.current);
      } else if (err instanceof ApiError && (err.status === 400 || err.status === 403)) {
        toast.error(undefined, err.message);
      } else {
        toast.error();
      }
      return false;
    } finally {
      setBusy(false);
    }
  };

  const reset = (next: T) => {
    setValues(next);
    setErrors({});
  };

  return { values, set, errors, busy, submit, reset, ref };
}

/** Throws a 422-style field error when a new password and its confirmation differ (checked before any request). */
export function confirmMatch(password: string, confirmation: string, field = 'password_confirmation', message = 'Passwords do not match.') {
  if (password !== confirmation) throw new ApiError(422, message, { [field]: message });
}
