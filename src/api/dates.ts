import { addDays, differenceInCalendarDays, format, parseISO } from 'date-fns';
import type { DailyPoint } from './types';

/** Overdue threshold. Live Parcels JS hardcodes 3 (HANDOVER §11 Q4 — still open). */
export const GRACE_DAYS = 3;

/** Whole days since a "yyyy-MM-dd HH:mm:ss" timestamp. */
export function daysSince(ts: string, now = new Date()) {
  return differenceInCalendarDays(now, parseISO(ts.replace(' ', 'T')));
}

/**
 * Every calendar day between start and end (inclusive), oldest → newest, missing days = 0.
 * Fixes the live chart that plotted dates in unsorted API order (HANDOVER §6, §8.1).
 */
export function fillDays(points: DailyPoint[], start: Date, end: Date): DailyPoint[] {
  const byDate = new Map(points.map((p) => [p.date, p]));
  const out: DailyPoint[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) {
    const key = format(d, 'yyyy-MM-dd');
    out.push(byDate.get(key) ?? { date: key, sales: 0, collection: 0, completed: 0 });
  }
  return out;
}
