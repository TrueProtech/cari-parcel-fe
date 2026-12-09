import type { ReactNode } from 'react';
import { Icon, type IconName } from '@/components/Icon';

interface CardProps {
  title?: ReactNode;
  /** An icon name, or a custom 14px svg for icons not in the shared set. */
  icon?: IconName | ReactNode;
  /** Right side of the header (links, toolbar, badges). */
  action?: ReactNode;
  /** Header separated by a rule (tables) vs. flush (charts, KPI). */
  ruled?: boolean;
  loading?: boolean;
  /** When set, the body is replaced by the dashed empty box with this message. */
  empty?: string | false;
  className?: string;
  children?: ReactNode;
  id?: string;
}

/** Card with title row; loading → shimmer, empty → dashed box (HANDOVER §5). */
export function Card({ title, icon, action, ruled, loading, empty, className = '', children, id }: CardProps) {
  const titleId = id ? `${id}-title` : undefined;
  return (
    <section className={`card${loading ? ' is-busy' : ''} ${className}`} aria-labelledby={titleId} aria-busy={loading || undefined} id={id}>
      {(title || action) && (
        <div className={`card-head${ruled ? ' ruled' : ''}`}>
          {title && (
            <h2 className="card-title" id={titleId}>
              {typeof icon === 'string' ? <Icon name={icon as IconName} size={14} strokeWidth={1.8} /> : icon}
              {title}
            </h2>
          )}
          <span className="spacer" />
          {action}
        </div>
      )}
      {/* Loading keeps the children's layout (hidden) under the shimmer so the card keeps its size. */}
      {empty && !loading ? <div className="card-body card-empty"><EmptyBox message={empty} /></div> : children}
      {loading && <div className="card-state shimmer" />}
    </section>
  );
}

export function EmptyBox({ message, minHeight }: { message: string; minHeight?: number }) {
  return (
    <div className="empty" style={minHeight ? { minHeight } : undefined}>
      <Icon name="parcel" size={28} strokeWidth={1.6} />
      {message}
    </div>
  );
}

export function Shimmer({ width = '100%', height = 24 }: { width?: number | string; height?: number | string }) {
  return <span className="shimmer" style={{ display: 'block', width, height }} />;
}

/** "RM" rendered small and muted before the amount (§5 Money). */
export function Money({ value, small = true }: { value: number; small?: boolean }) {
  const amount = value.toLocaleString('en-MY', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return (
    <span className="num">
      {small ? <span className="rm">RM</span> : 'RM '}
      {amount}
    </span>
  );
}
