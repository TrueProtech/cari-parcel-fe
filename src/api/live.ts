// Real backend endpoints (docs/API.md). Backend JSON is adapted in the `map*` functions, not in the pages.
import { ApiError, getToken, http, setToken } from './http';
import type {
  ActionResult, AuthUser, SuperAdminAccount, SuperAdminInput, Category, CategoryInput, PublicParcel, StorageRules, DailyReport, DashboardData, ListQuery, Paged, Parcel, ParcelQuery, ReportType, User, UserInput,
} from './types';
import type { AccountBilling, BillingAccount, BillingPeriod, BillingSummary, ChangePasswordInput, Invoice, InvoiceStatus, LocationInput, LocationStatus, LocationSummary, MarkPaidInput, Merchant, MerchantPatch, SaDailyReport, SaParcel, SaParcelQuery, SaUser, StorageType } from './types';
import { addMonths, endOfMonth, format, parseISO } from 'date-fns';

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
const num = (v: unknown) => (v == null ? undefined : Number(v));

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
  feeRate: num(r.fee_rate),
  charges: num(r.charges),
  chargedParcels: num(r.charged_parcels),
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

/** Reports take YYYY-MM-DD (daily), YYYY-MM (monthly) or YYYY (yearly); anything else returns nothing. */
export const reportDate = (type: ReportType, date: string) => (type === 'monthly' ? date.slice(0, 7) : type === 'yearly' ? date.slice(0, 4) : date);

// Report "type" sorts by shelf location (it starts with the category prefix).
const REPORT_SORT: Record<string, string> = { ...PARCEL_SORT, location: 'type', amount: 'total_paid' };
const MERCHANT_SORT: Record<string, string> = { code: 'client_code', platformFee: 'platform_fee' };
const ACCOUNT_SORT: Record<string, string> = { fullName: 'full_name', maxDaysOverdue: 'days_overdue', paymentGraceDays: 'payment_grace_days' };
const USER_SORT: Record<string, string> = { fullName: 'full_name', shortName: 'short_name', dateRegistered: 'date_registered' };

/** page/limit/search/sort/order for any backend list. Exports ask for ALL_ROWS (100000), which is limit=all. */
const listParams = (q: ListQuery, sortKeys: Record<string, string> = {}) => ({
  ...(q.length >= 100000 ? { page: 1, limit: 'all' } : { page: Math.floor(q.start / q.length) + 1, limit: q.length }),
  search: q.search?.trim() || undefined,
  sort: q.orderColumn ? sortKeys[q.orderColumn] ?? q.orderColumn : undefined,
  order: q.orderColumn ? q.orderDir : undefined,
});

// ponytail: backend returns one filtered count; no separate unfiltered total.
const toPaged = <T,>(r: any, map: (x: any) => T): Paged<T> => ({ data: (r.data ?? []).map(map), recordsTotal: Number(r.total ?? 0), recordsFiltered: Number(r.total ?? 0) });

const parcelParams = (q: ParcelQuery) => ({
  ...listParams(q, PARCEL_SORT),
  startDate: q.startDate,
  endDate: q.endDate,
  status: q.status || undefined,
  overdue: q.overdue ? 'true' : undefined,
});

/** Every row of a paged list ({ data, total, page, limit }). */
const getAll = async (path: string, params?: Record<string, unknown>): Promise<any[]> => {
  const r: any = await http.get(path, { ...params, limit: 'all' });
  return Array.isArray(r) ? r : r.data ?? [];
};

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

const monthStart = (period: string) => `${period}-01`;
const monthEnd = (period: string) => format(endOfMonth(parseISO(monthStart(period))), 'yyyy-MM-dd');

/** Backend invoice (one bill per owner, money as "6.00" strings) -> UI Invoice. */
export const mapInvoice = (r: any, bill: any): Invoice => {
  const locs: any[] = bill.account?.locations ?? [];
  const status: InvoiceStatus = r.status === 'Unpaid' && r.overdue ? 'Overdue' : r.status;
  const carried = Number(r.carried_in ?? 0);
  return {
    id: r.invoice_no,
    locationId: Number(locs[0]?.id ?? 0),
    locationName: locs.map((l) => l.name).join(', '),
    attn: bill.account?.full_name ?? '',
    email: bill.account?.email ?? '',
    periodStart: monthStart(r.period),
    periodEnd: monthEnd(r.period),
    parcels: Number(r.parcel_count ?? 0),
    rate: Number(locs[0]?.rate ?? 0),
    amount: Number(r.amount ?? 0),
    issuedAt: String(r.issued_at ?? '').slice(0, 10),
    dueAt: r.due_date ?? '',
    status,
    note: carried > 0 ? `Includes RM${carried.toFixed(2)} carried from the previous invoice.` : null,
    failedAt: null,
    payment: r.paid_at ? { paidAt: String(r.paid_at).slice(0, 10), method: r.payment_method ?? '', reference: r.payment_reference ?? '' } : null,
  };
};

export const mapBilling = (b: any): BillingSummary => {
  const period: string = b.current?.period ?? format(new Date(), 'yyyy-MM');
  return {
    settings: { rate: Number(b.account?.locations?.[0]?.rate ?? 0), minimum: Number(b.minimum_payable ?? 0) },
    running: {
      periodStart: monthStart(period),
      periodEnd: format(new Date(), 'yyyy-MM-dd'),
      parcels: Number(b.current?.parcel_count ?? 0),
      amount: Number(b.current?.amount ?? 0),
      carriedParcels: 0,
      nextInvoiceDate: format(addMonths(parseISO(monthStart(period)), 1), 'yyyy-MM-dd'),
    },
    locations: b.account?.locations?.length ?? 1,
    onlinePayment: b.online_payment === true,
    paymentGraceDays: Number(b.payment_grace_days ?? 0),
    suspended: b.suspended === true,
    suspendedManually: b.suspended_manually === true,
    suspendReason: b.suspend_reason ?? null,
  };
};

export const mapPeriod = (r: any): BillingPeriod => ({
  period: r.period,
  status: r.status,
  parcels: Number(r.parcel_count ?? 0),
  charges: Number(r.charges ?? 0),
  locations: (r.locations ?? []).map((l: any) => ({ id: Number(l.id), name: l.name, code: l.client_code, parcels: Number(l.parcel_count ?? 0), charges: Number(l.charges ?? 0) })),
  days: (r.days ?? []).map((d: any) => ({ date: d.date, parcels: Number(d.parcel_count ?? 0), amount: Number(d.amount ?? 0) })),
});

const mapStorage = (st: any): { total: number; types: StorageType[] } => ({
  total: Number(st?.capacity ?? 0),
  types: (st?.types ?? []).map((t: any) => ({ name: t.type, used: Number(t.used ?? 0), capacity: Number(t.capacity ?? 0) })),
});

const mapSaParcel = (r: any): SaParcel => ({
  ...mapParcel(r),
  locationId: Number(r.location_id),
  locationName: r.location_name ?? '',
  paid: Number(r.total_paid ?? 0),
});

/** /api/super/overview location row -> LocationSummary. */
const mapLocation = (l: any): LocationSummary => ({
  id: Number(l.id),
  name: l.name,
  shortName: l.client_code,
  code: l.client_code,
  total: Number(l.kpis?.totalParcels ?? 0),
  inCollection: Number(l.in_storage ?? 0),
  overdue: Number(l.overdue ?? 0),
  completed: Number(l.kpis?.completed ?? 0),
  storageUsed: Number(l.in_storage ?? 0),
  capacity: Number(l.capacity ?? 0),
  users: Number(l.users?.total ?? 0),
  admins: Number(l.users?.admin ?? 0),
  managers: Number(l.users?.manager ?? 0),
  staff: Number(l.users?.staff ?? 0),
  sales: Number(l.kpis?.totalSales ?? 0),
  last14: (l.trend ?? []).map(Number),
  monthly: (l.monthly ?? []).map((m: any) => ({ month: String(m.month), received: Number(m.received ?? 0) })),
  status: (l.suspended ? 'Suspended' : (l.status ?? 'Active')) as LocationStatus,
});

/** Merchant 422 keys -> LocationDrawer field names. */
const MERCHANT_FIELDS: Record<string, string> = {
  username: 'admin_username',
  password: 'admin_password',
  full_name: 'admin_full_name',
  short_name: 'admin_short_name',
  email: 'admin_email',
};
const renameFieldErrors = (err: unknown) => {
  if (err instanceof ApiError) {
    err.fieldErrors = Object.fromEntries(Object.entries(err.fieldErrors).map(([k, v]) => [MERCHANT_FIELDS[k] ?? k, v]));
  }
  return err;
};

const mapMerchant = (m: any): Merchant => ({
  id: Number(m.id),
  name: m.name,
  code: m.client_code,
  platformFee: Number(m.platform_fee ?? 0),
  admin: m.admin
    ? { id: Number(m.admin.id), username: m.admin.username, fullName: m.admin.full_name ?? '', shortName: m.admin.short_name ?? '', email: m.admin.email ?? '', status: m.admin.status ?? 'Active' }
    : null,
  suspended: m.suspended === true,
});

const isSuper = () => localStorage.getItem(TOKEN_KIND_KEY) === 'super';

export const mapAccount = (a: any): BillingAccount => ({
  id: Number(a.id),
  username: a.username,
  fullName: a.full_name ?? a.username,
  email: a.email ?? '',
  locations: (a.locations ?? []).map((l: any) => ({ id: Number(l.id), name: l.name, code: l.client_code, rate: Number(l.rate ?? 0) })),
  paymentGraceDays: Number(a.payment_grace_days ?? 0),
  outstanding: Number(a.outstanding ?? 0),
  overdue: Number(a.overdue ?? 0),
  overdueInvoices: Number(a.overdue_invoices ?? 0),
  maxDaysOverdue: Number(a.max_days_overdue ?? 0),
  suspended: a.suspended === true,
  suspendedForOverdue: a.suspended_for_overdue === true,
  suspendedManually: a.suspended_manually === true,
  suspendedAt: a.suspended_at ?? null,
  suspendReason: a.suspend_reason ?? null,
});

export const mapAccountBilling = (b: any): AccountBilling => {
  const over = (b.invoices ?? []).filter((i: any) => i.overdue);
  return {
    // The bill carries the account and suspension fields; the counts come from its invoices.
    account: mapAccount({
      ...b.account,
      ...b,
      overdue_invoices: over.length,
      max_days_overdue: over.reduce((m: number, i: any) => Math.max(m, Number(i.days_overdue ?? 0)), 0),
    }),
    summary: mapBilling(b),
    invoices: (b.invoices ?? []).map((r: any) => mapInvoice(r, b)),
  };
};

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
    } catch {
      // A suspended or offline user must still be able to sign out.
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
    return toPaged(await http.get('/api/web/parcels', parcelParams(q)), mapParcel);
  },

  async dailyReport(type: ReportType, date: string): Promise<DailyReport> {
    const [r, cfg] = await Promise.all([http.get<any>('/api/web/reports/sales', { type, date: reportDate(type, date) }), http.get<any>('/api/web/configs')]);
    return mapReport(r, prefixTypes(cfg.categories ?? []));
  },

  /** Report transactions, paged. Search matches tracking/matric no. and staff short names. */
  async reportParcels(type: ReportType, date: string, q: ListQuery): Promise<Paged<Parcel>> {
    return toPaged(await http.get('/api/web/reports/sales/parcels', { ...listParams(q, REPORT_SORT), type, date: reportDate(type, date) }), mapParcel);
  },

  async users(q: ListQuery): Promise<Paged<User>> {
    return toPaged(await http.get('/api/web/users', listParams(q, USER_SORT)), mapUser);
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

  resetPassword: (id: number, password: string) =>
    http.put<ActionResult>(`${isSuper() ? '/api/super' : '/api/web'}/users/${id}/password`, { password }).then(ok),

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

  async billingSummary(): Promise<BillingSummary> {
    return mapBilling(await http.get('/api/web/billing'));
  },

  async billingPeriod(period: string): Promise<BillingPeriod> {
    return mapPeriod(await http.get(`/api/web/billing/periods/${period}`));
  },

  async invoices(): Promise<Invoice[]> {
    const b: any = await http.get('/api/web/billing');
    return (b.invoices ?? []).map((r: any) => mapInvoice(r, b));
  },

  /** Starts a CHIP checkout. Null URL means the invoice was already paid. */
  async payInvoice(id: string): Promise<{ checkoutUrl: string | null }> {
    const r: any = await http.post(`/api/web/billing/invoices/${encodeURIComponent(id)}/pay`);
    return { checkoutUrl: r.invoice?.status === 'Paid' ? null : r.payment?.checkout_url ?? null };
  },

  async invoicePayment(id: string): Promise<Invoice> {
    const [r, b]: any[] = await Promise.all([http.get(`/api/web/billing/invoices/${encodeURIComponent(id)}/payment`), http.get('/api/web/billing')]);
    return mapInvoice(r.invoice, b);
  },

  /* ---------- Super admin ---------- */

  async saLocations(startDate?: string, endDate?: string): Promise<LocationSummary[]> {
    const [r, merchants] = await Promise.all([http.get<any>('/api/super/overview', { startDate, endDate }), getAll('/api/super/merchants')]);
    const byId = new Map(merchants.map((m) => [Number(m.id), m]));
    return (r.locations ?? []).map((l: any) => {
      const m = byId.get(Number(l.id));
      const loc = mapLocation({ ...l, status: m?.status ?? l.status });
      return { ...loc, shortName: m?.short_name || loc.shortName, feeRate: m ? Number(m.platform_fee) : undefined };
    });
  },

  async saLocationStorage(locationId: number): Promise<{ total: number; types: StorageType[] }> {
    const r: any = await http.get(`/api/super/locations/${locationId}/dashboard`);
    return mapStorage(r.storage);
  },

  async saParcels(q: SaParcelQuery): Promise<Paged<SaParcel>> {
    return toPaged(await http.get('/api/super/parcels', { ...parcelParams(q), location_id: q.locationId }), mapSaParcel);
  },

  saDeleteParcel: (id: number) => http.delete<ActionResult>(`/api/super/parcels/${id}`).then(ok),

  async saDailyReport(type: ReportType, date: string, locationId?: number): Promise<SaDailyReport> {
    const [r, cfg] = await Promise.all([
      http.get<any>('/api/super/reports/sales', { type, date: reportDate(type, date), location_id: locationId }),
      locationId ? http.get<any>(`/api/super/locations/${locationId}/configs`) : null,
    ]);
    return {
      ...mapReport(r, prefixTypes(cfg?.categories ?? [])),
      sites: (r.locationTotals ?? []).map((l: any) => ({ id: Number(l.id), name: l.name, shortName: l.client_code, in: Number(l.in ?? 0), out: Number(l.out ?? 0), sales: Number(l.sales ?? 0), charges: num(l.charges), chargedParcels: num(l.charged_parcels) })),
      transactions: (r.parcels ?? []).map(mapSaParcel),
    };
  },

  /** What a month's check-ins were charged (one location, or all). */
  async saCharges(month: string, locationId?: number): Promise<{ charges: number; parcels: number } | null> {
    const r = await http.get<any>('/api/super/reports/sales', { type: 'monthly', date: month, location_id: locationId });
    return r.charges == null ? null : { charges: Number(r.charges), parcels: Number(r.charged_parcels ?? 0) };
  },

  async saReportParcels(type: ReportType, date: string, locationId: number | undefined, q: ListQuery): Promise<Paged<SaParcel>> {
    return toPaged(await http.get('/api/super/reports/sales/parcels', { ...listParams(q, REPORT_SORT), type, date: reportDate(type, date), location_id: locationId }), mapSaParcel);
  },

  async saUsers(locationId?: number): Promise<SaUser[]> {
    const r = await getAll('/api/super/users', { location_id: locationId });
    return r.map((u) => ({ ...mapUser(u), locationId: Number(u.location_id), locationName: u.location_name ?? '' }));
  },

  async saSaveUser(input: UserInput & { location_id: number; status?: string }): Promise<ActionResult> {
    const body = { full_name: input.full_name, short_name: input.short_name, email: input.email, level: input.level };
    if (input.id === undefined) {
      await http.post('/api/super/users', { ...body, location_id: Number(input.location_id), username: input.username, password: input.password });
      return ok({ message: 'User created' });
    }
    await http.put(`/api/super/users/${input.id}`, body);
    if (input.status === 'Inactive') await http.delete(`/api/super/users/${input.id}`);
    return ok({ message: 'User updated' });
  },

  saDeleteUser: (id: number) => http.delete<ActionResult>(`/api/super/users/${id}`).then(ok),

  /** A location is created as a merchant: the location plus its admin, who owns its bill. */
  async saCreateLocation(input: LocationInput): Promise<ActionResult> {
    const created: any = await http
      .post('/api/super/merchants', {
        name: input.name,
        client_code: input.client_code,
        platform_fee: input.platform_fee || undefined,
        copy_from_location_id: input.copy_from || undefined,
        username: input.admin_username,
        password: input.admin_password,
        full_name: input.admin_full_name,
        short_name: input.admin_short_name,
        email: input.admin_email,
      })
      .catch((e) => Promise.reject(renameFieldErrors(e)));
    // POST's short_name is the admin's; the location's short name and status go through the same PUT as Edit.
    if (input.short_name.trim() || input.status !== 'Active') {
      await http.put(`/api/super/merchants/${created.id}`, { short_name: input.short_name.trim() || null, status: input.status });
    }
    return ok({ message: 'Location created' });
  },

  async saUpdateLocation(id: number, input: { name: string; short_name: string; status: LocationStatus; platform_fee?: string }): Promise<ActionResult> {
    await http.put(`/api/super/merchants/${id}`, { name: input.name, short_name: input.short_name.trim() || null, status: input.status, platform_fee: input.platform_fee || undefined });
    return ok({ message: 'Location updated' });
  },

  /* ---------- Merchants (a location plus its owner admin) ---------- */

  async saMerchants(q: ListQuery): Promise<Paged<Merchant>> {
    return toPaged(await http.get('/api/super/merchants', listParams(q, MERCHANT_SORT)), mapMerchant);
  },

  saUpdateMerchant: (id: number, patch: MerchantPatch) =>
    http.put(`/api/super/merchants/${id}`, patch).then(() => ok({ message: 'Merchant updated' })),

  saMerchantPassword: (id: number, password: string) =>
    http.put<{ message?: string }>(`/api/super/merchants/${id}/password`, { password }).then(ok),

  /* ---------- Billing accounts (one bill per owner admin) ---------- */

  async saAccounts(flagged?: boolean): Promise<BillingAccount[]> {
    const r = await getAll('/api/super/accounts', { flagged: flagged ? 'true' : undefined });
    return r.map(mapAccount);
  },

  async saAccountList(q: ListQuery & { flagged?: boolean }): Promise<Paged<BillingAccount>> {
    return toPaged(await http.get('/api/super/accounts', { ...listParams(q, ACCOUNT_SORT), flagged: q.flagged ? 'true' : undefined }), mapAccount);
  },

  async saAccountBilling(id: number): Promise<AccountBilling> {
    return mapAccountBilling(await http.get(`/api/super/accounts/${id}/billing`));
  },

  saSetGraceDays: (id: number, days: number) =>
    http.put(`/api/super/accounts/${id}/billing`, { payment_grace_days: days }).then(() => ok({ message: 'Grace days saved' })),

  saSuspend: (id: number, reason?: string) =>
    http.post(`/api/super/accounts/${id}/suspend`, { reason: reason || undefined }).then(() => ok({ message: 'Account suspended' })),

  saUnsuspend: (id: number) => http.post(`/api/super/accounts/${id}/unsuspend`).then(() => ok({ message: 'Account unsuspended' })),

  saMarkInvoicePaid: (id: string, p: MarkPaidInput) =>
    http
      // Invoices return payment_method/payment_reference; send both spellings until the body names are confirmed.
      .post(`/api/super/invoices/${encodeURIComponent(id)}/pay`, { ...p, payment_method: p.method, payment_reference: p.reference })
      .then(() => ok({ message: 'Invoice marked paid' })),

  /** A location's invoices are its billing owner's invoices (one bill for all their locations). */
  async saInvoices(locationId?: number): Promise<Invoice[]> {
    const locs: any[] = await http.get('/api/super/locations');
    const owner = locs.find((l) => Number(l.id) === locationId)?.owner;
    if (!owner) return [];
    return (await liveApi.saAccountBilling(Number(owner.id))).invoices;
  },

  // ponytail: no super admin accounts endpoint yet; the list is empty and writes are refused.
  saSuperAdmins: async (): Promise<SuperAdminAccount[]> => [],
  saSaveSuperAdmin: (_: SuperAdminInput): Promise<ActionResult> => Promise.reject(new Error('Not available yet')),
  saDeleteSuperAdmin: (_: number): Promise<ActionResult> => Promise.reject(new Error('Not available yet')),
};
