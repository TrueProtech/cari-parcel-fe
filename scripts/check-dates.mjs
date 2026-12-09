// Run: npm run check:dates
import assert from 'node:assert/strict';
import { formatDate } from '../src/i18n/dates.ts';

const d = new Date(2026, 11, 10);
assert.equal(formatDate(d, 'day', 'en'), 'Dec 10, 2026');
assert.equal(formatDate(d, 'day', 'ms'), '10 Dis 2026');
assert.equal(formatDate(d, 'dayShort', 'en'), 'Dec 10');
assert.equal(formatDate(d, 'dayShort', 'ms'), '10 Dis');
assert.equal(formatDate(d, 'month', 'ms'), 'Disember 2026');
assert.equal(formatDate(d, 'monthShort', 'ms'), 'Dis 2026');
assert.equal(formatDate(d, 'weekdayDay', 'ms'), 'Kha, 10 Dis');
