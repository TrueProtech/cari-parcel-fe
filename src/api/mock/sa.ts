// Super Admin mock endpoints (HANDOVER §15.8 lists what the real backend must provide).
import { format, subDays } from 'date-fns';
import type { ActionResult, DailyReport, LocationSummary, Paged, ReportType, SaParcel, SaParcelQuery, SaUser, StorageType, UserInput } from '../types';
import { buildReport } from './report';
import { daysSince, GRACE_DAYS } from '../dates';
import { delay } from './db';
import { validate } from './laravel';
import { LOCATIONS, net } from './network';

const inRange = (ts: string, start?: string, end?: string) => (!start || ts.slice(0, 10) >= start) && (!end || ts.slice(0, 10) <= end);
export const isOverdueSa = (p: SaParcel) => p.status === 'Collection' && daysSince(p.dateAdded) >= GRACE_DAYS;

function summarise(startDate?: string, endDate?: string): LocationSummary[] {
  const today = new Date();
  const days14 = Array.from({ length: 14 }, (_, i) => format(subDays(today, 13 - i), 'yyyy-MM-dd'));
  return LOCATIONS.map(({ usedPct, volume: _v, ...l }) => {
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
    };
  });
}

export const saMock = {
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
  async saDailyReport(type: ReportType, date: string, locationId?: number): Promise<DailyReport> {
    return delay(buildReport(locationId ? net.parcels.filter((p) => p.locationId === locationId) : net.parcels, type, date));
  },

  async saDeleteParcel(id: number): Promise<ActionResult> {
    net.parcels = net.parcels.filter((p) => p.id !== id);
    return delay({ status: 'success', message: 'Parcel deleted' });
  },

  async saUsers(locationId?: number): Promise<SaUser[]> {
    return delay(net.users.filter((u) => !locationId || u.locationId === locationId));
  },

  async saSaveUser(input: UserInput & { location_id: number }): Promise<ActionResult> {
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
};
