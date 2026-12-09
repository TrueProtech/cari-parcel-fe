// Domain types used by the UI. The real backend responses are mapped into these
// in src/api/live.ts, so pages never depend on the raw live payload shape.

export type Role = 'admin' | 'super_admin';

export interface AuthUser {
  id: number;
  name: string;
  username: string;
  role: Role;
  /** Backend level: staff | manager | admin | superadmin. */
  level: string;
  /** Owns the location's bill; only owners see Billing. */
  billingOwner: boolean;
  /** Owner's account is suspended; only Billing works. */
  suspended: boolean;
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
/** One page of a server list. `length` of ALL_ROWS asks for every row (exports). */
export interface ListQuery {
  start: number;
  length: number;
  orderColumn?: string;
  orderDir?: 'asc' | 'desc';
  search?: string;
}

export interface ParcelQuery extends ListQuery {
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

/** 422 field errors, one message per field (backend sends { message, errors: { field: [msg, …] } }). */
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
  /** System fee per parcel checked in, in RM. Unset when the report spans several locations. */
  feeRate?: number;
  /** What the period's check-ins were charged, in RM, and how many parcels that covers. */
  charges?: number;
  chargedParcels?: number;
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

/** Form payload; field names match the backend request keys. */
export interface UserInput {
  id?: number;
  username?: string;
  full_name: string;
  short_name?: string;
  email: string;
  level: UserLevel;
  password?: string;
  /** Edit only: "Active" | "Inactive" (Inactive users can't sign in). */
  status?: string;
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

/** Form payload; keys match the backend request. Numbers stay strings until the server validates them. */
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
  /** Parcels received per calendar month, last 12 months (oldest → newest; the last is the current month so far). Independent of the date range. */
  monthly?: { month: string /* yyyy-MM */; received: number }[];
  /** Campus status (design SA-Locations): Suspended campuses can't sign in and aren't billed. Defaults to Active. */
  status?: LocationStatus;
  /** Platform fee per parcel for this location; mock leaves it unset (billing settings rate applies). */
  feeRate?: number;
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

/** Super Admin account: not tied to a location (access to all locations). */
export interface SuperAdminAccount {
  id: number;
  username: string;
  fullName: string;
  shortName: string | null;
  email: string;
  status: string; // "Active" | "Inactive"
}

/** Create / edit payload for a Super Admin account (keys match the backend user request). */
export interface SuperAdminInput {
  id?: number;
  username?: string;
  full_name: string;
  short_name?: string;
  email: string;
  status?: string;
  password?: string;
}

/* ---------------- Billing (location invoices) ---------------- */

/** Shown status. "Overdue" = still open after the due date; "Failed" = last ChipPay attempt failed. */
export type InvoiceStatus = 'Unpaid' | 'Processing' | 'Failed' | 'Overdue' | 'Paid' | 'Carried forward';

export interface InvoicePayment {
  paidAt: string; // yyyy-MM-dd
  method: string; // "ChipPay" | "Bank transfer" | …
  reference: string;
}

/** One month-end invoice for one location: RM rate × parcels received in the period. */
export interface Invoice {
  id: string; // "INV-202610-001"
  locationId: number;
  locationName: string;
  /** Location admin the invoice is addressed to. */
  attn: string;
  email: string;
  periodStart: string; // yyyy-MM-dd
  periodEnd: string; // yyyy-MM-dd (spans months when a small month rolled over)
  parcels: number;
  /** Rate the invoice was issued with (RM per parcel). */
  rate: number;
  amount: number;
  issuedAt: string; // yyyy-MM-dd
  dueAt: string; // yyyy-MM-dd
  status: InvoiceStatus;
  /** e.g. "Includes RM 4.00 (20 parcels) from July, rolled over …" */
  note: string | null;
  /** Date of the last failed ChipPay attempt (status Failed). */
  failedAt: string | null;
  payment: InvoicePayment | null;
}

export interface BillingSettings {
  /** RM per parcel received. */
  rate: number;
  /** Months under this amount roll over to the next month-end invoice. */
  minimum: number;
}

/** Form payload; numbers stay strings until the server validates them. */
export interface BillingSettingsInput {
  rate: string;
  minimum: string;
}

/** Charges for the current (not yet invoiced) month. */
export interface RunningCharges {
  periodStart: string;
  periodEnd: string; // today
  parcels: number;
  amount: number;
  /** Parcels rolled over from earlier months below the minimum (already in `parcels`). */
  carriedParcels: number;
  nextInvoiceDate: string; // yyyy-MM-dd
}

export interface BillingSummary {
  settings: BillingSettings;
  running: RunningCharges;
  /** Number of locations billed (Super Admin: all; admin: 1). */
  locations: number;
  /** Live only. False when CHIP is not configured. */
  onlinePayment?: boolean;
  /** Live only. Days after the 1st of the next month an invoice is due (November + 14 = Dec 15). */
  paymentGraceDays?: number;
  suspended?: boolean;
  /** Suspended by a super admin; paying does not lift it. */
  suspendedManually?: boolean;
  suspendReason?: string | null;
}

/** Super Admin "Record payment" for payments made outside ChipPay. */
export interface MarkPaidInput {
  paid_at: string; // yyyy-MM-dd
  method: string;
  reference: string;
}

/** Signed-in user's own password change (sidebar key button). */
export interface ChangePasswordInput {
  current_password: string;
  password: string;
  password_confirmation: string;
}

/** Super Admin Daily Report (design: SA-Report): breakdown per site, transactions carry their site. */
export interface SaDailyReport extends DailyReport {
  sites: { id: number; name: string; shortName: string; in: number; out: number; sales: number; charges?: number; chargedParcels?: number }[];
  transactions: SaParcel[];
}

export type LocationStatus = 'Active' | 'Suspended' | 'Inactive';

/** Super Admin "New location" drawer payload (design SA-Locations): campus + copied settings + first admin. */
export interface LocationInput {
  name: string;
  short_name: string;
  status: LocationStatus;
  /** Location whose parcel types, prices and storage rules are copied. */
  copy_from: number;
  admin_full_name: string;
  admin_username: string;
  admin_email: string;
  admin_password: string;
  /** Backend location code: letters, numbers, - and _. */
  client_code?: string;
  /** RM per parcel, e.g. "0.20". */
  platform_fee?: string;
  admin_short_name?: string;
}

/* ---------------- Billing accounts (Super Admin) ---------------- */

/** One billing owner (an admin). All their locations go on one bill. */
export interface BillingAccount {
  id: number;
  username: string;
  fullName: string;
  email: string;
  locations: { id: number; name: string; code: string; rate: number }[];
  paymentGraceDays: number;
  outstanding: number;
  overdue: number;
  overdueInvoices: number;
  maxDaysOverdue: number;
  suspended: boolean;
  suspendedForOverdue: boolean;
  suspendedManually: boolean;
  suspendedAt: string | null;
  suspendReason: string | null;
}

/** An account's bill: same body as the admin's own Billing page. */
export interface AccountBilling {
  account: BillingAccount;
  summary: BillingSummary;
  invoices: Invoice[];
}

/** A location plus its admin, who owns its bill (`/api/super/merchants`). `admin` is null when the location has no owner. */
export interface Merchant {
  id: number;
  name: string;
  code: string;
  platformFee: number;
  admin: { id: number; username: string; fullName: string; shortName: string; email: string; status: string } | null;
  suspended: boolean;
}

/** Partial merchant update; send only what changed. */
export type MerchantPatch = Partial<Record<'name' | 'platform_fee' | 'username' | 'full_name' | 'short_name' | 'email' | 'status', string>>;

/** One billing month split by location and by day (`GET /api/web/billing/periods/:period`). Charges exclude carried balance. */
export interface BillingPeriod {
  period: string;
  status: string;
  parcels: number;
  charges: number;
  locations: { id: number; name: string; code: string; parcels: number; charges: number }[];
  days: { date: string; parcels: number; amount: number }[];
}
