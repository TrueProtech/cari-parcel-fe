// Super Admin mock endpoints (HANDOVER §15.8 lists what the real backend must provide).
import { format, startOfMonth, subDays, subMonths } from 'date-fns';
import type { ActionResult, ListQuery, LocationInput, LocationStatus, LocationSummary, Merchant, MerchantPatch, Paged, ReportType, SaDailyReport, SaParcel, SaParcelQuery, SaUser, StorageType, SuperAdminAccount, SuperAdminInput, UserInput } from '../types';
import { buildReport } from './report';
import { daysSince, GRACE_DAYS } from '../dates';
import { delay, pageRows } from './db';
import { validate } from './validate';
import { LOCATIONS, net } from './network';

let supers: SuperAdminAccount[] = [
  { id: 9001, username: 'superadmin', fullName: 'Nur Hidayah Azmi', shortName: 'Hidayah', email: 'support@xvancedev.com', status: 'Active' },
  { id: 9002, username: 'amir.h', fullName: 'Amir Hakimi Rosli', shortName: 'Amir', email: 'amir@xvancedev.com', status: 'Active' },
];

// Sample an inactive account (can't sign in) so the muted Status pill shows up (design: SA-Users).
{
  const u = net.users.find((x) => x.locationId === LOCATIONS[1]?.id && x.level === 'staff');
  if (u) u.status = 'Inactive';
}

const statuses = new Map<number, LocationStatus>();
const fees = new Map<number, number>();

const ownerOf = (locationId: number) => net.users.find((u) => u.locationId === locationId && u.level === 'admin');

const inRange = (ts: string, start?: string, end?: string) => (!start || ts.slice(0, 10) >= start) && (!end || ts.slice(0, 10) <= end);
export const isOverdueSa = (p: SaParcel) => p.status === 'Collection' && daysSince(p.dateAdded) >= GRACE_DAYS;

/**
 * Parcels received per month, last 6 months. The generated mock data only covers ~60 days, so months that
 * start before it are filled from the last full month with a fixed per-site trend (mock only).
 */
function monthly(all: SaParcel[], site: number): NonNullable<LocationSummary['monthly']> {
  const today = new Date();
  const first = all.reduce((m, p) => (p.dateAdded < m ? p.dateAdded : m), format(today, 'yyyy-MM-dd'));
  const months = Array.from({ length: 6 }, (_, k) => startOfMonth(subMonths(today, 5 - k)));
  const real = months.map((m) => all.filter((p) => p.dateAdded.startsWith(format(m, 'yyyy-MM'))).length);
  const base = real[4];
  const TREND = [0.74, 0.79, 0.84, 0.92];
  const G = [1.0, 1.12, 0.86, 1.08, 0.95, 0.9, 1.18, 1.02][site % 8];
  return months.map((m, k) => ({
    month: format(m, 'yyyy-MM'),
    received: format(m, 'yyyy-MM-dd') >= first.slice(0, 10) || k >= 4 ? real[k] : Math.round((base * TREND[k]) / G),
  }));
}

function summarise(startDate?: string, endDate?: string): LocationSummary[] {
  const today = new Date();
  const days14 = Array.from({ length: 14 }, (_, i) => format(subDays(today, 13 - i), 'yyyy-MM-dd'));
  return LOCATIONS.map(({ usedPct, volume: _v, ...l }, i) => {
    const ps = net.parcels.filter((p) => p.locationId === l.id && inRange(p.dateAdded, startDate, endDate));
    const us = net.users.filter((u) => u.locationId === l.id);
    const all = net.parcels.filter((p) => p.locationId === l.id);
    return {
      ...l,
      total: ps.length,
      inCollection: ps.filter((p) => p.status === 'Collection').length,
      overdue: ps.filter(isOverdueSa).length,
      completed: ps.filter((p) => p.status === 'Completed').length,
      sales: ps.reduce((s, p) => s + p.paid, 0),
      // Storage is current stock, independent of the date range (§5).
      storageUsed: Math.round((l.capacity * usedPct) / 100),
      users: us.length,
      admins: us.filter((u) => u.level === 'admin').length,
      managers: us.filter((u) => u.level === 'manager').length,
      staff: us.filter((u) => u.level === 'staff').length,
      last14: days14.map((d) => all.filter((p) => p.dateAdded.startsWith(d)).length),
      monthly: monthly(all, i),
      status: statuses.get(l.id) ?? 'Active',
    };
  });
}

export const saMock = {
  async saMerchants(q: ListQuery): Promise<Paged<Merchant>> {
    const rows: Merchant[] = LOCATIONS.map((l) => {
        const a = ownerOf(l.id);
        return {
          id: l.id,
          name: l.name,
          code: l.code,
          platformFee: fees.get(l.id) ?? 0.2,
          admin: a ? { id: a.id, username: a.username, fullName: a.fullName, shortName: a.shortName ?? '', email: a.email, status: a.status } : null,
          suspended: statuses.get(l.id) === 'Suspended',
        };
      });
    return delay(pageRows(rows, q, (m) => [m.name, m.code, m.admin?.fullName, m.admin?.username, m.admin?.email]));
  },

  async saUpdateMerchant(id: number, p: MerchantPatch): Promise<ActionResult> {
    const l = LOCATIONS.find((x) => x.id === id);
    if (!l) throw new Error('Merchant not found');
    const a = ownerOf(id);
    const others = net.users.filter((u) => u.id !== a?.id);
    validate(p as Record<string, unknown>, { email: ['email', 'unique:users'], username: ['unique:users'] }, {
      email: others.map((u) => u.email.toLowerCase()),
      username: others.map((u) => u.username.toLowerCase()),
    });
    if (p.name) l.name = p.name.trim();
    if (p.platform_fee) fees.set(id, Number(p.platform_fee));
    if (a) {
      if (p.username) a.username = p.username.trim();
      if (p.full_name) a.fullName = p.full_name.trim();
      if (p.short_name) a.shortName = p.short_name.trim();
      if (p.email) a.email = p.email.trim();
      if (p.status) a.status = p.status as typeof a.status;
    }
    return delay({ status: 'success', message: 'Merchant updated' });
  },

  async saMerchantPassword(_id: number, password: string): Promise<ActionResult> {
    validate({ password }, { password: ['required', 'min:8'] });
    return delay({ status: 'success', message: 'Password reset successfully' });
  },

  /** Onboard a new campus (design SA-Locations "New location"): copies parcel types + storage rules, creates its first admin. */
  async saCreateLocation(input: LocationInput): Promise<ActionResult> {
    const allUsernames = [...net.users, ...supers].map((u) => u.username.toLowerCase());
    validate(
      input as unknown as Record<string, unknown>,
      {
        name: ['required'],
        short_name: ['required'],
        admin_full_name: ['required'],
        admin_username: ['required', 'unique:users'],
        admin_email: ['required', 'email', 'unique:users'],
        admin_password: ['required', 'min:8'],
      },
      { admin_username: allUsernames, admin_email: [...net.users, ...supers].map((u) => u.email.toLowerCase()) },
    );
    const id = Math.max(0, ...LOCATIONS.map((l) => l.id)) + 1;
    const src = LOCATIONS.find((l) => l.id === Number(input.copy_from)) ?? LOCATIONS[0];
    LOCATIONS.push({ id, name: input.name.trim(), shortName: input.short_name.trim(), code: 'ORG-' + String(id).padStart(2, '0'), capacity: src.capacity, usedPct: 0, volume: 0 });
    statuses.set(id, input.status);
    net.categories.set(id, (net.categories.get(src.id) ?? []).map((c, k) => ({ ...c, id: id * 10 + k + 1 })));
    net.rules.set(id, { ...(net.rules.get(src.id) ?? { grace_days: 3, max_late_days: 14 }) });
    const uid = Math.max(0, ...net.users.map((u) => u.id)) + 1;
    net.users = [...net.users, { id: uid, username: input.admin_username.trim(), fullName: input.admin_full_name.trim(), shortName: null, email: input.admin_email.trim(), level: 'admin', status: 'Active', locationId: id, locationName: input.name.trim() }];
    return delay({ status: 'success', message: 'Location added' });
  },

  /** "Edit details" on Location Details: campus name, short name, status. */
  async saUpdateLocation(id: number, input: { name: string; short_name: string; status: LocationStatus }): Promise<ActionResult> {
    validate(input as unknown as Record<string, unknown>, { name: ['required'], short_name: ['required'] });
    const l = LOCATIONS.find((x) => x.id === id);
    if (!l) throw new Error('Location not found');
    l.name = input.name.trim();
    l.shortName = input.short_name.trim();
    statuses.set(id, input.status);
    net.users.forEach((u) => { if (u.locationId === id) u.locationName = l.name; });
    net.parcels.forEach((p) => { if (p.locationId === id) p.locationName = l.name; });
    return delay({ status: 'success', message: 'Location updated' });
  },

  async saLocations(startDate?: string, endDate?: string): Promise<LocationSummary[]> {
    return delay(summarise(startDate, endDate));
  },

  async saParcels(q: SaParcelQuery): Promise<Paged<SaParcel>> {
    let rows = net.parcels;
    if (q.locationId) rows = rows.filter((p) => p.locationId === q.locationId);
    const total = rows.length;
    if (q.overdue) rows = rows.filter(isOverdueSa);
    if (q.startDate || q.endDate) rows = rows.filter((p) => inRange(p.dateAdded, q.startDate, q.endDate));
    if (q.status) rows = rows.filter((p) => p.status === q.status);
    if (q.search) {
      const s = q.search.toLowerCase();
      rows = rows.filter((p) => [p.trackingNum, p.matricNum ?? ''].some((v) => v.toLowerCase().includes(s)));
    }
    if (q.orderColumn) {
      const k = q.orderColumn as keyof SaParcel;
      const dir = q.orderDir === 'desc' ? -1 : 1;
      rows = [...rows].sort((a, b) => String(a[k] ?? '').localeCompare(String(b[k] ?? ''), undefined, { numeric: true }) * dir);
    } else if (q.overdue) {
      rows = [...rows].sort((a, b) => a.dateAdded.localeCompare(b.dateAdded));
    }
    return delay({ data: rows.slice(q.start, q.start + q.length), recordsTotal: total, recordsFiltered: rows.length });
  },

  /** Storage Capacity tiles for one site (current stock). */
  async saLocationStorage(locationId: number): Promise<{ total: number; types: StorageType[] }> {
    const l = LOCATIONS.find((x) => x.id === locationId)!;
    const used = Math.round((l.capacity * l.usedPct) / 100);
    const split: [string, string, number][] = [['EXTRA SMALL', 'XS', 1 / 3], ['SMALL', 'S', 5 / 9], ['BIG', 'B', 1 / 9]];
    const stock = net.parcels.filter((p) => p.locationId === locationId && p.status === 'Collection');
    const counts = split.map(([, pre]) => stock.filter((p) => p.location.startsWith(`${pre}-`)).length);
    const sumCounts = Math.max(1, counts.reduce((a, b) => a + b, 0));
    return delay({
      total: l.capacity,
      types: split.map(([name, , share], i) => ({ name, capacity: Math.round(l.capacity * share), used: Math.round((used * counts[i]) / sumCounts) })),
    });
  },

  /** Daily Report for one site, or every site when locationId is omitted (§15.7). */
  async saReportParcels(type: ReportType, date: string, locationId: number | undefined, q: ListQuery): Promise<Paged<SaParcel>> {
    const r = await saMock.saDailyReport(type, date, locationId);
    return pageRows(r.transactions, q, (p) => [p.trackingNum, p.matricNum, p.addedBy, p.processedBy]);
  },

  async saCharges(month: string, locationId?: number): Promise<{ charges: number; parcels: number } | null> {
    const r = await saMock.saDailyReport('monthly', `${month}-01`, locationId);
    return { charges: r.charges ?? 0, parcels: r.chargedParcels ?? 0 };
  },

  async saDailyReport(type: ReportType, date: string, locationId?: number): Promise<SaDailyReport> {
    const ps = locationId ? net.parcels.filter((p) => p.locationId === locationId) : net.parcels;
    const base = buildReport(ps, type, date);
    // Design SA-Report: "Location Breakdown" lists sites (full / short name), not storage types.
    const ids = new Set(base.transactions.map((p) => p.id));
    const tx = ps.filter((p) => ids.has(p.id)).sort((a, b) => b.dateAdded.localeCompare(a.dateAdded));
    const key = type === 'daily' ? date : type === 'monthly' ? date.slice(0, 7) : date.slice(0, 4);
    const sites = LOCATIONS.filter((l) => !locationId || l.id === locationId)
      .map((l) => {
        const mine = tx.filter((p) => p.locationId === l.id);
        const out = mine.filter((p) => p.dateProcessed?.startsWith(key));
        const inN = mine.filter((p) => p.dateAdded.startsWith(key)).length;
        return {
          id: l.id,
          name: l.name,
          shortName: l.shortName,
          in: inN,
          out: out.length,
          sales: out.reduce((s, p) => s + p.amount, 0),
          charges: Math.round(inN * 20) / 100,
          chargedParcels: inN,
        };
      })
      .filter((s) => s.in || s.out);
    return delay({ ...base, sites, transactions: tx });
  },

  async saDeleteParcel(id: number): Promise<ActionResult> {
    net.parcels = net.parcels.filter((p) => p.id !== id);
    return delay({ status: 'success', message: 'Parcel deleted' });
  },

  async saUsers(locationId?: number): Promise<SaUser[]> {
    return delay(net.users.filter((u) => !locationId || u.locationId === locationId));
  },

  async saSaveUser(input: UserInput & { location_id: number; status?: string }): Promise<ActionResult> {
    const editing = input.id !== undefined;
    const others = net.users.filter((u) => u.id !== input.id);
    validate(
      input as unknown as Record<string, unknown>,
      editing
        ? { full_name: ['required'], email: ['required', 'email', 'unique:users'] }
        : { username: ['required', 'unique:users'], full_name: ['required'], email: ['required', 'email', 'unique:users'], password: ['required', 'min:8'] },
      { username: others.map((u) => u.username.toLowerCase()), email: others.map((u) => u.email.toLowerCase()) },
    );
    const loc = LOCATIONS.find((l) => l.id === Number(input.location_id)) ?? LOCATIONS[0];
    const fields = {
      fullName: input.full_name.trim(),
      shortName: input.short_name?.trim() || null,
      email: input.email.trim(),
      level: input.level,
      locationId: loc.id,
      locationName: loc.name,
      ...(input.status ? { status: input.status } : {}),
    };
    if (editing) {
      net.users = net.users.map((u) => (u.id === input.id ? { ...u, ...fields } : u));
      return delay({ status: 'success', message: 'User updated' });
    }
    const id = Math.max(0, ...net.users.map((u) => u.id)) + 1;
    net.users = [...net.users, { id, username: input.username!.trim(), status: 'Active', ...fields }];
    return delay({ status: 'success', message: 'User created' });
  },

  async saDeleteUser(id: number): Promise<ActionResult> {
    net.users = net.users.filter((u) => u.id !== id);
    return delay({ status: 'success', message: 'User deleted' });
  },

  /** Super Admin accounts (access to all locations) — SA Users step 1. */
  async saSuperAdmins(): Promise<SuperAdminAccount[]> {
    return delay(supers);
  },

  async saSaveSuperAdmin(input: SuperAdminInput): Promise<ActionResult> {
    const editing = input.id !== undefined;
    const others = supers.filter((u) => u.id !== input.id);
    validate(
      input as unknown as Record<string, unknown>,
      editing
        ? { full_name: ['required'], email: ['required', 'email', 'unique:users'], ...(input.password !== undefined ? { password: ['required', 'min:8'] } : {}) }
        : { username: ['required', 'unique:users'], full_name: ['required'], email: ['required', 'email', 'unique:users'], password: ['required', 'min:8'] },
      {
        username: [...others, ...net.users].map((u) => u.username.toLowerCase()),
        email: [...others, ...net.users].map((u) => u.email.toLowerCase()),
      },
    );
    const fields = {
      fullName: input.full_name.trim(),
      shortName: input.short_name?.trim() || null,
      email: input.email.trim(),
      status: input.status || 'Active',
    };
    if (editing) {
      supers = supers.map((u) => (u.id === input.id ? { ...u, ...fields } : u));
      return delay({ status: 'success', message: 'User updated' });
    }
    const id = Math.max(0, ...supers.map((u) => u.id)) + 1;
    supers = [...supers, { id, username: input.username!.trim(), ...fields }];
    return delay({ status: 'success', message: 'User created' });
  },

  async saDeleteSuperAdmin(id: number): Promise<ActionResult> {
    supers = supers.filter((u) => u.id !== id);
    return delay({ status: 'success', message: 'User deleted' });
  },
};
