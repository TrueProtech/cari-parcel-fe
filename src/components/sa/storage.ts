import { useQuery } from '@tanstack/react-query';
import { format } from 'date-fns';
import { api } from '@/api';

/** Storage-used colour bands (§15.4): ≤60% accent, 61–85% amber, >85% red. */
export const storageColor = (pct: number) => (pct > 85 ? 'var(--red)' : pct > 60 ? '#FFB020' : 'var(--accent)');
export const pctOf = (used: number, cap: number) => (cap ? (used / cap) * 100 : 0);
export const fmtInt = (n: number) => n.toLocaleString('en-MY');
export const fmtMoney = (n: number) => n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONL = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monShort = (ym: string) => MON[Number(ym.slice(5, 7)) - 1] ?? ym;
export const monLong = (ym: string) => MONL[Number(ym.slice(5, 7)) - 1] ?? ym;

/**
 * Parcels received per month — the only performance measure (design SA-Home / Locations / Location):
 * last full month vs the month before, 5-month average, and the "▲ 19%" chip text + tone.
 */
export function monthPerf(monthly: { month: string; received: number }[] | undefined) {
  const m = monthly ?? [];
  const last = m[m.length - 2];
  const prev = m[m.length - 3];
  const full = m.slice(0, -1);
  const chg = last && prev && prev.received ? Math.round(((last.received - prev.received) / prev.received) * 100) : 0;
  return {
    months: m,
    last,
    prev,
    current: m[m.length - 1],
    avg: full.length ? Math.round(full.reduce((s, x) => s + x.received, 0) / full.length) : 0,
    chg,
    chgText: `${chg > 0 ? '▲ ' : chg < 0 ? '▼ ' : ''}${Math.abs(chg)}%`,
    tone: (chg > 0 ? 'up' : chg < 0 ? 'down' : 'flat') as 'up' | 'down' | 'flat',
  };
}

/** This month's real charges so far, for one location or 'all'. Waits while the location is unknown. */
export function useMonthCharges(scope: number | 'all' | undefined) {
  const month = format(new Date(), 'yyyy-MM');
  const q = useQuery({
    queryKey: ['sa', 'charges', month, scope],
    queryFn: () => api.saCharges(month, scope === 'all' ? undefined : scope),
    enabled: scope === 'all' || Number.isInteger(scope),
  });
  return { month, ...q };
}
