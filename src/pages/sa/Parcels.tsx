import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { createColumnHelper, type PaginationState } from '@tanstack/react-table';
import { api, daysSince, GRACE_DAYS, type LocationSummary, type SaParcel } from '@/api';
import { PageHeader } from '@/components/layout/AppShell';
import { Icon } from '@/components/Icon';
import { Card, DataTable, Select, StatusPill, useToast } from '@/components/ui';
import { SaKpi } from '@/components/sa/SaKpi';
import { ParcelDrawer } from '@/components/sa/ParcelDrawer';
import { BackToLocations, LocationPicker, LocationSwitcher, useLocationParam } from '@/components/sa/LocationFirst';
import { fmtInt } from '@/components/sa/storage';
import { exportExcel } from '@/lib/exportTable';
import './sa-pages.css';

const pc = (v: number, of: number) => `${of ? Math.round((v / of) * 100) : 0}%`;
const STATUS = [
  { value: '', label: 'All Status' },
  { value: 'Collection', label: 'Collection' },
  { value: 'Completed', label: 'Completed' },
  { value: 'Overdue', label: 'Overdue' },
];
const SORTS = [
  { value: 'name', label: 'Name', compare: (a: LocationSummary, b: LocationSummary) => a.name.localeCompare(b.name) },
  { value: 'overdue', label: 'Most overdue', compare: (a: LocationSummary, b: LocationSummary) => b.overdue - a.overdue },
  { value: 'total', label: 'Most parcels', compare: (a: LocationSummary, b: LocationSummary) => b.total - a.total },
];
const STATS = [
  { header: 'Total Parcels', value: (l: LocationSummary) => l.total },
  { header: 'In Collection', value: (l: LocationSummary) => l.inCollection },
  { header: 'Overdue', value: (l: LocationSummary) => l.overdue, tone: 'red' as const },
  { header: 'Completed', value: (l: LocationSummary) => l.completed },
];

/** Parcel KPIs for a set of sites (network or one location). */
function ParcelKpis({ ls, scope, loading }: { ls: LocationSummary[]; scope: string; loading: boolean }) {
  const s = (k: 'total' | 'completed' | 'inCollection' | 'overdue') => ls.reduce((a, l) => a + l[k], 0);
  const t = s('total');
  return (
    <section aria-label="Summary" className="sa-kpis">
      <SaKpi label="Total Parcels" icon="parcel" tone="accent" loading={loading} value={fmtInt(t)} context={scope} />
      <SaKpi label="Completed" icon="check" tone="green" loading={loading} value={fmtInt(s('completed'))} context={`${pc(s('completed'), t)} of parcels`} contextTone="green" />
      <SaKpi label="In Collection" icon="clock" tone="amber" loading={loading} value={fmtInt(s('inCollection'))} context={`awaiting pickup · ${pc(s('inCollection'), t)}`} />
      <SaKpi alert label="Overdue" icon="alert" tone="red" loading={loading} value={fmtInt(s('overdue'))} context={`${GRACE_DAYS}+ days · ${pc(s('overdue'), t)} of parcels`} />
    </section>
  );
}

export default function SaParcels() {
  const { locationId, location, locations, choose } = useLocationParam();
  const all = locations.data ?? [];
  const listOn = !!locationId;

  return (
    <>
      <PageHeader
        crumb={location ? `Super Admin / Parcels / ${location.name}` : 'Super Admin / Parcels'}
        title={location?.name ?? (listOn ? '…' : 'Parcels')}
        back={listOn ? <BackToLocations onClick={() => choose(null)} /> : undefined}
        sub={listOn ? 'Parcels at this location' : 'Choose a location to see its parcels.'}
      >
        {listOn && all.length > 0 && (
          <div className="page-actions" style={{ paddingLeft: 12 }}>
            <LocationSwitcher value={locationId!} locations={all} onChange={choose} />
          </div>
        )}
      </PageHeader>

      <ParcelKpis ls={listOn ? (location ? [location] : []) : all} scope={listOn ? 'this location' : 'all locations'} loading={locations.isPending} />

      {listOn ? (
        <ParcelList key={locationId} locationId={locationId!} />
      ) : (
        <LocationPicker stats={STATS} sorts={SORTS} actionLabel="View parcels" loading={locations.isPending} locations={all} onPick={choose} />
      )}
    </>
  );
}

const col = createColumnHelper<SaParcel>();
const isOverdue = (p: SaParcel) => p.status === 'Collection' && daysSince(p.dateAdded) >= GRACE_DAYS;

/** Step 2 list for one site: search tracking / matric + Status filter, server-side paging (§15.6). */
function ParcelList({ locationId }: { locationId: number }) {
  const toast = useToast();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: 10 });
  const [drawer, setDrawer] = useState<SaParcel | null>(null);

  const query = {
    locationId,
    start: pagination.pageIndex * pagination.pageSize,
    length: pagination.pageSize,
    search: q.trim(),
    status: status === 'Collection' || status === 'Completed' ? status : '',
    overdue: status === 'Overdue',
  } as const;
  const list = useQuery({ queryKey: ['sa', 'parcels', 'list', query], queryFn: () => api.saParcels(query), placeholderData: keepPreviousData });

  const columns = useMemo(
    () => [
      col.accessor('trackingNum', { header: 'Tracking Number', enableSorting: false, meta: { pri: true }, cell: (c) => <span className="num nowrap" style={{ color: 'var(--link)', fontWeight: 600 }}>{c.getValue()}</span> }),
      col.accessor('location', { header: 'Shelf', enableSorting: false, cell: (c) => <span className="nowrap">{c.getValue()}</span> }),
      col.accessor('matricNum', { header: 'Matric No.', enableSorting: false, cell: (c) => <span className="num">{c.getValue() ?? '—'}</span> }),
      col.accessor('paid', { header: 'Amount (Paid)', enableSorting: false, meta: { align: 'right' }, cell: (c) => c.getValue().toFixed(2) }),
      col.accessor('dateAdded', { header: 'Date Added', enableSorting: false, cell: (c) => <span className="num nowrap" style={{ color: 'var(--muted)' }}>{c.getValue()}</span> }),
      col.accessor('status', { header: 'Status', enableSorting: false, cell: (c) => <StatusPill status={c.getValue()} /> }),
      col.display({
        id: 'action',
        meta: { act: true, label: 'Action' },
        header: () => <span style={{ display: 'block', textAlign: 'center' }}>Action</span>,
        cell: ({ row }) => (
          <div style={{ textAlign: 'center' }}>
            <button type="button" className="vbtn" onClick={() => setDrawer(row.original)} aria-label={`View parcel ${row.original.trackingNum}`}>
              <Icon name="eye" size={14} strokeWidth={1.8} />View
            </button>
          </div>
        ),
      }),
    ],
    [],
  );

  const excel = () =>
    exportExcel({
      title: 'Parcel List',
      filename: `parcels-location-${locationId}`,
      rows: list.data?.data ?? [],
      columns: [
        { header: 'Tracking Number', value: (p) => p.trackingNum },
        { header: 'Shelf', value: (p) => p.location },
        { header: 'Matric No.', value: (p) => p.matricNum ?? '' },
        { header: 'Amount (Paid)', value: (p) => p.paid.toFixed(2) },
        { header: 'Date Added', value: (p) => p.dateAdded },
        { header: 'Status', value: (p) => p.status },
      ],
    }).catch(() => toast.error('Export failed', 'Something went wrong. Please try again.'));

  const resetPage = () => setPagination((p) => ({ ...p, pageIndex: 0 }));

  return (
    <>
      <Card
        title={<><span style={{ color: 'var(--text)' }}>Parcel List</span><span className="cnt num">{fmtInt(list.data?.recordsFiltered ?? 0)}</span></>}
        icon="parcel"
        ruled
        id="sa-parcels"
        action={
          <div className="tbl-tools">
            <label className="search">
              <Icon name="search" size={14} strokeWidth={1.8} />
              <input type="search" placeholder="Search tracking or matric no." aria-label="Search tracking or matric no." value={q} onChange={(e) => { setQ(e.target.value); resetPage(); }} style={{ width: 220 }} />
            </label>
            <label className="filter-lbl" style={{ paddingLeft: 0 }}>
              Status
              <Select size="sm" aria-label="Status" value={status} onChange={(v) => { setStatus(v); resetPage(); }} options={STATUS} style={{ minWidth: 130 }} />
            </label>
            <span className="vsep" aria-hidden="true" />
            <button type="button" className="btn btn-sm" onClick={excel}>
              <span style={{ color: '#138A4E', display: 'inline-flex' }}><Icon name="excel" size={14} strokeWidth={1.8} /></span>Excel
            </button>
          </div>
        }
      >
        <DataTable
          mode="server"
          columns={columns}
          data={list.data?.data ?? []}
          total={list.data?.recordsFiltered ?? 0}
          pagination={pagination}
          onPaginationChange={setPagination}
          loading={list.isPending}
          minWidth={820}
          responsive
          rowClassName={(p) => (isOverdue(p) ? 'overdue' : undefined)}
        />
      </Card>
      <ParcelDrawer parcel={drawer} onClose={() => setDrawer(null)} />
    </>
  );
}
