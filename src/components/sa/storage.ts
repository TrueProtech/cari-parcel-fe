/** Storage-used colour bands (§15.4): ≤60% accent, 61–85% amber, >85% red. */
export const storageColor = (pct: number) => (pct > 85 ? 'var(--red)' : pct > 60 ? '#FFB020' : 'var(--accent)');
export const pctOf = (used: number, cap: number) => (cap ? (used / cap) * 100 : 0);
export const fmtInt = (n: number) => n.toLocaleString('en-MY');
export const fmtMoney = (n: number) => n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
