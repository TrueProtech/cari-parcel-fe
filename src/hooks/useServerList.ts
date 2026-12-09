import { useEffect, useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import type { PaginationState, SortingState } from '@tanstack/react-table';
import type { ListQuery, Paged } from '@/api';
import { ALL_ROWS } from '@/components/ui';

/**
 * A table paged, searched and sorted by the backend. `filters` are extra query
 * fields; changing them (or the search) goes back to page 1.
 */
export function useServerList<T, F extends object = object>(
  key: string[],
  fetchPage: (q: ListQuery & F) => Promise<Paged<T>>,
  filters: F = {} as F,
  pageSize = 10,
) {
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize });
  const [sorting, setSorting] = useState<SortingState>([]);
  const [search, setSearchText] = useState('');
  const [debounced, setDebounced] = useState('');

  useEffect(() => {
    const t = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(t);
  }, [search]);

  // Back to page 1 when what is being listed changes.
  const scope = JSON.stringify([filters, debounced]);
  const [lastScope, setLastScope] = useState(scope);
  if (scope !== lastScope) {
    setLastScope(scope);
    setPagination((p) => ({ ...p, pageIndex: 0 }));
  }

  const query = {
    ...filters,
    start: pagination.pageIndex * pagination.pageSize,
    length: pagination.pageSize,
    orderColumn: sorting[0]?.id,
    orderDir: sorting[0] ? (sorting[0].desc ? 'desc' : 'asc') : undefined,
    search: debounced || undefined,
  } as ListQuery & F;

  const list = useQuery({ queryKey: [...key, query], queryFn: () => fetchPage(query), placeholderData: keepPreviousData });

  return {
    list,
    search,
    setSearch: setSearchText,
    /** Every row matching the current search, sort and filters (exports). */
    allRows: () => fetchPage({ ...query, start: 0, length: ALL_ROWS }).then((r) => r.data),
    table: {
      mode: 'server' as const,
      data: list.data?.data ?? [],
      total: list.data?.recordsFiltered ?? 0,
      loading: list.isPending,
      pagination,
      onPaginationChange: setPagination,
      sorting,
      onSortingChange: (s: SortingState) => {
        setSorting(s);
        setPagination((p) => ({ ...p, pageIndex: 0 }));
      },
    },
  };
}
