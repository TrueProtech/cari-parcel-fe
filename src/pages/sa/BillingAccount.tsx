import { useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError, type Invoice } from '@/api';
import { PageHeader } from '@/components/layout/AppShell';
import { Card, DataTable, Field, Modal, Select, useToast } from '@/components/ui';
import { Kv } from '@/components/sa/ParcelDrawer';
import { BillKpi } from '@/components/billing/BillKpi';
import { BillIcon } from '@/components/billing/BillIcon';
import { AccountStatusPill } from '@/components/billing/AccountStatusPill';
import { InvoiceDrawer } from '@/components/billing/InvoiceDrawer';
import { MarkPaidModal } from '@/components/billing/SaBillingModals';
import { invoiceColumns, invoiceRowClass } from '@/components/billing/columns';
import { money, plural, STATUS_OPTIONS } from '@/components/billing/format';
import '@/components/billing/billing.css';

const BILLING = { label: 'Billing', to: '/super-admin/billing' };

/** One billing owner (an admin): their locations, suspension, grace days and invoices (one bill for all locations). */
export default function BillingAccount() {
  const id = Number(useParams().id);
  const toast = useToast();
  const qc = useQueryClient();
  const [status, setStatus] = useState('All');
  const [openId, setOpenId] = useState<string | null>(null);
  const [markPaid, setMarkPaid] = useState<Invoice | null>(null);
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [grace, setGrace] = useState<string | null>(null);

  const bill = useQuery({ queryKey: ['billing', 'sa', 'account', id], queryFn: () => api.saAccountBilling(id), enabled: Number.isFinite(id) });
  const refresh = () => qc.invalidateQueries({ queryKey: ['billing'] });
  const fail = (err: unknown) => toast.error(undefined, err instanceof ApiError ? err.message : undefined);

  const saveGrace = useMutation({
    mutationFn: (days: number) => api.saSetGraceDays(id, days),
    onSuccess: () => {
      toast.success('Grace days saved', 'Due dates and any overdue suspension are updated.');
      setGrace(null);
      refresh();
    },
    onError: fail,
  });
  const suspend = useMutation({
    mutationFn: () => api.saSuspend(id, reason.trim()),
    onSuccess: () => {
      toast.success('Account suspended', 'Every location this admin owns is blocked until you unsuspend it.');
      setSuspendOpen(false);
      setReason('');
      refresh();
    },
    onError: fail,
  });
  const unsuspend = useMutation({
    mutationFn: () => api.saUnsuspend(id),
    onSuccess: () => {
      toast.success('Account unsuspended', 'The manual suspension is lifted.');
      refresh();
    },
    onError: fail,
  });

  const columns = useMemo(() => invoiceColumns((i) => setOpenId(i.id)), []);
  const invoices = useMemo(() => bill.data?.invoices ?? [], [bill.data]);
  const rows = useMemo(() => (status === 'All' ? invoices : invoices.filter((i) => i.status === status)), [invoices, status]);

  if (bill.isError) {
    return <PageHeader crumbs={[BILLING, { label: 'Not found' }]} title="Billing account not found" />;
  }

  const a = bill.data?.account;
  const s = bill.data?.summary;
  const loading = bill.isPending;
  const graceValue = grace ?? String(a?.paymentGraceDays ?? '');
  const graceOk = /^\d+$/.test(graceValue.trim());
  const selected = invoices.find((i) => i.id === openId) ?? null;

  return (
    <>
      <PageHeader
        crumbs={[BILLING, { label: a?.fullName ?? '…' }]}
        title={a?.fullName ?? '…'}
        sub={a && <AccountStatusPill a={a} />}
      >
        {a &&
          (a.suspendedManually ? (
            <button type="button" className="btn btn-md btn-primary" style={{ alignSelf: 'center' }} onClick={() => unsuspend.mutate()} disabled={unsuspend.isPending}>
              Unsuspend account
            </button>
          ) : (
            <button type="button" className="btn btn-md" style={{ alignSelf: 'center', color: 'var(--red)' }} onClick={() => setSuspendOpen(true)} disabled={a.suspended}>
              Suspend account
            </button>
          ))}
      </PageHeader>

      {a?.suspended && (
        <div role="note" className="inv-note red">
          <BillIcon name="info" size={16} strokeWidth={1.8} />
          <span>
            {a.suspendedManually
              ? `Suspended by CariParcel${a.suspendReason ? `: ${a.suspendReason}` : ''}. Paying does not lift this; unsuspend it above.`
              : `Suspended for ${plural(a.overdueInvoices, 'overdue invoice')} (${plural(a.maxDaysOverdue, 'day')} late). Marking it paid or raising the grace days lifts it.`}
          </span>
        </div>
      )}

      <section aria-label="Summary" className="sa-kpis">
        <BillKpi label="Outstanding" hint="This account's unpaid invoices." icon="receipt" tone="amber" rm loading={loading} value={money(a?.outstanding ?? 0)} context={`${plural(invoices.filter((i) => i.status === 'Unpaid' || i.status === 'Overdue').length, 'unpaid invoice')}`} />
        <BillKpi
          label="Overdue" hint="This account's unpaid invoices past their due date."
          icon="alert"
          tone="red"
          highlight={a?.overdue ? 'red' : undefined}
          rm
          loading={loading}
          value={money(a?.overdue ?? 0)}
          context={a?.overdueInvoices ? `${plural(a.maxDaysOverdue, 'day')} late` : 'Nothing overdue'}
        />
        <BillKpi label="This month so far" hint="Platform fees this account has run up this month; invoiced on the 1st." icon="coins" tone="accent" rm loading={loading} value={money(s?.running.amount ?? 0)} context={s ? plural(s.running.parcels, 'parcel') : undefined} />
        <BillKpi label="Payment grace" hint="Days after the 1st of next month before an invoice is due." icon="clock" tone="violet" loading={loading} value={a ? plural(a.paymentGraceDays, 'day') : '—'} context="after the 1st of next month" />
      </section>

      <Card ruled icon={<BillIcon name="info" size={14} strokeWidth={1.8} />} title={<span style={{ color: 'var(--text)' }}>Account</span>} loading={loading}>
        {a && (
          <div className="drw-body" style={{ gap: 14 }}>
            <div className="drw-grid">
              <Kv k="Username" v={a.username} />
              <Kv k="Email" v={a.email || '—'} />
              <Kv k="Locations on this bill" v={a.locations.map((l) => `${l.name} (RM ${money(l.rate)}/parcel)`).join(', ') || '—'} />
            </div>
            <form
              className="drw-pair"
              style={{ alignItems: 'end', maxWidth: 420 }}
              onSubmit={(e) => {
                e.preventDefault();
                if (graceOk) saveGrace.mutate(Number(graceValue));
              }}
            >
              <Field label="Payment grace days" inputMode="numeric" value={graceValue} onChange={(x) => setGrace(x.target.value)} />
              <button type="submit" className="btn" disabled={grace === null || !graceOk || saveGrace.isPending}>
                Save grace days
              </button>
            </form>
          </div>
        )}
      </Card>

      <Card
        ruled
        icon={<BillIcon name="receipt" size={14} strokeWidth={1.8} />}
        title={
          <>
            <span style={{ color: 'var(--text)' }}>Invoices</span>
            <span className="cnt num">{rows.length}</span>
          </>
        }
        action={
          <div className="tbl-tools">
            <label className="filter-lbl" style={{ paddingLeft: 0 }}>
              Status
              <Select size="sm" aria-label="Status" value={status} onChange={setStatus} options={STATUS_OPTIONS} style={{ minWidth: 130 }} />
            </label>
          </div>
        }
      >
        <DataTable responsive columns={columns} data={rows} loading={loading} minWidth={720} emptyMessage={status === 'All' ? 'No invoices yet' : 'No invoices match this status'} rowClassName={invoiceRowClass} />
      </Card>

      <InvoiceDrawer role="sa" invoice={selected} onClose={() => setOpenId(null)} onMarkPaid={setMarkPaid} />
      <MarkPaidModal
        invoice={markPaid}
        onClose={() => setMarkPaid(null)}
        onDone={(i) => {
          setMarkPaid(null);
          setOpenId(null);
          toast.success('Invoice marked paid', `${i.id} is now paid.`);
          refresh();
        }}
      />
      <Modal open={suspendOpen} onClose={() => setSuspendOpen(false)} title={`Suspend ${a?.fullName ?? ''}`} submitLabel="Suspend account" onSubmit={() => suspend.mutate()} submitting={suspend.isPending}>
        <div className="modal-stack">
          <p className="modal-lead">Blocks every location this admin owns, as for an overdue invoice. Paying does not lift it; only an unsuspend does.</p>
          <Field label="Reason" placeholder="e.g. Contract review" maxLength={255} value={reason} onChange={(x) => setReason(x.target.value)} />
        </div>
      </Modal>
    </>
  );
}
