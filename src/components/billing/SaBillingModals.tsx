import { useId, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { addDays, format, getDate, isSameMonth, isToday, parseISO } from 'date-fns';
import { api, type BillingSettingsChange, type BillingSettingsInput, type Invoice } from '@/api';
import { DateField, Field, FieldError, Modal, Select, toApiDate } from '@/components/ui';
import { useServerForm } from '@/hooks/useServerForm';
import { day, dayShort, graceLabel, money, monthLabel } from './format';
import './billing.css';

const METHODS = ['Bank transfer', 'FPX', 'Cheque', 'Cash', 'Other'].map((m) => ({ value: m, label: m }));

/** "Record payment · INV-…" — for payments made outside ChipPay (design: SA-Billing `mpOn`). */
export function MarkPaidModal({ invoice, onClose, onDone }: { invoice: Invoice | null; onClose: () => void; onDone: (inv: Invoice) => void }) {
  const form = useServerForm({ date: new Date(), method: 'Bank transfer', reference: '' });
  const [lastId, setLastId] = useState<string | null>(null);
  if ((invoice?.id ?? null) !== lastId) {
    setLastId(invoice?.id ?? null);
    form.reset({ date: new Date(), method: 'Bank transfer', reference: '' });
  }
  const { values: v, set, errors: e } = form;

  const save = async () => {
    if (!invoice) return;
    const ok = await form.submit((x) => api.saMarkInvoicePaid(invoice.id, { paid_at: toApiDate(x.date), method: x.method, reference: x.reference }));
    if (ok) onDone(invoice);
  };

  return (
    <Modal open={!!invoice} onClose={onClose} title={`Record payment · ${invoice?.id ?? ''}`} submitLabel="Record payment" onSubmit={save} submitting={form.busy}>
      {invoice && (
        <div className="modal-stack" ref={form.ref}>
          <p className="modal-lead">
            {invoice.locationName} · RM {money(invoice.amount)} for {monthLabel(invoice.periodStart, invoice.periodEnd)}. Use this for payments made outside ChipPay, such as a bank transfer.
          </p>
          <Field label="Payment date" required error={e.paid_at} control={<DateField mode="single" aria-label="Payment date" value={v.date} onChange={(d) => set('date', d)} />} />
          <Field label="Payment method" error={e.method} control={<Select aria-label="Payment method" value={v.method} onChange={(m) => set('method', m)} options={METHODS} />} />
          <Field label="Reference no." required placeholder="e.g. FT2610281234" value={v.reference} onChange={(x) => set('reference', x.target.value)} error={e.reference} autoComplete="off" />
        </div>
      )}
    </Modal>
  );
}

const REMARKS_MAX = 200;
const GRACE_MIN = 1;
const GRACE_MAX = 30;

/** Draft grace period → days, or null while it isn't a whole number in range (display only; the server validates). */
const draftGrace = (s: string) => {
  const t = s.trim();
  return /^\d+$/.test(t) && +t >= GRACE_MIN && +t <= GRACE_MAX ? +t : null;
};

/** "Oct 1, 2026 · Super Admin · “Set grace period to 7 days.”" (design SA-Billing `lastChange`). */
const changeLine = (c: BillingSettingsChange) =>
  [isToday(parseISO(c.at)) ? 'Today' : day(c.at), c.by, c.remarks ? `“${c.remarks}”` : 'No remarks'].filter(Boolean).join(' · ');

/**
 * Billing settings: rate per parcel, minimum invoice, grace period (+ remarks for the change history)
 * (design: SA-Billing `bsOn`). `onDone` gets the toast text for the saved change.
 */
export function BillingSettingsModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (message: string) => void }) {
  const current = useQuery({ queryKey: ['billing', 'settings'], queryFn: () => api.saBillingSettings(), enabled: open });
  const summary = useQuery({ queryKey: ['billing', 'sa', 'summary'], queryFn: () => api.saBillingSummary(), enabled: open });
  const form = useServerForm<BillingSettingsInput>({ rate: '', minimum: '', grace_days: '', remarks: '' });
  const [seeded, setSeeded] = useState<string>('');
  const c = current.data;
  const key = open && c ? `${c.rate}/${c.minimum}/${c.graceDays}/${current.dataUpdatedAt}` : '';
  if (key !== seeded) {
    setSeeded(key);
    if (key && c) form.reset({ rate: c.rate.toFixed(2), minimum: c.minimum.toFixed(2), grace_days: String(c.graceDays), remarks: '' });
  }
  const { values: v, set, errors: e } = form;
  const remarksId = useId();

  // "Overdue after" preview: the next invoice's due date under the draft grace period.
  const nextInvoice = summary.data?.running.nextInvoiceDate ? parseISO(summary.data.running.nextInvoiceDate) : null;
  const g = draftGrace(v.grace_days);
  const nextDue = nextInvoice && g !== null ? addDays(nextInvoice, g) : null;
  const overdueAfter =
    g === null ? '—' : nextInvoice && nextDue && !isSameMonth(nextDue, nextInvoice) ? `${graceLabel(g)} after the invoice date` : `Day ${(nextDue ? getDate(nextDue) : g + 1)} of the month`;

  const save = async () => {
    const ok = await form.submit((x) => api.saSaveBillingSettings(x));
    if (!ok) return;
    const days = Number(v.grace_days.trim());
    onDone(
      nextInvoice
        ? `Grace period ${graceLabel(days)}. The ${dayShort(format(nextInvoice, 'yyyy-MM-dd'))} invoice will be due ${dayShort(format(addDays(nextInvoice, days), 'yyyy-MM-dd'))}.`
        : `Grace period ${graceLabel(days)}. Applies from the next invoice.`,
    );
  };

  const facts: [string, string][] = [
    ['Applies to', 'All campuses'],
    ['Charged on', 'Each parcel received'],
    ['Invoice date', '1st of the month, for the previous month'],
    ['Due date', 'Invoice date + grace period'],
    ['Below the minimum', 'Rolls over to the next month end'],
    ['Payment', 'ChipPay'],
  ];

  return (
    <Modal open={open} onClose={onClose} title="Billing settings" submitLabel="Save settings" onSubmit={save} submitting={form.busy || current.isPending}>
      <div className="modal-stack" ref={form.ref}>
        <div className="modal-grid">
          <Field label="Rate per parcel (RM)" required inputMode="decimal" value={v.rate} onChange={(x) => set('rate', x.target.value)} error={e.rate} />
          <Field label="Minimum invoice (RM)" required inputMode="decimal" value={v.minimum} onChange={(x) => set('minimum', x.target.value)} error={e.minimum} />
          <div className="bs-fld">
            <Field label="Grace period (days)" required inputMode="numeric" value={v.grace_days} onChange={(x) => set('grace_days', x.target.value)} error={e.grace_days} autoComplete="off" />
            <small className="bs-small">1–30 days · default 7</small>
          </div>
          <div className="bs-fld">
            <Field label="Overdue after" value={overdueAfter} disabled readOnly />
            <small className="bs-small">
              {nextInvoice ? `Next invoice ${dayShort(format(nextInvoice, 'yyyy-MM-dd'))} → due ${nextDue ? dayShort(format(nextDue, 'yyyy-MM-dd')) : '—'}` : ' '}
            </small>
          </div>
        </div>
        <div className="field">
          <label htmlFor={remarksId} className="bs-rmk-lbl">
            <span>
              Remarks <span className="bs-opt">(optional)</span>
            </span>
            <span className="bs-opt num" aria-live="polite">
              {v.remarks.length}/{REMARKS_MAX}
            </span>
          </label>
          <textarea
            id={remarksId}
            className={`input bs-remarks${e.remarks ? ' is-invalid' : ''}`}
            maxLength={REMARKS_MAX}
            placeholder="Why is this changing? e.g. Extended grace period for the semester break."
            value={v.remarks}
            onChange={(x) => set('remarks', x.target.value)}
            aria-invalid={e.remarks ? true : undefined}
            aria-describedby={`${remarksId}-hint${e.remarks ? ` ${remarksId}-err` : ''}`}
          />
          {e.remarks && <FieldError id={`${remarksId}-err`}>{e.remarks}</FieldError>}
          <small className="bs-small" id={`${remarksId}-hint`}>
            Saved with the change history. Only super admins can see it.
          </small>
        </div>
        {c?.lastChange && (
          <div className="bs-last">
            <span>Last change</span>
            <b>{changeLine(c.lastChange)}</b>
          </div>
        )}
        <div className="bs-facts">
          {facts.map(([k, val]) => (
            <div key={k}>
              <span>{k}</span>
              <b>{val}</b>
            </div>
          ))}
        </div>
        <p className="bs-hint">Changes apply from the next billing period. Invoices already issued keep the rate and due date they were issued with.</p>
      </div>
    </Modal>
  );
}
