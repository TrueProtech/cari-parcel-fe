import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { createColumnHelper } from '@tanstack/react-table';
import { api, type Merchant } from '@/api';
import { PageHeader } from '@/components/layout/AppShell';
import { Icon } from '@/components/Icon';
import { Card, DataTable, ExportActions, Pill, useToast } from '@/components/ui';
import { LocationDrawer } from '@/components/sa/LocationDrawer';
import { MerchantDrawer } from '@/components/sa/MerchantDrawer';
import { exportExcel } from '@/lib/exportTable';

const col = createColumnHelper<Merchant>();
const status = (m: Merchant) => (m.suspended ? 'Suspended' : m.admin?.status === 'Inactive' ? 'Admin inactive' : 'Active');

/** Super Admin Merchants: each location with its owner admin. Add creates both; Edit changes either and resets the admin's password. */
export default function Merchants() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Merchant | null>(null);

  const merchants = useQuery({ queryKey: ['sa', 'merchants'], queryFn: () => api.saMerchants() });
  const locations = useQuery({ queryKey: ['sa', 'locations', 'all'], queryFn: () => api.saLocations() });
  const all = useMemo(() => merchants.data ?? [], [merchants.data]);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? all.filter((m) => [m.name, m.code, m.admin?.fullName ?? '', m.admin?.username ?? '', m.admin?.email ?? ''].some((x) => x.toLowerCase().includes(s))) : all;
  }, [all, q]);

  const columns = useMemo(
    () => [
      col.accessor('name', {
        header: 'Location',
        meta: { pri: true },
        cell: ({ row }) => (
          <span className="nowrap">
            <b>{row.original.name}</b>
            <span className="nm-s" style={{ display: 'block', color: 'var(--muted)' }}>{row.original.code}</span>
          </span>
        ),
      }),
      col.display({
        id: 'admin',
        header: 'Admin',
        cell: ({ row }) =>
          row.original.admin ? (
            <span className="nowrap">
              {row.original.admin.fullName}
              <span className="nm-s" style={{ display: 'block', color: 'var(--muted)' }}>{row.original.admin.username}</span>
            </span>
          ) : '—',
      }),
      col.display({ id: 'email', header: 'Email', meta: { lo: true }, cell: ({ row }) => row.original.admin?.email || '—' }),
      col.accessor('platformFee', { header: 'Fee (RM / parcel)', meta: { align: 'right' }, cell: (c) => <span className="num">{c.getValue().toFixed(2)}</span> }),
      col.display({
        id: 'status',
        header: 'Status',
        cell: ({ row }) => {
          const s = status(row.original);
          return s === 'Active' ? <Pill tone="green" dot>{s}</Pill> : s === 'Suspended' ? <Pill tone="red">{s}</Pill> : <span className="pill pill-muted">{s}</span>;
        },
      }),
      col.display({
        id: 'action',
        header: () => <span style={{ display: 'block', textAlign: 'center' }}>Action</span>,
        meta: { act: true, label: 'Action' },
        cell: ({ row }) => (
          <div style={{ textAlign: 'center' }}>
            <button type="button" className="vbtn" onClick={() => setEditing(row.original)} aria-label={`Edit ${row.original.name}`}>Edit</button>
          </div>
        ),
      }),
    ],
    [],
  );

  const excel = () =>
    exportExcel({
      title: 'Merchants',
      filename: 'merchants',
      rows,
      columns: [
        { header: 'Location', value: (m) => m.name },
        { header: 'Code', value: (m) => m.code },
        { header: 'Admin', value: (m) => m.admin?.fullName ?? '' },
        { header: 'Username', value: (m) => m.admin?.username ?? '' },
        { header: 'Email', value: (m) => m.admin?.email ?? '' },
        { header: 'Fee (RM / parcel)', value: (m) => m.platformFee.toFixed(2) },
        { header: 'Status', value: status },
      ],
    }).catch(() => toast.error('Export failed', 'Something went wrong. Please try again.'));

  return (
    <>
      <PageHeader crumb="Super Admin / Merchants" title="Merchants" sub="Each location with its admin, who signs in to run it and owns its bill." />

      <Card
        ruled
        icon={<Icon name="pin" size={14} strokeWidth={1.8} />}
        title={
          <>
            <span style={{ color: 'var(--text)' }}>Merchants</span>
            <span className="cnt num">{rows.length}</span>
          </>
        }
        action={
          <div className="tbl-tools">
            <label className="search">
              <Icon name="search" size={14} strokeWidth={1.8} />
              <input type="search" placeholder="Search location or admin" aria-label="Search location or admin" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 200 }} />
            </label>
            <span className="vsep" aria-hidden="true" />
            <ExportActions onExcel={excel} disabled={!rows.length} />
            <button type="button" className="btn btn-primary btn-md" onClick={() => setAdding(true)}>
              <Icon name="plus" size={14} strokeWidth={2} />Add Merchant
            </button>
          </div>
        }
      >
        <DataTable
          responsive
          columns={columns}
          data={rows}
          loading={merchants.isPending}
          minWidth={820}
          emptyMessage={q ? 'No merchants match this search' : 'No merchants yet'}
        />
      </Card>

      <LocationDrawer open={adding} locations={locations.data ?? []} onClose={() => setAdding(false)} />
      <MerchantDrawer merchant={editing} onClose={() => setEditing(null)} />
    </>
  );
}
