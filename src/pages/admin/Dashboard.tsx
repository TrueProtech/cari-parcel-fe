import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { api, fillDays, daysSince, GRACE_DAYS, type Parcel, type StorageType } from '@/api';
import { FilterBox, PageHeader } from '@/components/layout/AppShell';
import { Icon } from '@/components/Icon';
import { KpiCard } from '@/components/KpiCard';
import { StorageTiles } from '@/components/StorageTiles';
import { SalesChart } from '@/components/charts/SalesChart';
import { ParcelChart } from '@/components/charts/ParcelChart';
import { Card, DateField, EmptyBox, Money, StatusPill, toApiDate } from '@/components/ui';
import { defaultRange, useAppliedRange } from '@/hooks/useDateRange';
import './dashboard.css';

const SPARK_DAYS = 13;

export default function Dashboard() {
  const { draft, setDraft, applied, apply, reset } = useAppliedRange(defaultRange());
  const startDate = toApiDate(applied.start);
  const endDate = toApiDate(applied.end);

  const dash = useQuery({
    queryKey: ['dashboard', startDate, endDate],
    queryFn: () => api.dashboard(startDate, endDate),
    placeholderData: keepPreviousData,
  });
  const overdue = useQuery({
    queryKey: ['parcels', { overdue: true, start: 0, length: 5 }],
    queryFn: () => api.parcels({ overdue: true, start: 0, length: 5 }),
  });

  const d = dash.data;
  const loading = dash.isPending || dash.isFetching;
  // Every calendar day in the range, sorted oldest → newest, gaps = 0 (§6, §8.1).
  const days = useMemo(() => (d ? fillDays(d.daily, applied.start, applied.end) : []), [d, applied]);
  const tail = days.slice(-SPARK_DAYS);
  const noParcels = !!d && d.totalParcel === 0;
  const noSales = !!d && days.every((x) => x.sales === 0);

  return (
    <>
      <PageHeader crumb="Parcel / Dashboard" title="Dashboard">
        <FilterBox label="Filter by Date Added" onSubmit={apply}>
          <DateField mode="range" value={draft} onChange={setDraft} aria-label="Date Added" />
          <button type="button" className="btn btn-ghost btn-md" onClick={reset}>Reset</button>
          <button type="submit" className="btn btn-primary btn-md">Filter</button>
        </FilterBox>
      </PageHeader>

      <section aria-label="Summary" className="grid-4">
        <KpiCard icon="total" label="Total Parcel" value={d?.totalParcel ?? 0} spark={tail.map((x) => x.collection + x.completed)} color="var(--accent)" to="/parcels" linkLabel="Open all parcels in Parcels" loading={loading} />
        <KpiCard icon="processed" label="Processed Parcel" value={d?.processedParcel ?? 0} spark={tail.map((x) => x.completed)} color="#2FB672" to="/parcels" linkLabel="Open processed parcels in Parcels" loading={loading} />
        <KpiCard icon="collection" label="Collection Parcel" value={d?.collectionParcel ?? 0} spark={tail.map((x) => x.collection)} color="#FFB020" to="/parcels" linkLabel="Open Collection parcels in Parcels" loading={loading} />
        <KpiCard icon="sales" label="Total Sales" value={<Money value={d?.totalSales ?? 0} />} spark={tail.map((x) => x.sales)} color="#7B74FF" to="/daily-report" linkLabel="Open Daily Report" loading={loading} />
      </section>

      <div className="dash-row1">
        <Card title="Sales Analytics" icon="report" className="chart-card" loading={loading} empty={noSales && 'No sales in this date range'} id="sales">
          <SalesChart days={days} />
        </Card>
        <Card
          title="Storage Capacity"
          icon="parcel"
          loading={dash.isPending}
          id="storage"
          action={<Link to="/configuration" className="qlink" aria-label="Manage storage in Configuration">Manage storage<Icon name="arrowRight" size={13} strokeWidth={2.2} /></Link>}
        >
          {/* Storage is current stock — never empty (§5). */}
          {d && <Storage total={d.storage.total} types={d.storage.types} />}
        </Card>
      </div>

      <div className="dash-row2">
        <Card title="Parcel Analysis" icon="report" className="chart-card" loading={loading} empty={noParcels && 'No parcels in this date range'} id="parcel-analysis">
          <ParcelChart days={days} />
        </Card>
        <Card
          title={<>Overdue Collection Items ({GRACE_DAYS}+ Days){!!overdue.data?.recordsFiltered && <span className="cbadge num">{overdue.data.recordsFiltered}</span>}</>}
          icon="alert"
          loading={overdue.isPending}
          empty={overdue.data?.data.length === 0 && 'No overdue collection items'}
          id="overdue"
          action={<Link to="/parcels" className="qlink" aria-label="View all overdue collection parcels">View all<Icon name="arrowRight" size={13} strokeWidth={2.2} /></Link>}
        >
          <OverdueList items={overdue.data?.data ?? []} />
        </Card>
      </div>

      <Card
        title="Latest Transaction"
        icon="report"
        className="latest"
        loading={dash.isPending}
        id="latest"
        action={<Link to="/parcels" className="qlink" aria-label="View all transactions in Parcels">View all<Icon name="arrowRight" size={13} strokeWidth={2.2} /></Link>}
      >
        <LatestTable rows={d?.latest ?? []} />
      </Card>
    </>
  );
}

function Storage({ total, types }: { total: number; types: StorageType[] }) {
  return (
    <>
      <span className="st-total">
        <b className="num">{total}</b>
        <span>Total</span>
      </span>
      <StorageTiles types={types} />
    </>
  );
}

function OverdueList({ items }: { items: Parcel[] }) {
  return (
    <div className="od-list">
      {items.map((p) => (
        <div key={p.id} className="od-item">
          <div>
            <b className="num">{p.trackingNum}</b>
            <small className="num">{p.location} · {p.dateAdded} · {p.amount.toFixed(2)}</small>
          </div>
          <span className="pill pill-red num">{daysSince(p.dateAdded)} Days</span>
        </div>
      ))}
    </div>
  );
}

function LatestTable({ rows }: { rows: Parcel[] }) {
  if (rows.length === 0) return <div className="card-body"><EmptyBox message="No data available in table" /></div>;
  return (
    <div className="tbl-scroll fade">
      <table className="tbl zebra" style={{ minWidth: 860 }}>
        <thead>
          <tr>
            <th scope="col">ID</th>
            <th scope="col">Tracking Number</th>
            <th scope="col">Location</th>
            <th scope="col">Added By</th>
            <th scope="col">Processed By</th>
            <th scope="col" className="r">Amount</th>
            <th scope="col">Date Added</th>
            <th scope="col">Date Processed</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id}>
              <td className="num" style={{ color: 'var(--muted)' }}>{p.id}</td>
              <td className="num" style={{ color: 'var(--link)', fontWeight: 600, whiteSpace: 'nowrap' }}>{p.trackingNum}</td>
              <td style={{ whiteSpace: 'nowrap' }}>{p.location}</td>
              <td>{p.addedBy}</td>
              <td>{p.processedBy ?? '—'}</td>
              <td className="r num" style={{ fontWeight: 700 }}>{p.amount.toFixed(2)}</td>
              <td className="num" style={{ whiteSpace: 'nowrap' }}>{p.dateAdded}</td>
              <td className="num" style={{ whiteSpace: 'nowrap' }}>{p.dateProcessed ?? '—'}</td>
              <td><StatusPill status={p.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
