import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { Hint } from '@/components/ui';
import './kpi.css';

export type KpiIcon = 'total' | 'processed' | 'collection' | 'sales' | 'in' | 'out' | 'fee';

const ICONS: Record<KpiIcon, ReactNode> = {
  total: <><path d="M21 8l-9-5-9 5 9 5 9-5z" /><path d="M3 8v8l9 5 9-5V8" /><path d="M12 13v8" /></>,
  processed: <><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.5 2.5L16 9.5" /></>,
  collection: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  sales: <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18" /><path d="M16 15h2" /></>,
  in: <><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></>,
  out: <><path d="M12 15V4M7 9l5-5 5 5M5 20h14" /></>,
  fee: <><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6M9 16h3" /></>,
};

interface KpiCardProps {
  icon: KpiIcon;
  label: string;
  value: ReactNode;
  /** Mini bar sparkline values (any scale). */
  spark?: number[];
  color: string;
  to?: string;
  linkLabel?: string;
  loading?: boolean;
  /** Accent-tinted card with the value in the link colour (Daily Report System Fee). */
  accent?: boolean;
  /** Small muted text after the value, e.g. "7 in × RM0.20". */
  context?: ReactNode;
  /** What the card counts, shown from an (i) after the label. */
  hint?: string;
}

/** Dashboard KPI card: icon + label + ↗ quick link, 22px value, mini bar sparkline (§6). */
export function KpiCard({ icon, label, value, spark = [], color, to, linkLabel, loading, accent, context, hint }: KpiCardProps) {
  const max = Math.max(1, ...spark);
  return (
    <div className={`card kpi${accent ? ' kpi-accent' : ''}`}>
      <div className="kpi-head">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {ICONS[icon]}
        </svg>
        <span className="klabel">{label}</span>
        {hint && <Hint text={hint} />}
        {to && (
          <Link to={to} className="qicon" aria-label={linkLabel} title={linkLabel}>
            <Icon name="arrowUpRight" size={14} strokeWidth={2.2} />
          </Link>
        )}
      </div>
      <div className="kpi-body">
        {loading ? (
          <span className="shimmer" style={{ display: 'block', width: '55%', height: 24 }} />
        ) : (
          <>
            <span className="kpi-main">
              <span className="kpi-value num">{value}</span>
              {context && <span className="kctx">{context}</span>}
            </span>
            <span className="kspark" aria-hidden="true">
              {spark.map((v, i) => (
                <span key={i} style={{ height: `${(v / max) * 100}%`, background: color }} />
              ))}
            </span>
          </>
        )}
      </div>
    </div>
  );
}
