import { useMemo, useState, type ReactNode } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { createColumnHelper } from '@tanstack/react-table';
import { startOfDay } from 'date-fns';
import { api, type ReportType, type SaDailyReport, type SaParcel } from '@/api';
import { FilterBox, PageHeader } from '@/components/layout/AppShell';
import { KpiCard } from '@/components/KpiCard';
import { Icon } from '@/components/Icon';
import { Card, Hint, DataTable, DateField, Money, PageSizeSelect, PeriodField, Select, StatusPill, toApiDate, useToast, ExportActions } from '@/components/ui';
import { initials } from '@/app/auth';
import { useServerList } from '@/hooks/useServerList';
import { exportExcel, printTable, type ExportSpec } from '@/lib/exportTable';
import '@/pages/admin/report.css';
import './sa-report.css';

type Site = SaDailyReport['sites'][number];
type Person = SaDailyReport['processedBy'][number];

const SIZES = [5, 10, 15, 20];
const money = (n: number) => n.toFixed(2);
const dash = (v: string | null | undefined) => v ?? '—';
const shortSite = (name: string) => name.replace('Kolej Matrikulasi', 'KM');

const sc = createColumnHelper<Site>();
const siteColumns = [
  sc.accessor('name', {
    header: 'Location',
    cell: (c) => (
      <span style={{ fontWeight: 600 }}>
        <span className="nm-f">{c.getValue()}</span>
        <span className="nm-s">{c.row.original.shortName}</span>
      </span>
    ),
  }),
  sc.accessor('in', { header: 'In', meta: { align: 'right' } }),
  sc.accessor('out', { header: 'Out', meta: { align: 'right' } }),
  sc.accessor('sales', { header: 'Sales (RM)', meta: { align: 'right' }, cell: (c) => <span style={{ fontWeight: 600 }}>{money(c.getValue())}</span> }),
  sc.accessor('charges', { header: 'System Revenue (RM)', meta: { align: 'right' }, cell: (c) => { const v = c.getValue(); return v === undefined ? 'N/A' : money(v); } }),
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

const tc = createColumnHelper<SaParcel>();
const txColumns = [
  tc.accessor('trackingNum', { header: 'Tracking Number', meta: { pri: true }, cell: (c) => <span className="num nowrap" style={{ color: 'var(--link)', fontWeight: 600 }}>{c.getValue()}</span> }),
  tc.accessor((p) => shortSite(p.locationName), { id: 'site', header: 'Location', cell: (c) => <span className="nowrap">{c.getValue()}</span> }),
  tc.accessor('location', { header: 'Shelf', meta: { lo: true }, cell: (c) => <span className="nowrap">{c.getValue()}</span> }),
  tc.accessor('addedBy', { header: 'Added By', meta: { lo: true }, cell: (c) => <span className="nowrap">{c.getValue()}</span> }),
  tc.accessor((p) => p.processedBy ?? '—', { id: 'processedBy', header: 'Processed By', meta: { lo: true }, cell: (c) => <span className="nowrap">{c.getValue()}</span> }),
  tc.accessor('dateAdded', { header: 'Date Added', cell: (c) => <span className="num nowrap" style={{ color: 'var(--muted)' }}>{c.getValue()}</span> }),
  tc.accessor('dateProcessed', { header: 'Date Received', meta: { lo: true }, cell: (c) => <span className="num nowrap" style={{ color: 'var(--muted)' }}>{dash(c.getValue())}</span> }),
  tc.accessor('amount', { header: 'Amount (Paid)', meta: { align: 'right' }, cell: (c) => money(c.getValue()) }),
  tc.accessor('status', { header: 'Status', cell: (c) => <StatusPill status={c.getValue()} /> }),
];

const TYPE_OPTIONS = [
  { value: 'daily', label: 'Daily' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
];

/**
 * Super Admin Daily Sales Report (design SA-Report): Location select, four KPIs incl. System Revenue,
 * Location Breakdown per site, Transaction Details with site + shelf, search, Excel and Print.
 */
export default function SaReport() {
  const toast = useToast();
  const locations = useQuery({ queryKey: ['sa', 'locations', 'all'], queryFn: () => api.saLocations() });
  const [draftType, setDraftType] = useState<ReportType>('daily');
  const [draftDate, setDraftDate] = useState(() => startOfDay(new Date()));
  const [draftLoc, setDraftLoc] = useState(''); // '' = All Locations
  const [params, setParams] = useState({ type: draftType, date: toApiDate(draftDate), loc: draftLoc });

  const report = useQuery({
    queryKey: ['sa', 'daily-report', params],
    queryFn: () => api.saDailyReport(params.type, params.date, params.loc ? Number(params.loc) : undefined) as Promise<SaDailyReport>,
    placeholderData: keepPreviousData,
  });
  const r = report.data;
  const loading = report.isPending || report.isFetching;
  const sites = r?.sites ?? [];
  // Transactions page on the server; totals above come from the report.
  const tx = useServerList(
    ['sa', 'report-tx'],
    (q) => api.saReportParcels(q.type, q.date, q.loc ? Number(q.loc) : undefined, q),
    params,
    10,
  );

  const spec = async (): Promise<ExportSpec<SaParcel>> => ({
    title: 'Daily Sales Report — Transaction Details',
    filename: `sa-daily-report-${params.date}`,
    rows: await tx.allRows(),
    columns: [
      { header: 'Tracking Number', value: (p) => p.trackingNum },
      { header: 'Location', value: (p) => p.locationName },
      { header: 'Shelf', value: (p) => p.location },
      { header: 'Added By', value: (p) => p.addedBy },
      { header: 'Processed By', value: (p) => dash(p.processedBy) },
      { header: 'Date Added', value: (p) => p.dateAdded },
      { header: 'Date Received', value: (p) => dash(p.dateProcessed) },
      { header: 'Amount (Paid)', value: (p) => money(p.amount) },
      { header: 'Status', value: (p) => p.status },
    ],
  });
  const excel = () => {
    toast.success('Export started', 'The Excel file will download shortly.');
    spec().then(exportExcel).catch(() => toast.error('Export failed', 'Something went wrong. Please try again.'));
  };
  const print = () => {
    toast.success('Preparing print', 'The report is opening in the print dialog.');
    spec().then(printTable).catch(() => toast.error('Print failed', 'Something went wrong. Please try again.'));
  };

  return (
    <>
      <PageHeader title="Daily Sales Report">
        <FilterBox label="Report Configuration" onSubmit={() => setParams({ type: draftType, date: toApiDate(draftDate), loc: draftLoc })}>
          <label className="filter-lbl">
            Location
            <Select
              size="sm"
              aria-label="Location"
              value={draftLoc}
              onChange={setDraftLoc}
              options={[{ value: '', label: 'All Locations' }, ...(locations.data ?? []).map((l) => ({ value: String(l.id), label: l.name }))]}
              style={{ minWidth: 200 }}
            />
          </label>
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

      <section aria-label="Summary" className="sa-rep-kpis">
        <KpiCard icon="in" label="Total In (Received)" hint="Parcels collected by recipients in this period, counted the way the old report did." value={r?.totalIn ?? 0} color="" loading={loading} />
        <KpiCard icon="out" label="Total Out (Completed)" hint="Parcels collected by recipients in this period." value={r?.totalOut ?? 0} color="" loading={loading} />
        <KpiCard icon="sales" label="Total Sales (Total Paid)" hint="What recipients paid for parcels collected in this period." value={<Money value={r?.totalSales ?? 0} />} color="" loading={loading} />
        <div className="card kpi rev">
          <div className="kpi-head">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6" /><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" />
            </svg>
            <span className="klabel">System Revenue</span>
            <Hint text="Platform fees charged for parcels checked in during this period." />
          </div>
          <div className="kpi-body">
            {loading ? (
              <span className="shimmer" style={{ display: 'block', width: '55%', height: 24 }} />
            ) : (
              <>
                <span className="kpi-value num">{r?.charges === undefined ? 'N/A' : <Money value={r.charges} />}</span>
                {r?.chargedParcels !== undefined && <span className="kctx num">{r.chargedParcels} parcels charged</span>}
              </>
            )}
          </div>
        </div>
      </section>

      <div className="sa-rep-row">
        <Card title="Location Breakdown" icon="parcel" id="loc" loading={report.isPending}>
          <ClientTable columns={siteColumns} data={sites} initialSize={5} minWidth={360} />
        </Card>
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
          <div className="tbl-tools">
            <label className="search">
              <Icon name="search" size={14} strokeWidth={1.8} />
              <input type="search" placeholder="Search" aria-label="Search transactions" value={tx.search} onChange={(e) => tx.setSearch(e.target.value)} />
            </label>
            <span className="vsep" aria-hidden="true" />
            <ExportActions onExcel={excel} onPrint={print} />
          </div>
        }
      >
        <DataTable {...tx.table} columns={txColumns} minWidth={1040} pageSizes={SIZES} ruledFoot responsive />
      </Card>
    </>
  );
}

/** Client-paginated table with a 5/10/15/20 "Show entries" selector. */
function ClientTable<T>(props: {
  columns: Parameters<typeof DataTable<T>>[0]['columns'];
  data: T[];
  initialSize: number;
  minWidth: number;
  totalRow?: ReactNode;
  responsive?: boolean;
}) {
  const [size, setSize] = useState(props.initialSize);
  const key = useMemo(() => props.data.length + ':' + size, [props.data, size]);
  return (
    <DataTable
      key={key}
      columns={props.columns}
      data={props.data}
      pageSize={size}
      minWidth={props.minWidth}
      totalRow={props.totalRow}
      responsive={props.responsive}
      ruledFoot
      footerLeft={<PageSizeSelect value={size} onChange={setSize} options={SIZES} />}
    />
  );
}
