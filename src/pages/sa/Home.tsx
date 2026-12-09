import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api, daysSince, GRACE_DAYS, type LocationSummary, type SaParcel } from '@/api';
import { FilterBox, PageHeader } from '@/components/layout/AppShell';
import { Icon } from '@/components/Icon';
import { Card, DateField, EmptyBox, StatusPill, toApiDate, SampleTag } from '@/components/ui';
import { SaIconTile, SaKpi } from '@/components/sa/SaKpi';
import { ParcelDrawer } from '@/components/sa/ParcelDrawer';
import { fmtInt, fmtMoney, monLong, monShort, monthPerf, pctOf, storageColor } from '@/components/sa/storage';
import { useFeeRate } from '@/components/sa/feeRate';
import { defaultRange, useAppliedRange } from '@/hooks/useDateRange';
import './sa-home.css';

const TOP = 8;
const pct = (v: number, of: number) => (of ? Math.round((v / of) * 100) : 0);

export default function SaHome() {
  const { draft, setDraft, applied, apply, reset } = useAppliedRange(defaultRange());
  const startDate = toApiDate(applied.start);
  const endDate = toApiDate(applied.end);
  const [drawer, setDrawer] = useState<SaParcel | null>(null);

  const locs = useQuery({ queryKey: ['sa', 'locations', startDate, endDate], queryFn: () => api.saLocations(startDate, endDate), placeholderData: keepPreviousData });
  // Same date range as the KPIs so the badge matches the Overdue card.
  const overdue = useQuery({
    queryKey: ['sa', 'parcels', 'overdue', startDate, endDate],
    queryFn: () => api.saParcels({ overdue: true, start: 0, length: 5, startDate, endDate }),
    placeholderData: keepPreviousData,
  });
  const latest = useQuery({ queryKey: ['sa', 'parcels', 'latest'], queryFn: () => api.saParcels({ start: 0, length: 5 }) });

  const L = locs.data ?? [];
  const loading = locs.isPending || locs.isFetching;
  const sum = (k: keyof LocationSummary) => L.reduce((s, l) => s + (l[k] as number), 0);
  const total = sum('total');
  const sales = sum('sales');
  const coll = sum('inCollection');
  const over = sum('overdue');
  const empty = !!locs.data && total === 0;
  const rate = useFeeRate();
  const revenue = L.reduce((n, l) => n + l.total * (l.feeRate ?? rate), 0);
  const rates = new Set(L.map((l) => l.feeRate ?? rate));

  // Top 8 by overdue parcels, then storage used % (§15.4).
  const attention = useMemo(
    () => [...L].sort((a, b) => b.overdue - a.overdue || pctOf(b.storageUsed, b.capacity) - pctOf(a.storageUsed, a.capacity)).slice(0, TOP),
    [L],
  );
  const byTotal = useMemo(() => [...L].sort((a, b) => b.total - a.total), [L]);
  const byStorage = useMemo(() => [...L].sort((a, b) => pctOf(b.storageUsed, b.capacity) - pctOf(a.storageUsed, a.capacity)), [L]);
  const maxTotal = Math.max(1, ...L.map((l) => l.total));

  return (
    <>
      <PageHeader crumb="Super Admin / Home" title="Overview">
        <FilterBox label="Filter overview" onSubmit={apply}>
          <DateField mode="range" value={draft} onChange={setDraft} aria-label="Date Added" />
          <button type="button" className="btn btn-ghost btn-md" onClick={reset}>Reset</button>
          <button type="submit" className="btn btn-primary btn-md" style={{ padding: '0 18px' }}>Filter</button>
        </FilterBox>
      </PageHeader>

      <section aria-label="Summary" className="sa-kpis">
        <SaKpi
          highlight label="System Revenue" icon="coins" tone="accent" loading={loading}
          value={<><span className="rm">RM</span>{fmtMoney(revenue)}</>}
          context={!empty && (rates.size === 1 ? `${fmtInt(total)} received × RM${[...rates][0].toFixed(2)}` : `${fmtInt(total)} received × each location's fee`)}
          to="/super-admin/billing" linkLabel="Open Billing"
        />
        <SaKpi
          label="Location Sales" icon="sales" tone="violet" loading={loading}
          value={<><span className="rm">RM</span>{fmtMoney(sales)}</>}
          context={!empty && `all ${L.length} locations`}
          to="/super-admin/locations" linkLabel="Open sales by location in Locations"
        />
        <SaKpi label="Total Parcels" icon="parcel" tone="accent" loading={loading} value={fmtInt(total)} context={!empty && `${fmtInt(coll)} in collection`} to="/super-admin/parcels" linkLabel="Open all parcels" />
        <SaKpi alert label="Overdue" icon="alert" tone="red" loading={loading} value={fmtInt(over)} context={!empty && `${GRACE_DAYS}+ days · ${pct(over, total)}% of parcels`} to="/super-admin/parcels" linkLabel="Open overdue parcels" />
      </section>

      <section aria-label="Locations needing attention" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div className="sa-sec-head">
          <div>
            <h2>Locations needing attention</h2>
            <span>Top {Math.min(TOP, L.length)} of {L.length} locations · sorted by overdue parcels, then storage used</span>
          </div>
          <Link to="/super-admin/locations" className="va" aria-label="View all locations"><span className="va-txt">View all locations</span><Icon name="arrowRight" size={14} strokeWidth={2.2} /></Link>
        </div>
        {loading && !locs.data ? (
          <div className="loc-grid">{Array.from({ length: 4 }, (_, i) => <div key={i} className="card shimmer" style={{ minHeight: 210 }} />)}</div>
        ) : empty ? (
          <EmptyBox message="No parcels in this date range" minHeight={200} />
        ) : (
          <div className="loc-grid">{attention.map((l) => <LocationCard key={l.id} l={l} />)}</div>
        )}
      </section>

      <div className="sa-band">
        <Card
          title={<span>Parcels by Location</span>} icon="parcel" ruled loading={loading} empty={empty && 'No parcels in this date range'} id="pbl"
          action={<span className="legend" aria-hidden="true"><span><i style={{ background: '#22A06B' }} />Completed</span><span><i style={{ background: '#FFB020' }} />In collection</span><span><i style={{ background: 'var(--red)' }} />Overdue</span></span>}
        >
          <ul className="bars" role="img" aria-label="Parcels per location split into completed, in collection and overdue">
            {byTotal.map((l) => (
              <li key={l.id}>
                <span title={l.name}>{l.shortName}</span>
                <span className="loc-stack" style={{ width: `${(l.total / maxTotal) * 100}%` }}>
                  <span title={`Completed ${l.completed}`} style={{ flex: l.completed, background: '#22A06B' }} />
                  <span title={`In collection ${l.inCollection - l.overdue}`} style={{ flex: l.inCollection - l.overdue, background: '#FFB020' }} />
                  <span title={`Overdue ${l.overdue}`} style={{ flex: l.overdue, background: 'var(--red)' }} />
                </span>
                <span className="num">{fmtInt(l.total)}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card
          title={<span>Storage Utilisation</span>} icon="config" ruled loading={locs.isPending} id="store"
          action={<span className="legend" aria-hidden="true"><span><i style={{ background: 'var(--accent)' }} />≤ 60%</span><span><i style={{ background: '#FFB020' }} />61–85%</span><span><i style={{ background: 'var(--red)' }} />&gt; 85%</span></span>}
        >
          {/* Storage is current stock — never empty (§15.3). */}
          <ul className="bars pct" role="img" aria-label="Storage used per location in percent">
            {byStorage.map((l) => {
              const p = pctOf(l.storageUsed, l.capacity);
              return (
                <li key={l.id}>
                  <span title={l.name}>{l.shortName}</span>
                  <span className="track"><span style={{ width: `${p}%`, background: storageColor(p) }} /></span>
                  <span className="num">{p.toFixed(1)}%</span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>

      <div className="sa-band wide-right">
        <Card
          title={<span>Overdue Collection Items ({GRACE_DAYS}+ Days){!empty && !!overdue.data?.recordsFiltered && <span className="cbadge num" style={{ marginLeft: 6 }}>{overdue.data.recordsFiltered}</span>}</span>}
          icon="alert" ruled loading={overdue.isPending} id="over"
          empty={(empty || overdue.data?.data.length === 0) && 'No overdue collection items'}
          action={<Link to="/super-admin/parcels" className="va" aria-label="View all overdue parcels"><span className="va-txt">View all</span><Icon name="arrowRight" size={14} strokeWidth={2.2} /></Link>}
        >
          <ul className="ov-list">
            {overdue.data?.data.map((p) => (
              <li key={p.id}>
                <button type="button" className="ov-row" onClick={() => setDrawer(p)} aria-label={`View parcel ${p.trackingNum}`}>
                  <b className="num">{p.trackingNum}</b>
                  <span>{p.locationName} · {p.location}</span>
                  <span className="pill pill-red num" style={{ flexGrow: 0 }}>{daysSince(p.dateAdded)} Days</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
        <Card
          title={<span>Latest Parcels{!!latest.data?.recordsTotal && <span className="cnt num" style={{ marginLeft: 6 }}>{fmtInt(latest.data.recordsTotal)}</span>}</span>}
          icon="parcel" ruled loading={latest.isPending} id="latest"
          action={<Link to="/super-admin/parcels" className="va" aria-label="View all parcels"><span className="va-txt">View all</span><Icon name="arrowRight" size={14} strokeWidth={2.2} /></Link>}
        >
          <div className="tbl-scroll fade tfit" style={{ paddingBottom: 8 }}>
            <table className="tbl zebra rt stk" style={{ minWidth: 640 }}>
              <thead>
                <tr>
                  <th scope="col">Tracking Number</th>
                  <th scope="col">Location</th>
                  <th scope="col" className="r c-lo">Amount (Paid)</th>
                  <th scope="col">Status</th>
                  <th scope="col" style={{ textAlign: 'center' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {latest.data?.data.map((p) => (
                  <tr key={p.id} className={p.status === 'Collection' && daysSince(p.dateAdded) >= GRACE_DAYS ? 'overdue' : undefined}>
                    <td data-label="Tracking Number" className="c-pri num nowrap" style={{ color: 'var(--link)', fontWeight: 600 }}>{p.trackingNum}</td>
                    <td data-label="Location" className="nowrap"><span className="nm-f">{p.locationName}</span><span className="nm-s">{p.locationName.replace('Kolej Matrikulasi', 'KM')}</span></td>
                    <td data-label="Amount (Paid)" className="r num c-lo">{p.paid.toFixed(2)}</td>
                    <td data-label="Status"><StatusPill status={p.status} /></td>
                    <td data-label="Action" className="c-act" style={{ textAlign: 'center' }}>
                      <button type="button" className="vbtn" onClick={() => setDrawer(p)} aria-label={`View parcel ${p.trackingNum}`}>
                        <Icon name="eye" size={14} strokeWidth={1.8} />View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <ParcelDrawer parcel={drawer} onClose={() => setDrawer(null)} />
    </>
  );
}

function LocationCard({ l }: { l: LocationSummary }) {
  const p = pctOf(l.storageUsed, l.capacity);
  const max = Math.max(1, ...l.last14);
  const perf = monthPerf(l.monthly);
  return (
    <Link to={`/super-admin/locations/${l.id}`} className="card loc-card" aria-label={`View ${l.name}`}>
      <div className="loc-top">
        <SaIconTile icon="loc" tone="accent" size={26} />
        <h3>{l.name}</h3>
        <span className="loc-go" aria-hidden="true">View<Icon name="arrowRight" size={13} strokeWidth={2.2} /></span>
      </div>
      <div className="loc-mid">
        <span>
          <span className="kvl">Total parcels</span>
          <b className="num">{fmtInt(l.total)}</b>
        </span>
        <span>
          <small>Last 14 days</small>
          <span className="loc-spark" aria-hidden="true">
            {l.last14.map((v, i) => <span key={i} style={{ height: `${(v / max) * 100}%` }} />)}
          </span>
        </span>
      </div>
      <div className="loc-stats">
        <span><span className="kvl">Collection</span><span className="kvv">{fmtInt(l.inCollection)}</span></span>
        <span><span className="kvl">Overdue</span><span className="kvv" style={{ color: 'var(--red)' }}>{fmtInt(l.overdue)}</span></span>
        <span><span className="kvl">Sales</span><span className="kvv nowrap"><span style={{ fontSize: '.75em', color: 'var(--muted)' }}>RM </span>{fmtMoney(l.sales)}</span></span>
      </div>
      <div className="loc-store">
        <span>
          <span>Storage used</span>
          <b className="num">{p.toFixed(1)}% <span>· {fmtInt(l.storageUsed)}/{fmtInt(l.capacity)}</span></b>
        </span>
        <span className="meter"><span style={{ width: `${p}%`, background: storageColor(p) }} /></span>
      </div>
      {perf.last && perf.prev && (
        <div className="loc-perf">
          <span>Received in {monShort(perf.last.month)} <strong className="num">{fmtInt(perf.last.received)}</strong></span>
          <span className={`chg ${perf.tone}`} title={`vs ${monLong(perf.prev.month)}`}>{perf.chgText} vs {monShort(perf.prev.month)}</span>
          <SampleTag />
        </div>
      )}
    </Link>
  );
}
