import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { api, daysSince, GRACE_DAYS, type CategoryInput, type SaParcel, type StorageRules } from '@/api';
import { FilterBox, PageHeader } from '@/components/layout/AppShell';
import { Icon } from '@/components/Icon';
import { Card, ConfirmDialog, DateField, Pill, StatusPill, toApiDate, useToast } from '@/components/ui';
import { SaKpi } from '@/components/sa/SaKpi';
import { ParcelDrawer } from '@/components/sa/ParcelDrawer';
import { UserDrawer, type UserDrawerTarget } from '@/components/sa/UserDrawer';
import { fmtInt, fmtMoney, monLong, useMonthCharges } from '@/components/sa/storage';
import { LocationDrawer } from '@/components/sa/LocationDrawer';
import { LocationBillingCard, PerformanceCard } from './LocationPanels';
import { StorageTiles } from '@/components/StorageTiles';
import { StorageRulesBar } from '@/components/config/StorageRulesBar';
import { CategoryGrid } from '@/components/config/CategoryGrid';
import { defaultRange, useAppliedRange } from '@/hooks/useDateRange';
import '@/pages/sa/sa-home.css';
import './sa-pages.css';

const pct = (v: number, of: number) => (of ? Math.round((v / of) * 100) : 0);
const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

type Bulk = { kind: 'rules'; rules: StorageRules } | { kind: 'cat'; input: CategoryInput } | null;

export default function LocationDetails() {
  const { id } = useParams();
  const locationId = Number(id);
  const { hash } = useLocation();
  const toast = useToast();
  const qc = useQueryClient();
  const { draft, setDraft, applied, apply, reset } = useAppliedRange(defaultRange());
  const startDate = toApiDate(applied.start);
  const endDate = toApiDate(applied.end);
  const [parcel, setParcel] = useState<SaParcel | null>(null);
  const [userTarget, setUserTarget] = useState<UserDrawerTarget>(null);
  const [applyRules, setApplyRules] = useState(false);
  const [applyCat, setApplyCat] = useState(false);
  const [bulk, setBulk] = useState<Bulk>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  const locs = useQuery({ queryKey: ['sa', 'locations', startDate, endDate], queryFn: () => api.saLocations(startDate, endDate), placeholderData: keepPreviousData });
  // Same date range as the KPIs so the count badge matches Total Parcels.
  const parcels = useQuery({
    queryKey: ['sa', 'parcels', 'loc', locationId, startDate, endDate],
    queryFn: () => api.saParcels({ locationId, start: 0, length: 5, startDate, endDate }),
    placeholderData: keepPreviousData,
  });
  const users = useQuery({ queryKey: ['sa', 'users', locationId], queryFn: () => api.saUsers(locationId) });
  const storage = useQuery({ queryKey: ['sa', 'storage', locationId], queryFn: () => api.saLocationStorage(locationId) });

  const all = locs.data ?? [];
  const loc = all.find((l) => l.id === locationId);
  const charges = useMonthCharges(locationId);
  const loading = locs.isPending || locs.isFetching;
  const allSales = all.reduce((s, l) => s + l.sales, 0);
  const empty = !!loc && loc.total === 0;

  // "Edit" on Locations links here with #storage.
  useEffect(() => {
    if (hash === '#storage' && loc) document.getElementById('storage')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [hash, loc]);

  if (locs.data && !loc) {
    return (
      <>
        <PageHeader crumbs={[{ label: 'Locations', to: '/super-admin/locations' }, { label: 'Not found' }]} title="Location not found" />
      </>
    );
  }

  const name = loc?.name ?? '…';

  /** Repeats the per-location save for every site (§15.5 — no bulk endpoint). */
  const runBulk = async () => {
    if (!bulk) return;
    setBulkBusy(true);
    try {
      let updated = 0;
      if (bulk.kind === 'rules') {
        for (const l of all) {
          await api.saveStorageRules(bulk.rules, l.id);
          updated++;
        }
        toast.success(`Updated ${updated} locations`, 'Storage rules have been applied to all locations.');
        qc.invalidateQueries({ queryKey: ['storage-rules'] });
      } else {
        // Copy only Price and Late Charge, only where a type with the same name exists.
        updated = 1;
        for (const l of all.filter((x) => x.id !== locationId)) {
          const match = (await api.categories(l.id)).find((c) => c.type.toLowerCase() === bulk.input.type.trim().toLowerCase());
          if (!match) continue;
          await api.saveCategory(
            { id: match.id, type: match.type, prefix: match.prefix, max_box: String(match.maxBox), max_items: String(match.maxItems), price: bulk.input.price, late_charge: bulk.input.late_charge },
            l.id,
          );
          updated++;
        }
        toast.success(`Updated ${updated} locations`, 'Price and late charge have been applied to all locations.');
        qc.invalidateQueries({ queryKey: ['categories'] });
      }
    } catch {
      toast.error();
    } finally {
      setBulkBusy(false);
      setBulk(null);
      setApplyRules(false);
      setApplyCat(false);
    }
  };

  return (
    <>
      <PageHeader
        crumbs={[{ label: 'Locations', to: '/super-admin/locations' }, { label: name }]}
        title={
          <span className="loc-h1">
            {name}
            {loc && (loc.status && loc.status !== 'Active' ? <span className="pill pill-muted">{loc.status}</span> : <Pill tone="green">Active</Pill>)}
            {loc && <button type="button" className="vbtn" onClick={() => setEditOpen(true)}><Icon name="edit" size={14} strokeWidth={1.8} />Edit details</button>}
          </span>
        }
      >
        <FilterBox label="Filter location dashboard" onSubmit={apply}>
          <DateField mode="range" value={draft} onChange={setDraft} aria-label="Date Added" />
          <button type="button" className="btn btn-ghost btn-md" onClick={reset}>Reset</button>
          <button type="submit" className="btn btn-primary btn-md" style={{ padding: '0 18px' }}>Filter</button>
        </FilterBox>
      </PageHeader>

      <section aria-label="Summary" className="sa-kpis">
        <SaKpi highlight label="System Revenue" hint="Platform fees charged to locations this month so far." icon="coins" tone="accent" loading={charges.isPending} value={charges.data ? <><span className="rm">RM</span>{fmtMoney(charges.data.charges)}</> : 'N/A'} context={charges.data && `${monLong(charges.month)} so far · ${fmtInt(charges.data.parcels)} parcels charged`} />
        <SaKpi label="Location Sales" hint="What recipients paid at this location for parcels collected in the selected dates." icon="sales" tone="violet" loading={loading} value={<><span className="rm">RM</span>{fmtMoney(loc?.sales ?? 0)}</>} context={!empty && `${pct(loc?.sales ?? 0, allSales)}% of all location sales`} />
        <SaKpi label="Total Parcels" hint="Parcels added or collected in the selected dates." icon="parcel" tone="accent" loading={loading} value={fmtInt(loc?.total ?? 0)} context={!empty && `${fmtInt(loc?.inCollection ?? 0)} in collection`} />
        <SaKpi alert label="Overdue" hint="Parcels on the shelf right now for more than the grace days." icon="alert" tone="red" loading={loading} value={fmtInt(loc?.overdue ?? 0)} context={!empty && `${GRACE_DAYS}+ days · ${pct(loc?.overdue ?? 0, loc?.total ?? 0)}% of parcels`} />
      </section>

      <div className="loc-band">
        <Card
          title={<><span style={{ color: 'var(--text)' }}>Latest Parcels</span><span className="cnt num">{fmtInt(parcels.data?.recordsFiltered ?? 0)}</span></>}
          icon="parcel" ruled id="loc-parcels" loading={parcels.isPending}
          empty={parcels.data?.data.length === 0 && 'No parcels in this date range'}
          action={<Link to={`/super-admin/parcels?location=${locationId}`} className="va" aria-label="View all parcels at this location"><span className="va-txt">View all</span><Icon name="arrowRight" size={14} strokeWidth={2.2} /></Link>}
        >
          <div className="tbl-scroll fade tfit" style={{ paddingBottom: 8 }}>
            <table className="tbl zebra rt stk" style={{ minWidth: 600 }}>
              <thead>
                <tr><th scope="col">Tracking Number</th><th scope="col">Shelf</th><th scope="col" className="r">Amount</th><th scope="col">Date Added</th><th scope="col">Status</th><th scope="col" style={{ textAlign: 'center' }}>Action</th></tr>
              </thead>
              <tbody>
                {parcels.data?.data.map((p) => (
                  <tr key={p.id} className={p.status === 'Collection' && daysSince(p.dateAdded) >= GRACE_DAYS ? 'overdue' : undefined}>
                    <td data-label="Tracking Number" className="c-pri num nowrap" style={{ color: 'var(--link)', fontWeight: 600 }}>{p.trackingNum}</td>
                    <td data-label="Shelf" className="nowrap">{p.location}</td>
                    <td data-label="Amount" className="r num">{p.amount.toFixed(2)}</td>
                    <td data-label="Date Added" className="num nowrap" style={{ color: 'var(--muted)' }}>{p.dateAdded}</td>
                    <td data-label="Status"><StatusPill status={p.status} /></td>
                    <td data-label="Action" className="c-act" style={{ textAlign: 'center' }}><button type="button" className="vbtn" onClick={() => setParcel(p)} aria-label={`View parcel ${p.trackingNum}`}><Icon name="eye" size={14} strokeWidth={1.8} />View</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        <Card
          title={<><span style={{ color: 'var(--text)' }}>Users</span><span className="cnt num">{users.data?.length ?? 0}</span></>}
          icon="users" ruled id="loc-users" loading={users.isPending}
          empty={users.data?.length === 0 && 'No users at this location'}
          action={<Link to={`/super-admin/users?location=${locationId}`} className="va" aria-label="View all users at this location"><span className="va-txt">View all</span><Icon name="arrowRight" size={14} strokeWidth={2.2} /></Link>}
        >
          <div className="tbl-scroll" style={{ paddingBottom: 8 }}>
            <table className="tbl zebra rt">
              <thead><tr><th scope="col">Full Name</th><th scope="col">Level</th><th scope="col" style={{ textAlign: 'center' }}>Action</th></tr></thead>
              <tbody>
                {users.data?.slice(0, 5).map((u) => (
                  <tr key={u.id}>
                    <td data-label="Full Name" className="uname c-pri"><b>{u.fullName}</b><small>{u.username}</small></td>
                    <td data-label="Level"><Pill tone="accent">{title(u.level)}</Pill></td>
                    <td data-label="Action" className="c-act" style={{ textAlign: 'center' }}><button type="button" className="vbtn" onClick={() => setUserTarget({ kind: 'view', user: u })} aria-label={`View user ${u.username}`}><Icon name="eye" size={14} strokeWidth={1.8} />View</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <PerformanceCard loc={loc} all={all} loading={loading} />
      <LocationBillingCard loc={loc} />

      <div id="storage" className="sec-title">
        <h2>Storage &amp; Pricing</h2>
        <span>Changes apply to {name} only, unless you tick “Apply to all locations”.</span>
      </div>

      <Card
        title={<span style={{ color: 'var(--text)' }}>Storage Capacity</span>} icon="config" ruled id="loc-storage" loading={storage.isPending}
        empty={storage.data?.types.length === 0 && 'No parcel types yet. Add a category below to set storage capacity.'}
        action={storage.data && <span className="st-head-total"><b className="num">{storage.data.total}</b>Total</span>}
      >
        {storage.data && <StorageTiles types={storage.data.types} />}
      </Card>

      <StorageRulesBar
        locationId={locationId}
        extra={
          <label className="apply-all" title="Also set these two values at every location">
            <input type="checkbox" checked={applyRules} onChange={(e) => setApplyRules(e.target.checked)} /> Apply to all locations
          </label>
        }
        onSave={(rules) => {
          if (!applyRules) return false;
          setBulk({ kind: 'rules', rules });
          return true;
        }}
      />

      <CategoryGrid
        locationId={locationId}
        compact
        onModalOpen={() => setApplyCat(false)}
        modalExtra={() => (
          <label className="apply-all boxed">
            <input type="checkbox" checked={applyCat} onChange={(e) => setApplyCat(e.target.checked)} />
            <span>
              Apply <strong>Price</strong> and <strong>Late Charge</strong> to this parcel type at all locations
              <small>Prefix, Max Box and Max Items stay per location (they depend on each site’s shelves).</small>
            </span>
          </label>
        )}
        afterSave={async (input) => {
          if (applyCat) setBulk({ kind: 'cat', input });
          else toast.success('Category saved', 'Parcel type and pricing have been updated.');
        }}
      />

      <ConfirmDialog
        open={!!bulk}
        tone="warning"
        busy={bulkBusy}
        title={`Apply to all ${all.length} locations?`}
        confirmLabel={`Update all ${all.length} locations`}
        onCancel={() => {
          // Category was already saved here; only the copy to other sites is cancelled.
          if (bulk?.kind === 'cat') toast.success('Category saved', `Saved for ${name} only.`);
          setBulk(null);
        }}
        onConfirm={runBulk}
        message={
          <>
            {bulk?.kind === 'rules'
              ? `Free Storage Days will be set to ${bulk.rules.grace_days} and Max Late Days to ${bulk.rules.max_late_days} at every location.`
              : `Price and Late Charge for ${bulk?.kind === 'cat' ? bulk.input.type.trim().toUpperCase() : ''} will be copied to every location that has a parcel type with the same name.`}{' '}
            Locations with different values will be overwritten.
          </>
        }
      />
      <ParcelDrawer parcel={parcel} onClose={() => setParcel(null)} />
      <UserDrawer target={userTarget} onClose={() => setUserTarget(null)} />
      {loc && <LocationDrawer open={editOpen} locations={all} edit={loc} onClose={() => setEditOpen(false)} />}
    </>
  );
}
