import test from 'node:test';
import assert from 'node:assert/strict';
import { incomeForecast, addMonths, buyByDate } from '../lib/income-forecast.ts';

const ann = (ticker, start, end, perShareRs, over = {}) => ({
  ticker, announcedOn: addMonths(start, -1), period: '', details: '', kind: 'cash', percent: null, perShareRs, bookClosureStart: start, bookClosureEnd: end, ...over,
});
const base = { holdings: [{ ticker: 'MEBL', shares: 1000 }], faceValues: {}, asOf: '2026-11-30', taxRate: 0.15 };

test('announced payout uses today\'s shares and the filer tax', () => {
  const f = incomeForecast({ ...base, announcements: [ann('MEBL', '2026-12-04', '2026-12-05', 8)] });
  assert.equal(f.rows.length, 1);
  assert.equal(f.rows[0].status, 'announced');
  assert.equal(f.rows[0].gross, 8000);
  assert.equal(f.rows[0].net, 6800);
  assert.equal(f.rows[0].month, '2026-12');
});

test('projects last year\'s payouts one year ahead, high confidence when it paid the year before too', () => {
  const f = incomeForecast({ ...base, announcements: [ann('MEBL', '2026-03-10', '2026-03-12', 7), ann('MEBL', '2025-03-10', '2025-03-12', 7)] });
  assert.equal(f.rows.length, 1);
  assert.equal(f.rows[0].status, 'projected');
  assert.equal(f.rows[0].confidence, 'high');
  assert.equal(f.rows[0].bookClosureStart, '2027-03-10');
});

test('one year of history is medium; a changed amount is low', () => {
  const one = incomeForecast({ ...base, announcements: [ann('MEBL', '2026-03-10', '2026-03-12', 7)] });
  assert.equal(one.rows[0].confidence, 'medium');
  const changed = incomeForecast({ ...base, announcements: [ann('MEBL', '2026-03-10', '2026-03-12', 10), ann('MEBL', '2025-03-10', '2025-03-12', 5)] });
  assert.equal(changed.rows[0].confidence, 'low');
});

test('a company that paid nothing in the last 12 months is not projected', () => {
  const f = incomeForecast({ ...base, announcements: [ann('MEBL', '2024-03-10', '2024-03-12', 7)] });
  assert.equal(f.rows.length, 0);
});

test('an announced payout replaces the projection of the same slot', () => {
  const f = incomeForecast({ ...base, announcements: [ann('MEBL', '2026-03-10', '2026-03-12', 7), ann('MEBL', '2027-03-08', '2027-03-10', 9)] });
  assert.equal(f.rows.length, 1);
  assert.equal(f.rows[0].status, 'announced');
  assert.equal(f.rows[0].perShare, 9);
});

test('sold holdings drop out and new holdings enter with history', () => {
  const sold = incomeForecast({ ...base, holdings: [{ ticker: 'MEBL', shares: 0 }], announcements: [ann('MEBL', '2026-12-04', '2026-12-05', 8)] });
  assert.equal(sold.rows.length, 0);
  const fresh = incomeForecast({ ...base, holdings: [{ ticker: 'LUCK', shares: 100 }], announcements: [ann('LUCK', '2026-06-01', '2026-06-03', 20)] });
  assert.equal(fresh.rows[0].ticker, 'LUCK');
});

test('percentage payout without a confirmed face value is excluded with a reason, never guessed', () => {
  const pct = ann('MEBL', '2026-12-04', '2026-12-05', null, { percent: 50 });
  const none = incomeForecast({ ...base, announcements: [pct] });
  assert.equal(none.rows.length, 0);
  assert.equal(none.excluded[0].ticker, 'MEBL');
  const withFace = incomeForecast({ ...base, faceValues: { MEBL: 10 }, announcements: [pct] });
  assert.equal(withFace.rows[0].perShare, 5);
});

test('monthly bars add up to the total and funds repeat last year', () => {
  const f = incomeForecast({
    ...base, announcements: [ann('MEBL', '2026-12-04', '2026-12-05', 8)],
    funds: [{ id: 'f1', name: 'Fund A', units: 100, payouts: [{ date: '2026-06-30', perUnit: 2 }] }],
  });
  const bars = f.months.reduce((n, m) => n + m.announced + m.projected, 0);
  assert.equal(Math.round(bars), Math.round(f.total.net));
  assert.equal(f.rows.length, 2);
});

test('buy-by date is before the book closure', () => {
  assert.ok(buyByDate('2026-12-04') < '2026-12-04');
});
