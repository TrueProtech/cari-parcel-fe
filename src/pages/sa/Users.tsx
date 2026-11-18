import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { createColumnHelper } from '@tanstack/react-table';
import { api, type LocationSummary, type SaUser } from '@/api';
import { PageHeader } from '@/components/layout/AppShell';
import { Icon } from '@/components/Icon';
import { Card, DataTable, Pill, Select } from '@/components/ui';
import { SaKpi } from '@/components/sa/SaKpi';
import { UserDrawer, type UserDrawerTarget } from '@/components/sa/UserDrawer';
import { BackToLocations, LocationPicker, LocationSwitcher, useLocationParam } from '@/components/sa/LocationFirst';
import { initials } from '@/app/auth';
import './sa-pages.css';

const share = (n: number, of: number) => `${of ? Math.round((n / of) * 100) : 0}% of users`;
const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const LEVELS = [
  { value: '', label: 'All Levels' },
  { value: 'admin', label: 'Admin' },
  { value: 'manager', label: 'Manager' },
  { value: 'staff', label: 'Staff' },
];
const SORTS = [
  { value: 'name', label: 'Name', compare: (a: LocationSummary, b: LocationSummary) => a.name.localeCompare(b.name) },
  { value: 'users', label: 'Most users', compare: (a: LocationSummary, b: LocationSummary) => b.users - a.users },
];
const STATS = [
  { header: 'Users', value: (l: LocationSummary) => l.users },
  { header: 'Admins', value: (l: LocationSummary) => l.admins },
  { header: 'Managers', value: (l: LocationSummary) => l.managers },
  { header: 'Staff', value: (l: LocationSummary) => l.staff },
];

function UserKpis({ ls, scope, loading }: { ls: LocationSummary[]; scope: string; loading: boolean }) {
  const s = (k: 'users' | 'admins' | 'managers' | 'staff') => ls.reduce((a, l) => a + l[k], 0);
  const t = s('users');
  return (
    <section aria-label="Summary" className="sa-kpis">
      <SaKpi label="Total Users" icon="users" tone="accent" loading={loading} value={t} context={scope} />
      <SaKpi label="Admins" icon="shield" tone="accent" loading={loading} value={s('admins')} context={share(s('admins'), t)} />
      <SaKpi label="Managers" icon="user" tone="accent" loading={loading} value={s('managers')} context={share(s('managers'), t)} />
      <SaKpi label="Staff" icon="user" tone="accent" loading={loading} value={s('staff')} context={share(s('staff'), t)} />
    </section>
  );
}

export default function SaUsers() {
  const { locationId, location, locations, choose } = useLocationParam();
  const all = locations.data ?? [];
  const listOn = !!locationId;

  return (
    <>
      <PageHeader
        crumb={location ? `Super Admin / Users / ${location.name}` : 'Super Admin / Users'}
        title={location?.name ?? (listOn ? '…' : 'Users')}
        back={listOn ? <BackToLocations onClick={() => choose(null)} /> : undefined}
        sub={listOn ? 'Users who can sign in at this location' : 'Choose a location to see its users.'}
      >
        {listOn && all.length > 0 && (
          <div className="page-actions" style={{ paddingLeft: 12 }}>
            <LocationSwitcher value={locationId!} locations={all} onChange={choose} />
          </div>
        )}
      </PageHeader>

      <UserKpis ls={listOn ? (location ? [location] : []) : all} scope={listOn ? 'this location' : 'all locations'} loading={locations.isPending} />

      {listOn ? (
        <UserList key={locationId} locationId={locationId!} />
      ) : (
        <LocationPicker stats={STATS} sorts={SORTS} actionLabel="View users" loading={locations.isPending} locations={all} onPick={choose} />
      )}
    </>
  );
}

const col = createColumnHelper<SaUser>();

/** Step 2: users at one site — search, Level filter, Add User (create drawer, location preset) (§15.6). */
function UserList({ locationId }: { locationId: number }) {
  const [q, setQ] = useState('');
  const [level, setLevel] = useState('');
  const [target, setTarget] = useState<UserDrawerTarget>(null);
  const list = useQuery({ queryKey: ['sa', 'users', locationId], queryFn: () => api.saUsers(locationId) });

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (list.data ?? []).filter(
      (u) => (!level || u.level === level) && (!s || [u.fullName, u.username, u.email].some((v) => v.toLowerCase().includes(s))),
    );
  }, [list.data, q, level]);

  const columns = useMemo(
    () => [
      col.accessor('fullName', {
        header: 'Full Name',
        enableSorting: false,
        cell: ({ row: { original: u } }) => (
          <span className="uname" style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <span className="avatar" aria-hidden="true" style={{ width: 28, height: 28, borderRadius: 999, background: 'var(--accent-soft)', color: 'var(--link)', fontSize: 10.5, fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{initials(u.fullName)}</span>
            <span><b>{u.fullName}</b><small>{u.username}</small></span>
          </span>
        ),
      }),
      col.accessor('level', { header: 'Level', enableSorting: false, cell: (c) => <Pill tone="accent">{title(c.getValue())}</Pill> }),
      col.accessor('email', { header: 'Email', enableSorting: false, cell: (c) => <span style={{ color: 'var(--muted)' }}>{c.getValue()}</span> }),
      col.accessor('status', { header: 'Status', enableSorting: false, cell: (c) => <Pill tone="green" dot>{c.getValue()}</Pill> }),
      col.display({
        id: 'action',
        header: () => <span style={{ display: 'block', textAlign: 'center' }}>Action</span>,
        cell: ({ row }) => (
          <div style={{ textAlign: 'center' }}>
            <button type="button" className="vbtn" onClick={() => setTarget({ kind: 'view', user: row.original })} aria-label={`View user ${row.original.username}`}>
              <Icon name="eye" size={14} strokeWidth={1.8} />View
            </button>
          </div>
        ),
      }),
    ],
    [],
  );

  return (
    <>
      <Card
        title={<><span style={{ color: 'var(--text)' }}>User List</span><span className="cnt num">{rows.length}</span></>}
        icon="users"
        ruled
        id="sa-users"
        action={
          <div className="tbl-tools">
            <label className="search">
              <Icon name="search" size={14} strokeWidth={1.8} />
              <input type="search" placeholder="Search users" aria-label="Search users" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: 180 }} />
            </label>
            <label className="filter-lbl" style={{ paddingLeft: 0 }}>
              Level
              <Select size="sm" aria-label="Level" value={level} onChange={setLevel} options={LEVELS} style={{ minWidth: 120 }} />
            </label>
            <span className="vsep" aria-hidden="true" />
            <button type="button" className="btn btn-primary btn-sm" onClick={() => setTarget({ kind: 'create', locationId })}>
              <Icon name="plus" size={14} strokeWidth={2} />Add User
            </button>
          </div>
        }
      >
        <DataTable columns={columns} data={rows} pageSize={10} loading={list.isPending} minWidth={760} />
      </Card>
      <UserDrawer target={target} onClose={() => setTarget(null)} />
    </>
  );
}
