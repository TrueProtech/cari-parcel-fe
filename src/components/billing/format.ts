// Billing display helpers shared by the Billing pages, the invoice drawer and the A4 PDF.
import { differenceInCalendarDays, format, parseISO } from 'date-fns';
import type { Invoice, InvoiceStatus } from '@/api';
import type { PillTone } from '@/components/ui';

/** "1,234.50" (no currency; "RM" is rendered separately). */
export const money = (n: number) => n.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** yyyy-MM-dd → "Oct 31, 2026". */
export const day = (iso: string) => format(parseISO(iso), 'MMM d, yyyy');
/** yyyy-MM-dd → "Nov 1". */
export const dayShort = (iso: string) => format(parseISO(iso), 'MMM d');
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
};

export const STATUS_OPTIONS = [
  { value: 'All', label: 'All' },
  { value: 'Unpaid', label: 'Unpaid' },
  { value: 'Processing', label: 'Processing' },
  { value: 'Failed', label: 'Payment failed' },
  { value: 'Overdue', label: 'Overdue' },
  { value: 'Paid', label: 'Paid' },
];

/** Grace period when the billing settings haven't loaded (server default). */
export const DEFAULT_GRACE_DAYS = 7;

/** "7 days" / "1 day". */
export const graceLabel = (days: number) => `${days} day${days === 1 ? '' : 's'}`;

/** Grace period an issued invoice was issued with: its due date minus its issue date. */
export const graceOf = (i: Invoice) => differenceInCalendarDays(parseISO(i.dueAt), parseISO(i.issuedAt));

export const isOpen = (i: Invoice) => i.status !== 'Paid';
export const canPay = (i: Invoice) => i.status === 'Unpaid' || i.status === 'Overdue' || i.status === 'Failed';
export const sum = (xs: Invoice[]) => xs.reduce((a, i) => a + i.amount, 0);
export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

/** "Due by Oct 8, 2026." / "Overdue. Payment was due on Sep 8, 2026." */
export const dueLine = (i: Invoice) => (i.status === 'Overdue' ? `Overdue. Payment was due on ${day(i.dueAt)}.` : `Due by ${day(i.dueAt)}.`);
