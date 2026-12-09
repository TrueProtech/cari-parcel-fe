import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { createColumnHelper } from '@tanstack/react-table';
import { api, type LocationSummary } from '@/api';
import { PageHeader } from '@/components/layout/AppShell';
import { Icon } from '@/components/Icon';
import { Card, DataTable, Pill, Select, useToast, ExportActions } from '@/components/ui';
import { SaKpi } from '@/components/sa/SaKpi';
import { fmtInt, fmtMoney, monLong, monShort, monthPerf, pctOf, storageColor } from '@/components/sa/storage';
import { LocationDrawer } from '@/components/sa/LocationDrawer';
import { exportExcel } from '@/lib/exportTable';
import './sa-pages.css';

type Sort = 'name' | 'overdue' | 'storage' | 'recv' | 'drop';
const SORTS = [
  { value: 'name', label: 'Name' },
  { value: 'overdue', label: 'Most overdue' },
  { value: 'storage', label: 'Storage used' },
  { value: 'recv', label: 'Most received' },
  { value: 'drop', label: 'Biggest drop' },
];
const recv = (l: LocationSummary) => monthPerf(l.monthly).last?.received ?? 0;
const chg = (l: LocationSummary) => monthPerf(l.monthly).chg;
const col = createColumnHelper<LocationSummary>();

export default function Locations() {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('name');
  const [params, setParams] = useSearchParams();
  // ?add=1 (from Home's empty slot) opens the Add Location drawer.
  const [adding, setAdding] = useState(params.get('add') === '1');
  const list = useQuery({ queryKey: ['sa', 'locations', 'all'], queryFn: () => api.saLocations() });
  const L = list.data ?? [];

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const filtered = L.filter((l) => !s || l.name.toLowerCase().includes(s) || l.code.toLowerCase().includes(s));
    return [...filtered].sort((a, b) =>
      sort === 'overdue' ? b.overdue - a.overdue
        : sort === 'storage' ? pctOf(b.storageUsed, b.capacity) - pctOf(a.storageUsed, a.capacity)
        : sort === 'recv' ? recv(b) - recv(a)
        : sort === 'drop' ? chg(a) - chg(b)
        : a.name.localeCompare(b.name),
    );
  }, [L, q, sort]);

  const total = L.reduce((s, l) => s + l.total, 0);
  const used = L.reduce((s, l) => s + l.storageUsed, 0);
  const cap = L.reduce((s, l) => s + l.capacity, 0);
  const over = L.reduce((s, l) => s + l.overdue, 0);
  const loading = list.isPending;
  // Last full month and the one before (e.g. "Received (Sep)" / "vs Aug").
  const perf0 = monthPerf(L[0]?.monthly);
  const lastM = perf0.last?.month;
  const prevM = perf0.prev?.month;

  const columns = useMemo(
    () => [
      col.accessor('name', {
        header: 'Location', enableSorting: false, meta: { pri: true },
        cell: (c) => <span className="nowrap" style={{ fontWeight: 700 }}><span className="nm-f">{c.getValue()}</span><span className="nm-s">{c.row.original.shortName}</span></span>,
      }),
      col.accessor((l) => l.status ?? 'Active', {
        id: 'status', header: 'Status', enableSorting: false, meta: { lo: true },
        cell: (c) => (c.getValue() === 'Active' ? <Pill tone="green">Active</Pill> : <span className="pill pill-muted">{c.getValue()}</span>),
      }),
      col.accessor('total', { header: 'Total Parcels', enableSorting: false, meta: { align: 'right' }, cell: (c) => <span style={{ fontWeight: 600 }}>{fmtInt(c.getValue())}</span> }),
      col.accessor('inCollection', { header: 'In Collection', enableSorting: false, meta: { align: 'right', lo: true }, cell: (c) => fmtInt(c.getValue()) }),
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
              <span className="num" style={{ fontWeight: 600 }} title={`${fmtInt(l.storageUsed)}/${fmtInt(l.capacity)} boxes`}>{p.toFixed(1)}%</span>
            </span>
          );
        },
      }),
      col.accessor('users', { header: 'Users', enableSorting: false, meta: { align: 'right', lo: true } }),
      col.accessor('sales', { header: 'Sales (RM)', enableSorting: false, meta: { align: 'right', lo: true }, cell: (c) => <span style={{ fontWeight: 600 }}>{fmtMoney(c.getValue())}</span> }),
      col.accessor(recv, {
        id: 'recv', enableSorting: false, meta: { align: 'right', label: lastM ? `Received (${monShort(lastM)})` : 'Received' },
        header: () => <span title={lastM ? `Parcels received in ${monLong(lastM)} ${lastM.slice(0, 4)}` : undefined}>Received{lastM && ` (${monShort(lastM)})`}</span>,
        cell: (c) => <span style={{ fontWeight: 600 }}>{fmtInt(c.getValue())}</span>,
      }),
      col.display({
        id: 'chg', meta: { label: prevM ? `vs ${monShort(prevM)}` : 'Change' },
        header: () => <span title={lastM && prevM ? `Change in parcels received, ${monLong(lastM)} vs ${monLong(prevM)}` : undefined}>{prevM ? `vs ${monShort(prevM)}` : 'Change'}</span>,
        cell: ({ row: { original: l } }) => {
          const v = monthPerf(l.monthly);
          return <span className={`chg ${v.tone}`}>{v.chgText}</span>;
        },
      }),
      col.display({
        id: 'action', meta: { act: true },
        header: () => <span style={{ display: 'block', textAlign: 'center' }}>Action</span>,
        cell: ({ row: { original: l } }) => (
          <div className="row-actions" style={{ justifyContent: 'center' }}>
            <Link to={`/super-admin/locations/${l.id}`} className="vbtn" aria-label={`View ${l.name}`}><Icon name="eye" size={14} strokeWidth={1.8} />View</Link>
            {/* Edit opens the details page at Storage & Pricing (§15.5). */}
            <Link to={`/super-admin/locations/${l.id}#storage`} className="vbtn" aria-label={`Edit storage and pricing for ${l.name}`} title="Edit storage & pricing"><Icon name="edit" size={14} strokeWidth={1.8} />Edit</Link>
          </div>
        ),
      }),
    ],
    [lastM, prevM],
  );

  const excel = () =>
    exportExcel({
      title: 'Locations',
      filename: 'locations',
      rows,
      columns: [
        { header: 'Location', value: (l) => l.name },
        { header: 'Status', value: (l) => l.status ?? 'Active' },
        { header: 'Total Parcels', value: (l) => l.total },
        { header: 'In Collection', value: (l) => l.inCollection },
        { header: 'Overdue', value: (l) => l.overdue },
        { header: 'Storage Used (%)', value: (l) => pctOf(l.storageUsed, l.capacity).toFixed(1) },
        { header: 'Storage Used', value: (l) => `${l.storageUsed}/${l.capacity}` },
        { header: 'Users', value: (l) => l.users },
        { header: 'Sales (RM)', value: (l) => l.sales.toFixed(2) },
        { header: lastM ? `Received (${monShort(lastM)})` : 'Received', value: recv },
        { header: prevM ? `vs ${monShort(prevM)}` : 'Change', value: (l) => monthPerf(l.monthly).chgText },
      ],
    }).catch(() => toast.error('Export failed', 'Something went wrong. Please try again.'));

  return (
    <>
      <PageHeader title="Locations" />

      <section aria-label="Summary" className="sa-kpis">
        <SaKpi label="Total Locations" hint="Every location on the platform." icon="loc" tone="accent" loading={loading} value={L.length} context="sites" />
        <SaKpi label="Total Parcels" hint="Parcels added or collected in the last 30 days." icon="parcel" tone="accent" loading={loading} value={fmtInt(total)} context="all locations" />
        <SaKpi label="Storage Used" hint="Boxes in use right now out of total shelf capacity." icon="storage" tone="accent" loading={loading} value={`${pctOf(used, cap).toFixed(1)}%`} context={`${fmtInt(used)} / ${fmtInt(cap)} boxes`} />
        <SaKpi alert label="Overdue" hint="Parcels on the shelf right now for more than the grace days." icon="alert" tone="red" loading={loading} value={fmtInt(over)} context={`at ${L.filter((l) => l.overdue > 0).length} of ${L.length} locations`} />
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
            <ExportActions onExcel={excel} />
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setAdding(true)}>
              <Icon name="plus" size={14} strokeWidth={2} />Add Location
            </button>
          </div>
        }
      >
        <DataTable columns={columns} data={rows} pageSize={10} loading={loading} minWidth={1080} responsive />
      </Card>
      <LocationDrawer open={adding && !!list.data} locations={L} onClose={() => {
          setAdding(false);
          if (params.has('add')) setParams({}, { replace: true });
        }} />
    </>
  );
}
