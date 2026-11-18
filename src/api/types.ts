// Domain types used by the UI. The real Laravel responses are mapped into these
// in src/api/live.ts, so pages never depend on the raw live payload shape.

export type Role = 'admin' | 'super_admin';

export interface AuthUser {
  id: number;
  name: string;
  username: string;
  role: Role;
}

export type ParcelStatus = 'Collection' | 'Completed';

export interface Parcel {
  id: number;
  trackingNum: string;
  /** Shelf slot, e.g. "S-1-004" (the live "Location" column). */
  location: string;
  addedBy: string;
  processedBy: string | null;
  amount: number;
  /** "yyyy-MM-dd HH:mm:ss" as the live API returns it. */
  dateAdded: string;
  dateProcessed: string | null;
  status: ParcelStatus;
  matricNum?: string;
}

/** One calendar day in the dashboard charts. */
export interface DailyPoint {
  date: string; // yyyy-MM-dd
  sales: number;
  collection: number;
  completed: number;
}

export interface StorageType {
  name: string; // "EXTRA SMALL"
  used: number;
  capacity: number;
}

export interface DashboardData {
  totalParcel: number;
  processedParcel: number;
  collectionParcel: number;
  totalSales: number;
  /** Per-day series. May have gaps and be unsorted (live bug) — normalise with fillDays(). */
  daily: DailyPoint[];
  storage: { total: number; types: StorageType[] };
  latest: Parcel[];
}

/** DataTables server-side request (unchanged from live). */
export interface ParcelQuery {
  start: number;
  length: number;
  orderColumn?: string;
  orderDir?: 'asc' | 'desc';
  search?: string;
  startDate?: string;
  endDate?: string;
  status?: '' | ParcelStatus;
  overdue?: boolean;
}

export interface Paged<T> {
  data: T[];
  recordsTotal: number;
  recordsFiltered: number;
}

/** Laravel 422 body: { message, errors: { field: [msg, …] } }. */
export type FieldErrors = Record<string, string>;

export type ReportType = 'daily' | 'monthly' | 'yearly';

export interface DailyReport {
  totalIn: number;
  totalOut: number;
  totalSales: number;
  /** Live "Location Breakdown": storage types labelled "Location A/B/C" (HANDOVER §11 Q7). */
  locations: { type: string; in: number; out: number; sales: number }[];
  processedBy: { name: string; parcels: number; amount: number }[];
  transactions: Parcel[];
}

/** Stored lowercase (table shows "manager"); the select shows Title Case labels. */
export type UserLevel = 'staff' | 'manager' | 'admin';

export interface User {
  id: number;
  username: string;
  fullName: string;
  shortName: string | null;
  email: string;
  level: UserLevel;
  status: string; // "Active"
}

/** Form payload; field names match the live Laravel request keys. */
export interface UserInput {
  id?: number;
  username?: string;
  full_name: string;
  short_name?: string;
  email: string;
  level: UserLevel;
  password?: string;
}

export interface ActionResult {
  status: string;
  message: string;
}

/** A parcel type & its pricing (live "configuration" category). */
export interface Category {
  id: number;
  type: string;
  prefix: string;
  price: number;
  lateCharge: number;
  maxBox: number;
  maxItems: number;
}

/** Form payload; keys match the live Laravel request. Numbers stay strings until the server validates them. */
export interface CategoryInput {
  id?: number;
  type: string;
  prefix: string;
  max_box: string;
  max_items: string;
  price: string;
  late_charge: string;
}

export interface StorageRules {
  grace_days: number;
  max_late_days: number;
}

/** Public tracker result (GET /api/parcels-public/search). */
export interface PublicParcel {
  trackingNum: string;
  status: ParcelStatus;
  location: string;
  /** Site name, e.g. "Organization A (KM)". */
  organization: string;
  dateAdded: string;
  dateProcessed: string | null;
  matricNum: string;
}

/* ---------------- Super Admin (§15) ---------------- */

/** A site: the live client_id level (one Kolej Matrikulasi campus). */
export interface Location {
  id: number;
  name: string; // "Kolej Matrikulasi Johor"
  shortName: string; // "KM Johor"
  code: string;
}

export interface LocationSummary extends Location {
  total: number;
  inCollection: number;
  overdue: number;
  completed: number;
  storageUsed: number;
  capacity: number;
  users: number;
  admins: number;
  managers: number;
  staff: number;
  sales: number;
  /** Parcels added per day, last 14 days (oldest → newest). */
  last14: number[];
}

/** Parcel row with its site, for cross-location lists. */
export interface SaParcel extends Parcel {
  locationId: number;
  locationName: string;
  paid: number;
}

export interface SaParcelQuery extends ParcelQuery {
  locationId?: number;
}

export interface SaUser extends User {
  locationId: number;
  locationName: string;
}
