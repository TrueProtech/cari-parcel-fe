import type { StorageType } from '@/api';
import './storage-tiles.css';

/** Storage Capacity ring tiles (Dashboard, SA Location details). */
export function StorageTiles({ types }: { types: StorageType[] }) {
  return (
    <div className="st-grid">
      {types.map((t) => {
        const pct = t.capacity ? (t.used / t.capacity) * 100 : 0;
        // Minimum 6° so a near-empty ring still shows a tick (design).
        const deg = Math.max(6, (pct / 100) * 360);
        return (
          <div key={t.name} className="st-tile">
            <div className="st-ring" aria-hidden="true" style={{ background: `conic-gradient(var(--accent) 0 ${deg}deg, var(--accent-soft) ${deg}deg 360deg)` }}>
              <span className="num">{pct.toFixed(2)}%</span>
            </div>
            <span className="st-name">{t.name}</span>
            <span className="st-used num">{t.used.toLocaleString('en-MY')}/{t.capacity.toLocaleString('en-MY')}</span>
          </div>
        );
      })}
    </div>
  );
}
