import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { Hint } from '@/components/ui';
import '@/components/kpi.css';
import './sa.css';

export type SaTone = 'accent' | 'amber' | 'red' | 'green' | 'violet';

const ICON_PATHS: Record<string, ReactNode> = {
  loc: <><path d="M12 21s-7-6.2-7-11.5a7 7 0 0 1 14 0C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>,
  parcel: <><path d="M21 8l-9-5-9 5 9 5 9-5z" /><path d="M3 8v8l9 5 9-5V8" /><path d="M12 13v8" /></>,
  clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>,
  alert: <><path d="M12 3l9.5 16.5h-19L12 3z" /><path d="M12 10v4M12 17.5v.01" /></>,
  check: <><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.5 2.5L16 9.5" /></>,
  sales: <><rect x="3" y="6" width="18" height="13" rx="2" /><path d="M3 10h18M16 15h2" /></>,
  users: <><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 20a5 5 0 0 0-2.5-4.3" /></>,
  storage: <><path d="M4 4h16v6H4zM4 14h16v6H4z" /><path d="M8 7h.01M8 17h.01" /></>,
  shield: <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" />,
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>,
  coins: <><ellipse cx="12" cy="6" rx="7" ry="3" /><path d="M5 6v6c0 1.7 3.1 3 7 3s7-1.3 7-3V6" /><path d="M5 12v6c0 1.7 3.1 3 7 3s7-1.3 7-3v-6" /></>,
};
export type SaIcon = keyof typeof ICON_PATHS;

export function SaIconTile({ icon, tone, size = 24 }: { icon: SaIcon; tone: SaTone; size?: number }) {
  return (
    <span className={`sa-tile tone-${tone}`} style={{ width: size, height: size }} aria-hidden="true">
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        {ICON_PATHS[icon]}
      </svg>
    </span>
  );
}

interface Props {
  label: string;
  value: ReactNode;
  icon: SaIcon;
  tone: SaTone;
  /** Short context line ("awaiting pickup · 32%"). Hidden when empty. */
  context?: ReactNode;
  to?: string;
  linkLabel?: string;
  /** Colour of the context line (Completed uses green). */
  contextTone?: 'muted' | 'green' | 'red';
  /** Overdue: light red card with red value (§15.3). */
  alert?: boolean;
  /** System Revenue: accent-tinted card with accent value. */
  highlight?: boolean;
  loading?: boolean;
  /** What the card counts, shown from an (i) after the label. */
  hint?: string;
}

/** Super Admin KPI card: icon tile, label, ↗ link, 24px value + context line (§15.3). */
export function SaKpi({ label, value, icon, tone, context, contextTone, to, linkLabel, alert, highlight, loading, hint }: Props) {
  return (
    <div className={`card sa-kpi${alert ? ' alert' : ''}${highlight ? ' hl' : ''}`}>
      <div className="sa-kpi-head">
        <SaIconTile icon={icon} tone={tone} />
        <span>{label}</span>
        {hint && <Hint text={hint} />}
        {to && (
          <Link to={to} className="qicon" aria-label={linkLabel} title={linkLabel}>
            <Icon name="arrowUpRight" size={14} strokeWidth={2.2} />
          </Link>
        )}
      </div>
      {loading ? (
        <span className="shimmer" style={{ display: 'block', width: '55%', height: 24 }} />
      ) : (
        <div className="sa-kpi-body">
          <span className="sa-kpi-value num">{value}</span>
          {context && <span className="sa-kpi-ctx" style={contextTone && contextTone !== 'muted' ? { color: `var(--${contextTone})` } : undefined}>{context}</span>}
        </div>
      )}
    </div>
  );
}
