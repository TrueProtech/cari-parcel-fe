import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { createColumnHelper } from '@tanstack/react-table';
import { startOfDay } from 'date-fns';
import { api, type DailyReport as Report, type Parcel, type ReportType } from '@/api';
import { FilterBox, PageHeader } from '@/components/layout/AppShell';
import { KpiCard } from '@/components/KpiCard';
import { Card, DataTable, DateField, Money, PageSizeSelect, PeriodField, Select, StatusPill, toApiDate, useToast, ExportActions } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { exportExcel, printTable, type ExportSpec } from '@/lib/exportTable';
import { initials } from '@/app/auth';
import { useServerList } from '@/hooks/useServerList';
import './report.css';

type Loc = Report['locations'][number];
type Person = Report['processedBy'][number];

const SIZES = [5, 10, 15, 20];
const money = (n: number) => n.toFixed(2);
const dash = (v: string | null) => v ?? '—';

const lc = createColumnHelper<Loc>();
const pc = createColumnHelper<Person>();
const tc = createColumnHelper<Parcel>();

/** Rows the Transaction Details search matches (DataTables-style "any column contains"). */

const TYPES = ['daily', 'monthly', 'yearly'] as const;

export default function DailyReport() {
  return <ReportPage />;
}

/**
 * Daily Sales Report. Super Admin passes `locations` to add a Location select
 * (All Locations / each site) before Report Type (§15.7).
 */
export function ReportPage({ locations }: { locations?: { id: number; name: string }[] }) {
  const [draftType, setDraftType] = useState<ReportType>('daily');
  const [draftDate, setDraftDate] = useState(() => startOfDay(new Date()));
  const [draftLoc, setDraftLoc] = useState(''); // '' = All Locations
  const [params, setParams] = useState({ type: draftType, date: toApiDate(draftDate), loc: draftLoc });
  const sa = !!locations;
  const { t } = useTranslation(['report', 'common']);
  const [locColumns, personColumns, txColumns] = useMemo(() => {
    const locColumns = [
      lc.accessor('type', { header: t('loc.type'), cell: (c) => <span style={{ fontWeight: 600 }}>{c.getValue()}</span> }),
      lc.accessor('in', { header: t('loc.in'), meta: { align: 'right' } }),
      lc.accessor('out', { header: t('loc.out'), meta: { align: 'right' } }),
      lc.accessor('sales', { header: t('loc.sales'), meta: { align: 'right' }, cell: (c) => <span style={{ fontWeight: 600 }}>{money(c.getValue())}</span> }),
    ];

    const personColumns = [
      pc.accessor('name', {
        header: t('pic.name'),
        cell: (c) => (
          <span className="pic">
            <span aria-hidden="true">{initials(c.getValue())}</span>
            {c.getValue()}
          </span>
        ),
      }),
      pc.accessor('parcels', { header: t('pic.parcels'), meta: { align: 'right' } }),
      pc.accessor('amount', { header: t('pic.amount'), meta: { align: 'right' }, cell: (c) => <span style={{ fontWeight: 600 }}>{money(c.getValue())}</span> }),
    ];

    const txColumns = [
      tc.accessor('trackingNum', { header: t('common:parcel.tracking'), meta: { pri: true }, cell: (c) => <span className="num nowrap" style={{ color: 'var(--link)', fontWeight: 600 }}>{c.getValue()}</span> }),
      tc.accessor('location', { header: t('common:parcel.shelf'), cell: (c) => <span className="nowrap">{c.getValue()}</span> }),
      tc.accessor('addedBy', { header: t('common:parcel.addedBy'), meta: { lo: true }, cell: (c) => <span className="nowrap">{c.getValue()}</span> }),
      tc.accessor('processedBy', { header: t('common:parcel.processedBy'), meta: { lo: true }, cell: (c) => <span className="nowrap">{dash(c.getValue())}</span> }),
      tc.accessor('dateAdded', { header: t('common:parcel.dateAdded'), cell: (c) => <span className="num nowrap" style={{ color: 'var(--muted)' }}>{c.getValue()}</span> }),
      tc.accessor('dateProcessed', { header: t('common:parcel.dateReceived'), meta: { lo: true }, cell: (c) => <span className="num nowrap" style={{ color: 'var(--muted)' }}>{dash(c.getValue())}</span> }),
      tc.accessor('amount', { header: t('common:parcel.amountPaid'), meta: { align: 'right' }, cell: (c) => <span style={{ fontWeight: 600 }}>{money(c.getValue())}</span> }),
      tc.accessor('status', { header: t('common:parcel.status'), cell: (c) => <StatusPill status={c.getValue()} /> }),
    ];
    return [locColumns, personColumns, txColumns] as const;
  }, [t]);

  const report = useQuery({
    queryKey: [sa ? 'sa' : 'admin', 'daily-report', params],
    queryFn: () => (sa ? api.saDailyReport(params.type, params.date, params.loc ? Number(params.loc) : undefined) : api.dailyReport(params.type, params.date)),
    placeholderData: keepPreviousData,
  });
  const r = report.data;
  const loading = report.isPending || report.isFetching;
  const toast = useToast();
  // Transactions page on the server; totals above come from the report.
  const tx = useServerList(['admin', 'report-tx'], (q) => api.reportParcels(q.type, q.date, q), { type: params.type, date: params.date }, 10);
  const totalIn = r?.totalIn ?? 0;

  const txSpec = async (): Promise<ExportSpec<Parcel>> => ({
    title: 'Daily Sales Report — Transaction Details',
    filename: `daily-report-${params.type}-${params.date}`,
    rows: await tx.allRows(),
    columns: [
      { header: 'Tracking Number', value: (p) => p.trackingNum },
      { header: 'Shelf', value: (p) => p.location },
      { header: 'Added By', value: (p) => p.addedBy },
      { header: 'Processed By', value: (p) => dash(p.processedBy) },
      { header: 'Date Added', value: (p) => p.dateAdded },
      { header: 'Date Received', value: (p) => dash(p.dateProcessed) },
      { header: 'Amount (Paid)', value: (p) => money(p.amount) },
      { header: 'Status', value: (p) => p.status },
    ],
  });
  const run = (fn: () => Promise<void> | void) => Promise.resolve(fn()).catch(() => toast.error(t('common:toast.exportFailed'), t('common:toast.tryAgain')));

  return (
    <>
      <PageHeader title={t('title')}>
        <FilterBox label={t('config')} onSubmit={() => setParams({ type: draftType, date: toApiDate(draftDate), loc: draftLoc })}>
          {locations && (
            <label className="filter-lbl">
              {t('location')}
              <Select
                size="sm"
                aria-label={t('location')}
                value={draftLoc}
                onChange={setDraftLoc}
                options={[{ value: '', label: t('allLocations') }, ...locations.map((l) => ({ value: String(l.id), label: l.name }))]}
                style={{ minWidth: 200 }}
              />
            </label>
          )}
          <label className="filter-lbl">
            {t('type')}
            <Select size="sm" aria-label={t('type')} value={draftType} onChange={(v) => setDraftType(v as ReportType)} options={TYPES.map((v) => ({ value: v, label: t(`types.${v}`) }))} style={{ minWidth: 112 }} />
          </label>
          {draftType === 'daily' ? (
            <DateField mode="single" value={draftDate} onChange={setDraftDate} aria-label={t('period')} />
          ) : (
            <PeriodField mode={draftType === 'monthly' ? 'month' : 'year'} value={draftDate} onChange={setDraftDate} />
          )}
          <button type="submit" className="btn btn-primary btn-md">{t('generate')}</button>
        </FilterBox>
      </PageHeader>

      <section aria-label={t('summary')} className={sa ? 'grid-3' : 'grid-4'}>
        <KpiCard icon="in" label={t('kpi.in')} hint={t('kpi.inHint')} value={totalIn} color="" loading={loading} />
        <KpiCard icon="out" label={t('kpi.out')} hint={t('kpi.outHint')} value={r?.totalOut ?? 0} color="" loading={loading} />
        <KpiCard icon="sales" label={t('kpi.sales')} hint={t('kpi.salesHint')} value={<Money value={r?.totalSales ?? 0} />} color="" loading={loading} />
        {/* Admin only: what this report period costs in system fees (billing). */}
        {!sa && (
          <KpiCard
            icon="fee"
            label={t('kpi.fee')}
            hint={t('kpi.feeHint')}
            accent
            value={r?.charges === undefined ? t('kpi.na') : <Money value={r.charges} />}
            context={r?.chargedParcels ? t('kpi.checkedIn', { count: r.chargedParcels }) + (r.feeRate !== undefined ? t('kpi.rate', { rate: r.feeRate.toFixed(2) }) : '') : undefined}
            color=""
            loading={loading}
          />
        )}
      </section>

      <div className={sa ? 'report-row' : undefined}>
        {/* Location Breakdown is Super Admin only now (admin design dropped it). */}
        {sa && (
          <Card title={t('loc.title')} icon="parcel" id="loc" loading={report.isPending}>
            <ClientTable columns={locColumns} data={r?.locations ?? []} initialSize={5} minWidth={360} />
          </Card>
        )}
        <Card title={t('pic.title')} icon="users" id="pic" loading={report.isPending}>
          <ClientTable
            columns={personColumns}
            data={r?.processedBy ?? []}
            initialSize={5}
            minWidth={360}
            totalRow={
              <tr>
                <th scope="row">{t('pic.total')}</th>
                <td className="r num">{r?.processedBy.reduce((s, p) => s + p.parcels, 0)}</td>
                <td className="r num">{money(r?.processedBy.reduce((s, p) => s + p.amount, 0) ?? 0)}</td>
              </tr>
            }
          />
        </Card>
      </div>

      <Card
        title={t('tx.title')}
        icon="report"
        id="tx"
        loading={report.isPending}
        action={
          <div className="tbl-tools">
            <label className="search">
              <Icon name="search" size={15} strokeWidth={2} />
              <span className="sr-only">{t('tx.search')}</span>
              <input type="search" placeholder={t('tx.search')} aria-label={t('tx.searchAria')} value={tx.search} onChange={(e) => tx.setSearch(e.target.value)} />
            </label>
            <span className="vsep" aria-hidden="true" />
            <ExportActions onExcel={() => run(async () => exportExcel(await txSpec()))} onPrint={() => run(async () => printTable(await txSpec()))} />
          </div>
        }
      >
        <DataTable {...tx.table} columns={txColumns} minWidth={900} pageSizes={SIZES} ruledFoot responsive />
      </Card>
    </>
  );
}

/** Client-paginated table with a 5/10/15/20 "Show entries" selector (§6 Daily Report). */
function ClientTable<T>(props: {
  columns: Parameters<typeof DataTable<T>>[0]['columns'];
  data: T[];
  initialSize: number;
  minWidth: number;
  totalRow?: React.ReactNode;
  globalFilter?: string;
  responsive?: boolean;
}) {
  const [size, setSize] = useState(props.initialSize);
  // Reset to page 1 when the data set changes (new report).
  const key = useMemo(() => props.data.length + ':' + size, [props.data, size]);
  return (
    <DataTable
      key={key}
      columns={props.columns}
      data={props.data}
      pageSize={size}
      minWidth={props.minWidth}
      totalRow={props.totalRow}
      globalFilter={props.globalFilter}
      responsive={props.responsive}
      ruledFoot
      footerLeft={<PageSizeSelect value={size} onChange={setSize} options={SIZES} />}
    />
  );
}
