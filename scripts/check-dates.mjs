// Run: npm run check:dates
import assert from 'node:assert/strict';
import { formatDate, formatRange } from '../src/i18n/dates.ts';

const d = new Date(2026, 11, 10);
assert.equal(formatDate(d, 'day', 'en'), 'Dec 10, 2026');
assert.equal(formatDate(d, 'day', 'ms'), '10 Dis 2026');
assert.equal(formatDate(d, 'dayShort', 'en'), 'Dec 10');
assert.equal(formatDate(d, 'dayShort', 'ms'), '10 Dis');
assert.equal(formatDate(d, 'month', 'ms'), 'Disember 2026');
assert.equal(formatDate(d, 'monthShort', 'ms'), 'Dis 2026');
assert.equal(formatDate(d, 'weekdayDay', 'ms'), 'Kha, 10 Dis');

const r = (a, b, unit, lng) => formatRange(new Date(a), new Date(b), unit, lng);
assert.equal(formatDate(d, 'monthName', 'ms'), 'Disember');
assert.equal(r('2026-09-01T00:00', '2026-09-30T00:00', 'day', 'en'), 'Sep 1–30, 2026');
assert.equal(r('2026-07-01T00:00', '2026-08-31T00:00', 'day', 'en'), 'Jul 1 – Aug 31, 2026');
assert.equal(r('2026-09-01T00:00', '2026-09-30T00:00', 'day', 'ms'), '1–30 Sep 2026');
assert.equal(r('2026-07-01T00:00', '2026-08-31T00:00', 'day', 'ms'), '1 Jul – 31 Ogo 2026');
assert.equal(r('2026-09-01T00:00', '2026-09-30T00:00', 'month', 'en'), 'September 2026');
assert.equal(r('2026-07-01T00:00', '2026-08-31T00:00', 'month', 'en'), 'July – August 2026');
assert.equal(r('2026-12-01T00:00', '2027-01-31T00:00', 'month', 'en'), 'December 2026 – January 2027');
assert.equal(r('2026-07-01T00:00', '2026-08-31T00:00', 'month', 'ms'), 'Julai – Ogos 2026');
