import { Pill } from '@/components/ui';

export function LocationStatusPill({ status }: { status?: string | null }) {
  const s = status || 'Active';
  if (s === 'Active') return <Pill tone="green">Active</Pill>;
  if (s === 'Suspended') return <Pill tone="red">Suspended</Pill>;
  return <span className="pill pill-muted">{s}</span>;
}
