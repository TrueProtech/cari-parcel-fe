// Billing display helpers shared by the Billing pages, the invoice drawer and the A4 PDF.
import { format, parseISO } from 'date-fns';
import type { BillingAccount, Invoice, InvoiceStatus } from '@/api';
import type { PillTone } from '@/components/ui';

/** "1,234.50" (no currency; "RM" is rendered separately). */
export const money = (n: number) => n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** yyyy-MM-dd → "Oct 31, 2026". */
export const day = (iso: string) => (iso ? format(parseISO(iso), 'MMM d, yyyy') : '—');
/** yyyy-MM-dd → "Nov 1". */
export const dayShort = (iso: string) => (iso ? format(parseISO(iso), 'MMM d') : '—');
/** yyyy-MM-dd → "October 2026". */
export const monthLong = (iso: string) => format(parseISO(iso), 'MMMM yyyy');

/** "Sep 1–30, 2026" or "Jul 1 – Aug 31, 2026" (rolled-over invoices span months). */
export function periodLabel(start: string, end: string) {
  const a = parseISO(start);
  const b = parseISO(end);
  if (format(a, 'yyyy-MM') === format(b, 'yyyy-MM')) return `${format(a, 'MMM d')}–${format(b, 'd, yyyy')}`;
  return `${format(a, 'MMM d')} – ${format(b, 'MMM d, yyyy')}`;
}

/** "September 2026" or "July – August 2026". */
export function monthLabel(start: string, end: string) {
  const a = parseISO(start);
  const b = parseISO(end);
  if (format(a, 'yyyy-MM') === format(b, 'yyyy-MM')) return format(a, 'MMMM yyyy');
  return format(a, 'yyyy') === format(b, 'yyyy') ? `${format(a, 'MMMM')} – ${format(b, 'MMMM yyyy')}` : `${format(a, 'MMMM yyyy')} – ${format(b, 'MMMM yyyy')}`;
}

export const STATUS_TONE: Record<InvoiceStatus, PillTone> = {
  Paid: 'green',
  Overdue: 'red',
  Failed: 'red',
  Processing: 'accent',
  Unpaid: 'amber',
  'Carried forward': 'accent',
};

export const STATUS_OPTIONS = [
  { value: 'All', label: 'All' },
  { value: 'Unpaid', label: 'Unpaid' },
  { value: 'Processing', label: 'Processing' },
  { value: 'Failed', label: 'Payment failed' },
  { value: 'Overdue', label: 'Overdue' },
  { value: 'Paid', label: 'Paid' },
  { value: 'Carried forward', label: 'Carried forward' },
];

// Carried-forward invoices owe nothing; their amount moves to the next invoice.
export const isOpen = (i: Invoice) => i.status !== 'Paid' && i.status !== 'Carried forward';
export const canPay = (i: Invoice) => i.status === 'Unpaid' || i.status === 'Overdue' || i.status === 'Failed';
export const sum = (xs: Invoice[]) => xs.reduce((a, i) => a + i.amount, 0);
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "Due by Oct 31, 2026." / "Overdue. Payment was due on Sep 30, 2026." */
export const dueLine = (i: Invoice) =>
  i.status === 'Overdue' ? `Overdue. Payment was due on ${day(i.dueAt)}.`
    : i.status === 'Carried forward' ? 'Under the minimum, so it moves to the next invoice. Nothing to pay now.'
      : i.status === 'Paid' ? 'Paid.'
        : `Due by ${day(i.dueAt)}.`;

/** Billing account status shown in the accounts table and drawer. */
export const accountStatus = (a: BillingAccount) =>
  a.suspendedManually ? 'Suspended' : a.suspendedForOverdue ? 'Suspended · overdue' : a.outstanding > 0 ? 'Unpaid' : 'Good standing';
