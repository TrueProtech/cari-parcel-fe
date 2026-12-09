// Billing mock: month-end invoices per location. MOCKUP DATA ONLY (design-source Billing / SA-Billing).
// Rules: RM rate per parcel received; invoiced on the 1st for the previous month, due at the end of the
// issue month; a month under the minimum rolls over to the next month-end invoice.
import { addDays, addMonths, endOfMonth, format, getDaysInMonth, isAfter, startOfMonth, subMonths } from 'date-fns';
import type {
  ActionResult, BillingSettings, BillingSettingsInput, BillingSummary, Invoice, InvoiceStatus, MarkPaidInput, RunningCharges,
} from '../types';
import { db, delay } from './db';
import { validate } from './laravel';
import { LOCATIONS, net } from './network';
import { ApiError } from '../http';

/** The admin's own site in the network (Admin pages bill this location). */
export const ADMIN_LOCATION_ID = 1;
const MONTHS_OF_HISTORY = 6;

const ymd = (d: Date) => format(d, 'yyyy-MM-dd');
const money = (n: number) => n.toFixed(2);

function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

type State = 'open' | 'processing' | 'failed' | 'paid';
interface Row extends Omit<Invoice, 'status'> {
  state: State;
}

const settings: BillingSettings = { rate: 0.2, minimum: 5 };

function contact(locationId: number) {
  if (locationId === ADMIN_LOCATION_ID) return { attn: 'Test User', email: 'test@example.com' };
  const u = net.users.find((x) => x.locationId === locationId && x.level === 'admin') ?? net.users.find((x) => x.locationId === locationId);
  return { attn: u?.fullName ?? 'Location Admin', email: u?.email ?? '' };
}

/** Rolled-over parcels per location that are not invoiced yet (added to the running month). */
const carry = new Map<number, number>();

function seed(): Row[] {
  const r = rng(8122026);
  const today = new Date();
  const thisMonth = startOfMonth(today);
  const out: Row[] = [];
  LOCATIONS.forEach((l) => {
    const { attn, email } = contact(l.id);
    let carried = 0;
    let carriedFrom: Date | null = null;
    for (let k = MONTHS_OF_HISTORY; k >= 1; k--) {
      const month = subMonths(thisMonth, k);
      let n = Math.round(l.volume * getDaysInMonth(month) * (0.8 + r() * 0.4));
      // KM Kedah: the oldest month is small, so it rolls over (design example).
      if (l.id === 7 && k === MONTHS_OF_HISTORY - 2) n = 20;
      const total = n + carried;
      if (total * settings.rate < settings.minimum) {
        carriedFrom ??= month;
        carried = total;
        continue;
      }
      const issued = addMonths(month, 1);
      const due = endOfMonth(issued);
      const from = carriedFrom ?? month;
      const note = carried
        ? `Includes RM ${money(carried * settings.rate)} (${carried} parcels) from ${format(from, 'MMMM')}, rolled over because ${format(from, 'MMMM')} was below the RM ${money(settings.minimum)} minimum.`
        : null;

      // Latest batch (issued this month): a mix of open / failed / processing / paid, as in the design.
      let state: State = 'paid';
      let failedAt: string | null = null;
      if (k === 1) {
        if ([1, 3, 4, 6, 8].includes(l.id)) state = 'open';
        if (l.id === 3) {
          state = 'failed';
          failedAt = ymd(addDays(today, -1));
        }
        if (l.id === 8) state = 'processing';
      } else if (k === 2 && l.id === 6) {
        state = 'open'; // past its due date → Overdue
      }
      const paidOn = addDays(issued, 2 + ((l.id * 5 + k) % 20));
      out.push({
        id: `INV-${format(issued, 'yyyyMM')}-${String(l.id).padStart(3, '0')}`,
        locationId: l.id,
        locationName: l.name,
        attn,
        email,
        periodStart: ymd(from),
        periodEnd: ymd(endOfMonth(month)),
        parcels: total,
        rate: settings.rate,
        amount: Math.round(total * settings.rate * 100) / 100,
        issuedAt: ymd(issued),
        dueAt: ymd(due),
        state,
        note,
        failedAt,
        payment:
          state === 'paid'
            ? { paidAt: ymd(isAfter(paidOn, today) ? today : paidOn), method: 'ChipPay', reference: `CP${2600000 + l.id * 7919 + k * 131}` }
            : null,
      });
      carried = 0;
      carriedFrom = null;
    }
    if (carried) carry.set(l.id, carried);
  });
  return out;
}

let rows = seed();

function shown(row: Row): Invoice {
  const { state, ...rest } = row;
  const overdue = state === 'open' && row.dueAt < ymd(new Date());
  const status: InvoiceStatus = state === 'paid' ? 'Paid' : state === 'processing' ? 'Processing' : state === 'failed' ? 'Failed' : overdue ? 'Overdue' : 'Unpaid';
  return { ...rest, status };
}

const byNewest = (a: Row, b: Row) => b.issuedAt.localeCompare(a.issuedAt) || a.locationId - b.locationId;

function receivedThisMonth(locationId: number) {
  const prefix = format(new Date(), 'yyyy-MM');
  // The admin's own site reads its own parcel list, so the number matches its Parcels page.
  if (locationId === ADMIN_LOCATION_ID) return db.parcels.filter((p) => p.dateAdded.startsWith(prefix)).length;
  return net.parcels.filter((p) => p.locationId === locationId && p.dateAdded.startsWith(prefix)).length;
}

function running(locationIds: number[]): RunningCharges {
  const today = new Date();
  const carried = locationIds.reduce((a, id) => a + (carry.get(id) ?? 0), 0);
  const parcels = locationIds.reduce((a, id) => a + receivedThisMonth(id), 0) + carried;
  return {
    periodStart: ymd(startOfMonth(today)),
    periodEnd: ymd(today),
    parcels,
    amount: Math.round(parcels * settings.rate * 100) / 100,
    carriedParcels: carried,
    nextInvoiceDate: ymd(addMonths(startOfMonth(today), 1)),
  };
}

function find(id: string) {
  const row = rows.find((x) => x.id === id);
  if (!row) throw new ApiError(404, 'Invoice not found.');
  return row;
}

const update = (id: string, patch: Partial<Row>) => {
  rows = rows.map((x) => (x.id === id ? { ...x, ...patch } : x));
};

export const billingMock = {
  /** Admin: own location's summary (rate, running month). */
  async billingSummary(): Promise<BillingSummary> {
    return delay({ settings: { ...settings }, running: running([ADMIN_LOCATION_ID]), locations: 1 });
  },

  /** Admin: own location's invoices, newest first. */
  async invoices(): Promise<Invoice[]> {
    return delay(rows.filter((x) => x.locationId === ADMIN_LOCATION_ID).sort(byNewest).map(shown));
  },

  /**
   * Admin: start a ChipPay payment. Live returns the ChipPay checkout URL to redirect to.
   * The mock has no checkout page: the invoice goes to Processing and ChipPay "confirms" a few seconds later.
   */
  async payInvoice(id: string): Promise<{ checkoutUrl: string | null }> {
    const row = find(id);
    if (row.state === 'paid' || row.state === 'processing') throw new ApiError(409, 'This invoice is already paid or being paid.');
    update(id, { state: 'processing', failedAt: null });
    setTimeout(() => {
      if (rows.find((x) => x.id === id)?.state === 'processing') {
        update(id, { state: 'paid', payment: { paidAt: ymd(new Date()), method: 'ChipPay', reference: `CP${Math.floor(2600000 + Math.random() * 99999)}` } });
      }
    }, 8000);
    return delay({ checkoutUrl: null }, 600);
  },

  /** Admin: the invoice after returning from the payment page. */
  async invoicePayment(id: string): Promise<Invoice> {
    return delay(shown(find(id)));
  },

  /* ---------- Super Admin ---------- */

  async saBillingSummary(): Promise<BillingSummary> {
    return delay({ settings: { ...settings }, running: running(LOCATIONS.map((l) => l.id)), locations: LOCATIONS.length });
  },

  async saInvoices(locationId?: number): Promise<Invoice[]> {
    return delay(rows.filter((x) => !locationId || x.locationId === locationId).sort(byNewest).map(shown));
  },

  async saMarkInvoicePaid(id: string, input: MarkPaidInput): Promise<ActionResult> {
    validate(input as unknown as Record<string, unknown>, { paid_at: ['required'], method: ['required'], reference: ['required'] });
    const row = find(id);
    if (row.state === 'paid') throw new ApiError(409, 'This invoice is already paid.');
    update(id, { state: 'paid', failedAt: null, payment: { paidAt: input.paid_at, method: input.method, reference: input.reference.trim() } });
    return delay({ status: 'success', message: 'Payment recorded' });
  },

  async saSendInvoiceReminder(id: string): Promise<ActionResult> {
    find(id);
    return delay({ status: 'success', message: 'Reminder sent' });
  },

  async saBillingSettings(): Promise<BillingSettings> {
    return delay({ ...settings });
  },

  async saSaveBillingSettings(input: BillingSettingsInput): Promise<ActionResult> {
    validate(input as unknown as Record<string, unknown>, { rate: ['required', 'numeric'], minimum: ['required', 'numeric'] });
    const rate = Number(input.rate);
    const minimum = Number(input.minimum);
    const errors: Record<string, string> = {};
    if (rate <= 0) errors.rate = 'The rate field must be greater than 0.';
    if (minimum < 0) errors.minimum = 'The minimum field must be at least 0.';
    if (Object.keys(errors).length) throw new ApiError(422, Object.values(errors)[0], errors);
    // Invoices already issued keep their rate; only new charges use the new values.
    settings.rate = rate;
    settings.minimum = minimum;
    return delay({ status: 'success', message: 'Billing settings saved' });
  },
};
