// Mock network of sites for the Super Admin area. MOCKUP DATA ONLY (HANDOVER §10, §15.8).
import { addHours, addMinutes, format, subDays } from 'date-fns';
import type { Category, Location, SaParcel, SaUser, StorageRules, UserLevel } from '../types';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}
const r = rng(15082026);
const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
const digits = (n: number) => Array.from({ length: n }, () => Math.floor(r() * 10)).join('');
const ts = (d: Date) => format(d, 'yyyy-MM-dd HH:mm:ss');

const SITES: [string, number, number, number][] = [
  // [name, capacity, daily volume, storage used %]
  ['Selangor', 1800, 2.2, 1.0],
  ['Perak', 1800, 3.6, 2.3],
  ['Johor', 1200, 2.8, 2.5],
  ['Pulau Pinang', 1800, 5.2, 76.7],
  ['Melaka', 1200, 2.0, 1.0],
  ['Negeri Sembilan', 1200, 4.2, 90.8],
  ['Kedah', 600, 1.4, 1.3],
  ['Pahang', 1800, 3.3, 2.1],
];

export const LOCATIONS: (Location & { capacity: number; usedPct: number; volume: number })[] = SITES.map(([n, capacity, volume, usedPct], i) => ({
  id: i + 1,
  name: `Kolej Matrikulasi ${n}`,
  shortName: `KM ${n}`,
  code: `ORG-${String.fromCharCode(65 + i)}`,
  capacity,
  usedPct,
  volume,
}));

const TRACKING = [() => `EN${digits(9)}MY`, () => `SPXMY${digits(10)}`, () => `JT${digits(12)}`, () => `NVMY${digits(10)}`, () => `FLMY${digits(10)}`];
const FIRST = ['Ahmad', 'Nur Aisyah', 'Tan Mei', 'Muhammad', 'Siti', 'Rajesh', 'Lim Jia', 'Amirul', 'Farhana', 'Wong Kar', 'Nadia', 'Hairul', 'Chong Wei', 'Zulaikha', 'Kavitha', 'Daniel', 'Priya', 'Azman'];
const LAST = ['Roslan', 'Hamzah', 'Ling', 'Haziq', 'Omar', 'Kumar', 'Hui', 'Hakim', 'Yusri', 'Weng', 'Sofea', 'Anuar', 'Lun', 'Ismail', 'Ramasamy', 'Lim', 'Devi', 'Yusof'];

function makeUsers(): SaUser[] {
  const out: SaUser[] = [];
  let id = 100;
  LOCATIONS.forEach((l) => {
    const count = 2 + Math.floor(r() * 6);
    const dom = `km${l.shortName.slice(3).toLowerCase().replace(/[^a-z]/g, '').slice(0, 5)}.example.com`;
    for (let n = 0; n < count; n++) {
      const first = pick(FIRST);
      const last = pick(LAST);
      const level: UserLevel = n === 0 ? 'admin' : n % 3 === 1 ? 'manager' : 'staff';
      const username = `${first.split(' ')[0]}.${last[0]}${n}`.toLowerCase();
      out.push({
        id: id++,
        username,
        fullName: `${first} ${last}`,
        shortName: first.split(' ')[0],
        email: `${username}@${dom}`,
        level,
        status: 'Active',
        locationId: l.id,
        locationName: l.name,
      });
    }
  });
  return out;
}

function makeParcels(users: SaUser[]): SaParcel[] {
  const now = new Date();
  const out: SaParcel[] = [];
  let id = 472000;
  LOCATIONS.forEach((l) => {
    const staff = users.filter((u) => u.locationId === l.id).map((u) => u.fullName);
    // Busier sites with fuller storage leave more parcels uncollected.
    const backlog = l.usedPct > 60 ? 0.35 : 0.15;
    for (let day = 60; day >= 0; day--) {
      const count = Math.max(0, Math.round(l.volume + (r() - 0.5) * l.volume * 1.4));
      for (let k = 0; k < count; k++) {
        const added = addMinutes(addHours(subDays(now, day), -Math.floor(r() * 10)), Math.floor(r() * 60));
        const collected = r() < (day > 20 ? 1 - backlog / 3 : day > 3 ? 1 - backlog : 0.2);
        const processed = collected ? addHours(added, 2 + Math.floor(r() * 24 * Math.min(day, 5))) : null;
        const done = !!processed && processed < now;
        const amount = done ? pick([0, 1, 1, 1.5, 2, 3, 6]) : 0;
        out.push({
          id: id++,
          trackingNum: pick(TRACKING)(),
          location: `${pick(['XS', 'S', 'B'])}-${1 + Math.floor(r() * 2)}-${String(1 + Math.floor(r() * 15)).padStart(3, '0')}`,
          addedBy: pick(staff),
          processedBy: done ? pick(staff) : null,
          amount,
          paid: amount,
          dateAdded: ts(added),
          dateProcessed: done ? ts(processed!) : null,
          status: done ? 'Completed' : 'Collection',
          matricNum: `MS24${digits(5)}`,
          locationId: l.id,
          locationName: l.name,
        });
      }
    }
  });
  return out.sort((a, b) => b.dateAdded.localeCompare(a.dateAdded));
}

const users = makeUsers();

export const net = {
  users,
  parcels: makeParcels(users),
  categories: new Map<number, Category[]>(
    LOCATIONS.map((l) => [
      l.id,
      [
        { id: l.id * 10 + 1, type: 'EXTRA SMALL', prefix: 'XS', price: 0.5, lateCharge: 0.5, maxBox: 50, maxItems: 12 },
        { id: l.id * 10 + 2, type: 'SMALL', prefix: 'S', price: 1, lateCharge: 0.5, maxBox: 50, maxItems: 20 },
        { id: l.id * 10 + 3, type: 'BIG', prefix: 'B', price: 2, lateCharge: 1, maxBox: 20, maxItems: 10 },
      ],
    ]),
  ),
  rules: new Map<number, StorageRules>(LOCATIONS.map((l) => [l.id, { grace_days: 3, max_late_days: 14 }])),
};
