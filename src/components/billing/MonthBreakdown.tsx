import { useQuery } from '@tanstack/react-query';
import { format, parseISO } from 'date-fns';
import { api } from '@/api';
import { Drawer, DrawerHead } from '@/components/sa/ParcelDrawer';
import { money } from './format';
import './billing.css';

/** One month's parcels and charges by location and by day. Charges exclude any carried balance. */
export function MonthBreakdown({ period }: { period: string }) {
  const q = useQuery({ queryKey: ['billing', 'period', period], queryFn: () => api.billingPeriod(period) });
  if (q.isPending) return <span className="shimmer" style={{ display: 'block', height: 80 }} />;
  if (q.isError) return <p className="drw-note">Couldn’t load this month’s breakdown.</p>;
  const p = q.data;
  if (!p.parcels) return <p className="drw-note">No parcels received this month.</p>;
  return (
    <>
      <div className="inv-sec">
        <div className="inv-line th">
          <span>By location</span>
          <span className="r">Charges (RM)</span>
        </div>
        {p.locations.map((l) => (
          <div className="inv-line" key={l.id}>
            <span className="desc">
              <b>{l.name}</b>
              <small className="num">{l.parcels} parcels</small>
            </span>
            <b className="num">{money(l.charges)}</b>
          </div>
        ))}
      </div>
      <div className="inv-sec">
        <div className="inv-line th">
          <span>By day</span>
          <span className="r">Charges (RM)</span>
        </div>
        {p.days.map((d) => (
          <div className="inv-line" key={d.date}>
            <span className="desc">
              <b>{format(parseISO(d.date), 'EEE, d MMM')}</b>
              <small className="num">{d.parcels} parcels</small>
            </span>
            <b className="num">{money(d.amount)}</b>
          </div>
        ))}
      </div>
    </>
  );
}

/** The running month's breakdown, opened from the "so far" card. */
export function MonthDrawer({ period, onClose }: { period: string | null; onClose: () => void }) {
  return (
    <Drawer open={!!period} onClose={onClose} labelledBy="md-title">
      {period && (
        <>
          <DrawerHead kicker="This month so far" title={format(parseISO(`${period}-01`), 'MMMM yyyy')} titleId="md-title" onClose={onClose} />
          <div className="drw-body inv-drw-body">
            <MonthBreakdown period={period} />
          </div>
        </>
      )}
    </Drawer>
  );
}
