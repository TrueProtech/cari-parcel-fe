import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export type PillTone = 'amber' | 'green' | 'red' | 'accent';

export function Pill({ tone, dot, round, children }: { tone: PillTone; dot?: boolean; round?: boolean; children: ReactNode }) {
  return <span className={`pill pill-${tone}${dot ? ' pill-dot' : ''}${round ? ' round' : ''}`}>{children}</span>;
}

/** Parcel status pill: Collection = amber, Completed = green. */
export function StatusPill({ status }: { status: string }) {
  const { t } = useTranslation();
  const s = status.toLowerCase();
  const tone: PillTone = s === 'completed' ? 'green' : s === 'overdue' ? 'red' : 'amber';
  return <Pill tone={tone}>{t(`status.parcel.${status}`, { defaultValue: status })}</Pill>;
}
