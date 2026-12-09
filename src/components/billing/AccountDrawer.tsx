import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, ApiError, type BillingAccount, type Invoice } from '@/api';
import { DataTable, Field, Modal, Pill, useToast } from '@/components/ui';
import { Drawer, DrawerHead, Kv } from '@/components/sa/ParcelDrawer';
import { InvoiceDrawer } from './InvoiceDrawer';
import { MarkPaidModal } from './SaBillingModals';
import { invoiceColumns, invoiceRowClass } from './columns';
import { accountStatus, money, plural } from './format';

export function AccountStatusPill({ a }: { a: BillingAccount }) {
  const tone = a.suspended ? 'red' : a.outstanding > 0 ? 'amber' : 'green';
  return (
    <Pill tone={tone} dot>
      {accountStatus(a)}
    </Pill>
  );
}

/** One billing owner: their locations, grace days, suspension and invoices (one bill for all locations). */
export function AccountDrawer({ account: a, onClose }: { account: BillingAccount | null; onClose: () => void }) {
  const toast = useToast();
  const qc = useQueryClient();
  const [openInv, setOpenInv] = useState<Invoice | null>(null);
  const [markPaid, setMarkPaid] = useState<Invoice | null>(null);
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [grace, setGrace] = useState<string | null>(null);

  const bill = useQuery({ queryKey: ['billing', 'sa', 'account', a?.id], queryFn: () => api.saAccountBilling(a!.id), enabled: !!a });
  const refresh = () => qc.invalidateQueries({ queryKey: ['billing'] });
  const fail = (err: unknown) => toast.error(undefined, err instanceof ApiError ? err.message : undefined);

  const saveGrace = useMutation({
    mutationFn: (days: number) => api.saSetGraceDays(a!.id, days),
    onSuccess: () => {
      toast.success('Grace days saved', 'Due dates and any overdue suspension are updated.');
      setGrace(null);
      refresh();
    },
    onError: fail,
  });
  const suspend = useMutation({
    mutationFn: () => api.saSuspend(a!.id, reason.trim()),
    onSuccess: () => {
      toast.success('Account suspended', 'Every location this admin owns is blocked until you unsuspend it.');
      setSuspendOpen(false);
      setReason('');
      refresh();
    },
    onError: fail,
  });
  const unsuspend = useMutation({
    mutationFn: () => api.saUnsuspend(a!.id),
    onSuccess: () => {
      toast.success('Account unsuspended', 'The manual suspension is lifted.');
      refresh();
    },
    onError: fail,
  });

  const [columns] = useState(() => invoiceColumns(setOpenInv));
  if (!a) return <Drawer open={false} onClose={onClose} labelledBy="acc-title">{null}</Drawer>;

  const s = bill.data?.summary;
  const graceValue = grace ?? String(a.paymentGraceDays);

  return (
    <>
      <Drawer open onClose={onClose} labelledBy="acc-title">
        <DrawerHead kicker="Billing account" title={a.fullName} titleId="acc-title" sub={<span className="drw-sub"><AccountStatusPill a={a} /></span>} onClose={onClose} />
        <div className="drw-body" style={{ gap: 14 }}>
          {a.suspended && (
            <div role="note" className="inv-note red">
              <span>
                {a.suspendedManually
                  ? `Suspended by CariParcel${a.suspendReason ? `: ${a.suspendReason}` : ''}. Paying does not lift this; unsuspend it here.`
                  : `Suspended for ${plural(a.overdueInvoices, 'overdue invoice')} (${plural(a.maxDaysOverdue, 'day')} late). Marking it paid or raising the grace days lifts it.`}
              </span>
            </div>
          )}
          <div className="drw-grid">
            <Kv k="Username" v={a.username} />
            <Kv k="Email" v={a.email || '—'} />
            <Kv k="Outstanding" v={`RM ${money(a.outstanding)}`} />
            <Kv k="Overdue" v={`RM ${money(a.overdue)}`} />
            <Kv k={s ? 'This month so far' : 'This month'} v={s ? `RM ${money(s.running.amount)} · ${plural(s.running.parcels, 'parcel')}` : '…'} />
            <Kv k="Locations on this bill" v={a.locations.map((l) => `${l.name} (RM ${money(l.rate)}/parcel)`).join(', ') || '—'} />
          </div>
          <form
            className="drw-pair"
            style={{ alignItems: 'end' }}
            onSubmit={(e) => {
              e.preventDefault();
              saveGrace.mutate(Number(graceValue));
            }}
          >
            <Field label="Payment grace days" inputMode="numeric" value={graceValue} onChange={(x) => setGrace(x.target.value)} />
            <button type="submit" className="btn" disabled={grace === null || saveGrace.isPending}>
              Save grace days
            </button>
          </form>
          <DataTable responsive columns={columns} data={bill.data?.invoices ?? []} loading={bill.isPending} minWidth={640} emptyMessage="No invoices yet" rowClassName={invoiceRowClass} />
        </div>
        <div className="drw-foot">
          {a.suspendedManually ? (
            <button type="button" className="btn btn-primary" style={{ marginLeft: 'auto' }} onClick={() => unsuspend.mutate()} disabled={unsuspend.isPending}>
              Unsuspend account
            </button>
          ) : (
            <button type="button" className="btn" style={{ color: 'var(--red)', marginLeft: 'auto' }} onClick={() => setSuspendOpen(true)} disabled={a.suspended}>
              Suspend account
            </button>
          )}
        </div>
      </Drawer>

      <InvoiceDrawer role="sa" invoice={openInv} onClose={() => setOpenInv(null)} onMarkPaid={setMarkPaid} />
      <MarkPaidModal
        invoice={markPaid}
        onClose={() => setMarkPaid(null)}
        onDone={(i) => {
          setMarkPaid(null);
          setOpenInv(null);
          toast.success('Invoice marked paid', `${i.id} is now paid.`);
          refresh();
        }}
      />
      <Modal open={suspendOpen} onClose={() => setSuspendOpen(false)} title={`Suspend ${a.fullName}`} submitLabel="Suspend account" onSubmit={() => suspend.mutate()} submitting={suspend.isPending}>
        <div className="modal-stack">
          <p className="modal-lead">Blocks every location this admin owns, as for an overdue invoice. Paying does not lift it; only an unsuspend does.</p>
          <Field label="Reason" placeholder="e.g. Contract review" maxLength={255} value={reason} onChange={(x) => setReason(x.target.value)} />
        </div>
      </Modal>
    </>
  );
}
