// Mock implementation of the API contract in src/api/index.ts.
import type {
  ActionResult, AuthUser, Category, CategoryInput, DailyPoint, DailyReport, DashboardData, ListQuery, Paged, Parcel, ParcelQuery, ReportType,
  PublicParcel, StorageRules, User, UserInput, ChangePasswordInput,
} from '../types';
import { validate } from './validate';
import { net } from './network';
import { saMock } from './sa';
import { billingMock } from './billing';
import { buildReport } from './report';
import { ApiError } from '../http';
import { daysSince, GRACE_DAYS } from '../dates';
import { db, delay, pageRows, STORAGE_TYPES } from './db';

const SESSION_KEY = 'pms-mock-session';

/** Mock accounts. Real auth is POST /api/web/auth/login. */
const ACCOUNTS: Record<string, { password: string; user: AuthUser }> = {
  admin: {
    password: 'password',
    user: { id: 1, name: 'Test User', username: 'admin', role: 'admin', level: 'admin', billingOwner: true, suspended: false },
  },
  superadmin: {
    password: 'password',
    user: { id: 2, name: 'Super Admin', username: 'superadmin', role: 'super_admin', level: 'superadmin', billingOwner: false, suspended: false },
  },
};

const inRange = (ts: string | null, start?: string, end?: string) =>
  !!ts && (!start || ts.slice(0, 10) >= start) && (!end || ts.slice(0, 10) <= end);

const isOverdue = (p: Parcel) => p.status === 'Collection' && daysSince(p.dateAdded) >= GRACE_DAYS;

/** Admin = own site (db); Super Admin passes a locationId (network). */
const getCats = (locationId?: number) => (locationId ? net.categories.get(locationId) ?? [] : db.categories);
const setCats = (locationId: number | undefined, cats: Category[]) => {
  if (locationId) net.categories.set(locationId, cats);
  else db.categories = cats;
};

const baseMock = {
  async login(username: string, password: string): Promise<AuthUser> {
    const acc = ACCOUNTS[username.trim().toLowerCase()];
    if (!acc || acc.password !== password) {
      // Same status and wording as the backend.
      await delay(null, 500);
      throw new ApiError(401, 'Incorrect username or password!');
    }
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(acc.user));
    return delay(acc.user, 500);
  },

  async logout(): Promise<void> {
    sessionStorage.removeItem(SESSION_KEY);
    await delay(undefined, 150);
  },

  async me(): Promise<AuthUser | null> {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return delay(raw ? (JSON.parse(raw) as AuthUser) : null, 100);
  },

  async dashboard(startDate: string, endDate: string): Promise<DashboardData> {
    const ps = db.parcels.filter((p) => inRange(p.dateAdded, startDate, endDate));
    const byDay = new Map<string, DailyPoint>();
    const day = (d: string) => {
      if (!byDay.has(d)) byDay.set(d, { date: d, sales: 0, collection: 0, completed: 0 });
      return byDay.get(d)!;
    };
    ps.forEach((p) => {
      const pt = day(p.dateAdded.slice(0, 10));
      if (p.status === 'Collection') pt.collection++;
      else {
        pt.completed++;
        pt.sales += p.amount;
      }
    });
    // Live returns days unsorted with gaps; mimic that so the frontend fix is exercised.
    const daily = [...byDay.values()].sort(() => Math.random() - 0.5);

    const inStock = db.parcels.filter((p) => p.status === 'Collection');
    const types = STORAGE_TYPES.map((t) => ({
      name: t.name,
      capacity: t.capacity,
      used: inStock.filter((p) => p.location.split('-')[0] === t.prefix).length,
    }));

    return delay({
      totalParcel: ps.length,
      processedParcel: ps.filter((p) => p.status === 'Completed').length,
      collectionParcel: ps.filter((p) => p.status === 'Collection').length,
      totalSales: ps.reduce((s, p) => s + (p.status === 'Completed' ? p.amount : 0), 0),
      daily,
      storage: { total: types.reduce((s, t) => s + t.capacity, 0), types },
      latest: db.parcels.slice(0, 7),
    });
  },

  async parcels(q: ParcelQuery): Promise<Paged<Parcel>> {
    let rows = db.parcels;
    const total = rows.length;
    if (q.overdue) rows = rows.filter(isOverdue);
    if (q.startDate || q.endDate) rows = rows.filter((p) => inRange(p.dateAdded, q.startDate, q.endDate));
    if (q.status) rows = rows.filter((p) => p.status === q.status);
    if (q.search) {
      const s = q.search.toLowerCase();
      rows = rows.filter((p) => [p.trackingNum, p.location, p.addedBy, p.processedBy ?? '', p.matricNum ?? ''].some((v) => v.toLowerCase().includes(s)));
    }
    if (q.orderColumn) {
      const k = q.orderColumn as keyof Parcel;
      const dir = q.orderDir === 'desc' ? -1 : 1;
      rows = [...rows].sort((a, b) => String(a[k] ?? '').localeCompare(String(b[k] ?? ''), undefined, { numeric: true }) * dir);
    } else if (q.overdue) {
      rows = [...rows].sort((a, b) => a.dateAdded.localeCompare(b.dateAdded)); // oldest (most overdue) first
    }
    return delay({ data: rows.slice(q.start, q.start + q.length), recordsTotal: total, recordsFiltered: rows.length });
  },

  async dailyReport(type: ReportType, date: string): Promise<DailyReport> {
    return delay(buildReport(db.parcels, type, date));
  },

  async reportParcels(type: ReportType, date: string, q: ListQuery): Promise<Paged<Parcel>> {
    return delay(pageRows(buildReport(db.parcels, type, date).transactions, q, (p) => [p.trackingNum, p.matricNum, p.addedBy, p.processedBy]));
  },

  async users(q: ListQuery): Promise<Paged<User>> {
    return delay(pageRows(db.users, q, (u) => [u.username, u.fullName, u.shortName, u.email]));
  },

  async saveUser(input: UserInput): Promise<ActionResult> {
    const editing = input.id !== undefined;
    const others = db.users.filter((u) => u.id !== input.id);
    validate(
      input as unknown as Record<string, unknown>,
      editing
        ? { full_name: ['required'], email: ['required', 'email', 'unique:users'] }
        : { username: ['required', 'unique:users'], full_name: ['required'], email: ['required', 'email', 'unique:users'], password: ['required', 'min:8'] },
      { username: others.map((u) => u.username.toLowerCase()), email: others.map((u) => u.email.toLowerCase()) },
    );
    const fields = {
      fullName: input.full_name.trim(),
      shortName: input.short_name?.trim() || null,
      email: input.email.trim(),
      level: input.level,
      ...(input.status ? { status: input.status } : {}),
    };
    if (editing) {
      db.users = db.users.map((u) => (u.id === input.id ? { ...u, ...fields } : u));
      return delay({ status: 'success', message: 'User updated' });
    }
    const id = Math.max(0, ...db.users.map((u) => u.id)) + 1;
    db.users = [...db.users, { id, username: input.username!.trim(), status: 'Active', ...fields }];
    return delay({ status: 'success', message: 'User created' });
  },

  async resetPassword(id: number, password: string): Promise<ActionResult> {
    validate({ password }, { password: ['required', 'min:8'] });
    void id;
    return delay({ status: 'success', message: 'Password reset' });
  },

  async deleteUser(id: number): Promise<ActionResult> {
    db.users = db.users.filter((u) => u.id !== id);
    return delay({ status: 'success', message: 'User deleted' });
  },

  // `locationId` is for Super Admin (§15.8); the admin pages omit it (own client).
  async categories(locationId?: number): Promise<Category[]> {
    return delay([...getCats(locationId)]);
  },

  async saveCategory(input: CategoryInput, locationId?: number): Promise<ActionResult> {
    const cats = getCats(locationId);
    const others = cats.filter((c) => c.id !== input.id);
    validate(
      input as unknown as Record<string, unknown>,
      {
        type: ['required', 'unique:categories'],
        prefix: ['required'],
        max_box: ['required', 'numeric'],
        max_items: ['required', 'numeric'],
        price: ['required', 'numeric'],
        late_charge: ['required', 'numeric'],
      },
      { type: others.map((c) => c.type.toLowerCase()) },
    );
    const fields = {
      type: input.type.trim().toUpperCase(),
      prefix: input.prefix.trim().toUpperCase(),
      maxBox: Number(input.max_box),
      maxItems: Number(input.max_items),
      price: Number(input.price),
      lateCharge: Number(input.late_charge),
    };
    const next =
      input.id !== undefined
        ? cats.map((c) => (c.id === input.id ? { ...c, ...fields } : c))
        : [...cats, { id: Math.max(0, ...cats.map((c) => c.id)) + 1, ...fields }];
    setCats(locationId, next);
    return delay({ status: 'success', message: 'Category saved' });
  },

  async deleteCategory(id: number, locationId?: number): Promise<ActionResult> {
    setCats(locationId, getCats(locationId).filter((c) => c.id !== id));
    return delay({ status: 'success', message: 'Category deleted' });
  },

  async storageRules(locationId?: number): Promise<StorageRules> {
    return delay({ ...(locationId ? net.rules.get(locationId)! : db.rules) });
  },

  async saveStorageRules(rules: StorageRules, locationId?: number): Promise<ActionResult> {
    if (locationId) net.rules.set(locationId, { ...rules });
    else db.rules = { ...rules };
    return delay({ status: 'success', message: 'Storage rules saved' });
  },

  /** Public tracker: every tracking number must match AND belong to the matric number. */
  async trackParcels(trackingNums: string[], matricNum: string): Promise<PublicParcel[]> {
    const wanted = new Set(trackingNums.map((t) => t.trim().toUpperCase()).filter(Boolean));
    const matric = matricNum.trim().toUpperCase();
    const found = db.parcels
      .filter((p) => wanted.has(p.trackingNum.toUpperCase()) && (p.matricNum ?? '').toUpperCase() === matric)
      .map((p) => ({
        trackingNum: p.trackingNum,
        status: p.status,
        location: p.location,
        organization: 'Organization A (KM)',
        dateAdded: p.dateAdded,
        dateProcessed: p.dateProcessed,
        matricNum: p.matricNum ?? matric,
      }));
    return delay(found, 900);
  },

  /** Signed-in user's own password (sidebar "Change password"). */
  async changePassword(input: ChangePasswordInput): Promise<ActionResult> {
    validate(input as unknown as Record<string, unknown>, { current_password: ['required'], password: ['required', 'min:8'] });
    const raw = sessionStorage.getItem(SESSION_KEY);
    const acc = raw ? ACCOUNTS[(JSON.parse(raw) as AuthUser).username] : undefined;
    if (!acc || acc.password !== input.current_password) {
      throw new ApiError(422, 'The password is incorrect.', { current_password: 'The password is incorrect.' });
    }
    if (input.password !== input.password_confirmation) {
      throw new ApiError(422, 'The password field confirmation does not match.', { password: 'The password field confirmation does not match.' });
    }
    acc.password = input.password;
    return delay({ status: 'success', message: 'Password updated' });
  },

  async deleteParcel(id: number) {
    db.parcels = db.parcels.filter((p) => p.id !== id);
    return delay({ status: 'success', message: 'Parcel deleted' });
  },
};

export const mockApi = { ...baseMock, ...saMock, ...billingMock };
