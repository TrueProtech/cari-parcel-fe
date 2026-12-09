// Real Laravel endpoints (HANDOVER §7). Response mapping is a best guess until the
// backend payloads are confirmed — adjust the `map*` functions, not the pages.
import { ApiError, getToken, http, setToken } from './http';
import type {
  ActionResult, AuthUser, Category, CategoryInput, PublicParcel, StorageRules, DailyReport, DashboardData, Paged, Parcel, ParcelQuery, ReportType, User, UserInput,
} from './types';
import type { ChangePasswordInput } from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
const mapParcel = (r: any): Parcel => ({
  id: Number(r.id),
  trackingNum: r.tracking_num,
  location: r.location,
  addedBy: r.added_by ?? '',
  processedBy: r.process_by || null,
  // Collected parcels show what was paid; ones in storage show the base charge.
  amount: Number(r.status === 'Completed' ? r.total_paid ?? r.amount : r.amount) || 0,
  dateAdded: r.date_added,
  dateProcessed: r.date_received ?? null,
  status: r.status,
  matricNum: r.matric_num ?? undefined,
});

/** Breakdowns come keyed by slot letter / short name; `types` maps a prefix to its category name. */
const mapReport = (r: any, types: Record<string, string> = {}): DailyReport => ({
  totalIn: Number(r.totalIn ?? 0),
  totalOut: Number(r.totalOut ?? 0),
  totalSales: Number(r.totalSales ?? 0),
  locations: Object.entries(r.locationBreakdown ?? {}).map(([k, l]: [string, any]) => ({
    type: types[k] ?? k,
    in: Number(l.in ?? 0),
    out: Number(l.out ?? 0),
    sales: Number(l.sales ?? 0),
  })),
  processedBy: Object.entries(r.personBreakdown ?? {}).map(([name, u]: [string, any]) => ({
    name,
    parcels: Number(u.count ?? 0),
    amount: Number(u.amount ?? 0),
  })),
  transactions: (r.parcels ?? []).map(mapParcel),
});

const prefixTypes = (categories: any[]): Record<string, string> =>
  Object.fromEntries(categories.map((c) => [String(c.prefix), String(c.type)]));

/** UI column id -> backend parcel field for `sort`. */
const PARCEL_SORT: Record<string, string> = {
  trackingNum: 'tracking_num',
  addedBy: 'added_by',
  processedBy: 'process_by',
  dateAdded: 'date_added',
  dateProcessed: 'date_received',
};

/** Exports ask for ALL_ROWS (100000) rows; the backend's word for that is limit=all. */
const parcelPage = (q: ParcelQuery) =>
  q.length >= 100000 ? { page: 1, limit: 'all' } : { page: Math.floor(q.start / q.length) + 1, limit: q.length };

const parcelParams = (q: ParcelQuery) => ({
  ...parcelPage(q),
  search: q.search,
  startDate: q.startDate,
  endDate: q.endDate,
  status: q.status || undefined,
  overdue: q.overdue ? 'true' : undefined,
  sort: q.orderColumn ? PARCEL_SORT[q.orderColumn] ?? q.orderColumn : undefined,
  order: q.orderColumn ? q.orderDir : undefined,
});

const mapUser = (u: any): User => ({
  id: Number(u.id),
  username: u.username,
  fullName: u.full_name,
  shortName: u.short_name ?? null,
  email: u.email,
  level: u.level,
  status: u.status ?? 'Active',
});

const mapCategory = (c: any): Category => ({
  id: Number(c.id),
  type: c.type,
  prefix: c.prefix,
  price: Number(c.price),
  lateCharge: Number(c.late_charge),
  maxBox: Number(c.max_box),
  maxItems: Number(c.max_items),
});

/** Backend success bodies are `{ message }`; the UI expects `{ status, message }`. */
const ok = (r?: { message?: string }): ActionResult => ({ status: 'success', message: r?.message ?? 'Saved' });

/** Admin: own location. Super admin passes a location id. */
const cfgBase = (locationId?: number) => (locationId ? `/api/super/locations/${locationId}` : '/api/web');

const mapAuthUser = (u: any): AuthUser => ({
  id: Number(u.id),
  name: u.full_name ?? u.username,
  username: u.username,
  role: u.level === 'superadmin' ? 'super_admin' : 'admin',
  level: String(u.level ?? ''),
  billingOwner: u.billing_owner === true,
  suspended: u.suspended === true,
});

// Which /me to call on reload: a super admin token only works on /api/super.
const TOKEN_KIND_KEY = 'pms_token_kind';


export const liveApi = {
  async login(username: string, password: string): Promise<AuthUser> {
    const r: any = await http.post('/api/web/auth/login', { username, password });
    const user = mapAuthUser(r.user);
    setToken(r.token);
    localStorage.setItem(TOKEN_KIND_KEY, user.role === 'super_admin' ? 'super' : 'web');
    return user;
  },

  async logout(): Promise<void> {
    try {
      // Does nothing server-side; the token just stops being sent.
      if (localStorage.getItem(TOKEN_KIND_KEY) !== 'super') await http.post('/api/web/auth/logout');
    } finally {
      setToken(null);
      localStorage.removeItem(TOKEN_KIND_KEY);
    }
  },

  async me(): Promise<AuthUser | null> {
    if (!getToken()) return null;
    const path = localStorage.getItem(TOKEN_KIND_KEY) === 'super' ? '/api/super/me' : '/api/web/auth/me';
    try {
      const r: any = await http.get(path);
      return mapAuthUser(r.user);
    } catch {
      return null;
    }
  },

  async dashboard(startDate: string, endDate: string): Promise<DashboardData> {
    const d: any = await http.get('/api/web/dashboard', { startDate, endDate });
    return {
      totalParcel: Number(d.kpis?.totalParcels ?? 0),
      processedParcel: Number(d.kpis?.completed ?? 0),
      collectionParcel: Number(d.kpis?.collection ?? 0),
      totalSales: Number(d.kpis?.totalSales ?? 0),
      daily: (d.series ?? []).map((x: any) => ({
        date: x.date,
        sales: Number(x.sales ?? 0),
        collection: Number(x.collection ?? 0),
        completed: Number(x.completed ?? 0),
      })),
      storage: {
        total: Number(d.storage?.capacity ?? 0),
        types: (d.storage?.types ?? []).map((t: any) => ({ name: t.type, used: Number(t.used ?? 0), capacity: Number(t.capacity ?? 0) })),
      },
      latest: (d.latest ?? []).map(mapParcel),
    };
  },

  async parcels(q: ParcelQuery): Promise<Paged<Parcel>> {
    const r: any = await http.get('/api/web/parcels', parcelParams(q));
    // ponytail: backend returns one filtered count; no separate unfiltered total.
    return { data: r.data.map(mapParcel), recordsTotal: Number(r.total), recordsFiltered: Number(r.total) };
  },

  async dailyReport(type: ReportType, date: string): Promise<DailyReport> {
    const [r, cfg] = await Promise.all([http.get<any>('/api/web/reports/sales', { type, date }), http.get<any>('/api/web/configs')]);
    return mapReport(r, prefixTypes(cfg.categories ?? []));
  },

  async users(): Promise<User[]> {
    const r: any[] = await http.get('/api/web/users');
    return r.map(mapUser);
  },

  async saveUser(input: UserInput): Promise<ActionResult> {
    const body = { full_name: input.full_name, short_name: input.short_name, email: input.email, level: input.level };
    if (input.id === undefined) {
      await http.post('/api/web/users', { ...body, username: input.username, password: input.password });
      return { status: 'success', message: 'User created' };
    }
    await http.put(`/api/web/users/${input.id}`, body);
    // ponytail: the backend can deactivate (DELETE) but not reactivate a user.
    if (input.status === 'Inactive') await http.delete(`/api/web/users/${input.id}`);
    return { status: 'success', message: 'User updated' };
  },

  resetPassword: (id: number, password: string) => http.put<ActionResult>(`/api/web/users/${id}/password`, { password }).then(ok),

  deleteUser: (id: number) => http.delete<ActionResult>(`/api/web/users/${id}`).then(ok),

  async categories(locationId?: number): Promise<Category[]> {
    const r: any = await http.get(`${cfgBase(locationId)}/configs`);
    return r.categories.map(mapCategory);
  },

  saveCategory: (input: CategoryInput, locationId?: number) => {
    const { id, ...body } = input;
    const base = `${cfgBase(locationId)}/configs`;
    return (id === undefined ? http.post(base, body) : http.put(`${base}/${id}`, body)).then(() => ok({ message: 'Category saved' }));
  },

  deleteCategory: (id: number, locationId?: number) => http.delete<ActionResult>(`${cfgBase(locationId)}/configs/${id}`).then(ok),

  async storageRules(locationId?: number): Promise<StorageRules> {
    const r: any = await http.get(`${cfgBase(locationId)}/configs`);
    return { grace_days: Number(r.settings?.grace_days ?? 0), max_late_days: Number(r.settings?.max_late_days ?? 0) };
  },

  saveStorageRules: (rules: StorageRules, locationId?: number) =>
    http.put(`${cfgBase(locationId)}/settings/storage`, { ...rules }).then(() => ok({ message: 'Storage rules saved' })),

  async trackParcels(trackingNums: string[], matricNum: string): Promise<PublicParcel[]> {
    // One exact tracking number per call. The server does not check the matric number, so match it here.
    const lists = await Promise.all(trackingNums.map((t) => http.get<any[]>('/api/web/public/parcels/search', { tracking_num: t })));
    const want = matricNum.trim().toLowerCase();
    return lists
      .flat()
      .filter((p) => !want || String(p.matric_num ?? '').trim().toLowerCase() === want)
      .map((p) => ({
        trackingNum: p.tracking_num,
        status: p.status,
        location: p.location,
        organization: p.organization?.name ?? '',
        dateAdded: p.date_added,
        dateProcessed: p.date_received ?? null,
        matricNum: p.matric_num ?? '',
      }));
  },

  deleteParcel: (id: number) => http.delete<{ message: string }>(`/api/web/parcels/${id}`).then(ok),

  async changePassword(input: ChangePasswordInput): Promise<ActionResult> {
    // No change-own-password endpoint: an admin resets their own password (current password is not checked).
    if (localStorage.getItem(TOKEN_KIND_KEY) === 'super') {
      throw new ApiError(403, 'Changing the super admin password is not available yet.');
    }
    const me: any = await http.get('/api/web/auth/me');
    return http.put<ActionResult>(`/api/web/users/${me.user.id}/password`, { password: input.password }).then(ok);
  },
};
