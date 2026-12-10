import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useMutation, useQuery, useQueryClient, keepPreviousData } from '@tanstack/react-query';
import { addMonths, format, parseISO } from 'date-fns';
import { formatDate } from '@/i18n/dates';
import { useDates } from '@/i18n/useDates';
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
  const { t } = useTranslation('dashboard');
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
      <PageHeader title={t('title')}>
        <FilterBox label={t('filter.label')} onSubmit={apply}>
          <DateField mode="range" value={draft} onChange={setDraft} aria-label={t('filter.field')} />
          <button type="button" className="btn btn-ghost btn-md" onClick={reset}>{t('filter.reset')}</button>
          <button type="submit" className="btn btn-primary btn-md">{t('filter.submit')}</button>
        </FilterBox>
      </PageHeader>

      {isBillingOwner(user) && <AmountDue />}

      <section aria-label={t('summary')} className="grid-4">
        <KpiCard icon="total" label={t('kpi.total')} hint={t('kpi.totalHint')} value={d?.totalParcel ?? 0} spark={tail.map((x) => x.collection + x.completed)} color="var(--accent)" to="/parcels" linkLabel={t('kpi.totalLink')} loading={loading} />
        <KpiCard icon="processed" label={t('kpi.processed')} hint={t('kpi.processedHint')} value={d?.processedParcel ?? 0} spark={tail.map((x) => x.completed)} color="#2FB672" to="/parcels?status=Completed" linkLabel={t('kpi.processedLink')} loading={loading} />
        <KpiCard icon="collection" label={t('kpi.collection')} hint={t('kpi.collectionHint')} value={d?.collectionParcel ?? 0} spark={tail.map((x) => x.collection)} color="#FFB020" to="/parcels?status=Collection" linkLabel={t('kpi.collectionLink')} loading={loading} />
        <KpiCard icon="sales" label={t('kpi.sales')} hint={t('kpi.salesHint')} value={<Money value={d?.totalSales ?? 0} />} spark={tail.map((x) => x.sales)} color="#7B74FF" to="/daily-report" linkLabel={t('kpi.salesLink')} loading={loading} />
      </section>

      <div className="dash-row1">
        <Card title={t('sales.title')} icon={ICON_TREND} className="chart-card" loading={loading} empty={noSales && t('sales.empty')} id="sales">
          <SalesChart days={days} />
        </Card>
        <Card
          title={t('storage.title')}
          icon={ICON_STORAGE}
          loading={dash.isPending}
          empty={d?.storage.types.length === 0 && t('storage.empty')}
          id="storage"
          action={<Link to="/configuration" className="qlink" aria-label={t('storage.manageAria')}>{t('storage.manage')}<Icon name="arrowRight" size={13} strokeWidth={2.2} /></Link>}
        >
          {d && <Storage total={d.storage.total} types={d.storage.types} />}
        </Card>
      </div>

      <div className="dash-row2">
        <Card title={t('analysis.title')} icon={ICON_BARS} className="chart-card" loading={loading} empty={noParcels && t('analysis.empty')} id="parcel-analysis">
          <ParcelChart days={days} />
        </Card>
        <Card
          title={<>{t('overdue.title', { days: GRACE_DAYS })}{!!overdue.data?.recordsFiltered && <span className="cbadge num">{overdue.data.recordsFiltered}</span>}</>}
          icon="alert"
          loading={overdue.isPending}
          empty={overdue.data?.data.length === 0 && t('overdue.empty')}
          id="overdue"
          action={<Link to="/parcels?status=Collection" className="qlink" aria-label={t('overdue.viewAllAria')}>{t('viewAll')}<Icon name="arrowRight" size={13} strokeWidth={2.2} /></Link>}
        >
          <OverdueList items={overdue.data?.data ?? []} />
        </Card>
      </div>

      <Card
        title={t('latest.title')}
        icon="report"
        className="latest"
        loading={dash.isPending}
        id="latest"
        action={<Link to="/parcels" className="qlink" aria-label={t('latest.viewAllAria')}>{t('viewAll')}<Icon name="arrowRight" size={13} strokeWidth={2.2} /></Link>}
      >
        <LatestTable rows={d?.latest ?? []} />
      </Card>
    </>
  );
}

/** "Amount due" bar above the KPIs: open invoice + Pay, running month, next invoice date (design Main). */
function AmountDue() {
  const { t } = useTranslation('dashboard');
  const { lng } = useDates();
  const toast = useToast();
  const qc = useQueryClient();
  const summary = useQuery({ queryKey: ['billing', 'summary'], queryFn: () => api.billingSummary() });
  const invoices = useQuery({ queryKey: ['billing', 'invoices'], queryFn: () => api.invoices() });
  const pay = useMutation({
    mutationFn: (id: string) => api.payInvoice(id),
    onSuccess: ({ checkoutUrl }) => {
      if (checkoutUrl) {
        toast.success(t('due.redirectTitle'), t('due.redirectBody'));
        window.location.assign(checkoutUrl);
      } else {
        toast.success(t('due.paidTitle'), t('due.paidBody'));
        qc.invalidateQueries({ queryKey: ['billing'] });
      }
    },
    onError: (err) => toast.error(t('due.payFailed'), err instanceof ApiError ? err.message : t('due.payFailedBody')),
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
    <section aria-label={t('due.aria')} className={`card due-bar${loading ? ' is-busy' : ''}`} aria-busy={loading || undefined}>
      <span className="due-ic" aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6M9 16h3" /></svg>
      </span>
      <div className="due-col">
        <span className="due-lbl">{t('due.label')} <Hint text={t('due.hint')} /></span>
        <span className="due-val num" style={due > 0 ? { color: 'var(--amber)' } : undefined}><span className="rm">RM</span>{billMoney(due)}</span>
        <span className="due-lbl">{inv ? t('due.invoiceDue', { id: inv.id, date: day(inv.dueAt, lng) }) : t('due.none')}</span>
      </div>
      <span className="due-div" aria-hidden="true" />
      <div className="due-col">
        <span className="due-lbl">{monthStart ? t('due.soFar', { month: formatDate(monthStart, 'monthName', lng) }) : t('due.thisMonth')} <Hint text={t('due.soFarHint')} /></span>
        <span className="due-val num"><span className="rm">RM</span>{billMoney(run?.amount ?? 0)}</span>
        <span className="due-lbl">{t('due.received', { count: run?.parcels ?? 0, rate: rate.toFixed(2) })}</span>
      </div>
      <span className="due-div" aria-hidden="true" />
      <div className="due-col">
        <span className="due-lbl">{t('due.next')} <Hint text={t('due.nextHint')} /></span>
        <span className="due-val num">{monthStart ? day(format(addMonths(monthStart, 1), 'yyyy-MM-01'), lng) : '—'}</span>
        <span className="due-lbl">{monthStart ? t('due.forMonth', { month: formatDate(monthStart, 'monthName', lng) }) : ''}</span>
      </div>
      {inv && canPay(inv) && (
        <button type="button" className="btn btn-primary due-pay" style={{ height: 36 }} disabled={pay.isPending} aria-busy={pay.isPending || undefined} onClick={() => pay.mutate(inv.id)}>
          {t('due.pay', { amount: billMoney(inv.amount) })}
        </button>
      )}
      <Link to="/billing" className={`btn due-cta${inv && canPay(inv) ? '' : ' due-pay'}`} style={{ height: 36 }}>
        {t('due.view')}<Icon name="arrowRight" size={14} strokeWidth={2.2} />
      </Link>
      {loading && <div className="card-state shimmer" style={{ top: 14 }} />}
    </section>
  );
}

function Storage({ total, types }: { total: number; types: StorageType[] }) {
  const { t } = useTranslation('dashboard');
  return (
    <>
      <span className="st-total">
        <b className="num">{total}</b>
        <span>{t('storage.total')}</span>
      </span>
      <StorageTiles types={types} />
    </>
  );
}

function OverdueList({ items }: { items: Parcel[] }) {
  const { t } = useTranslation('dashboard');
  return (
    <div className="od-list">
      {items.map((p) => (
        <div key={p.id} className="od-item">
          <div>
            <b className="num">{p.trackingNum}</b>
            <small className="num">{p.location} · {p.dateAdded} · RM {p.amount.toFixed(2)}</small>
          </div>
          <span className="pill pill-red num">{t('overdue.days', { count: daysSince(p.dateAdded) })}</span>
        </div>
      ))}
    </div>
  );
}

function LatestTable({ rows }: { rows: Parcel[] }) {
  const { t } = useTranslation(['dashboard', 'common']);
  const h = (k: 'id' | 'tracking' | 'shelf' | 'addedBy' | 'processedBy' | 'amount' | 'dateAdded' | 'dateProcessed' | 'status') => t(`common:parcel.${k}`);
  if (rows.length === 0) return <div className="card-body"><EmptyBox message={t('latest.empty')} /></div>;
  return (
    <div className="tbl-scroll fade tfit">
      <table className="tbl zebra rt stk" style={{ minWidth: 860 }}>
        <thead>
          <tr>
            <th scope="col" className="c-lo">{h('id')}</th>
            <th scope="col">{h('tracking')}</th>
            <th scope="col">{h('shelf')}</th>
            <th scope="col" className="c-lo">{h('addedBy')}</th>
            <th scope="col" className="c-lo">{h('processedBy')}</th>
            <th scope="col" className="r">{h('amount')}</th>
            <th scope="col">{h('dateAdded')}</th>
            <th scope="col" className="c-lo">{h('dateProcessed')}</th>
            <th scope="col">{h('status')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((p) => (
            <tr key={p.id}>
              <td data-label={h('id')} className="num c-pri c-lo" style={{ color: 'var(--muted)' }}>{p.id}</td>
              <td data-label={h('tracking')} className="num" style={{ color: 'var(--link)', fontWeight: 600, whiteSpace: 'nowrap' }}>{p.trackingNum}</td>
              <td data-label={h('shelf')} style={{ whiteSpace: 'nowrap' }}>{p.location}</td>
              <td data-label={h('addedBy')} className="c-lo" style={{ whiteSpace: 'nowrap' }}>{p.addedBy}</td>
              <td data-label={h('processedBy')} className="c-lo" style={{ whiteSpace: 'nowrap' }}>{p.processedBy ?? '—'}</td>
              <td data-label={h('amount')} className="r num" style={{ fontWeight: 600 }}>{p.amount.toFixed(2)}</td>
              <td data-label={h('dateAdded')} className="num" style={{ whiteSpace: 'nowrap', color: 'var(--muted)' }}>{p.dateAdded}</td>
              <td data-label={h('dateProcessed')} className="num c-lo" style={{ whiteSpace: 'nowrap', color: 'var(--muted)' }}>{p.dateProcessed ?? '—'}</td>
              <td data-label={h('status')}><StatusPill status={p.status} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
