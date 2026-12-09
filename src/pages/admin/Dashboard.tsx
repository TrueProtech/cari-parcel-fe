import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { addMonths, format, parseISO } from 'date-fns';
import { canPay, day, isOpen, money as billMoney, sum } from '@/components/billing/format';
import { isBillingOwner, useAuth } from '@/app/authContext';
import { api, ApiError, fillDays, daysSince, GRACE_DAYS, type Parcel, type StorageType } from '@/api';
import { FilterBox, PageHeader } from '@/components/layout/AppShell';
import { Icon } from '@/components/Icon';
import { KpiCard } from '@/components/KpiCard';
import { StorageTiles } from '@/components/StorageTiles';
import { SalesChart } from '@/components/charts/SalesChart';
import { ParcelChart } from '@/components/charts/ParcelChart';
import { Card, Hint, DateField, EmptyBox, Money, StatusPill, toApiDate, useToast } from '@/components/ui';
import { defaultRange, useAppliedRange } from '@/hooks/useDateRange';
import './dashboard.css';

const SPARK_DAYS = 13;

/** Card-title icons from the design that aren't in the shared Icon set. */
const svg14 = (children: React.ReactNode) => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const ICON_TREND = svg14(<><path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" /></>);
const ICON_STORAGE = svg14(<><rect x="3" y="4" width="18" height="5" rx="1" /><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9" /><path d="M10 13h4" /></>);
const ICON_BARS = svg14(<path d="M4 20V11M10 20V5M16 20v-8M21 20H3" />);

export default function Dashboard() {
  const { user } = useAuth();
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
      <PageHeader title="Dashboard">
        <FilterBox label="Filter by Date Added" onSubmit={apply}>
          <DateField mode="range" value={draft} onChange={setDraft} aria-label="Date Added" />
          <button type="button" className="btn btn-ghost btn-md" onClick={reset}>Reset</button>
          <button type="submit" className="btn btn-primary btn-md">Filter</button>
        </FilterBox>
      </PageHeader>

      {isBillingOwner(user) && <AmountDue />}

      <section aria-label="Summary" className="grid-4">
        <KpiCard icon="total" label="Total Parcel" hint="Parcels added or collected in the selected dates." value={d?.totalParcel ?? 0} spark={tail.map((x) => x.collection + x.completed)} color="var(--accent)" to="/parcels" linkLabel="Open all parcels in Parcels" loading={loading} />
        <KpiCard icon="processed" label="Processed Parcel" hint="Parcels collected by recipients in the selected dates." value={d?.processedParcel ?? 0} spark={tail.map((x) => x.completed)} color="#2FB672" to="/parcels?status=Completed" linkLabel="Open processed parcels in Parcels" loading={loading} />
        <KpiCard icon="collection" label="Collection Parcel" hint="Parcels from the selected dates still waiting for pickup." value={d?.collectionParcel ?? 0} spark={tail.map((x) => x.collection)} color="#FFB020" to="/parcels?status=Collection" linkLabel="Open Collection parcels in Parcels" loading={loading} />
        <KpiCard icon="sales" label="Total Sales" hint="What recipients paid for parcels collected in the selected dates." value={<Money value={d?.totalSales ?? 0} />} spark={tail.map((x) => x.sales)} color="#7B74FF" to="/daily-report" linkLabel="Open Daily Report" loading={loading} />
      </section>

      <div className="dash-row1">
        <Card title="Sales Analytics" icon={ICON_TREND} className="chart-card" loading={loading} empty={noSales && 'No sales in this date range'} id="sales">
          <SalesChart days={days} />
        </Card>
        <Card
          title="Storage Capacity"
          icon={ICON_STORAGE}
          loading={dash.isPending}
          empty={d?.storage.types.length === 0 && 'No parcel types yet. Add them in Configuration.'}
          id="storage"
          action={<Link to="/configuration" className="qlink" aria-label="Manage storage in Configuration">Manage storage<Icon name="arrowRight" size={13} strokeWidth={2.2} /></Link>}
        >
          {d && <Storage total={d.storage.total} types={d.storage.types} />}
        </Card>
      </div>

      <div className="dash-row2">
        <Card title="Parcel Analysis" icon={ICON_BARS} className="chart-card" loading={loading} empty={noParcels && 'No parcels in this date range'} id="parcel-analysis">
          <ParcelChart days={days} />
        </Card>
        <Card
          title={<>Overdue Collection Items ({GRACE_DAYS}+ Days){!!overdue.data?.recordsFiltered && <span className="cbadge num">{overdue.data.recordsFiltered}</span>}</>}
          icon="alert"
          loading={overdue.isPending}
          empty={overdue.data?.data.length === 0 && 'No overdue collection items'}
          id="overdue"
          action={<Link to="/parcels?status=Collection" className="qlink" aria-label="View all overdue collection parcels">View all<Icon name="arrowRight" size={13} strokeWidth={2.2} /></Link>}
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

/** "Amount due" bar above the KPIs: open invoice + Pay, running month, next invoice date (design Main). */
function AmountDue() {
  const toast = useToast();
  const qc = useQueryClient();
  const summary = useQuery({ queryKey: ['billing', 'summary'], queryFn: () => api.billingSummary() });
  const invoices = useQuery({ queryKey: ['billing', 'invoices'], queryFn: () => api.invoices() });
  const pay = useMutation({
    mutationFn: (id: string) => api.payInvoice(id),
    onSuccess: ({ checkoutUrl }) => {
      if (checkoutUrl) {
        toast.success('Redirecting to ChipPay', 'You’ll complete the payment on ChipPay.');
        window.location.assign(checkoutUrl);
      } else {
        toast.success('Invoice paid', 'Nothing more to pay on this invoice.');
        qc.invalidateQueries({ queryKey: ['billing'] });
      }
    },
    onError: (err) => toast.error('Couldn’t start the payment', err instanceof ApiError ? err.message : 'No money was taken. Please try again.'),
  });

  const loading = summary.isPending || invoices.isPending;
  // Oldest open invoice first (the one that's due soonest / overdue).
  const open = (invoices.data ?? []).filter(isOpen).sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const inv = open[0];
  const due = sum(open);
  const run = summary.data?.running;
  const rate = summary.data?.settings.rate ?? 0;
  const monthStart = run ? parseISO(run.periodStart) : null;

  return (
    <section aria-label="Amount due" className={`card due-bar${loading ? ' is-busy' : ''}`} aria-busy={loading || undefined}>
      <span className="due-ic" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6M9 16h3" /></svg>
      </span>
      <div className="due-col">
        <span className="due-lbl">Amount due <Hint text="Unpaid invoices to pay now." /></span>
        <span className="due-val num" style={due > 0 ? { color: 'var(--amber)' } : undefined}><span className="rm">RM</span>{billMoney(due)}</span>
        <span className="due-lbl">{inv ? `${inv.id} · due ${day(inv.dueAt)}` : 'No open invoices'}</span>
      </div>
      <span className="due-div" aria-hidden="true" />
      <div className="due-col">
        <span className="due-lbl">{monthStart ? `${format(monthStart, 'MMMM')} so far` : 'This month so far'} <Hint text="Platform fees for parcels checked in this month." /></span>
        <span className="due-val num"><span className="rm">RM</span>{billMoney(run?.amount ?? 0)}</span>
        <span className="due-lbl">{run?.parcels ?? 0} parcels received × RM{rate.toFixed(2)}</span>
      </div>
      <span className="due-div" aria-hidden="true" />
      <div className="due-col">
        <span className="due-lbl">Next invoice <Hint text="When this month's fees are invoiced." /></span>
        <span className="due-val num">{monthStart ? day(format(addMonths(monthStart, 1), 'yyyy-MM-01')) : '—'}</span>
        <span className="due-lbl">{monthStart ? `for ${format(monthStart, 'MMMM')}` : ''}</span>
      </div>
      {inv && canPay(inv) && (
        <button type="button" className="btn btn-primary due-pay" style={{ height: 36 }} disabled={pay.isPending} aria-busy={pay.isPending || undefined} onClick={() => pay.mutate(inv.id)}>
          Pay RM {billMoney(inv.amount)}
        </button>
      )}
      <Link to="/billing" className={`btn due-cta${inv && canPay(inv) ? '' : ' due-pay'}`} style={{ height: 36 }}>
        View invoices<Icon name="arrowRight" size={14} strokeWidth={2.2} />
      </Link>
      {loading && <div className="card-state shimmer" style={{ top: 14 }} />}
    </section>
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
            <small className="num">{p.location} · {p.dateAdded} · RM {p.amount.toFixed(2)}</small>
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
    <div className="tbl-scroll fade tfit">
      <table className="tbl zebra rt stk" style={{ minWidth: 860 }}>
        <thead>
          <tr>
            <th scope="col" className="c-lo">ID</th>
            <th scope="col">Tracking Number</th>
            <th scope="col">Shelf</th>
            <th scope="col" className="c-lo">Added By</th>
            <th scope="col" className="c-lo">Processed By</th>
            <th scope="col" className="r">Amount</th>
            <th scope="col">Date Added</th>
            <th scope="col" className="c-lo">Date Processed</th>
            <th scope="col">Status</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id}>
              <td data-label="ID" className="num c-pri c-lo" style={{ color: 'var(--muted)' }}>{p.id}</td>
              <td data-label="Tracking Number" className="num" style={{ color: 'var(--link)', fontWeight: 600, whiteSpace: 'nowrap' }}>{p.trackingNum}</td>
              <td data-label="Shelf" style={{ whiteSpace: 'nowrap' }}>{p.location}</td>
              <td data-label="Added By" className="c-lo" style={{ whiteSpace: 'nowrap' }}>{p.addedBy}</td>
              <td data-label="Processed By" className="c-lo" style={{ whiteSpace: 'nowrap' }}>{p.processedBy ?? '—'}</td>
              <td data-label="Amount" className="r num" style={{ fontWeight: 600 }}>{p.amount.toFixed(2)}</td>
              <td data-label="Date Added" className="num" style={{ whiteSpace: 'nowrap', color: 'var(--muted)' }}>{p.dateAdded}</td>
              <td data-label="Date Processed" className="num c-lo" style={{ whiteSpace: 'nowrap', color: 'var(--muted)' }}>{p.dateProcessed ?? '—'}</td>
              <td data-label="Status"><StatusPill status={p.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
