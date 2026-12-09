import { createContext, useContext } from 'react';

export interface ToastApi {
  success: (title: string, message?: string) => void;
  error: (title?: string, message?: string) => void;
}

// Kept apart from Toast.tsx so hot reloads of the UI don't recreate the context.
export const ToastCtx = createContext<ToastApi | null>(null);

export function useToast() {
  const ctx = useContext(ToastCtx);
  if (!ctx) throw new Error('useToast must be used inside ToastProvider');
  return ctx;
}
