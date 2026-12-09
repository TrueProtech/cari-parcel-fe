import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import * as Popover from '@radix-ui/react-popover';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createColumnHelper, type PaginationState, type SortingState } from '@tanstack/react-table';
import { api, daysSince, GRACE_DAYS, type Parcel, type ParcelStatus } from '@/api';
import { FilterBox, PageHeader } from '@/components/layout/AppShell';
import { Icon } from '@/components/Icon';
import { Card, ConfirmDialog, DataTable, DateField, Select, StatusPill, toApiDate, useToast } from '@/components/ui';
import { defaultRange } from '@/hooks/useDateRange';
import { exportExcel, exportPdf, printTable, type ExportSpec } from '@/lib/exportTable';

const ALL = 100000; // "All" in Show entries
const PAGE_SIZES = [10, 25, 50, 100, ALL];
const DEFAULT_PAGE_SIZE = 25; // live page size (HANDOVER §6)

const isOverdue = (p: Parcel) => p.status === 'Collection' && daysSince(p.dateAdded) >= GRACE_DAYS;
const dash = (v: string | null) => v ?? '—';

const col = createColumnHelper<Parcel>();

export default function Parcels() {
  const qc = useQueryClient();
  const toast = useToast();

  // Filter box: drafts apply on Filter (same as live: DataTables reload on submit).
  const [params] = useSearchParams();
  // Dashboard quick links open the list pre-filtered: /parcels?status=Collection|Completed.
  const initialStatus = ((s) => (s === 'Collection' || s === 'Completed' ? s : ''))(params.get('status')) as '' | ParcelStatus;
  const [draftRange, setDraftRange] = useState(defaultRange);
  const [draftStatus, setDraftStatus] = useState<'' | ParcelStatus>(initialStatus);
  const [filters, setFilters] = useState({ range: draftRange, status: draftStatus });
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: DEFAULT_PAGE_SIZE });
  const [sorting, setSorting] = useState<SortingState>([]);
  const [toDelete, setToDelete] = useState<Parcel | null>(null);

  const query = {
    start: pagination.pageIndex * pagination.pageSize,
    length: pagination.pageSize,
    orderColumn: sorting[0]?.id,
    orderDir: sorting[0] ? (sorting[0].desc ? 'desc' : 'asc') : undefined,
    startDate: toApiDate(filters.range.start),
    endDate: toApiDate(filters.range.end),
    status: filters.status,
  } as const;

  const list = useQuery({
    queryKey: ['parcels', query],
    queryFn: () => api.parcels(query),
    placeholderData: keepPreviousData,
  });

  const del = useMutation({
    mutationFn: (id: number) => api.deleteParcel(id),
    onSuccess: () => {
      toast.success('Parcel deleted', 'The parcel record has been removed.');
      qc.invalidateQueries({ queryKey: ['parcels'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: () => toast.error(),
    onSettled: () => setToDelete(null),
  });

  const apply = () => {
    setFilters({ range: draftRange, status: draftStatus });
    setPagination((p) => ({ ...p, pageIndex: 0 }));
  };
  const reset = () => {
    const r = defaultRange();
    setDraftRange(r);
    setDraftStatus('');
    setFilters({ range: r, status: '' });
    setPagination((p) => ({ ...p, pageIndex: 0 }));
  };

  const columns = useMemo(
    () => [
      col.accessor('id', { header: 'ID', meta: { lo: true, pri: true }, cell: (c) => <span className="num" style={{ color: 'var(--muted)' }}>{c.getValue()}</span> }),
      col.accessor('trackingNum', { header: 'Tracking Number', cell: (c) => <span className="num nowrap" style={{ color: 'var(--link)', fontWeight: 600 }}>{c.getValue()}</span> }),
      col.accessor('location', { header: 'Shelf', cell: (c) => <span className="nowrap">{c.getValue()}</span> }),
      col.accessor('addedBy', { header: 'Added By', meta: { lo: true }, cell: (c) => <span className="nowrap">{c.getValue()}</span> }),
      // Live header typo "Proccesed By" fixed (§6).
      col.accessor('processedBy', { header: 'Processed By', meta: { lo: true }, cell: (c) => <span className="nowrap">{dash(c.getValue())}</span> }),
      col.accessor('amount', { header: 'Amount (Paid)', meta: { align: 'right' }, cell: (c) => <span style={{ fontWeight: 600 }}>{c.getValue().toFixed(2)}</span> }),
      col.accessor('dateAdded', { header: 'Date Added', cell: (c) => <span className="num nowrap" style={{ color: 'var(--muted)' }}>{c.getValue()}</span> }),
      col.accessor('dateProcessed', { header: 'Date Processed', meta: { lo: true }, cell: (c) => <span className="num nowrap" style={{ color: 'var(--muted)' }}>{dash(c.getValue())}</span> }),
      col.accessor('status', { header: 'Status', cell: (c) => <StatusPill status={c.getValue()} /> }),
      col.display({
        id: 'action',
        meta: { act: true, label: 'Action' },
        header: () => <span style={{ display: 'block', textAlign: 'center' }}>Action</span>,
        cell: (c) => (
          <div style={{ textAlign: 'center' }}>
            <button type="button" className="btn-icon danger" aria-label={`Delete parcel ${c.row.original.trackingNum}`} title="Delete" onClick={() => setToDelete(c.row.original)}>
              <Icon name="trash" size={15} strokeWidth={1.8} />
            </button>
          </div>
        ),
      }),
    ],
    [],
  );

  // Exports cover the rows currently shown (DataTables server-side behaviour).
  const exportSpec = (): ExportSpec<Parcel> => ({
    title: 'Parcel List',
    filename: `parcels-${toApiDate(filters.range.start)}-to-${toApiDate(filters.range.end)}`,
    rows: list.data?.data ?? [],
    columns: [
      { header: 'ID', value: (p) => p.id },
      { header: 'Tracking Number', value: (p) => p.trackingNum },
      { header: 'Shelf', value: (p) => p.location },
      { header: 'Added By', value: (p) => p.addedBy },
      { header: 'Processed By', value: (p) => dash(p.processedBy) },
      { header: 'Amount (Paid)', value: (p) => p.amount.toFixed(2) },
      { header: 'Date Added', value: (p) => p.dateAdded },
      { header: 'Date Processed', value: (p) => dash(p.dateProcessed) },
      { header: 'Status', value: (p) => p.status },
    ],
  });
  const run = (fn: () => Promise<void> | void) => Promise.resolve(fn()).catch(() => toast.error('Export failed', 'Something went wrong. Please try again.'));

  return (
    <>
      <PageHeader crumb="Parcel / Parcel List" title="Parcel List">
        <FilterBox label="Filter parcels" onSubmit={apply}>
          <DateField mode="range" value={draftRange} onChange={setDraftRange} aria-label="Date Added" />
          <label className="filter-lbl">
            Status
            <Select
              size="sm"
              aria-label="Status"
              value={draftStatus}
              onChange={(v) => setDraftStatus(v as '' | ParcelStatus)}
              options={[{ value: '', label: 'All Status' }, { value: 'Collection', label: 'Collection' }, { value: 'Completed', label: 'Completed' }]}
              style={{ minWidth: 140 }}
            />
          </label>
          <button type="button" className="btn btn-ghost btn-md" onClick={reset}>Reset</button>
          <button type="submit" className="btn btn-primary btn-md" style={{ padding: '0 18px' }}>Filter</button>
        </FilterBox>
      </PageHeader>

      <div role="note" className="hint">
        <span className="hint-ic"><Icon name="info" size={16} strokeWidth={1.8} /></span>
        <span>
          <strong>Hint:</strong> Units highlighted in <span className="hint-red">Red</span> have been in <strong>Collection</strong> status for more than {GRACE_DAYS} days.
        </span>
      </div>

      <Card
        title="Parcels"
        icon="parcel"
        ruled
        id="parcel-list"
        action={
          <div className="tbl-tools">
            <label className="page-size">
              Show
              <Select
                size="sm"
                aria-label="Entries per page"
                value={String(pagination.pageSize)}
                onChange={(v) => setPagination({ pageIndex: 0, pageSize: Number(v) })}
                options={PAGE_SIZES.map((n) => ({ value: String(n), label: n === ALL ? 'All' : String(n) }))}
                style={{ width: 80 }}
              />
              entries
            </label>
            <span className="vsep" aria-hidden="true" />
            <button type="button" className="btn btn-sm on-desk" onClick={() => run(() => exportExcel(exportSpec()))}><Icon name="excel" size={14} strokeWidth={1.8} />Excel</button>
            <button type="button" className="btn btn-sm on-desk" onClick={() => run(() => exportPdf(exportSpec()))}><Icon name="pdf" size={14} strokeWidth={1.8} />PDF</button>
            <Popover.Root>
              <Popover.Trigger className="btn btn-sm btn-sq on-phone" aria-label="Download"><Icon name="download" size={16} strokeWidth={1.8} /></Popover.Trigger>
              <Popover.Portal>
                <Popover.Content className="pop" sideOffset={6} align="end" collisionPadding={8}>
                  <Popover.Close className="opt" onClick={() => run(() => exportExcel(exportSpec()))}><span className="opt-l"><Icon name="excel" size={14} strokeWidth={1.8} />Excel</span></Popover.Close>
                  <Popover.Close className="opt" onClick={() => run(() => exportPdf(exportSpec()))}><span className="opt-l"><Icon name="pdf" size={14} strokeWidth={1.8} />PDF</span></Popover.Close>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
            <button type="button" className="btn btn-sm btn-phone-sq" aria-label="Print" onClick={() => run(() => printTable(exportSpec()))}><Icon name="print" size={14} strokeWidth={1.8} /><span className="on-desk">Print</span></button>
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
          sorting={sorting}
          onSortingChange={(s) => {
            setSorting(s);
            setPagination((p) => ({ ...p, pageIndex: 0 }));
          }}
          loading={list.isPending}
          minWidth={1020}
          responsive
          rowClassName={(p) => (isOverdue(p) ? 'overdue' : undefined)}
        />
      </Card>

      <ConfirmDialog
        open={!!toDelete}
        busy={del.isPending}
        onCancel={() => setToDelete(null)}
        onConfirm={() => toDelete && del.mutate(toDelete.id)}
        message={<>You are about to delete parcel '<strong>{toDelete?.trackingNum}</strong>'. This cannot be undone.</>}
      />
    </>
  );
}
