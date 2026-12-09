import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Trans, useTranslation } from 'react-i18next';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { createColumnHelper, type PaginationState, type SortingState } from '@tanstack/react-table';
import { api, daysSince, GRACE_DAYS, type Parcel, type ParcelStatus } from '@/api';
import { FilterBox, PageHeader } from '@/components/layout/AppShell';
import { Icon } from '@/components/Icon';
import { ALL_ROWS, Card, ConfirmDialog, DataTable, DateField, Select, StatusPill, toApiDate, useToast, ExportActions } from '@/components/ui';
import { defaultRange } from '@/hooks/useDateRange';
import { exportExcel, exportPdf, printTable, type ExportSpec } from '@/lib/exportTable';

const PAGE_SIZES = [10, 25, 50, 100, ALL_ROWS];
const DEFAULT_PAGE_SIZE = 25; // live page size (HANDOVER §6)

const isOverdue = (p: Parcel) => p.status === 'Collection' && daysSince(p.dateAdded) >= GRACE_DAYS;
const dash = (v: string | null) => v ?? '—';

const col = createColumnHelper<Parcel>();

export default function Parcels() {
  const { t } = useTranslation(['parcels', 'common']);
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
  const [q, setQ] = useState('');
  const [toDelete, setToDelete] = useState<Parcel | null>(null);

  const query = {
    start: pagination.pageIndex * pagination.pageSize,
    length: pagination.pageSize,
    orderColumn: sorting[0]?.id,
    orderDir: sorting[0] ? (sorting[0].desc ? 'desc' : 'asc') : undefined,
    startDate: toApiDate(filters.range.start),
    endDate: toApiDate(filters.range.end),
    status: filters.status,
    search: q.trim(),
  } as const;

  const list = useQuery({
    queryKey: ['parcels', query],
    queryFn: () => api.parcels(query),
    placeholderData: keepPreviousData,
  });

  const del = useMutation({
    mutationFn: (id: number) => api.deleteParcel(id),
    onSuccess: () => {
      toast.success(t('deleted'), t('deletedBody'));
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
      col.accessor('id', { header: t('common:parcel.id'), meta: { lo: true, pri: true }, cell: (c) => <span className="num" style={{ color: 'var(--muted)' }}>{c.getValue()}</span> }),
      col.accessor('trackingNum', { header: t('common:parcel.tracking'), cell: (c) => <span className="num nowrap" style={{ color: 'var(--link)', fontWeight: 600 }}>{c.getValue()}</span> }),
      col.accessor('location', { header: t('common:parcel.shelf'), cell: (c) => <span className="nowrap">{c.getValue()}</span> }),
      col.accessor('addedBy', { header: t('common:parcel.addedBy'), meta: { lo: true }, cell: (c) => <span className="nowrap">{c.getValue()}</span> }),
      // Live header typo "Proccesed By" fixed (§6).
      col.accessor('processedBy', { header: t('common:parcel.processedBy'), meta: { lo: true }, cell: (c) => <span className="nowrap">{dash(c.getValue())}</span> }),
      col.accessor('amount', { header: t('common:parcel.amountPaid'), meta: { align: 'right' }, cell: (c) => <span style={{ fontWeight: 600 }}>{c.getValue().toFixed(2)}</span> }),
      col.accessor('dateAdded', { header: t('common:parcel.dateAdded'), cell: (c) => <span className="num nowrap" style={{ color: 'var(--muted)' }}>{c.getValue()}</span> }),
      col.accessor('dateProcessed', { header: t('common:parcel.dateProcessed'), meta: { lo: true }, cell: (c) => <span className="num nowrap" style={{ color: 'var(--muted)' }}>{dash(c.getValue())}</span> }),
      col.accessor('status', { header: t('common:parcel.status'), cell: (c) => <StatusPill status={c.getValue()} /> }),
      col.display({
        id: 'action',
        meta: { act: true, label: t('action') },
        header: () => <span style={{ display: 'block', textAlign: 'center' }}>{t('action')}</span>,
        cell: (c) => (
          <div style={{ textAlign: 'center' }}>
            <button type="button" className="btn-icon danger" aria-label={t('deleteAria', { tracking: c.row.original.trackingNum })} title={t('delete')} onClick={() => setToDelete(c.row.original)}>
              <Icon name="trash" size={15} strokeWidth={1.8} />
            </button>
          </div>
        ),
      }),
    ],
    [t],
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
  const run = (fn: () => Promise<void> | void) => Promise.resolve(fn()).catch(() => toast.error(t('common:toast.exportFailed'), t('common:toast.tryAgain')));

  return (
    <>
      <PageHeader title={t('title')}>
        <FilterBox label={t('filter.label')} onSubmit={apply}>
          <DateField mode="range" value={draftRange} onChange={setDraftRange} aria-label={t('filter.date')} />
          <label className="filter-lbl">
            {t('filter.status')}
            <Select
              size="sm"
              aria-label={t('filter.status')}
              value={draftStatus}
              onChange={(v) => setDraftStatus(v as '' | ParcelStatus)}
              options={[{ value: '', label: t('filter.all') }, { value: 'Collection', label: t('common:status.parcel.Collection') }, { value: 'Completed', label: t('common:status.parcel.Completed') }]}
              style={{ minWidth: 140 }}
            />
          </label>
          <button type="button" className="btn btn-ghost btn-md" onClick={reset}>{t('common:actions.reset')}</button>
          <button type="submit" className="btn btn-primary btn-md" style={{ padding: '0 18px' }}>{t('common:actions.filter')}</button>
        </FilterBox>
      </PageHeader>

      <div role="note" className="hint">
        <span className="hint-ic"><Icon name="info" size={16} strokeWidth={1.8} /></span>
        <span>
          <Trans t={t} i18nKey="hint" values={{ days: GRACE_DAYS }} components={{ b: <strong />, red: <span className="hint-red" /> }} />
        </span>
      </div>

      <Card
        title={t('card')}
        icon="parcel"
        ruled
        id="parcel-list"
        action={
          <div className="tbl-tools">
            <label className="search">
              <Icon name="search" size={14} strokeWidth={1.8} />
              <input type="search" placeholder={t('search')} aria-label={t('search')} value={q} onChange={(e) => { setQ(e.target.value); setPagination((p) => ({ ...p, pageIndex: 0 })); }} style={{ width: 200 }} />
            </label>
            <span className="vsep" aria-hidden="true" />
            <ExportActions onExcel={() => run(() => exportExcel(exportSpec()))} onPdf={() => run(() => exportPdf(exportSpec()))} onPrint={() => run(() => printTable(exportSpec()))} />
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
          pageSizes={PAGE_SIZES}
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
        message={<Trans t={t} i18nKey="confirmDelete" values={{ tracking: toDelete?.trackingNum }} components={{ b: <strong /> }} />}
      />
    </>
  );
}
