import { useMemo } from 'react';
import { useTheme } from './ThemeProvider';

const NAMES = ['text', 'muted', 'border', 'grid', 'card', 'card-2', 'accent', 'accent-soft', 'link', 'line-2', 'sales'] as const;
type Name = (typeof NAMES)[number];

/**
 * Resolved token values for libraries that can't read CSS variables (ApexCharts writes
 * SVG attributes). Recomputed when the theme changes.
 */
export function useTokens(): Record<Name, string> {
  const { theme } = useTheme();
  return useMemo(() => {
    const cs = getComputedStyle(document.documentElement);
    return Object.fromEntries(NAMES.map((n) => [n, cs.getPropertyValue(`--${n}`).trim()])) as Record<Name, string>;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);
}
