import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { createColumnHelper } from '@tanstack/react-table';
import { api, type BillingAccount } from '@/api';
import { PageHeader } from '@/components/layout/AppShell';
import { Icon } from '@/components/Icon';
import { Card, DataTable, ExportActions, Select, useToast } from '@/components/ui';
import { BillKpi } from '@/components/billing/BillKpi';
import { BillIcon } from '@/components/billing/BillIcon';
import { AccountDrawer, AccountStatusPill } from '@/components/billing/AccountDrawer';
import { accountStatus, money, plural } from '@/components/billing/format';
import { exportExcel } from '@/lib/exportTable';
import '@/components/billing/billing.css';

const SHOW = [
  { value: 'all', label: 'All accounts' },
  { value: 'flagged', label: 'Suspended only' },
];

const col = createColumnHelper<BillingAccount>();
const rm = (n: number) => <b className="num">{money(n)}</b>;

/** Super Admin Billing: one row per billing owner (an admin); all their locations share one bill. */
export default function SaBilling() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [show, setShow] = useState('all');
  const [openId, setOpenId] = useState<number | null>(null);

  const accounts = useQuery({ queryKey: ['billing', 'sa', 'accounts', show], queryFn: () => api.saAccounts(show === 'flagged') });
  const all = useMemo(() => accounts.data ?? [], [accounts.data]);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? all.filter((a) => [a.fullName, a.username, a.email, ...a.locations.map((l) => l.name)].some((v) => v.toLowerCase().includes(s))) : all;
  }, [all, q]);
  const selected = all.find((a) => a.id === openId) ?? null;

  const columns = useMemo(
    () => [
      col.accessor('fullName', {
        header: 'Billing owner',
        enableSorting: false,
        meta: { pri: true },
        cell: ({ row }) => (
          <span className="nowrap">
            <b>{row.original.fullName}</b>
            <span className="nm-s" style={{ display: 'block', color: 'var(--muted)' }}>{row.original.username}</span>
          </span>
        ),
      }),
      col.display({
        id: 'locations',
        header: 'Locations',
        cell: ({ row }) => <span title={row.original.locations.map((l) => l.name).join(', ')}>{row.original.locations.map((l) => l.code).join(', ') || '—'}</span>,
      }),
      col.accessor('outstanding', { header: 'Outstanding (RM)', enableSorting: false, meta: { align: 'right' }, cell: (c) => rm(c.getValue()) }),
      col.accessor('overdue', { header: 'Overdue (RM)', enableSorting: false, meta: { align: 'right' }, cell: (c) => rm(c.getValue()) }),
      col.accessor('maxDaysOverdue', { header: 'Days Overdue', enableSorting: false, meta: { align: 'right', lo: true }, cell: (c) => c.getValue() || '—' }),
      col.accessor('paymentGraceDays', { header: 'Grace Days', enableSorting: false, meta: { align: 'right', lo: true } }),
      col.display({ id: 'status', header: 'Status', cell: ({ row }) => <AccountStatusPill a={row.original} /> }),
      col.display({
        id: 'action',
        header: () => <span style={{ display: 'block', textAlign: 'center' }}>Action</span>,
        meta: { act: true, label: 'Action' },
        cell: ({ row }) => (
          <div style={{ textAlign: 'center' }}>
            <button type="button" className="vbtn" onClick={() => setOpenId(row.original.id)} aria-label={`View ${row.original.fullName}`}>
              <Icon name="eye" size={14} strokeWidth={2} />View
            </button>
          </div>
        ),
      }),
    ],
    [],
  );

  const excel = () =>
    exportExcel({
      title: 'Billing accounts',
      filename: 'billing-accounts',
      rows,
      columns: [
        { header: 'Billing owner', value: (a) => a.fullName },
        { header: 'Username', value: (a) => a.username },
        { header: 'Locations', value: (a) => a.locations.map((l) => l.name).join(', ') },
        { header: 'Outstanding (RM)', value: (a) => money(a.outstanding) },
        { header: 'Overdue (RM)', value: (a) => money(a.overdue) },
        { header: 'Days overdue', value: (a) => a.maxDaysOverdue },
        { header: 'Grace days', value: (a) => a.paymentGraceDays },
        { header: 'Status', value: accountStatus },
        { header: 'Suspend reason', value: (a) => a.suspendReason ?? '' },
      ],
    }).catch(() => toast.error('Export failed', 'Something went wrong. Please try again.'));

  const sumOf = (f: (a: BillingAccount) => number) => all.reduce((n, a) => n + f(a), 0);
  const owing = all.filter((a) => a.outstanding > 0);
  const late = all.filter((a) => a.overdue > 0);
  const suspended = all.filter((a) => a.suspended);
  const manual = suspended.filter((a) => a.suspendedManually).length;
  const locations = sumOf((a) => a.locations.length);
  const loading = accounts.isPending;

  return (
    <>
      <PageHeader
        crumb="Super Admin / Billing"
        title="Billing"
        sub="One bill per billing owner, covering every location they own. Months under RM5.00 are carried forward. An overdue invoice suspends all of the owner's locations."
      />

      <section aria-label="Summary" className="sa-kpis">
        <BillKpi label="Outstanding" icon="receipt" tone="amber" rm loading={loading} value={money(sumOf((a) => a.outstanding))} context={`${plural(owing.length, 'account')} with unpaid invoices`} />
        <BillKpi
          label="Overdue"
          icon="alert"
          tone="red"
          highlight={late.length ? 'red' : undefined}
          rm
          loading={loading}
          value={money(sumOf((a) => a.overdue))}
          context={`${plural(late.length, 'account')} past due`}
        />
        <BillKpi label="Suspended" icon="alert" tone="red" loading={loading} value={String(suspended.length)} context={`${suspended.length - manual} overdue · ${manual} manual`} />
        <BillKpi label="Billing accounts" icon="coins" tone="accent" loading={loading} value={String(all.length)} context={plural(locations, 'location')} />
      </section>

      <Card
        id="sa-acc"
        ruled
        icon={<BillIcon name="receipt" size={14} strokeWidth={1.8} />}
        title={
          <>
            <span style={{ color: 'var(--text)' }}>Billing accounts</span>
            <span className="cnt num">{rows.length}</span>
          </>
        }
        action={
          <div className="tbl-tools">
            <label className="search">
              <Icon name="search" size={14} strokeWidth={1.8} />
              <input type="search" placeholder="Search owner or location" aria-label="Search owner or location" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 200 }} />
            </label>
            <label className="filter-lbl" style={{ paddingLeft: 0 }}>
              Show
              <Select size="sm" aria-label="Show" value={show} onChange={setShow} options={SHOW} style={{ minWidth: 150 }} />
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
          loading={loading}
          minWidth={900}
          emptyMessage={show === 'flagged' ? 'No suspended accounts' : q ? 'No accounts match this search' : 'No billing accounts yet'}
          rowClassName={(a) => (a.suspended ? 'overdue' : undefined)}
        />
      </Card>

      <AccountDrawer key={selected?.id ?? 0} account={selected} onClose={() => setOpenId(null)} />
    </>
  );
}
