import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import {
  flexRender, getCoreRowModel, getPaginationRowModel, getSortedRowModel, getFilteredRowModel, useReactTable,
  type ColumnDef, type PaginationState, type SortingState, type Row,
} from '@tanstack/react-table';
import { Icon } from '@/components/Icon';
import { Select } from './Select';
import { EmptyBox } from './Card';

/** Column meta: right-align numeric cells. */
declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData, TValue> {
    align?: 'right';
    width?: number | string;
    /** Responsive tables: hidden at tablet width (≤1024px). */
    lo?: boolean;
    /** Responsive tables: card title cell on phones (full row, no label). */
    pri?: boolean;
    /** Responsive tables: action cell (full row of buttons on phones). */
    act?: boolean;
    /** Label above the value in phone card rows (defaults to a string header). */
    label?: string;
  }
}

interface BaseProps<T> {
  columns: ColumnDef<T, any>[]; // eslint-disable-line @typescript-eslint/no-explicit-any
  data: T[];
  minWidth?: number;
  loading?: boolean;
  emptyMessage?: string;
  rowClassName?: (row: T) => string | undefined;
  onRowClick?: (row: T) => void;
  /** Rendered at the start of the footer instead of the default "Show entries" select. */
  footerLeft?: ReactNode;
  /** Options for the footer "Show entries" select (the table's starting size is always included). */
  pageSizes?: number[];
  /** A <tr> rendered in <tfoot>, e.g. a Total row. */
  totalRow?: ReactNode;
  /** Rule above the footer (compact report cards). */
  ruledFoot?: boolean;
  /** Design's responsive table: `lo` columns hide ≤1024px, rows become cards ≤760px (column meta lo/pri/act). */
  responsive?: boolean;
}

interface ClientProps<T> extends BaseProps<T> {
  mode?: 'client';
  pageSize?: number;
  globalFilter?: string;
}

/** Server-side paging (DataTables-style `start` / `length` / `order`). */
interface ServerProps<T> extends BaseProps<T> {
  mode: 'server';
  total: number;
  pagination: PaginationState;
  onPaginationChange: (p: PaginationState) => void;
  sorting?: SortingState;
  onSortingChange?: (s: SortingState) => void;
}

export const ALL_ROWS = 100000;
const DEFAULT_PAGE_SIZES = [10, 25, 50, 100];

export function DataTable<T>(props: ClientProps<T> | ServerProps<T>) {
  const { t } = useTranslation();
  const server = props.mode === 'server';
  const [localPage, setLocalPage] = useState<PaginationState>({
    pageIndex: 0,
    pageSize: !server ? (props as ClientProps<T>).pageSize ?? 10 : 10,
  });
  const [localSort, setLocalSort] = useState<SortingState>([]);

  const pagination = server ? props.pagination : localPage;
  const sizes = [...new Set([...(props.pageSizes ?? DEFAULT_PAGE_SIZES), pagination.pageSize])].sort((a, b) => a - b);
  const sorting = server ? props.sorting ?? [] : localSort;

  const table = useReactTable<T>({
    data: props.data,
    columns: props.columns,
    state: { pagination, sorting, globalFilter: !server ? (props as ClientProps<T>).globalFilter : undefined },
    manualPagination: server,
    manualSorting: server,
    rowCount: server ? props.total : undefined,
    onPaginationChange: (u) => {
      const next = typeof u === 'function' ? u(pagination) : u;
      if (server) props.onPaginationChange(next);
      else setLocalPage(next);
    },
    onSortingChange: (u) => {
      const next = typeof u === 'function' ? u(sorting) : u;
      if (server) props.onSortingChange?.(next);
      else setLocalSort(next);
    },
    autoResetPageIndex: !server,
    getCoreRowModel: getCoreRowModel(),
    ...(server ? {} : { getPaginationRowModel: getPaginationRowModel(), getSortedRowModel: getSortedRowModel(), getFilteredRowModel: getFilteredRowModel() }),
  });

  const total = server ? props.total : table.getFilteredRowModel().rows.length;
  const rows = table.getRowModel().rows;
  const from = total === 0 ? 0 : pagination.pageIndex * pagination.pageSize + 1;
  const to = Math.min(total, (pagination.pageIndex + 1) * pagination.pageSize);
  const pageCount = Math.max(1, Math.ceil(total / pagination.pageSize));

  if (!props.loading && total === 0) {
    return <div className="card-body"><EmptyBox message={props.emptyMessage ?? t('table.empty')} /></div>;
  }

  return (
    <>
      <div className={`tbl-scroll fade${props.responsive ? ' tfit' : ''}`}>
        <table className={`tbl zebra${props.responsive ? ' rt stk' : ''}`} style={{ minWidth: props.minWidth }}>
          <thead>
            {table.getHeaderGroups().map((hg) => (
              <tr key={hg.id}>
                {hg.headers.map((h) => {
                  const meta = h.column.columnDef.meta;
                  const sortable = h.column.getCanSort();
                  const dir = h.column.getIsSorted();
                  return (
                    <th
                      key={h.id}
                      scope="col"
                      className={cellClass(meta, false)}
                      style={{ width: meta?.width }}
                      aria-sort={dir ? (dir === 'asc' ? 'ascending' : 'descending') : undefined}
                    >
                      {sortable ? (
                        <button type="button" onClick={h.column.getToggleSortingHandler()}>
                          {flexRender(h.column.columnDef.header, h.getContext())}
                          <span aria-hidden="true" className={`sort-ic${dir ? ' on' : ''}`}>{dir === 'desc' ? '↓' : '↑'}</span>
                        </button>
                      ) : (
                        flexRender(h.column.columnDef.header, h.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {props.loading ? (
              Array.from({ length: Math.min(pagination.pageSize, 5) }, (_, i) => (
                <tr key={i}>
                  <td colSpan={props.columns.length}>
                    <span className="shimmer" style={{ display: 'block', height: 18 }} />
                  </td>
                </tr>
              ))
            ) : (
              rows.map((row: Row<T>) => (
                <tr
                  key={row.id}
                  className={[props.rowClassName?.(row.original), props.onRowClick && 'clickable'].filter(Boolean).join(' ') || undefined}
                  onClick={props.onRowClick ? () => props.onRowClick!(row.original) : undefined}
                >
                  {row.getVisibleCells().map((cell) => (
                    <td key={cell.id} className={cellClass(cell.column.columnDef.meta, true)} data-label={cellLabel(cell.column.columnDef)}>
                      {flexRender(cell.column.columnDef.cell, cell.getContext())}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
          {props.totalRow && rows.length > 0 && !props.loading && <tfoot>{props.totalRow}</tfoot>}
        </table>
      </div>

      <div className={`tbl-foot${props.ruledFoot ? ' ruled' : ''}`}>
        {props.footerLeft ?? <PageSizeSelect value={pagination.pageSize} onChange={(n) => table.setPagination({ pageIndex: 0, pageSize: n })} options={sizes} />}
        <span className="tbl-info num">
          <span className="on-desk">{t('table.showing', { from, to, total })}</span>
          <span className="on-phone">{t('table.showingShort', { from, to, total })}</span>
        </span>
        <Pager page={pagination.pageIndex} pageCount={pageCount} onPage={(p) => table.setPageIndex(p)} />
      </div>
    </>
  );
}

type Meta = { align?: 'right'; lo?: boolean; pri?: boolean; act?: boolean } | undefined;
function cellClass(meta: Meta, body: boolean): string | undefined {
  const c = [
    meta?.align === 'right' && (body ? 'r num' : 'r'),
    meta?.lo && 'c-lo',
    meta?.pri && 'c-pri',
    meta?.act && 'c-act',
  ].filter(Boolean).join(' ');
  return c || undefined;
}
function cellLabel(def: { header?: unknown; meta?: { label?: string } }): string | undefined {
  return def.meta?.label ?? (typeof def.header === 'string' ? def.header : undefined);
}

/** Previous · 1 2 3 … N · Next — active page is a filled accent square. */
export function Pager({ page, pageCount, onPage }: { page: number; pageCount: number; onPage: (p: number) => void }) {
  const pages = pageWindow(page, pageCount);
  const { t } = useTranslation();
  return (
    <nav className="pager" aria-label={t('table.pagination')}>
      <button type="button" className="pg-step" disabled={page === 0} onClick={() => onPage(page - 1)} aria-label={t('table.prevPage')}>
        <span className="on-desk">{t('table.prev')}</span>
        <span className="on-phone"><Icon name="chevLeft" size={16} strokeWidth={2.2} /></span>
      </button>
      {pages.map((p, i) =>
        p === -1 ? (
          <span key={`g${i}`} className="gap">…</span>
        ) : (
          <button key={p} type="button" className="num" aria-current={p === page ? 'page' : undefined} onClick={() => onPage(p)}>
            {p + 1}
          </button>
        ),
      )}
      <button type="button" className="pg-step" disabled={page >= pageCount - 1} onClick={() => onPage(page + 1)} aria-label={t('table.nextPage')}>
        <span className="on-desk">{t('table.next')}</span>
        <span className="on-phone"><Icon name="chevRight" size={16} strokeWidth={2.2} /></span>
      </button>
    </nav>
  );
}

/** DataTables-style window: first, last, current ±1, with gaps (-1). */
function pageWindow(page: number, count: number): number[] {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i);
  const out = new Set([0, count - 1, page - 1, page, page + 1].filter((p) => p >= 0 && p < count));
  if (page < 4) [1, 2, 3, 4].forEach((p) => out.add(p));
  if (page > count - 5) [count - 5, count - 4, count - 3, count - 2].forEach((p) => out.add(p));
  const sorted = [...out].sort((a, b) => a - b);
  const res: number[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) res.push(-1);
    res.push(p);
  });
  return res;
}

/** "Show [10] entries" selector. */
export function PageSizeSelect({ value, onChange, options }: { value: number; onChange: (n: number) => void; options: number[] }) {
  const { t } = useTranslation();
  return (
    <label className="page-size">
      {t('table.show')}
      <Select
        size="sm"
        aria-label={t('table.perPage')}
        value={String(value)}
        onChange={(v) => onChange(Number(v))}
        options={options.map((n) => ({ value: String(n), label: n === ALL_ROWS ? t('table.all') : String(n) }))}
        style={{ width: 76 }}
      />
      {t('table.entries')}
    </label>
  );
}
