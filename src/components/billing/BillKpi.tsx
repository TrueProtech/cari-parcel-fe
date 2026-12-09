import type { ReactNode } from 'react';
import { Hint } from '@/components/ui';
import { BillIcon, type BillIconName } from './BillIcon';
import '@/components/sa/sa.css';
import './billing.css';

export type BillTone = 'accent' | 'amber' | 'red' | 'green' | 'violet';

interface Props {
  label: string;
  /** Number shown after a small "RM" (rm) or as-is (e.g. "Nov 1"). */
  value: ReactNode;
  rm?: boolean;
  icon: BillIconName;
  tone: BillTone;
  context?: ReactNode;
  /** Tinted card + coloured value: amber = amount due, red = overdue, accent = running month. */
  highlight?: 'amber' | 'red' | 'accent';
  loading?: boolean;
  /** What the card counts, shown from an (i) after the label. */
  hint?: string;
}

/** Billing KPI card (design: `.pcard` in Billing / SA-Billing): icon tile, label, 24px value + context. */
export function BillKpi({ label, value, rm, icon, tone, context, highlight, loading, hint }: Props) {
  return (
    <div className={`card sa-kpi bill-kpi${highlight ? ` hl-${highlight}` : ''}`}>
      <div className="sa-kpi-head">
        <span className={`sa-tile tone-${tone}`} style={{ width: 24, height: 24 }} aria-hidden="true">
          <BillIcon name={icon} size={14} />
        </span>
        <span>{label}</span>
        {hint && <Hint text={hint} />}
      </div>
      {loading ? (
        <span className="shimmer" style={{ display: 'block', width: '55%', height: 24 }} />
      ) : (
        <div className="sa-kpi-body">
          <span className="sa-kpi-value num">
            {rm && <span className="rm">RM</span>}
            {value}
          </span>
          {context && <span className="sa-kpi-ctx">{context}</span>}
        </div>
      )}
    </div>
  );
}
