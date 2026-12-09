import { createContext, useContext } from 'react';

export type Theme = 'light' | 'dark';

// Kept apart from ThemeProvider.tsx so hot reloads don't recreate the context.
export const ThemeCtx = createContext<{ theme: Theme; toggle: () => void } | null>(null);

export function useTheme() {
  const ctx = useContext(ThemeCtx);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
