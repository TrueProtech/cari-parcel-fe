import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, type Invoice } from '@/api';
import { PageHeader } from '@/components/layout/AppShell';
import { Card, DataTable, Select, useToast } from '@/components/ui';
import { BillKpi } from '@/components/billing/BillKpi';
import { BillIcon } from '@/components/billing/BillIcon';
import { InvoiceDrawer } from '@/components/billing/InvoiceDrawer';
import { invoiceColumns, invoiceRowClass } from '@/components/billing/columns';
import { dayShort, DEFAULT_GRACE_DAYS, graceLabel, isOpen, money, monthLong, plural, STATUS_OPTIONS, sum } from '@/components/billing/format';
import { format, parseISO } from 'date-fns';
import '@/components/billing/billing.css';

/** Location admin Billing (design: Billing.dc.html): rules note, 4 KPIs, invoice list + drawer, ChipPay. */
export default function Billing() {
  const toast = useToast();
  const qc = useQueryClient();
  const [status, setStatus] = useState('All');
  const [openId, setOpenId] = useState<string | null>(null);

  const summary = useQuery({ queryKey: ['billing', 'summary'], queryFn: () => api.billingSummary() });
  const invoices = useQuery({
    queryKey: ['billing', 'invoices'],
    queryFn: () => api.invoices(),
    // While a ChipPay payment is processing, poll so the invoice updates when ChipPay confirms.
    refetchInterval: (q) => (q.state.data?.some((i) => i.status === 'Processing') ? 4000 : false),
  });

  const all = useMemo(() => invoices.data ?? [], [invoices.data]);
  const rows = useMemo(() => all.filter((i) => status === 'All' || i.status === status), [all, status]);
  const selected = all.find((i) => i.id === openId) ?? null;

  const pay = useMutation({
    mutationFn: (inv: Invoice) => api.payInvoice(inv.id),
    onSuccess: (r) => {
      toast.success('Redirecting to ChipPay', 'You’ll complete the payment on ChipPay.');
      // Live: ChipPay hosts the checkout page. The mock has none and just marks the invoice Processing.
      if (r.checkoutUrl) window.location.assign(r.checkoutUrl);
      else qc.invalidateQueries({ queryKey: ['billing'] });
    },
    onError: () => toast.error('Couldn’t reach ChipPay', 'ChipPay didn’t respond. No money was taken. Please try again.'),
  });

  const columns = useMemo(() => invoiceColumns((i) => setOpenId(i.id)), []);

  // KPIs
  const open = all.filter(isOpen);
  const nextDue = [...open].sort((a, b) => a.dueAt.localeCompare(b.dueAt))[0];
  const overdue = open.filter((i) => i.status === 'Overdue');
  const dueCtx = !open.length
    ? 'Nothing to pay'
    : overdue.length
      ? `${plural(overdue.length, 'overdue invoice')}${open.length > overdue.length ? ` · ${open.length - overdue.length} unpaid` : ''} · was due ${dayShort(nextDue.dueAt)}`
      : `${plural(open.length, 'unpaid invoice')} · due ${dayShort(nextDue.dueAt)}`;
  const paid = all.filter((i) => i.status === 'Paid');
  const paidSpan = paid.length
    ? (() => {
        const a = parseISO(paid.map((i) => i.periodStart).sort()[0]);
        const b = parseISO(paid.map((i) => i.periodEnd).sort().slice(-1)[0]);
        return format(a, 'yyyy') === format(b, 'yyyy') ? `${format(a, 'MMM')}–${format(b, 'MMM yyyy')}` : `${format(a, 'MMM yyyy')}–${format(b, 'MMM yyyy')}`;
      })()
    : '';
  const s = summary.data;
  const loading = summary.isPending || invoices.isPending;
  const rateTxt = s ? `RM${money(s.settings.rate)}` : 'RM0.20';
  const minTxt = s ? `RM${money(s.settings.minimum)}` : 'RM5.00';
  const graceTxt = graceLabel(s?.settings.graceDays ?? DEFAULT_GRACE_DAYS);

  return (
    <>
      <PageHeader crumb="Parcel / Billing" title="Billing" />

      <div role="note" className="hint bill-note">
        <BillIcon name="info" size={16} strokeWidth={1.8} />
        <span>
          <strong>{rateTxt} per parcel received.</strong> Invoices are issued on the 1st for the previous month and are due {graceTxt} later. Charges under {minTxt} roll over to the next invoice. Pay online with ChipPay.
        </span>
      </div>

      <section aria-label="Summary" className="sa-kpis">
        <BillKpi
          label="Amount due"
          icon="receipt"
          tone="amber"
          highlight={open.length ? 'amber' : undefined}
          rm
          loading={loading}
          value={money(sum(open))}
          context={dueCtx}
        />
        <BillKpi
          label={s ? `${format(parseISO(s.running.periodStart), 'MMMM')} so far` : 'This month so far'}
          icon="coins"
          tone="accent"
          rm
          loading={loading}
          value={s ? money(s.running.amount) : '0.00'}
          context={s ? `${s.running.parcels} parcels × RM${money(s.settings.rate)}` : undefined}
        />
        <BillKpi
          label="Next invoice"
          icon="clock"
          tone="violet"
          loading={loading}
          value={s ? dayShort(s.running.nextInvoiceDate) : '—'}
          context={s ? `for ${monthLong(s.running.periodStart)}` : undefined}
        />
        <BillKpi
          label="Paid to date"
          icon="check"
          tone="green"
          rm
          loading={loading}
          value={money(sum(paid))}
          context={paid.length ? `${plural(paid.length, 'invoice')} · ${paidSpan}` : 'No payments yet'}
        />
      </section>

      <Card
        id="inv"
        ruled
        icon={<BillIcon name="receipt" size={14} strokeWidth={1.8} />}
        title={<span style={{ color: 'var(--text)' }}>Invoices</span>}
        empty={!invoices.isPending && all.length === 0 ? 'No invoices yet' : false}
        action={
          <label className="filter-lbl" style={{ paddingLeft: 0 }}>
            Status
            <Select size="sm" aria-label="Status" value={status} onChange={setStatus} options={STATUS_OPTIONS} style={{ minWidth: 130 }} />
          </label>
        }
      >
        <DataTable
          responsive
          columns={columns}
          data={rows}
          loading={invoices.isPending}
          minWidth={720}
          emptyMessage="No invoices match this status"
          rowClassName={invoiceRowClass}
        />
      </Card>

      <InvoiceDrawer role="admin" invoice={selected} onClose={() => setOpenId(null)} onPay={(i) => pay.mutate(i)} paying={pay.isPending} />
    </>
  );
}
