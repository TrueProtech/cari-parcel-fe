import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

type Theme = 'light' | 'dark';
const KEY = 'pms-theme';

interface ThemeCtx {
  theme: Theme;
  toggle: () => void;
}

const Ctx = createContext<ThemeCtx | null>(null);

function readTheme(): Theme {
  let t: Theme = 'light';
  try {
    t = localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light';
  } catch {
    /* default light */
  }
  document.documentElement.classList.toggle('dark', t === 'dark');
  return t;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(readTheme);

  useEffect(() => {
    try {
      localStorage.setItem(KEY, theme);
    } catch {
      /* storage blocked: theme still applies for this session */
    }
  }, [theme]);

  // Apply the class synchronously (before re-render) so components that read
  // computed CSS variables during render (charts) see the new palette.
  const toggle = useCallback(() => {
    setTheme((t) => {
      const next = t === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', next === 'dark');
      return next;
    });
  }, []);

  return <Ctx.Provider value={{ theme, toggle }}>{children}</Ctx.Provider>;
}

export function useTheme() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
