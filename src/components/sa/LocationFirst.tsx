import { useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { createColumnHelper, type ColumnDef } from '@tanstack/react-table';
import { api, type LocationSummary } from '@/api';
import { Icon } from '@/components/Icon';
import { Card, DataTable, Select } from '@/components/ui';
import { fmtInt } from './storage';
import './sa.css';

/**
 * Super Admin Parcels / Users are always scoped to one location (§15.6).
 * The chosen site lives in the URL (?location=<id>) so Home / Location "View all" can deep-link to step 2.
 */
export function useLocationParam() {
  const [params, setParams] = useSearchParams();
  const raw = params.get('location');
  const locationId = raw ? Number(raw) : null;
  const locations = useQuery({ queryKey: ['sa', 'locations', 'all'], queryFn: () => api.saLocations() });
  const location = locations.data?.find((l) => l.id === locationId) ?? null;
  const choose = (id: number | null) => setParams(id ? { location: String(id) } : {}, { replace: false });
  return { locationId, location, locations, choose };
}

/** Location switcher shown in the step-2 header; changes site in place. */
export function LocationSwitcher({ value, locations, onChange }: { value: number; locations: LocationSummary[]; onChange: (id: number) => void }) {
  return (
    <label className="filter-lbl" style={{ paddingLeft: 0 }}>
      Location
      <Select
        size="sm"
        aria-label="Switch location"
        value={String(value)}
        onChange={(v) => onChange(Number(v))}
        options={locations.map((l) => ({ value: String(l.id), label: l.name }))}
        style={{ minWidth: 240 }}
      />
    </label>
  );
}

type Stat = { header: string; value: (l: LocationSummary) => number; tone?: 'red' };
const col = createColumnHelper<LocationSummary>();

/** Step 1: "Choose a location" table — search, sort, pagination, whole row clickable + "View … →" (§15.6). */
export function LocationPicker({ stats, sorts, actionLabel, loading, locations, onPick }: {
  stats: Stat[];
  sorts: { value: string; label: string; compare: (a: LocationSummary, b: LocationSummary) => number }[];
  actionLabel: string; // "View parcels"
  loading: boolean;
  locations: LocationSummary[];
  onPick: (id: number) => void;
}) {
  const [q, setQ] = useState('');
  const [sort, setSort] = useState(sorts[0].value);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    const cmp = sorts.find((x) => x.value === sort)!.compare;
    return locations.filter((l) => !s || l.name.toLowerCase().includes(s)).sort(cmp);
  }, [locations, q, sort, sorts]);

  const columns = useMemo<ColumnDef<LocationSummary, any>[]>( // eslint-disable-line @typescript-eslint/no-explicit-any
    () => [
      col.accessor('name', {
        header: 'Location', enableSorting: false, meta: { pri: true },
        cell: (c) => (
          <span style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="loc-ic" aria-hidden="true"><Icon name="pin" size={14} strokeWidth={1.8} /></span>
            <span className="nowrap" style={{ fontWeight: 700 }}><span className="nm-f">{c.getValue()}</span><span className="nm-s">{c.row.original.shortName}</span></span>
          </span>
        ),
      }),
      ...stats.map((s) =>
        col.display({
          id: s.header,
          header: () => <span style={{ display: 'block', textAlign: 'right' }}>{s.header}</span>,
          meta: { align: 'right', label: s.header },
          cell: ({ row }) => {
            const v = s.value(row.original);
            return <span style={s.tone === 'red' ? (v ? { color: 'var(--red)', fontWeight: 700 } : { color: 'var(--muted)' }) : { fontWeight: 600 }}>{fmtInt(v)}</span>;
          },
        }),
      ),
      col.display({
        id: 'go',
        meta: { act: true, label: '' },
        header: () => <span className="sr-only">Open</span>,
        cell: ({ row }) => (
          <div className="row-actions">
            <button
              type="button"
              className="vbtn"
              aria-label={`${actionLabel} at ${row.original.name}`}
              onClick={(e) => {
                e.stopPropagation();
                onPick(row.original.id);
              }}
            >
              {actionLabel}<Icon name="arrowRight" size={13} strokeWidth={2.2} />
            </button>
          </div>
        ),
      }),
    ],
    [stats, actionLabel, onPick],
  );

  return (
    <Card
      title={<><span style={{ color: 'var(--text)' }}>Choose a location</span><span className="cnt num">{rows.length}</span></>}
      icon="pin"
      ruled
      id="pick"
      action={
        <div className="tbl-tools">
          <label className="search">
            <Icon name="search" size={14} strokeWidth={1.8} />
            <input type="search" placeholder="Search location" aria-label="Search location" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 200 }} />
          </label>
          <label className="filter-lbl" style={{ paddingLeft: 0 }}>
            Sort
            <Select size="sm" aria-label="Sort" value={sort} onChange={setSort} options={sorts.map(({ value, label }) => ({ value, label }))} style={{ minWidth: 140 }} />
          </label>
        </div>
      }
    >
      <DataTable columns={columns} data={rows} pageSize={10} loading={loading} emptyMessage="No locations match your search" minWidth={720} onRowClick={(l) => onPick(l.id)} responsive />
    </Card>
  );
}

/** "← All locations" back button for step 2. */
export function BackToLocations({ onClick, children = 'All locations' }: { onClick: () => void; children?: ReactNode }) {
  return (
    <button type="button" className="back" onClick={onClick}>
      <Icon name="arrowLeft" size={14} strokeWidth={2.2} />
      {children}
    </button>
  );
}
