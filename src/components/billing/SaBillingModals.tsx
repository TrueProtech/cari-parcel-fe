import { useState } from 'react';
import { api, type Invoice } from '@/api';
import { DateField, Field, Modal, SampleTag, Select } from '@/components/ui';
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
    // The backend records the time only; date, method and reference are not sent (Sample).
    const ok = await form.submit(() => api.saMarkInvoicePaid(invoice.id));
    if (ok) onDone(invoice);
  };

  return (
    <Modal open={!!invoice} onClose={onClose} title={`Record payment · ${invoice?.id ?? ''}`} submitLabel="Record payment" onSubmit={save} submitting={form.busy}>
      {invoice && (
        <div className="modal-stack" ref={form.ref}>
          <p className="modal-lead">
            {invoice.locationName} · RM {money(invoice.amount)} for {monthLabel(invoice.periodStart, invoice.periodEnd)}. Use this for payments made outside ChipPay, such as a bank transfer. If it was the last overdue invoice, the suspension lifts at once.
          </p>
          <Field label={<>Payment date <SampleTag /></>} error={e.paid_at} control={<DateField mode="single" aria-label="Payment date" value={v.date} onChange={(d) => set('date', d)} />} />
          <Field label={<>Payment method <SampleTag /></>} error={e.method} control={<Select aria-label="Payment method" value={v.method} onChange={(m) => set('method', m)} options={METHODS} />} />
          <Field label={<>Reference no. <SampleTag /></>} placeholder="e.g. FT2610281234" value={v.reference} onChange={(x) => set('reference', x.target.value)} error={e.reference} autoComplete="off" />
        </div>
      )}
    </Modal>
  );
}
