// In-memory mock backend. MOCKUP DATA ONLY — never ships to production (HANDOVER §10).
import { format, subDays, addHours, addMinutes } from 'date-fns';
import type { Category, ListQuery, Paged, Parcel, StorageRules, User } from '../types';

/** Deterministic PRNG so the mock looks the same on every reload. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

const r = rng(20261118);
const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
const digits = (n: number) => Array.from({ length: n }, () => Math.floor(r() * 10)).join('');
const ts = (d: Date) => format(d, 'yyyy-MM-dd HH:mm:ss');

const TRACKING = [
  () => `EN${digits(9)}MY`,
  () => `SPXMY${digits(10)}`,
  () => `JT${digits(12)}`,
  () => `NVMY${digits(10)}`,
  () => `FLMY${digits(10)}`,
  () => `9557${digits(9)}`,
];
const STAFF = ['Test User', 'System Test', 'Aina Rahman', 'Hafiz Omar'];
// Small student pool so one matric number has several parcels (tracker testing).
const MATRICS = Array.from({ length: 25 }, () => `MS${digits(7)}`);
const SLOT_TYPES = [
  { prefix: 'XS', name: 'EXTRA SMALL', capacity: 600 },
  { prefix: 'S', name: 'SMALL', capacity: 1000 },
  { prefix: 'B', name: 'BIG', capacity: 200 },
];
export const STORAGE_TYPES = SLOT_TYPES;

function makeParcels(): Parcel[] {
  const now = new Date();
  const out: Parcel[] = [];
  let id = 461200;
  for (let day = 75; day >= 0; day--) {
    const count = r() < 0.25 ? 0 : Math.floor(r() * 5);
    for (let k = 0; k < count; k++) {
      const added = addMinutes(addHours(subDays(now, day), -Math.floor(r() * 10)), Math.floor(r() * 60));
      const t = pick(SLOT_TYPES);
      // Older parcels are mostly collected; recent ones mostly waiting.
      const collected = r() < (day > 20 ? 0.92 : day > 3 ? 0.55 : 0.2);
      const processed = collected ? addHours(added, 2 + Math.floor(r() * 24 * Math.min(day, 6))) : null;
      out.push({
        id: id--,
        trackingNum: pick(TRACKING)(),
        location: `${t.prefix}-1-${String(1 + Math.floor(r() * 12)).padStart(3, '0')}`,
        addedBy: pick(STAFF),
        processedBy: processed ? pick(STAFF) : null,
        amount: processed ? pick([0, 1, 1, 1.5, 2, 3, 6]) : 0,
        dateAdded: ts(added),
        dateProcessed: processed && processed < now ? ts(processed) : null,
        status: processed && processed < now ? 'Completed' : 'Collection',
        matricNum: pick(MATRICS),
      });
    }
  }
  return out.sort((a, b) => b.dateAdded.localeCompare(a.dateAdded));
}

export const db = {
  parcels: makeParcels(),
  users: [
    { id: 1, username: 'test', fullName: 'Test User', shortName: 'Test', email: 'test@example.com', level: 'manager', status: 'Active' },
    { id: 2, username: 'system', fullName: 'System Test', shortName: null, email: 'system@example.com', level: 'admin', status: 'Active' },
    { id: 3, username: 'aina', fullName: 'Aina Rahman', shortName: 'Aina', email: 'aina@example.com', level: 'staff', status: 'Active' },
    { id: 4, username: 'hafiz', fullName: 'Hafiz Omar', shortName: 'Hafiz', email: 'hafiz@example.com', level: 'staff', status: 'Active' },
  ] as User[],
  categories: [
    { id: 1, type: 'EXTRA SMALL', prefix: 'XS', price: 0.5, lateCharge: 0.5, maxBox: 50, maxItems: 12 },
    { id: 2, type: 'SMALL', prefix: 'S', price: 1, lateCharge: 0.5, maxBox: 50, maxItems: 20 },
    { id: 3, type: 'BIG', prefix: 'B', price: 2, lateCharge: 1, maxBox: 20, maxItems: 10 },
  ] as Category[],
  rules: { grace_days: 3, max_late_days: 14 } as StorageRules,
};

/** Simulated network latency. */
export const delay = <T,>(value: T, ms = 350 + Math.random() * 300) => new Promise<T>((res) => setTimeout(() => res(value), ms));

/** Search, sort and page rows like the backend lists do. */
export function pageRows<T>(rows: T[], q: ListQuery, text: (r: T) => (string | null | undefined)[]): Paged<T> {
  const total = rows.length;
  const s = q.search?.trim().toLowerCase();
  if (s) rows = rows.filter((r) => text(r).some((v) => (v ?? '').toLowerCase().includes(s)));
  if (q.orderColumn) {
    const k = q.orderColumn as keyof T;
    const dir = q.orderDir === 'desc' ? -1 : 1;
    rows = [...rows].sort((a, b) => String(a[k] ?? '').localeCompare(String(b[k] ?? ''), undefined, { numeric: true }) * dir);
  }
  return { data: rows.slice(q.start, q.start + q.length), recordsTotal: total, recordsFiltered: rows.length };
}
