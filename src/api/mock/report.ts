import type { DailyReport, Parcel, ReportType } from '../types';

/** Builds the Daily Report from a parcel list (admin = own site; Super Admin = one or all sites). */
export function buildReport(parcels: Parcel[], type: ReportType, date: string): DailyReport {
  // Period key: yyyy-MM-dd / yyyy-MM / yyyy
  const key = type === 'daily' ? date : type === 'monthly' ? date.slice(0, 7) : date.slice(0, 4);
  const inPeriod = (ts: string | null) => !!ts && ts.startsWith(key);
  const added = parcels.filter((p) => inPeriod(p.dateAdded));
  const out = parcels.filter((p) => inPeriod(p.dateProcessed));
  // Live "Location Breakdown" = storage types labelled Location A/B/C (HANDOVER §11 Q7).
  const LABEL: Record<string, string> = { XS: 'Location A', S: 'Location B', B: 'Location C' };
  const typeOf = (p: Parcel) => LABEL[p.location.split('-')[0]] ?? 'Other';

  const locations = Object.values(LABEL)
    .map((t) => ({
      type: t,
      in: added.filter((p) => typeOf(p) === t).length,
      out: out.filter((p) => typeOf(p) === t).length,
      sales: out.filter((p) => typeOf(p) === t).reduce((s, p) => s + p.amount, 0),
    }))
    .filter((l) => l.in || l.out);

  const byPerson = new Map<string, { name: string; parcels: number; amount: number }>();
  out.forEach((p) => {
    const n = p.processedBy ?? '—';
    const e = byPerson.get(n) ?? { name: n, parcels: 0, amount: 0 };
    e.parcels++;
    e.amount += p.amount;
    byPerson.set(n, e);
  });

  const tx = [...new Map([...added, ...out].map((p) => [p.id, p])).values()].sort((a, b) => b.dateAdded.localeCompare(a.dateAdded));
  return {
    totalIn: added.length,
    totalOut: out.length,
    totalSales: out.reduce((s, p) => s + p.amount, 0),
    locations,
    processedBy: [...byPerson.values()].sort((a, b) => b.parcels - a.parcels),
    transactions: tx,
    feeRate: 0.2,
    charges: Math.round(added.length * 20) / 100,
    chargedParcels: added.length,
  };
}
