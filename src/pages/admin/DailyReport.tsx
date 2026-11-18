import { useMemo, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { createColumnHelper } from '@tanstack/react-table';
import { startOfDay } from 'date-fns';
import { api, type DailyReport as Report, type Parcel, type ReportType } from '@/api';
import { FilterBox, PageHeader } from '@/components/layout/AppShell';
import { KpiCard } from '@/components/KpiCard';
import { Card, DataTable, DateField, Money, PageSizeSelect, PeriodField, Select, StatusPill, toApiDate } from '@/components/ui';
import { initials } from '@/app/auth';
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
  tc.accessor('trackingNum', { header: 'Tracking Number', cell: (c) => <span className="num nowrap" style={{ color: 'var(--link)', fontWeight: 600 }}>{c.getValue()}</span> }),
  tc.accessor('location', { header: 'Location', cell: (c) => <span className="nowrap">{c.getValue()}</span> }),
  tc.accessor('addedBy', { header: 'Added By', cell: (c) => <span className="nowrap">{c.getValue()}</span> }),
  tc.accessor('processedBy', { header: 'Processed By', cell: (c) => <span className="nowrap">{dash(c.getValue())}</span> }),
  tc.accessor('dateAdded', { header: 'Date Added', cell: (c) => <span className="num nowrap" style={{ color: 'var(--muted)' }}>{c.getValue()}</span> }),
  tc.accessor('dateProcessed', { header: 'Date Received', cell: (c) => <span className="num nowrap" style={{ color: 'var(--muted)' }}>{dash(c.getValue())}</span> }),
  tc.accessor('amount', { header: 'Amount (Paid)', meta: { align: 'right' }, cell: (c) => money(c.getValue()) }),
  tc.accessor('status', { header: 'Status', cell: (c) => <StatusPill status={c.getValue()} /> }),
];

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

  return (
    <>
      <PageHeader crumb={crumb} title="Daily Sales Report">
        <FilterBox label="Report Configuration" onSubmit={() => setParams({ type: draftType, date: toApiDate(draftDate), loc: draftLoc })}>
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

      <section aria-label="Summary" className="grid-3">
        <KpiCard icon="in" label="Total In (Received)" value={r?.totalIn ?? 0} color="" loading={loading} />
        <KpiCard icon="out" label="Total Out (Completed)" value={r?.totalOut ?? 0} color="" loading={loading} />
        <KpiCard icon="sales" label="Total Sales (Total Paid)" value={<Money value={r?.totalSales ?? 0} />} color="" loading={loading} />
      </section>

      <div className="report-row">
        <Card title="Location Breakdown" icon="parcel" id="loc" loading={report.isPending}>
          <ClientTable columns={locColumns} data={r?.locations ?? []} initialSize={5} minWidth={360} />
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

      <Card title="Transaction Details" icon="report" id="tx" loading={report.isPending}>
        <ClientTable columns={txColumns} data={r?.transactions ?? []} initialSize={10} minWidth={960} />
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
      ruledFoot
      footerLeft={<PageSizeSelect value={size} onChange={setSize} options={SIZES} />}
    />
  );
}
