import { createContext, useContext, useMemo } from 'react';
import { useTranslation } from 'react-i18next';

export interface ToastApi {
  success: (title: string, message?: string) => void;
  error: (title?: string, message?: string) => void;
}

// Kept apart from Toast.tsx so hot reloads of the UI don't recreate the context.
export const ToastCtx = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  // Default error text follows the caller's language (EnglishOnly areas stay English).
  const { t } = useTranslation();
  return useMemo(
    () => ({ success: ctx.success, error: (title = t('toast.saveFailed'), message = t('toast.tryAgain')) => ctx.error(title, message) }),
    [ctx, t],
  );
}
