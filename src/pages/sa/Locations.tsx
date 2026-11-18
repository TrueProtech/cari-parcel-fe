import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { createColumnHelper } from '@tanstack/react-table';
import { api, type LocationSummary } from '@/api';
import { PageHeader } from '@/components/layout/AppShell';
import { Icon } from '@/components/Icon';
import { Card, DataTable, Select, useToast } from '@/components/ui';
import { SaKpi } from '@/components/sa/SaKpi';
import { fmtInt, fmtMoney, pctOf, storageColor } from '@/components/sa/storage';
import { exportExcel } from '@/lib/exportTable';
import './sa-pages.css';

type Sort = 'name' | 'overdue' | 'storage';
const SORTS = [
  { value: 'name', label: 'Name' },
  { value: 'overdue', label: 'Most overdue' },
  { value: 'storage', label: 'Storage used' },
];
const col = createColumnHelper<LocationSummary>();

export default function Locations() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('name');
  const list = useQuery({ queryKey: ['sa', 'locations', 'all'], queryFn: () => api.saLocations() });
  const L = list.data ?? [];

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const filtered = L.filter((l) => !s || l.name.toLowerCase().includes(s) || l.code.toLowerCase().includes(s));
    return [...filtered].sort((a, b) =>
      sort === 'overdue' ? b.overdue - a.overdue : sort === 'storage' ? pctOf(b.storageUsed, b.capacity) - pctOf(a.storageUsed, a.capacity) : a.name.localeCompare(b.name),
    );
  }, [L, q, sort]);

  const total = L.reduce((s, l) => s + l.total, 0);
  const used = L.reduce((s, l) => s + l.storageUsed, 0);
  const cap = L.reduce((s, l) => s + l.capacity, 0);
  const over = L.reduce((s, l) => s + l.overdue, 0);
  const loading = list.isPending;

  const columns = useMemo(
    () => [
      col.accessor('name', { header: 'Location', enableSorting: false, cell: (c) => <span className="nowrap" style={{ fontWeight: 700 }}>{c.getValue()}</span> }),
      col.accessor('total', { header: 'Total Parcels', enableSorting: false, meta: { align: 'right' }, cell: (c) => <span style={{ fontWeight: 600 }}>{fmtInt(c.getValue())}</span> }),
      col.accessor('inCollection', { header: 'In Collection', enableSorting: false, meta: { align: 'right' }, cell: (c) => fmtInt(c.getValue()) }),
      col.accessor('overdue', {
        header: 'Overdue', enableSorting: false, meta: { align: 'right' },
        cell: (c) => <span style={c.getValue() ? { fontWeight: 700, color: 'var(--red)' } : { color: 'var(--muted)' }}>{fmtInt(c.getValue())}</span>,
      }),
      col.display({
        id: 'storage',
        header: 'Storage Used',
        cell: ({ row: { original: l } }) => {
          const p = pctOf(l.storageUsed, l.capacity);
          return (
            <span className="sused">
              <span className="sbar" aria-hidden="true"><span style={{ width: `${p}%`, background: storageColor(p) }} /></span>
              <span className="num" style={{ fontWeight: 600 }}>{p.toFixed(1)}%</span>
              <span className="num" style={{ color: 'var(--muted)', fontSize: 11.5 }}>{fmtInt(l.storageUsed)}/{fmtInt(l.capacity)}</span>
            </span>
          );
        },
      }),
      col.accessor('users', { header: 'Users', enableSorting: false, meta: { align: 'right' } }),
      col.accessor('sales', { header: 'Sales (RM)', enableSorting: false, meta: { align: 'right' }, cell: (c) => <span style={{ fontWeight: 600 }}>{fmtMoney(c.getValue())}</span> }),
      col.display({
        id: 'action',
        header: () => <span style={{ display: 'block', textAlign: 'center' }}>Action</span>,
        cell: ({ row: { original: l } }) => (
          <div className="row-actions" style={{ justifyContent: 'center' }}>
            <Link to={`/super-admin/locations/${l.id}`} className="vbtn" aria-label={`View ${l.name}`}><Icon name="eye" size={14} strokeWidth={1.8} />View</Link>
            {/* Edit opens the details page at Storage & Pricing (§15.5). */}
            <Link to={`/super-admin/locations/${l.id}#storage`} className="vbtn" aria-label={`Edit ${l.name}`}><Icon name="edit" size={14} strokeWidth={1.8} />Edit</Link>
          </div>
        ),
      }),
    ],
    [],
  );

  const excel = () =>
    exportExcel({
      title: 'Locations',
      filename: 'locations',
      rows,
      columns: [
        { header: 'Location', value: (l) => l.name },
        { header: 'Total Parcels', value: (l) => l.total },
        { header: 'In Collection', value: (l) => l.inCollection },
        { header: 'Overdue', value: (l) => l.overdue },
        { header: 'Storage Used (%)', value: (l) => pctOf(l.storageUsed, l.capacity).toFixed(1) },
        { header: 'Storage Used', value: (l) => `${l.storageUsed}/${l.capacity}` },
        { header: 'Users', value: (l) => l.users },
        { header: 'Sales (RM)', value: (l) => l.sales.toFixed(2) },
      ],
    }).catch(() => toast.error('Export failed', 'Something went wrong. Please try again.'));

  return (
    <>
      <PageHeader crumb="Super Admin / Locations" title="Locations" />

      <section aria-label="Summary" className="sa-kpis">
        <SaKpi label="Total Locations" icon="loc" tone="accent" loading={loading} value={L.length} context="sites" />
        <SaKpi label="Total Parcels" icon="parcel" tone="accent" loading={loading} value={fmtInt(total)} context="all locations" />
        <SaKpi label="Storage Used" icon="storage" tone="accent" loading={loading} value={`${pctOf(used, cap).toFixed(1)}%`} context={`${fmtInt(used)} / ${fmtInt(cap)} boxes`} />
        <SaKpi alert label="Overdue" icon="alert" tone="red" loading={loading} value={fmtInt(over)} context={`at ${L.filter((l) => l.overdue > 0).length} of ${L.length} locations`} />
      </section>

      <Card
        title={<><span style={{ color: 'var(--text)' }}>All Locations</span><span className="cnt num">{rows.length}</span></>}
        icon="pin"
        ruled
        id="locations"
        action={
          <div className="tbl-tools">
            <label className="search">
              <Icon name="search" size={14} strokeWidth={1.8} />
              <input type="search" placeholder="Search location" aria-label="Search location" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 200 }} />
            </label>
            <label className="filter-lbl" style={{ paddingLeft: 0 }}>
              Sort
              <Select size="sm" aria-label="Sort" value={sort} onChange={(v) => setSort(v as Sort)} options={SORTS} style={{ minWidth: 140 }} />
            </label>
            <span className="vsep" aria-hidden="true" />
            <button type="button" className="btn btn-sm" onClick={excel}>
              <span style={{ color: '#138A4E', display: 'inline-flex' }}><Icon name="excel" size={14} strokeWidth={1.8} /></span>Excel
            </button>
          </div>
        }
      >
        <DataTable columns={columns} data={rows} pageSize={10} loading={loading} minWidth={900} />
      </Card>
    </>
  );
}
