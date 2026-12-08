// Real Laravel endpoints (HANDOVER §7). Response mapping is a best guess until the
// backend payloads are confirmed — adjust the `map*` functions, not the pages.
import { http } from './http';
import type {
  ActionResult, AuthUser, Category, CategoryInput, LocationSummary, PublicParcel, SaParcel, SaParcelQuery, SaUser, StorageRules, StorageType, DailyReport, DashboardData, Paged, Parcel, ParcelQuery, ReportType, User, UserInput,
} from './types';
import type {
  BillingSettings, BillingSettingsInput, BillingSummary, ChangePasswordInput, Invoice, InvoiceStatus, MarkPaidInput,
} from './types';

/* eslint-disable @typescript-eslint/no-explicit-any */
/** yyyy-MM-dd + n days → yyyy-MM-dd ('' stays ''). */
const addDaysIso = (iso: string, n: number) => {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const INVOICE_STATUS: Record<string, InvoiceStatus> = { unpaid: 'Unpaid', processing: 'Processing', failed: 'Failed', overdue: 'Overdue', paid: 'Paid' };

// TODO(backend): billing payload is a proposal (design-source Billing / SA-Billing); confirm field names.
const mapInvoice = (r: any): Invoice => ({
  id: String(r.invoice_no ?? r.id),
  locationId: Number(r.client_id ?? r.location_id),
  locationName: r.client_name ?? r.location_name ?? '',
  attn: r.attn ?? r.admin_name ?? '',
  email: r.email ?? r.admin_email ?? '',
  periodStart: String(r.period_start).slice(0, 10),
  periodEnd: String(r.period_end).slice(0, 10),
  parcels: Number(r.parcels ?? r.quantity ?? 0),
  rate: Number(r.rate ?? 0),
  amount: Number(r.amount ?? 0),
  issuedAt: String(r.issued_at ?? r.issue_date).slice(0, 10),
  dueAt: String(r.due_at ?? r.due_date).slice(0, 10),
  status: INVOICE_STATUS[String(r.status ?? '').toLowerCase()] ?? 'Unpaid',
  note: r.note ?? null,
  failedAt: r.failed_at ? String(r.failed_at).slice(0, 10) : null,
  payment: r.paid_at
    ? { paidAt: String(r.paid_at).slice(0, 10), method: r.payment_method ?? 'ChipPay', reference: r.payment_ref ?? r.reference ?? '' }
    : null,
});

// TODO(backend): proposal — settings carry grace_days (1–30, default 7) and the last change
// ({ changed_at, changed_by, remarks }); due dates are issue date + grace_days, computed server-side at issue.
const DEFAULT_GRACE_DAYS = 7;
const mapBillingSettings = (r: any): BillingSettings => {
  const lc = r?.last_change ?? null;
  return {
    rate: Number(r?.rate ?? 0),
    minimum: Number(r?.minimum ?? 0),
    graceDays: Number(r?.grace_days ?? DEFAULT_GRACE_DAYS),
    lastChange: lc
      ? { at: String(lc.changed_at ?? lc.at ?? '').slice(0, 10), by: lc.changed_by ?? lc.by ?? '', remarks: lc.remarks || null }
      : null,
  };
};

const mapBillingSummary = (r: any): BillingSummary => ({
  settings: mapBillingSettings(r.settings ?? r),
  running: {
    periodStart: String(r.running?.period_start ?? '').slice(0, 10),
    periodEnd: String(r.running?.period_end ?? '').slice(0, 10),
    parcels: Number(r.running?.parcels ?? 0),
    amount: Number(r.running?.amount ?? 0),
    carriedParcels: Number(r.running?.carried_parcels ?? 0),
    nextInvoiceDate: String(r.running?.next_invoice_date ?? '').slice(0, 10),
    // TODO(backend): proposal — next_due_date; falls back to next invoice date + grace_days.
    nextDueDate: r.running?.next_due_date
      ? String(r.running.next_due_date).slice(0, 10)
      : addDaysIso(String(r.running?.next_invoice_date ?? '').slice(0, 10), Number(r.grace_days ?? r.settings?.grace_days ?? DEFAULT_GRACE_DAYS)),
  },
  locations: Number(r.locations ?? 1),
});
const mapParcel = (r: any): Parcel => ({
  id: Number(r.id),
  trackingNum: r.tracking_num ?? r.tracking_number,
  location: r.location ?? r.slot,
  addedBy: r.added_by ?? r.addedBy ?? '',
  processedBy: r.processed_by ?? r.processedBy ?? null,
  amount: Number(r.amount ?? 0),
  dateAdded: r.date_added ?? r.created_at,
  dateProcessed: r.date_processed ?? null,
  status: r.status,
  matricNum: r.matric_num ?? r.matric_number,
});

const mapReport = (r: any): DailyReport => ({
  totalIn: Number(r.totalIn ?? r.total_in ?? 0),
  totalOut: Number(r.totalOut ?? r.total_out ?? 0),
  totalSales: Number(r.totalSales ?? r.total_sales ?? 0),
  locations: (r.locations ?? r.locationBreakdown ?? []).map((l: any) => ({ type: l.type ?? l.location_type, in: Number(l.in ?? 0), out: Number(l.out ?? 0), sales: Number(l.sales ?? 0) })),
  processedBy: (r.processedBy ?? r.processed_by ?? []).map((u: any) => ({ name: u.name, parcels: Number(u.parcels ?? u.total_parcels ?? 0), amount: Number(u.amount ?? u.total_amount ?? 0) })),
  transactions: (r.transactions ?? []).map(mapParcel),
});

/** DataTables column order — must match the live server's column index map. */
const PARCEL_COLUMNS = ['id', 'trackingNum', 'location', 'addedBy', 'processedBy', 'amount', 'dateAdded', 'dateProcessed', 'status'];

let draw = 0;

export const liveApi = {
  async login(username: string, password: string): Promise<AuthUser> {
    await http.post('/login', { username, password });
    const me = await liveApi.me();
    if (!me) throw new Error('Login succeeded but no session user was returned');
    return me;
  },

  async logout() {
    await http.get('/logout');
  },

  // TODO(backend): needs a JSON "current user + role" endpoint (HANDOVER §15.8).
  async me(): Promise<AuthUser | null> {
    try {
      const u: any = await http.get('/api/user');
      return { id: u.id, name: u.name, username: u.username, role: u.role === 'super_admin' ? 'super_admin' : 'admin' };
    } catch {
      return null;
    }
  },

  async dashboard(startDate: string, endDate: string): Promise<DashboardData> {
    const d: any = await http.get('/parcel/dashboard', { startDate, endDate });
    return {
      totalParcel: Number(d.totalParcel ?? 0),
      processedParcel: Number(d.processedParcel ?? 0),
      collectionParcel: Number(d.collectionParcel ?? 0),
      totalSales: Number(d.totalSales ?? 0),
      daily: (d.daily ?? d.bmSales ?? []).map((x: any) => ({
        date: String(x.date).slice(0, 10),
        sales: Number(x.sales ?? x.amount ?? 0),
        collection: Number(x.collection ?? 0),
        completed: Number(x.completed ?? 0),
      })),
      storage: d.storage,
      latest: (d.latest ?? []).map(mapParcel),
    };
  },

  async parcels(q: ParcelQuery): Promise<Paged<Parcel>> {
    const col = q.orderColumn ? PARCEL_COLUMNS.indexOf(q.orderColumn) : -1;
    const r: any = await http.get('/parcel/api/parcels', {
      draw: ++draw,
      start: q.start,
      length: q.length,
      'order[0][column]': col >= 0 ? col : undefined,
      'order[0][dir]': col >= 0 ? q.orderDir : undefined,
      'search[value]': q.search,
      startDate: q.startDate,
      endDate: q.endDate,
      status: q.status,
      overdue: q.overdue ? 'true' : undefined,
    });
    return { data: r.data.map(mapParcel), recordsTotal: r.recordsTotal, recordsFiltered: r.recordsFiltered };
  },

  async dailyReport(type: ReportType, date: string): Promise<DailyReport> {
    // Live: GET /parcel/daily-report?type&date. Field names below are a best guess.
    const r: any = await http.get('/parcel/daily-report', { type, date });
    return mapReport(r);
  },

  // TODO(backend): confirm the user list endpoint/payload (not listed in HANDOVER §7).
  async users(): Promise<User[]> {
    const r: any = await http.get('/parcel/api/users');
    return (r.data ?? r).map((u: any) => ({
      id: Number(u.id),
      username: u.username,
      fullName: u.full_name ?? u.name,
      shortName: u.short_name ?? null,
      email: u.email,
      level: String(u.level ?? '').toLowerCase(),
      status: u.status ?? 'Active',
    }));
  },

  saveUser: (input: UserInput) =>
    http.post<ActionResult>(input.id !== undefined ? '/parcel/users/update' : '/parcel/users/create', { ...input }),

  resetPassword: (id: number, password: string) => http.post<ActionResult>('/parcel/users/reset-password', { id, password }),

  deleteUser: (id: number) => http.post<ActionResult>('/parcel/users/delete', { id }),

  // Super Admin passes `locationId` → sent as client_id (§15.8, backend not built yet).
  // TODO(backend): confirm the category list + client settings read endpoints (§7 lists only writes).
  async categories(locationId?: number): Promise<Category[]> {
    const r: any = await http.get('/parcel/api/configuration', { client_id: locationId });
    return (r.data ?? r).map((c: any) => ({
      id: Number(c.id),
      type: c.type,
      prefix: c.prefix,
      price: Number(c.price),
      lateCharge: Number(c.late_charge),
      maxBox: Number(c.max_box),
      maxItems: Number(c.max_items),
    }));
  },

  saveCategory: (input: CategoryInput, locationId?: number) =>
    http.post<ActionResult>(input.id !== undefined ? '/parcel/configuration/update' : '/parcel/configuration/create', { ...input, client_id: locationId }),

  deleteCategory: (id: number, locationId?: number) => http.post<ActionResult>('/parcel/configuration/delete', { id, client_id: locationId }),

  async storageRules(locationId?: number): Promise<StorageRules> {
    const r: any = await http.get('/parcel/configuration/client-settings', { client_id: locationId });
    return { grace_days: Number(r.grace_days ?? 0), max_late_days: Number(r.max_late_days ?? 0) };
  },

  saveStorageRules: (rules: StorageRules, locationId?: number) =>
    http.post<ActionResult>('/parcel/configuration/client-settings/update', { ...rules, client_id: locationId }),

  // Live: GET /api/parcels-public/search?tracking_num=… (+ matric number as live; param name to confirm).
  async trackParcels(trackingNums: string[], matricNum: string): Promise<PublicParcel[]> {
    const r: any = await http.get('/api/parcels-public/search', { tracking_num: trackingNums.join(','), matric_num: matricNum });
    return (r.data ?? r).map((p: any) => ({
      trackingNum: p.tracking_num,
      status: p.status,
      location: p.location,
      organization: p.organization ?? p.client_name ?? '',
      dateAdded: p.date_added ?? p.created_at,
      dateProcessed: p.date_processed ?? null,
      matricNum: p.matric_num ?? matricNum,
    }));
  },

  /* ---------- Super Admin — TODO(backend §15.8): none of these exist yet; paths are proposals. ---------- */

  async saLocations(startDate?: string, endDate?: string): Promise<LocationSummary[]> {
    const r: any = await http.get('/super-admin/api/locations', { startDate, endDate });
    return r.data ?? r;
  },

  async saParcels(q: SaParcelQuery): Promise<Paged<SaParcel>> {
    const page = await liveApi.parcels(q);
    // Expect the backend to add client_id + client_name to each row when called with client_id.
    return page as Paged<SaParcel>;
  },

  async saLocationStorage(locationId: number): Promise<{ total: number; types: StorageType[] }> {
    // The admin dashboard payload already carries storage; ask for it per client_id.
    const r: any = await http.get('/parcel/dashboard', { client_id: locationId });
    return r.storage;
  },

  /** Same report endpoint with a target client_id (omitted = all locations). */
  async saDailyReport(type: ReportType, date: string, locationId?: number): Promise<DailyReport> {
    const r: any = await http.get('/parcel/daily-report', { type, date, client_id: locationId ?? 'all' });
    return mapReport(r);
  },

  saDeleteParcel: (id: number) => http.post<ActionResult>('/parcel/parcels/delete', { id }),

  async saUsers(locationId?: number): Promise<SaUser[]> {
    const r: any = await http.get('/super-admin/api/users', { client_id: locationId });
    return r.data ?? r;
  },

  saSaveUser: (input: UserInput & { location_id: number }) =>
    http.post<ActionResult>(input.id !== undefined ? '/parcel/users/update' : '/parcel/users/create', { ...input, client_id: input.location_id }),

  saDeleteUser: (id: number) => http.post<ActionResult>('/parcel/users/delete', { id }),

  deleteParcel: (id: number) => http.post<{ status: string; message: string }>('/parcel/parcels/delete', { id }),

  // TODO(backend): change-own-password endpoint is not in HANDOVER §7; path is a proposal (Laravel-style fields).
  changePassword: (input: ChangePasswordInput) => http.post<ActionResult>('/user/password', { ...input }),

  /* ---------- Billing — TODO(backend): none of these exist yet; paths are proposals. ---------- */

  async billingSummary(): Promise<BillingSummary> {
    return mapBillingSummary(await http.get('/parcel/billing/summary'));
  },

  async invoices(): Promise<Invoice[]> {
    const r: any = await http.get('/parcel/billing/invoices');
    return (r.data ?? r).map(mapInvoice);
  },

  /** Starts a ChipPay payment; the UI redirects to the returned checkout URL (design: data-endpoint). */
  async payInvoice(id: string): Promise<{ checkoutUrl: string | null }> {
    const r: any = await http.post(`/parcel/billing/invoices/${encodeURIComponent(id)}/chippay`);
    return { checkoutUrl: r?.checkout_url ?? r?.url ?? null };
  },

  async saBillingSummary(): Promise<BillingSummary> {
    return mapBillingSummary(await http.get('/super-admin/api/billing/summary'));
  },

  async saInvoices(locationId?: number): Promise<Invoice[]> {
    const r: any = await http.get('/super-admin/api/billing/invoices', { client_id: locationId });
    return (r.data ?? r).map(mapInvoice);
  },

  saMarkInvoicePaid: (id: string, input: MarkPaidInput) =>
    http.post<ActionResult>(`/super-admin/billing/invoices/${encodeURIComponent(id)}/mark-paid`, { ...input }),

  saSendInvoiceReminder: (id: string) => http.post<ActionResult>(`/super-admin/billing/invoices/${encodeURIComponent(id)}/remind`),

  async saBillingSettings(): Promise<BillingSettings> {
    return mapBillingSettings(await http.get('/super-admin/api/billing/settings'));
  },

  // TODO(backend): proposal — also posts grace_days (required|integer|between:1,30) and remarks (nullable|max:200);
  // the server should store remarks in the change history and recompute due dates of not-yet-issued invoices only.
  saSaveBillingSettings: (input: BillingSettingsInput) => http.post<ActionResult>('/super-admin/billing/settings', { ...input }),
};
