import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { api, type BillingSettingsInput, type Invoice } from '@/api';
import { DateField, Field, Modal, Select, toApiDate } from '@/components/ui';
import { useServerForm } from '@/hooks/useServerForm';
import { money, monthLabel } from './format';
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

/** Billing settings: rate per parcel + minimum invoice (design: SA-Billing `bsOn`). */
export function BillingSettingsModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: () => void }) {
  const current = useQuery({ queryKey: ['billing', 'settings'], queryFn: () => api.saBillingSettings(), enabled: open });
  const form = useServerForm<BillingSettingsInput>({ rate: '', minimum: '' });
  const [seeded, setSeeded] = useState<string>('');
  const key = open && current.data ? `${current.data.rate}/${current.data.minimum}/${current.dataUpdatedAt}` : '';
  if (key !== seeded) {
    setSeeded(key);
    if (key && current.data) form.reset({ rate: current.data.rate.toFixed(2), minimum: current.data.minimum.toFixed(2) });
  }
  const { values: v, set, errors: e } = form;

  const save = async () => {
    if (await form.submit((x) => api.saSaveBillingSettings(x))) onDone();
  };

  const facts: [string, string][] = [
    ['Applies to', 'All campuses'],
    ['Charged on', 'Each parcel received'],
    ['Invoice date', '1st of the month, for the previous month'],
    ['Due date', 'End of the issue month'],
    ['Below the minimum', 'Rolls over to the next month end'],
    ['Payment', 'ChipPay'],
  ];

  return (
    <Modal open={open} onClose={onClose} title="Billing settings" submitLabel="Save settings" onSubmit={save} submitting={form.busy || current.isPending}>
      <div className="modal-stack" ref={form.ref}>
        <div className="modal-grid">
          <Field label="Rate per parcel (RM)" required inputMode="decimal" value={v.rate} onChange={(x) => set('rate', x.target.value)} error={e.rate} />
          <Field label="Minimum invoice (RM)" required inputMode="decimal" value={v.minimum} onChange={(x) => set('minimum', x.target.value)} error={e.minimum} />
        </div>
        <div className="bs-facts">
          {facts.map(([k, val]) => (
            <div key={k}>
              <span>{k}</span>
              <b>{val}</b>
            </div>
          ))}
        </div>
        <p className="bs-hint">Changes apply from the next billing period. Invoices already issued keep the rate they were issued with.</p>
      </div>
    </Modal>
  );
}
