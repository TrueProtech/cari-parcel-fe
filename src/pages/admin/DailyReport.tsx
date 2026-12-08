import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { createColumnHelper } from '@tanstack/react-table';
import { startOfDay } from 'date-fns';
import { api, type DailyReport as Report, type Parcel, type ReportType, type SaDailyReport } from '@/api';
import { FilterBox, PageHeader } from '@/components/layout/AppShell';
import { KpiCard } from '@/components/KpiCard';
import { Card, DataTable, DateField, Money, PageSizeSelect, PeriodField, Select, StatusPill, toApiDate, useToast } from '@/components/ui';
import { Icon } from '@/components/Icon';
import { exportExcel, type ExportSpec } from '@/lib/exportTable';
import { initials, useAuth } from '@/app/auth';
import './report.css';

type Loc = Report['locations'][number];
type Person = Report['processedBy'][number];

const SIZES = [5, 10, 15, 20];
const money = (n: number) => n.toFixed(2);
const dash = (v: string | null) => v ?? '—';

const lc = createColumnHelper<Loc>();
const locColumns = [
  lc.accessor('type', { header: 'Location Type', cell: (c) => <span style={{ fontWeight: 600 }}>{c.getValue()}</span> }),
  lc.accessor('in', { header: 'In', meta: { align: 'right' } }),
  lc.accessor('out', { header: 'Out', meta: { align: 'right' } }),
  lc.accessor('sales', { header: 'Sales (RM)', meta: { align: 'right' }, cell: (c) => <span style={{ fontWeight: 600 }}>{money(c.getValue())}</span> }),
];

const pc = createColumnHelper<Person>();
const personColumns = [
  pc.accessor('name', {
    header: 'Person in Charge',
    cell: (c) => (
      <span className="pic">
        <span aria-hidden="true">{initials(c.getValue())}</span>
        {c.getValue()}
      </span>
    ),
  }),
  pc.accessor('parcels', { header: 'Total Parcels', meta: { align: 'right' } }),
  pc.accessor('amount', { header: 'Total Amount (RM)', meta: { align: 'right' }, cell: (c) => <span style={{ fontWeight: 600 }}>{money(c.getValue())}</span> }),
];

const tc = createColumnHelper<Parcel>();
const txColumns = [
  tc.accessor('trackingNum', { header: 'Tracking Number', meta: { pri: true }, cell: (c) => <span className="num nowrap" style={{ color: 'var(--link)', fontWeight: 600 }}>{c.getValue()}</span> }),
  tc.accessor('location', { header: 'Shelf', cell: (c) => <span className="nowrap">{c.getValue()}</span> }),
  tc.accessor('addedBy', { header: 'Added By', meta: { lo: true }, cell: (c) => <span className="nowrap">{c.getValue()}</span> }),
  tc.accessor('processedBy', { header: 'Processed By', meta: { lo: true }, cell: (c) => <span className="nowrap">{dash(c.getValue())}</span> }),
  tc.accessor('dateAdded', { header: 'Date Added', cell: (c) => <span className="num nowrap" style={{ color: 'var(--muted)' }}>{c.getValue()}</span> }),
  tc.accessor('dateProcessed', { header: 'Date Received', meta: { lo: true }, cell: (c) => <span className="num nowrap" style={{ color: 'var(--muted)' }}>{dash(c.getValue())}</span> }),
  tc.accessor('amount', { header: 'Amount (Paid)', meta: { align: 'right' }, cell: (c) => <span style={{ fontWeight: 600 }}>{money(c.getValue())}</span> }),
  tc.accessor('status', { header: 'Status', cell: (c) => <StatusPill status={c.getValue()} /> }),
];

/** Rows the Transaction Details search matches (DataTables-style "any column contains"). */
const txMatches = (q: string) => (p: Parcel) =>
  !q || [p.trackingNum, p.location, p.addedBy, p.processedBy ?? '', p.dateAdded, p.dateProcessed ?? '', money(p.amount), p.status].some((v) => v.toLowerCase().includes(q));

/** Fallback system fee per parcel received (RM) until the live report sends `feeRate`. */
const DEFAULT_FEE_RATE = 0.2;

const TYPE_OPTIONS = [
  { value: 'daily', label: 'Daily' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
];

export default function DailyReport() {
  return <ReportPage crumb="Parcel / Daily Report" />;
}

/**
 * Daily Sales Report. Super Admin passes `locations` to add a Location select
 * (All Locations / each site) before Report Type (§15.7).
 */
export function ReportPage({ crumb, locations }: { crumb: string; locations?: { id: number; name: string }[] }) {
  const [draftType, setDraftType] = useState<ReportType>('daily');
  const [draftDate, setDraftDate] = useState(() => startOfDay(new Date()));
  const [draftLoc, setDraftLoc] = useState(''); // '' = All Locations
  const [params, setParams] = useState({ type: draftType, date: toApiDate(draftDate), loc: draftLoc });
  const sa = !!locations;

  const report = useQuery({
    queryKey: [sa ? 'sa' : 'admin', 'daily-report', params],
    queryFn: () => (sa ? api.saDailyReport(params.type, params.date, params.loc ? Number(params.loc) : undefined) : api.dailyReport(params.type, params.date)),
    placeholderData: keepPreviousData,
  });
  const r = report.data;
  const loading = report.isPending || report.isFetching;
  // Generate Report always re-runs: same settings refetch (otherwise the cached report stays and nothing visibly happens).
  const generate = () => {
    const next = { type: draftType, date: toApiDate(draftDate), loc: draftLoc };
    if (next.type === params.type && next.date === params.date && next.loc === params.loc) void report.refetch();
    else setParams(next);
  };
  const toast = useToast();
  const [txSearch, setTxSearch] = useState('');
  const feeRate = r?.feeRate ?? DEFAULT_FEE_RATE;
  const totalIn = r?.totalIn ?? 0;

  const txSpec = (): ExportSpec<Parcel> => ({
    title: 'Daily Sales Report — Transaction Details',
    filename: `daily-report-${params.type}-${params.date}`,
    rows: (r?.transactions ?? []).filter(txMatches(txSearch.trim().toLowerCase())),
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
  const run = (fn: () => Promise<void> | void) => Promise.resolve(fn()).catch(() => toast.error('Export failed', 'Something went wrong. Please try again.'));

  // Print Report = the A4 Sales Report PDF (design Report-A4) for the generated period, with the table search applied.
  const { user } = useAuth();
  const [pdfBusy, setPdfBusy] = useState(false);
  const printPdf = async () => {
    if (!r || pdfBusy) return;
    setPdfBusy(true);
    try {
      const { downloadReportPdf } = await import('@/lib/reportPdf');
      const all = sa && !params.loc;
      const site = sa && params.loc ? locations?.find((l) => String(l.id) === params.loc)?.name : undefined;
      // The report API has no site name for the admin's own location: take it from their invoices.
      const own = sa ? undefined : await api.invoices().then((xs) => xs[0]?.locationName, () => undefined);
      const rows = (r.transactions as (Parcel & { locationName?: string })[]).filter(txMatches(txSearch.trim().toLowerCase()));
      const sites = (r as Partial<SaDailyReport>).sites;
      const file = await downloadReportPdf({
        type: params.type,
        date: params.date,
        scope: all ? 'all' : 'location',
        sa,
        locationName: all ? 'All locations' : (site ?? own ?? 'Your location'),
        locationSub: all ? `${locations?.length ?? sites?.length ?? 0} Kolej Matrikulasi campuses` : 'Parcel counter',
        generatedBy: user?.name ?? (sa ? 'Super Admin' : 'Admin'),
        totalIn: r.totalIn,
        totalOut: r.totalOut,
        totalSales: r.totalSales,
        feeRate,
        locations: sites?.map((s) => ({ name: s.shortName, in: s.in, out: s.out, sales: s.sales })),
        processedBy: r.processedBy,
        transactions: rows.map((p) => ({ ...p, site: p.locationName?.replace('Kolej Matrikulasi', 'KM') })),
        totalTransactions: r.transactions.length,
        search: txSearch,
      });
      toast.success('Report downloaded', `${file} has been saved.`);
    } catch {
      toast.error('Download failed', "We couldn't create the report PDF. Please try again.");
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <>
      <PageHeader crumb={crumb} title="Daily Sales Report">
        <FilterBox label="Report Configuration" onSubmit={generate}>
          {locations && (
            <label className="filter-lbl">
              Location
              <Select
                size="sm"
                aria-label="Location"
                value={draftLoc}
                onChange={setDraftLoc}
                options={[{ value: '', label: 'All Locations' }, ...locations.map((l) => ({ value: String(l.id), label: l.name }))]}
                style={{ minWidth: 200 }}
              />
            </label>
          )}
          <label className="filter-lbl">
            Report Type
            <Select size="sm" aria-label="Report Type" value={draftType} onChange={(v) => setDraftType(v as ReportType)} options={TYPE_OPTIONS} style={{ minWidth: 112 }} />
          </label>
          {draftType === 'daily' ? (
            <DateField mode="single" value={draftDate} onChange={setDraftDate} aria-label="Period" />
          ) : (
            <PeriodField mode={draftType === 'monthly' ? 'month' : 'year'} value={draftDate} onChange={setDraftDate} />
          )}
          <button type="submit" className="btn btn-primary btn-md">Generate Report</button>
        </FilterBox>
      </PageHeader>

      <section aria-label="Summary" className={sa ? 'grid-3' : 'grid-4'}>
        <KpiCard icon="in" label="Total In (Received)" value={totalIn} color="" loading={loading} />
        <KpiCard icon="out" label="Total Out (Completed)" value={r?.totalOut ?? 0} color="" loading={loading} />
        <KpiCard icon="sales" label="Total Sales (Total Paid)" value={<Money value={r?.totalSales ?? 0} />} color="" loading={loading} />
        {/* Admin only: what this report period costs in system fees (billing). */}
        {!sa && (
          <KpiCard
            icon="fee"
            label="System Fee"
            accent
            value={<Money value={totalIn * feeRate} />}
            context={totalIn > 0 ? `${totalIn} in × RM${feeRate.toFixed(2)}` : undefined}
            color=""
            loading={loading}
          />
        )}
      </section>

      <div className={sa ? 'report-row' : undefined}>
        {/* Location Breakdown is Super Admin only now (admin design dropped it). */}
        {sa && (
          <Card title="Location Breakdown" icon="parcel" id="loc" loading={report.isPending}>
            <ClientTable columns={locColumns} data={r?.locations ?? []} initialSize={5} minWidth={360} />
          </Card>
        )}
        <Card title="Processed By (Person in Charge)" icon="users" id="pic" loading={report.isPending}>
          <ClientTable
            columns={personColumns}
            data={r?.processedBy ?? []}
            initialSize={5}
            minWidth={360}
            totalRow={
              <tr>
                <th scope="row">Total</th>
                <td className="r num">{r?.processedBy.reduce((s, p) => s + p.parcels, 0)}</td>
                <td className="r num">{money(r?.processedBy.reduce((s, p) => s + p.amount, 0) ?? 0)}</td>
              </tr>
            }
          />
        </Card>
      </div>

      <Card
        title="Transaction Details"
        icon="report"
        id="tx"
        loading={report.isPending}
        action={
          <div className="tbl-tools tx-tools">
            <label className="search">
              <Icon name="search" size={15} strokeWidth={2} />
              <span className="sr-only">Search</span>
              <input type="search" placeholder="Search" aria-label="Search transactions" value={txSearch} onChange={(e) => setTxSearch(e.target.value)} />
            </label>
            <button type="button" className="btn btn-sm" onClick={() => run(() => exportExcel(txSpec()))}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z" /><path d="M14 3v5h5" /><path d="M9 12l4 5M13 12l-4 5" /></svg>
              Export Excel
            </button>
            <button type="button" className="btn btn-sm" onClick={printPdf} disabled={!r || pdfBusy} aria-busy={pdfBusy}>
              <Icon name="print" size={14} strokeWidth={1.8} />
              {pdfBusy ? 'Preparing…' : 'Print Report'}
            </button>
          </div>
        }
      >
        <ClientTable columns={txColumns} data={r?.transactions ?? []} initialSize={10} minWidth={900} globalFilter={txSearch} responsive />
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
