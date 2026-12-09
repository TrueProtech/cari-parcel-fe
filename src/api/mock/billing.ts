// Billing mock that follows the backend (docs/API.md "Billing"): one bill per billing owner (an admin),
// covering every location they own. Monthly invoices; under RM5.00 is carried forward; due
// `payment_grace_days` after the month ends; an overdue Unpaid invoice suspends the account.
// It builds the same JSON the backend returns and maps it with the live mappers, so both modes match.
import { addDays, differenceInCalendarDays, endOfMonth, format, getDaysInMonth, parseISO, startOfMonth, subMonths } from 'date-fns';
import type { AccountBilling, ActionResult, BillingAccount, ListQuery, Paged, BillingPeriod, BillingSettings, BillingSummary, Invoice } from '../types';
import { mapAccount, mapAccountBilling, mapBilling, mapInvoice, mapPeriod } from '../live';
import { db, delay, pageRows } from './db';
import { LOCATIONS, net } from './network';
import { ApiError } from '../http';

const RATE = 0.2;
const MINIMUM = 5;
const MONTHS_OF_HISTORY = 6;

const ymd = (d: Date) => format(d, 'yyyy-MM-dd');
const str = (n: number) => n.toFixed(2);
const round = (n: number) => Math.round(n * 100) / 100;

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

interface Owner {
  id: number;
  username: string;
  full_name: string;
  email: string;
  locationIds: number[];
  graceDays: number;
  manual: { at: string; reason: string | null } | null;
}

interface Inv {
  id: number;
  invoice_no: string;
  ownerId: number;
  period: string; // yyyy-MM
  parcel_count: number;
  charges: number;
  carried_in: number;
  amount: number;
  status: 'Unpaid' | 'Paid' | 'Carried forward';
  issued_at: string;
  paid_at: string | null;
}

/** The signed-in mock admin (id 1) owns locations 1 and 2: one bill for both. */
export const ADMIN_OWNER_ID = 1;

function makeOwners(): Owner[] {
  const owners: Owner[] = [
    { id: ADMIN_OWNER_ID, username: 'admin', full_name: 'Test User', email: 'test@example.com', locationIds: [1, 2], graceDays: 14, manual: null },
  ];
  LOCATIONS.filter((l) => l.id > 2).forEach((l) => {
    const u = net.users.find((x) => x.locationId === l.id && x.level === 'admin');
    owners.push({
      id: 100 + l.id,
      username: u?.username ?? `admin${l.id}`,
      full_name: u?.fullName ?? `${l.shortName} Admin`,
      email: u?.email ?? `admin${l.id}@example.com`,
      locationIds: [l.id],
      graceDays: 14,
      manual: l.id === 4 ? { at: format(addDays(new Date(), -3), 'yyyy-MM-dd HH:mm:ss'), reason: 'Contract review' } : null,
    });
  });
  return owners;
}

const owners = makeOwners();

function seedInvoices(): Inv[] {
  const r = rng(8122026);
  const thisMonth = startOfMonth(new Date());
  const out: Inv[] = [];
  let id = 1;
  owners.forEach((o) => {
    let carried = 0;
    for (let k = MONTHS_OF_HISTORY; k >= 1; k--) {
      const month = subMonths(thisMonth, k);
      let n = o.locationIds.reduce((a, lid) => a + Math.round((LOCATIONS[lid - 1]?.volume ?? 1) * getDaysInMonth(month) * (0.8 + r() * 0.4)), 0);
      // Kedah's owner (location 7): a small month that is carried forward.
      if (o.locationIds.includes(7) && k === 3) n = 20;
      if (!n) continue; // a month with no parcels has no invoice
      const charges = round(n * RATE);
      const amount = round(charges + carried);
      const status: Inv['status'] = amount < MINIMUM ? 'Carried forward' : k === 1 || (k === 2 && o.locationIds.includes(6)) ? 'Unpaid' : 'Paid';
      const issued = startOfMonth(subMonths(thisMonth, k - 1));
      out.push({
        id: id++,
        invoice_no: `INV-${String(o.id).padStart(4, '0')}-${format(month, 'yyyyMM')}`,
        ownerId: o.id,
        period: format(month, 'yyyy-MM'),
        parcel_count: n,
        charges,
        carried_in: carried,
        amount,
        status,
        issued_at: `${ymd(issued)} 09:12:44`,
        paid_at: status === 'Paid' ? `${ymd(addDays(issued, 2 + ((o.id + k) % 9)))} 10:30:00` : null,
      });
      carried = status === 'Carried forward' ? amount : 0;
    }
  });
  return out;
}

let invoices = seedInvoices();

const ownerOf = (id: number) => {
  const o = owners.find((x) => x.id === id);
  if (!o) throw new ApiError(404, 'Billing account not found');
  return o;
};
const dueDate = (inv: Inv, o: Owner) => (inv.status === 'Carried forward' ? null : ymd(addDays(endOfMonth(parseISO(`${inv.period}-01`)), o.graceDays)));
const daysOver = (inv: Inv, o: Owner) => {
  const due = dueDate(inv, o);
  return inv.status === 'Unpaid' && due ? Math.max(0, differenceInCalendarDays(new Date(), parseISO(due))) : 0;
};

/** Invoice as the backend returns it. */
const rawInvoice = (inv: Inv, o: Owner) => ({
  id: inv.id,
  invoice_no: inv.invoice_no,
  period: inv.period,
  parcel_count: inv.parcel_count,
  charges: str(inv.charges),
  carried_in: str(inv.carried_in),
  amount: str(inv.amount),
  status: inv.status,
  issued_at: inv.issued_at,
  paid_at: inv.paid_at,
  due_date: dueDate(inv, o),
  overdue: daysOver(inv, o) > 0,
  days_overdue: daysOver(inv, o),
});

function receivedThisMonth(locationId: number) {
  const prefix = format(new Date(), 'yyyy-MM');
  // Location 1 is the signed-in admin's site: count its own parcel list so it matches Parcels.
  if (locationId === 1) return db.parcels.filter((p) => p.dateAdded.startsWith(prefix)).length;
  return net.parcels.filter((p) => p.locationId === locationId && p.dateAdded.startsWith(prefix)).length;
}

const locRef = (id: number) => {
  const l = LOCATIONS[id - 1];
  return { id, name: l.name, client_code: l.code, rate: str(RATE) };
};

/** Same body as GET /api/web/billing (and /api/super/accounts/:id/billing). */
function billingBody(o: Owner) {
  const mine = invoices.filter((i) => i.ownerId === o.id).sort((a, b) => b.period.localeCompare(a.period));
  const raw = mine.map((i) => rawInvoice(i, o));
  const outstanding = round(raw.filter((i) => i.status === 'Unpaid').reduce((a, i) => a + Number(i.amount), 0));
  const overdue = round(raw.filter((i) => i.overdue).reduce((a, i) => a + Number(i.amount), 0));
  const last = mine[0];
  const carriedIn = last?.status === 'Carried forward' ? last.amount : 0;
  const locs = o.locationIds.map((lid) => {
    const n = receivedThisMonth(lid);
    return { ...locRef(lid), parcel_count: n, charges: str(n * RATE) };
  });
  const count = locs.reduce((a, l) => a + l.parcel_count, 0);
  const suspendedForOverdue = raw.some((i) => i.overdue);
  return {
    currency: 'MYR',
    minimum_payable: str(MINIMUM),
    online_payment: true,
    payment_grace_days: o.graceDays,
    account: { id: o.id, username: o.username, full_name: o.full_name, email: o.email, locations: o.locationIds.map(locRef) },
    suspended: suspendedForOverdue || !!o.manual,
    suspended_for_overdue: suspendedForOverdue,
    suspended_manually: !!o.manual,
    suspended_at: o.manual?.at ?? null,
    suspend_reason: o.manual?.reason ?? null,
    current: {
      period: format(new Date(), 'yyyy-MM'),
      parcel_count: count,
      charges: str(count * RATE),
      carried_in: str(carriedIn),
      amount: str(count * RATE + carriedIn),
      status: 'Open',
      locations: locs.map(({ rate: _rate, ...l }) => l),
    },
    outstanding: str(outstanding),
    overdue: str(overdue),
    invoices: raw,
  };
}

/** Same body as GET /api/web/billing/periods/:period. Past months spread the invoice's parcels evenly (mock only). */
function periodBody(o: Owner, period: string) {
  const b = billingBody(o);
  const inv = invoices.find((i) => i.ownerId === o.id && i.period === period);
  const open = period === b.current.period;
  const split = (n: number, parts: number) => Array.from({ length: parts }, (_, k) => Math.floor(n / parts) + (k < n % parts ? 1 : 0));
  const total = open ? b.current.parcel_count : inv?.parcel_count ?? 0;
  const locations = open
    ? b.current.locations
    : split(total, o.locationIds.length).map((n, k) => {
        const { rate: _rate, ...l } = locRef(o.locationIds[k]);
        return { ...l, parcel_count: n, charges: str(n * RATE) };
      });
  const start = parseISO(`${period}-01`);
  const dayCount = open ? new Date().getDate() : getDaysInMonth(start);
  const days = split(total, dayCount)
    .map((n, k) => ({ date: ymd(addDays(start, k)), parcel_count: n, amount: str(n * RATE) }))
    .filter((d) => d.parcel_count > 0);
  return {
    currency: 'MYR',
    period,
    status: open ? 'Open' : inv?.status ?? 'No charges',
    invoice: inv ? rawInvoice(inv, o) : null,
    parcel_count: total,
    charges: str(total * RATE),
    locations,
    days,
  };
}

/** Same row as GET /api/super/accounts. */
function accountRow(o: Owner) {
  const b = billingBody(o);
  const over = b.invoices.filter((i) => i.overdue);
  return {
    ...b.account,
    payment_grace_days: o.graceDays,
    outstanding: b.outstanding,
    overdue: b.overdue,
    overdue_invoices: over.length,
    max_days_overdue: over.reduce((a, i) => Math.max(a, i.days_overdue), 0),
    suspended: b.suspended,
    suspended_for_overdue: b.suspended_for_overdue,
    suspended_manually: b.suspended_manually,
    suspended_at: b.suspended_at,
    suspend_reason: b.suspend_reason,
  };
}

function findInvoice(no: string) {
  const inv = invoices.find((i) => i.invoice_no === no);
  if (!inv) throw new ApiError(404, `Invoice ${no} not found`);
  return inv;
}

function markPaid(no: string) {
  const inv = findInvoice(no);
  if (inv.status === 'Carried forward') throw new ApiError(400, `Invoice ${no} is under the RM${str(MINIMUM)} minimum and was carried into the next invoice`);
  invoices = invoices.map((i) => (i.invoice_no === no && i.status === 'Unpaid' ? { ...i, status: 'Paid', paid_at: format(new Date(), 'yyyy-MM-dd HH:mm:ss') } : i));
}

const ok = (message: string): ActionResult => ({ status: 'success', message });
const admin = () => ownerOf(ADMIN_OWNER_ID);

export const billingMock = {
  /** Admin: own bill (all locations the admin owns). */
  async billingSummary(): Promise<BillingSummary> {
    return delay(mapBilling(billingBody(admin())));
  },

  async billingPeriod(period: string): Promise<BillingPeriod> {
    if (!/^\d{4}-\d{2}$/.test(period)) throw new ApiError(422, 'The period must be in YYYY-MM format.', { period: 'The period must be in YYYY-MM format.' });
    return delay(mapPeriod(periodBody(admin(), period)));
  },

  async invoices(): Promise<Invoice[]> {
    const b = billingBody(admin());
    return delay(b.invoices.map((r) => mapInvoice(r, b)));
  },

  /** Admin: CHIP checkout. The mock has no checkout page, so the payment succeeds at once. */
  async payInvoice(id: string): Promise<{ checkoutUrl: string | null }> {
    const inv = findInvoice(id);
    if (inv.status === 'Paid') throw new ApiError(400, `Invoice ${id} is already paid`);
    markPaid(id);
    return delay({ checkoutUrl: null }, 600);
  },

  async invoicePayment(id: string): Promise<Invoice> {
    const inv = findInvoice(id);
    const o = ownerOf(inv.ownerId);
    return delay(mapInvoice(rawInvoice(inv, o), billingBody(o)));
  },

  /* ---------- Super Admin: billing accounts ---------- */

  async saAccounts(flagged?: boolean): Promise<BillingAccount[]> {
    const rows = owners.map(accountRow).map(mapAccount);
    const list = flagged ? rows.filter((a) => a.suspended) : rows;
    // Suspended first, then most days overdue.
    return delay(list.sort((a, b) => Number(b.suspended) - Number(a.suspended) || b.maxDaysOverdue - a.maxDaysOverdue));
  },

  async saAccountList(q: ListQuery & { flagged?: boolean }): Promise<Paged<BillingAccount>> {
    const rows = await billingMock.saAccounts(q.flagged);
    return pageRows(rows, q, (a) => [a.fullName, a.username, a.email, ...a.locations.map((l) => l.name)]);
  },

  async saAccountBilling(id: number): Promise<AccountBilling> {
    return delay(mapAccountBilling(billingBody(ownerOf(id))));
  },

  async saSetGraceDays(id: number, days: number): Promise<ActionResult> {
    if (!Number.isInteger(days) || days < 0 || days > 365) {
      const msg = 'The payment grace days must be a whole number from 0 to 365.';
      throw new ApiError(422, msg, { payment_grace_days: msg });
    }
    ownerOf(id).graceDays = days;
    return delay(ok('Grace days saved'));
  },

  async saSuspend(id: number, reason?: string): Promise<ActionResult> {
    const o = ownerOf(id);
    if (o.manual || billingBody(o).suspended) throw new ApiError(400, 'Account is already suspended');
    if (reason && reason.length > 255) {
      const msg = 'The reason may not be greater than 255 characters.';
      throw new ApiError(422, msg, { reason: msg });
    }
    o.manual = { at: format(new Date(), 'yyyy-MM-dd HH:mm:ss'), reason: reason?.trim() || null };
    return delay(ok('Account suspended'));
  },

  async saUnsuspend(id: number): Promise<ActionResult> {
    const o = ownerOf(id);
    if (!o.manual) {
      throw new ApiError(400, billingBody(o).suspended ? 'Account is suspended for an overdue invoice: mark it paid or raise the grace days' : 'Account is not suspended');
    }
    o.manual = null;
    return delay(ok('Account unsuspended'));
  },

  async saMarkInvoicePaid(id: string): Promise<ActionResult> {
    markPaid(id);
    return delay(ok('Invoice marked paid'));
  },

  /** A location's invoices are its owner's invoices. */
  async saInvoices(locationId?: number): Promise<Invoice[]> {
    const o = owners.find((x) => locationId !== undefined && x.locationIds.includes(locationId));
    if (!o) return delay([]);
    const b = billingBody(o);
    return delay(b.invoices.map((r) => mapInvoice(r, b)));
  },

  /* ---------- Not served by the backend (Sample) ---------- */

  /** Network-wide running month; the backend has no such total. */
  async saBillingSummary(): Promise<BillingSummary> {
    const all = owners.map(billingBody);
    const s = mapBilling(all[0]);
    const parcels = all.reduce((a, b) => a + b.current.parcel_count, 0);
    return delay({ ...s, running: { ...s.running, parcels, amount: round(parcels * RATE) }, locations: LOCATIONS.length });
  },

  /** Default fee + minimum; the backend sets the fee per location and fixes the minimum. */
  async saBillingSettings(): Promise<BillingSettings> {
    return delay({ rate: RATE, minimum: MINIMUM });
  },

  async saSendInvoiceReminder(id: string): Promise<ActionResult> {
    findInvoice(id);
    return delay(ok('Reminder sent'));
  },
};
