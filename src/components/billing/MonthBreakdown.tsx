import { useQuery } from '@tanstack/react-query';
import { parseISO } from 'date-fns';
import { useTranslation } from 'react-i18next';
import { formatDate } from '@/i18n/dates';
import { useDates } from '@/i18n/useDates';
import { api } from '@/api';
import { Drawer, DrawerHead } from '@/components/sa/ParcelDrawer';
import { money } from './format';
import './billing.css';

/** One month's parcels and charges by location and by day. Charges exclude any carried balance. */
export function MonthBreakdown({ period }: { period: string }) {
  const { t } = useTranslation('billing');
  const { lng } = useDates();
  const q = useQuery({ queryKey: ['billing', 'period', period], queryFn: () => api.billingPeriod(period) });
  if (q.isPending) return <span className="shimmer" style={{ display: 'block', height: 80 }} />;
  if (q.isError) return <p className="drw-note">{t('month.loadFailed')}</p>;
  const p = q.data;
  if (!p.parcels) return <p className="drw-note">{t('month.none')}</p>;
  return (
    <>
      <div className="inv-sec">
        <div className="inv-line th">
          <span>{t('month.byLocation')}</span>
          <span className="r">{t('month.charges')}</span>
        </div>
        {p.locations.map((l) => (
          <div className="inv-line" key={l.id}>
            <span className="desc">
              <b>{l.name}</b>
              <small className="num">{t('month.parcels', { count: l.parcels })}</small>
            </span>
            <b className="num">{money(l.charges)}</b>
          </div>
        ))}
      </div>
      <div className="inv-sec">
        <div className="inv-line th">
          <span>{t('month.byDay')}</span>
          <span className="r">{t('month.charges')}</span>
        </div>
        {p.days.map((d) => (
          <div className="inv-line" key={d.date}>
            <span className="desc">
              <b>{formatDate(parseISO(d.date), 'weekdayDay', lng)}</b>
              <small className="num">{t('month.parcels', { count: d.parcels })}</small>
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
  const { t } = useTranslation('billing');
  const { lng } = useDates();
  return (
    <Drawer open={!!period} onClose={onClose} labelledBy="md-title">
      {period && (
        <>
          <DrawerHead kicker={t('month.kicker')} title={formatDate(parseISO(`${period}-01`), 'month', lng)} titleId="md-title" onClose={onClose} />
          <div className="drw-body inv-drw-body">
            <MonthBreakdown period={period} />
          </div>
        </>
      )}
    </Drawer>
  );
}
