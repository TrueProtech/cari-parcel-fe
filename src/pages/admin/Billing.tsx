import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError, type Invoice } from '@/api';
import { PageHeader } from '@/components/layout/AppShell';
import { Icon } from '@/components/Icon';
import { Card, DataTable, ExportActions, Select, useToast } from '@/components/ui';
import { exportExcel } from '@/lib/exportTable';
import { BillKpi } from '@/components/billing/BillKpi';
import { BillIcon } from '@/components/billing/BillIcon';
import { InvoiceDrawer } from '@/components/billing/InvoiceDrawer';
import { MonthDrawer } from '@/components/billing/MonthBreakdown';
import { invoiceColumns, invoiceRowClass } from '@/components/billing/columns';
import { day, dayShort, isOpen, money, monthLong, periodLabel, plural, STATUS_OPTIONS, sum } from '@/components/billing/format';
import { format, parseISO } from 'date-fns';
import { useAuth } from '@/app/authContext';
import '@/components/billing/billing.css';

/** Location admin Billing (design: Billing.dc.html): rules note, 4 KPIs, invoice list + drawer, ChipPay. */
export default function Billing() {
  const toast = useToast();
  const qc = useQueryClient();
  const [status, setStatus] = useState('All');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState<string | null>(null);
  const [month, setMonth] = useState<string | null>(null);

  const { user, refresh } = useAuth();
  // While suspended, keep checking so the app unlocks once a super admin lifts it.
  const summary = useQuery({
    queryKey: ['billing', 'summary'],
    queryFn: () => api.billingSummary(),
    refetchInterval: user?.suspended ? 30_000 : false,
    refetchOnWindowFocus: !!user?.suspended,
  });
  const lifted = user?.suspended && summary.data?.suspended === false;
  useEffect(() => {
    if (lifted) refresh();
  }, [lifted, refresh]);
  const invoices = useQuery({
    queryKey: ['billing', 'invoices'],
    queryFn: () => api.invoices(),
    // While a ChipPay payment is processing, poll so the invoice updates when ChipPay confirms.
    refetchInterval: (q) => (q.state.data?.some((i) => i.status === 'Processing') ? 4000 : false),
  });

  const all = useMemo(() => invoices.data ?? [], [invoices.data]);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return all.filter((i) => (status === 'All' || i.status === status) && (!s || i.id.toLowerCase().includes(s)));
  }, [all, status, q]);
  const excel = () =>
    exportExcel({
      title: 'Invoices',
      filename: 'invoices',
      rows,
      columns: [
        { header: 'Invoice No.', value: (i) => i.id },
        { header: 'Billing Period', value: (i) => periodLabel(i.periodStart, i.periodEnd) },
        { header: 'Parcels', value: (i) => i.parcels },
        { header: 'Amount (RM)', value: (i) => money(i.amount) },
        { header: 'Issued', value: (i) => day(i.issuedAt) },
        { header: 'Due', value: (i) => day(i.dueAt) },
        { header: 'Status', value: (i) => i.status },
        { header: 'Paid On', value: (i) => (i.payment ? day(i.payment.paidAt) : '') },
        { header: 'Payment Ref', value: (i) => i.payment?.reference ?? '' },
      ],
    }).catch(() => toast.error('Export failed', 'Something went wrong. Please try again.'));
  const selected = all.find((i) => i.id === openId) ?? null;

  const pay = useMutation({
    mutationFn: (inv: Invoice) => api.payInvoice(inv.id),
    onSuccess: (r) => {
      // No checkout URL means the invoice is already paid (the mock pays at once).
      if (r.checkoutUrl) {
        toast.success('Redirecting to ChipPay', 'You’ll complete the payment on ChipPay.');
        window.location.assign(r.checkoutUrl);
      } else {
        toast.success('Invoice paid', 'Nothing more to pay on this invoice.');
        qc.invalidateQueries({ queryKey: ['billing'] });
      }
    },
    onError: (err) => toast.error('Couldn’t start the payment', err instanceof ApiError ? err.message : 'No money was taken. Please try again.'),
  });

  const columns = useMemo(() => invoiceColumns((i) => setOpenId(i.id)), []);

  // Back from the payment page with ?invoice=&payment=success|failed|cancelled.
  // "success" only means CHIP accepted it; poll every 3s for up to 60s until the invoice is Paid.
  const [params, setParams] = useSearchParams();
  const returnNo = params.get('invoice');
  const returnState = params.get('payment');
  const startedAt = useRef(Date.now());
  const confirm = useQuery({
    queryKey: ['billing', 'return', returnNo],
    queryFn: () => api.invoicePayment(returnNo!),
    enabled: !!returnNo && returnState === 'success',
    refetchInterval: (q) => (q.state.data?.status === 'Paid' || Date.now() - startedAt.current > 60_000 ? false : 3000),
    refetchIntervalInBackground: true,
  });
  const handled = useRef(false);
  useEffect(() => {
    if (!returnNo || handled.current) return;
    // Clearing the params re-renders before the URL changes; handle each return once.
    const done = () => {
      handled.current = true;
      setParams({}, { replace: true });
    };
    if (returnState !== 'success') {
      toast.error(returnState === 'cancelled' ? 'Payment cancelled' : 'Payment failed', 'No money was taken. You can try again.');
      done();
    } else if (confirm.data?.status === 'Paid') {
      handled.current = true;
      toast.success('Payment received', `Invoice ${returnNo} is paid.`);
      // Reload so a lifted suspension and fresh invoices are picked up.
      window.location.replace('/billing');
    } else if (confirm.isError || (confirm.dataUpdatedAt && Date.now() - startedAt.current > 60_000)) {
      toast.error('Payment not confirmed yet', 'The invoice updates once CHIP confirms. Check again in a few minutes.');
      done();
    }
  }, [returnNo, returnState, confirm.data, confirm.dataUpdatedAt, confirm.isError, setParams, toast]);
  const confirming = !!returnNo && returnState === 'success';

  // KPIs
  const open = all.filter(isOpen);
  const nextDue = [...open].sort((a, b) => a.dueAt.localeCompare(b.dueAt))[0];
  const paid = all.filter((i) => i.status === 'Paid');
  const paidSpan = paid.length
    ? (() => {
        const a = parseISO(paid.map((i) => i.periodStart).sort()[0]);
        const b = parseISO(paid.map((i) => i.periodEnd).sort().slice(-1)[0]);
        if (format(a, 'yyyy-MM') === format(b, 'yyyy-MM')) return format(a, 'MMM yyyy');
        return format(a, 'yyyy') === format(b, 'yyyy') ? `${format(a, 'MMM')}–${format(b, 'MMM yyyy')}` : `${format(a, 'MMM yyyy')}–${format(b, 'MMM yyyy')}`;
      })()
    : '';
  const s = summary.data;
  const loading = summary.isPending || invoices.isPending;
  const rateTxt = s ? `RM${money(s.settings.rate)}` : 'RM0.20';
  const minTxt = s ? `RM${money(s.settings.minimum)}` : 'RM5.00';

  return (
    <>
      <PageHeader title="Billing" />

      <div role="note" className="hint bill-note">
        <BillIcon name="info" size={16} strokeWidth={1.8} />
        <span>
          <strong>{rateTxt} per parcel received.</strong> Invoices are issued on the 1st for the previous month and are due{' '}
          {s?.paymentGraceDays !== undefined ? `${plural(s.paymentGraceDays, 'day')} after that` : 'at the end of that month'}. Charges under {minTxt} roll over to the next
          invoice. Pay online with ChipPay.
        </span>
      </div>

      {s?.suspended && (
        <div role="alert" className="inv-note red">
          <BillIcon name="info" size={16} strokeWidth={1.8} />
          <span>
            {s.suspendedManually
              ? `Your account was suspended by CariParcel${s.suspendReason ? `: ${s.suspendReason}` : ''}. Contact CariParcel to restore access for your team.`
              : 'Your account is suspended because an invoice is overdue. Pay it to restore access for your team.'}
          </span>
        </div>
      )}
      {confirming && (
        <div role="status" className="inv-note accent">
          <BillIcon name="clock" size={16} strokeWidth={1.8} />
          <span>Confirming your payment for {returnNo}…</span>
        </div>
      )}

      <section aria-label="Summary" className="sa-kpis">
        <BillKpi
          label="Amount due"
          hint="Unpaid invoices to pay now."
          icon="receipt"
          tone="amber"
          highlight={open.length ? 'amber' : undefined}
          rm
          loading={loading}
          value={money(sum(open))}
          context={open.length ? `${plural(open.length, 'unpaid invoice')}${nextDue ? (nextDue.status === 'Overdue' ? ` · overdue since ${day(nextDue.dueAt)}` : ` · due ${dayShort(nextDue.dueAt)}`) : ''}` : 'Nothing to pay'}
        />
        <BillKpi
          label={s ? `${format(parseISO(s.running.periodStart), 'MMMM')} so far` : 'This month so far'}
          hint="Platform fees for parcels checked in this month."
          icon="coins"
          tone="accent"
          rm
          loading={loading}
          value={s ? money(s.running.amount) : '0.00'}
          context={
            s && (
              <>
                {s.running.parcels} parcels × RM{money(s.settings.rate)} ·{' '}
                <button type="button" className="link-btn" onClick={() => setMonth(s.running.periodStart.slice(0, 7))}>Breakdown</button>
              </>
            )
          }
        />
        <BillKpi
          label="Next invoice"
          hint="When this month's fees are invoiced."
          icon="clock"
          tone="violet"
          loading={loading}
          value={s ? dayShort(s.running.nextInvoiceDate) : '—'}
          context={s ? `for ${monthLong(s.running.periodStart)}` : undefined}
        />
        <BillKpi
          label="Paid to date"
          hint="Total of invoices you have paid."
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
          <div className="tbl-tools">
            <label className="search">
              <Icon name="search" size={14} strokeWidth={1.8} />
              <input type="search" placeholder="Search invoice no." aria-label="Search invoice no." value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 180 }} />
            </label>
            <label className="filter-lbl" style={{ paddingLeft: 0 }}>
              Status
              <Select size="sm" aria-label="Status" value={status} onChange={setStatus} options={STATUS_OPTIONS} style={{ minWidth: 130 }} />
            </label>
            <span className="vsep" aria-hidden="true" />
            <ExportActions onExcel={excel} disabled={!rows.length} />
          </div>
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

      <MonthDrawer period={month} onClose={() => setMonth(null)} />
      <InvoiceDrawer role="admin" invoice={selected} onClose={() => setOpenId(null)} onPay={(i) => pay.mutate(i)} paying={pay.isPending} />
    </>
  );
}
