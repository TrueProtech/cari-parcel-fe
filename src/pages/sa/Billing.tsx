import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { api, type Invoice } from '@/api';
import { PageHeader } from '@/components/layout/AppShell';
import { Icon } from '@/components/Icon';
import { Card, DataTable, Select, useToast } from '@/components/ui';
import { BillKpi } from '@/components/billing/BillKpi';
import { BillIcon } from '@/components/billing/BillIcon';
import { InvoiceDrawer } from '@/components/billing/InvoiceDrawer';
import { BillingSettingsModal, MarkPaidModal } from '@/components/billing/SaBillingModals';
import { invoiceColumns, invoiceRowClass } from '@/components/billing/columns';
import { day, dayShort, graceLabel, isOpen, money, monthLong, periodLabel, plural, STATUS_OPTIONS, sum } from '@/components/billing/format';
import { exportExcel } from '@/lib/exportTable';
import '@/components/billing/billing.css';

/** Priority: Overdue, Failed, Unpaid, Processing, Paid; then newest month first; then location. */
const PRI: Record<string, number> = { Overdue: 0, Failed: 1, Unpaid: 2, Processing: 3, Paid: 4 };
const monthKey = (i: Invoice) => i.periodEnd.slice(0, 7);

/** Super Admin Billing (design: SA-Billing.dc.html): network KPIs, all invoices, mark paid, reminders, settings. */
export default function SaBilling() {
  const toast = useToast();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('All');
  const [month, setMonth] = useState('All');
  const [loc, setLoc] = useState('All');
  const [openId, setOpenId] = useState<string | null>(null);
  const [markPaid, setMarkPaid] = useState<Invoice | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const summary = useQuery({ queryKey: ['billing', 'sa', 'summary'], queryFn: () => api.saBillingSummary() });
  const invoices = useQuery({ queryKey: ['billing', 'sa', 'invoices'], queryFn: () => api.saInvoices() });
  const all = useMemo(() => invoices.data ?? [], [invoices.data]);
  const selected = all.find((i) => i.id === openId) ?? null;

  const monthOpts = useMemo(() => {
    const keys = [...new Set(all.map(monthKey))].sort().reverse();
    return [{ value: 'All', label: 'All months' }, ...keys.map((k) => ({ value: k, label: monthLong(`${k}-01`) }))];
  }, [all]);
  const locOpts = useMemo(() => {
    const m = new Map<number, string>();
    all.forEach((i) => m.set(i.locationId, i.locationName));
    return [{ value: 'All', label: 'All locations' }, ...[...m].sort((a, b) => a[0] - b[0]).map(([id, name]) => ({ value: String(id), label: name }))];
  }, [all]);

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return all
      .filter((i) => (status === 'All' || i.status === status) && (month === 'All' || monthKey(i) === month) && (loc === 'All' || String(i.locationId) === loc))
      .filter((i) => !s || `${i.id} ${i.locationName}`.toLowerCase().includes(s))
      .sort((a, b) => PRI[a.status] - PRI[b.status] || monthKey(b).localeCompare(monthKey(a)) || a.locationId - b.locationId);
  }, [all, q, status, month, loc]);

  const remind = useMutation({
    mutationFn: (i: Invoice) => api.saSendInvoiceReminder(i.id),
    onSuccess: () => toast.success('Reminder sent', 'Emailed to the campus admin.'),
    onError: () => toast.error('Couldn’t send the reminder', 'Something went wrong. Please try again.'),
  });

  const columns = useMemo(() => invoiceColumns((i) => setOpenId(i.id), true), []);

  const excel = () =>
    exportExcel({
      title: 'Invoices',
      filename: 'invoices',
      rows,
      columns: [
        { header: 'Invoice No.', value: (i) => i.id },
        { header: 'Location', value: (i) => i.locationName },
        { header: 'Billing Period', value: (i) => periodLabel(i.periodStart, i.periodEnd) },
        { header: 'Parcels', value: (i) => i.parcels },
        { header: 'Amount (RM)', value: (i) => money(i.amount) },
        { header: 'Issued', value: (i) => day(i.issuedAt) },
        { header: 'Due', value: (i) => day(i.dueAt) },
        { header: 'Status', value: (i) => i.status },
        { header: 'Paid On', value: (i) => (i.payment ? day(i.payment.paidAt) : '') },
        { header: 'Payment Ref', value: (i) => i.payment?.reference ?? '' },
      ],
    })
      .then(() => toast.success('Export started', 'The Excel file will download shortly.'))
      .catch(() => toast.error('Couldn’t export the file', 'Something went wrong. Please try again.'));

  // KPIs
  const s = summary.data;
  const open = all.filter(isOpen);
  const overdue = all.filter((i) => i.status === 'Overdue');
  const latestIssue = all.map((i) => i.issuedAt).sort().slice(-1)[0];
  const batch = all.filter((i) => i.issuedAt === latestIssue);
  const batchPaid = batch.filter((i) => i.status === 'Paid');
  const loading = summary.isPending || invoices.isPending;
  const filtered = q || status !== 'All' || month !== 'All' || loc !== 'All';
  const rateTxt = s ? `RM${money(s.settings.rate)}` : 'RM0.20';

  return (
    <>
      <PageHeader
        crumb="Super Admin / Billing"
        title="Billing"
        sub={
          s
            ? `${rateTxt} per parcel received. Invoiced on the 1st for the previous month and due ${graceLabel(s.settings.graceDays)} later. If a month is under RM${money(s.settings.minimum)}, it rolls over to the next month-end invoice.`
            : 'Invoices for every location.'
        }
      >
        <button type="button" className="btn btn-md" style={{ alignSelf: 'center' }} onClick={() => setSettingsOpen(true)}>
          <BillIcon name="gear" size={16} strokeWidth={2} />
          Billing settings
        </button>
      </PageHeader>

      <section aria-label="Summary" className="sa-kpis">
        <BillKpi
          label={s ? `${format(parseISO(s.running.periodStart), 'MMMM')} so far` : 'This month so far'}
          icon="coins"
          tone="accent"
          highlight="accent"
          rm
          loading={loading}
          value={s ? money(s.running.amount) : '0.00'}
          context={s ? `${s.running.parcels.toLocaleString('en-MY')} parcels × ${rateTxt} · invoiced ${dayShort(s.running.nextInvoiceDate)}` : undefined}
        />
        <BillKpi label="Outstanding" icon="receipt" tone="amber" rm loading={loading} value={money(sum(open))} context={`${plural(open.length, 'invoice')} not yet paid`} />
        <BillKpi
          label="Overdue"
          icon="alert"
          tone="red"
          highlight={overdue.length ? 'red' : undefined}
          rm
          loading={loading}
          value={money(sum(overdue))}
          context={`${plural(overdue.length, 'invoice')} past due`}
        />
        <BillKpi
          label={latestIssue ? `Paid in ${format(parseISO(latestIssue), 'MMMM')}` : 'Paid this month'}
          icon="check"
          tone="green"
          rm
          loading={loading}
          value={money(sum(batchPaid))}
          context={batch.length ? `${batchPaid.length} of ${batch.length} ${format(parseISO(batch[0].periodEnd), 'MMMM')} invoices` : undefined}
        />
      </section>

      <Card
        id="sa-inv"
        ruled
        icon={<BillIcon name="receipt" size={14} strokeWidth={1.8} />}
        title={
          <>
            <span style={{ color: 'var(--text)' }}>Invoices</span>
            <span className="cnt num">{rows.length}</span>
          </>
        }
        empty={!invoices.isPending && all.length === 0 ? 'No invoices yet' : false}
        action={
          <div className="tbl-tools">
            <label className="search">
              <Icon name="search" size={14} strokeWidth={1.8} />
              <input type="search" placeholder="Search invoice or location" aria-label="Search invoice or location" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 200 }} />
            </label>
            <label className="filter-lbl" style={{ paddingLeft: 0 }}>
              Status
              <Select size="sm" aria-label="Status" value={status} onChange={setStatus} options={STATUS_OPTIONS} style={{ minWidth: 130 }} />
            </label>
            <label className="filter-lbl" style={{ paddingLeft: 0 }}>
              Month
              <Select size="sm" aria-label="Billing month" value={month} onChange={setMonth} options={monthOpts} style={{ minWidth: 150 }} />
            </label>
            <label className="filter-lbl" style={{ paddingLeft: 0 }}>
              Location
              <Select size="sm" aria-label="Location" value={loc} onChange={setLoc} options={locOpts} style={{ minWidth: 150, maxWidth: 220 }} />
            </label>
            <span className="vsep" aria-hidden="true" />
            <button type="button" className="btn btn-sm" onClick={excel} disabled={!rows.length}>
              <span style={{ color: '#138A4E', display: 'inline-flex' }}>
                <Icon name="excel" size={14} strokeWidth={1.8} />
              </span>
              Excel
            </button>
          </div>
        }
      >
        <DataTable
          responsive
          columns={columns}
          data={rows}
          loading={invoices.isPending}
          minWidth={900}
          emptyMessage={filtered ? 'No invoices match these filters' : 'No invoices yet'}
          rowClassName={invoiceRowClass}
        />
      </Card>

      <InvoiceDrawer
        role="sa"
        invoice={selected}
        onClose={() => setOpenId(null)}
        onRemind={(i) => remind.mutate(i)}
        reminding={remind.isPending}
        onMarkPaid={setMarkPaid}
      />
      <MarkPaidModal
        invoice={markPaid}
        onClose={() => setMarkPaid(null)}
        onDone={(i) => {
          setMarkPaid(null);
          toast.success('Payment recorded', `${i.id} is now marked as paid.`);
          qc.invalidateQueries({ queryKey: ['billing'] });
        }}
      />
      <BillingSettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onDone={(saved) => {
          setSettingsOpen(false);
          toast.success('Billing settings saved', saved);
          qc.invalidateQueries({ queryKey: ['billing'] });
        }}
      />
    </>
  );
}
