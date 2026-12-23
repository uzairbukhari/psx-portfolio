import test from 'node:test';
import assert from 'node:assert/strict';
import { blankPortfolio } from '../lib/portfolio.ts';
import { TOLA_GRAMS } from '../lib/metal-rates.ts';
import {
  accountValueSeries,
  assetAsOf,
  closeOnOrBefore,
  drawdown,
  indexCloses,
  indexReturn,
  monthlyReturns,
  performanceSeries,
  periodReturn,
  periodStart,
  riskStats,
  versusIndex,
} from '../lib/account-performance.ts';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);
const sec = (date) => Date.parse(`${date}T12:00:00+05:00`) / 1000;
const pts = (rows) => rows.map(([date, value]) => ({ date, value }));

test('buy and hold: the time-weighted return is the price change', () => {
  const series = performanceSeries(pts([['2026-01-05', 100], ['2026-01-06', 110], ['2026-01-07', 121]]), [{ date: '2026-01-05', amount: 100 }]);
  near(series[2].wealth, 1.21);
  const r = periodReturn(series, 'all', '2026-01-07');
  near(r.twr, 0.21);
  assert.equal(r.gain, 21);
  assert.equal(r.netFlow, 0);
});

test('adding money in a flat market earns nothing, however big the deposit', () => {
  const series = performanceSeries(
    pts([['2026-01-05', 100], ['2026-01-06', 200], ['2026-01-07', 200]]),
    [{ date: '2026-01-05', amount: 100 }, { date: '2026-01-06', amount: 100 }],
  );
  near(series[2].wealth, 1);
  const r = periodReturn(series, 'all', '2026-01-07');
  assert.equal(r.gain, 0);
  assert.equal(r.netFlow, 100);
});

test('a deposit before a rise does not inflate the return, a deposit after it does not shrink it', () => {
  // 100 grows 10% on day 2, then 100 more arrives at day 3 and the next day all of it grows 10%.
  const series = performanceSeries(
    pts([['2026-01-05', 100], ['2026-01-06', 110], ['2026-01-07', 210], ['2026-01-08', 231]]),
    [{ date: '2026-01-05', amount: 100 }, { date: '2026-01-07', amount: 100 }],
  );
  near(series.at(-1).wealth, 1.1 * 1.1);
});

test('dividends are money back that still counts as return', () => {
  const series = performanceSeries(pts([['2026-01-05', 100], ['2026-01-06', 100]]), [{ date: '2026-01-05', amount: 100 }, { date: '2026-01-06', amount: -5 }]);
  near(series[1].ret, 0.05);
  const r = periodReturn(series, 'all', '2026-01-06');
  assert.equal(r.gain, 5);
});

test('selling part of a holding does not look like a loss', () => {
  // 100 flat, then half is sold for 50: value 50, flow -50.
  const series = performanceSeries(pts([['2026-01-05', 100], ['2026-01-06', 50]]), [{ date: '2026-01-05', amount: 100 }, { date: '2026-01-06', amount: -50 }]);
  near(series[1].ret, 0);
});

test('periods start where they should and say when they are partial', () => {
  assert.equal(periodStart('fy', '2026-11-30'), '2026-07-01');
  assert.equal(periodStart('fy', '2026-03-01'), '2025-07-01');
  assert.equal(periodStart('ytd', '2026-11-30'), '2026-01-01');
  assert.equal(periodStart('all', '2026-11-30'), null);
  const series = performanceSeries(pts([['2026-06-29', 100], ['2026-06-30', 100], ['2026-07-01', 110], ['2026-07-02', 121]]), [{ date: '2026-06-29', amount: 100 }]);
  const fy = periodReturn(series, 'fy', '2026-07-02');
  assert.equal(fy.from, '2026-06-30');
  near(fy.twr, 0.21);
  assert.equal(fy.partial, false);
  const ytd = periodReturn(series, 'ytd', '2026-07-02');
  assert.equal(ytd.partial, true);
  near(ytd.twr, 0.21);
  assert.equal(periodReturn(performanceSeries(pts([['2026-01-05', 100]]), []), 'all', '2026-01-05'), null);
});

test('drawdown finds the deepest fall, when it was and whether it recovered', () => {
  const series = performanceSeries(pts([['2026-01-01', 100], ['2026-01-02', 120], ['2026-01-03', 90], ['2026-01-04', 110], ['2026-01-05', 130], ['2026-01-06', 117]]), [{ date: '2026-01-01', amount: 100 }]);
  const d = drawdown(series);
  near(d.max, 0.25);
  assert.equal(d.peakDate, '2026-01-02');
  assert.equal(d.troughDate, '2026-01-03');
  assert.equal(d.recoveredDate, '2026-01-05');
  near(d.current, 0.1);
  assert.equal(d.underwater.length, 6);
  assert.equal(d.underwater[0].depth, 0);
});

test('risk needs enough daily observations, then reports volatility and beta', () => {
  const days = [];
  let v = 1000;
  const d = Date.parse('2025-01-01T00:00:00Z');
  const index = [];
  let ix = 50_000;
  for (let i = 0; i < 160; i++) {
    const r = i % 2 === 0 ? 0.01 : -0.01;
    v *= 1 + r;
    ix *= 1 + r;
    const date = new Date(d + i * 86_400_000).toISOString().slice(0, 10);
    days.push([date, v]);
    index.push([sec(date), ix]);
  }
  const series = performanceSeries(pts(days), [{ date: '2025-01-01', amount: 1000 }]);
  const closes = indexCloses(index, '2026-01-01');
  const stats = riskStats(series, closes, '2025-06-10');
  assert.equal(stats.available, true);
  assert.ok(Math.abs(stats.volatility - 0.01 * Math.sqrt(245)) < 0.01 * Math.sqrt(245) * 0.02);
  near(stats.beta, 1, 1e-6);
  assert.equal(stats.sharpe, null); // under a year
  assert.equal(riskStats(series.slice(0, 50), closes, '2025-06-10').available, false);
});

test('the index comparison needs the index to cover the period', () => {
  const closes = [['2026-01-01', 100], ['2026-02-01', 110], ['2026-03-01', 121]];
  near(indexReturn(closes, '2026-01-15', '2026-03-05'), 121 / 100 - 1);
  assert.equal(indexReturn(closes, '2025-12-01', '2026-03-05'), null);
  assert.equal(closeOnOrBefore(closes, '2025-12-31'), null);
  const series = performanceSeries(pts([['2026-01-01', 100], ['2026-02-01', 105], ['2026-03-01', 126]]), [{ date: '2026-01-01', amount: 100 }]);
  const rows = versusIndex(series, closes, '2026-01-01');
  assert.deepEqual(rows.map((r) => [r.you, r.index]), [[100, 100], [105, 110], [126, 121]]);
  assert.equal(versusIndex(series, closes, '2025-06-01'), null);
});

test('monthly returns chain to the total', () => {
  const series = performanceSeries(pts([['2026-01-15', 100], ['2026-01-31', 110], ['2026-02-27', 99], ['2026-03-31', 108.9]]), [{ date: '2026-01-15', amount: 100 }]);
  const months = monthlyReturns(series);
  assert.deepEqual(months.map((m) => m.month), ['2026-01', '2026-02', '2026-03']);
  near(months[0].twr, 0.1);
  near(months[1].twr, -0.1);
  near(months[2].twr, 0.1);
  near(months.reduce((w, m) => w * (1 + m.twr), 1), series.at(-1).wealth);
});

const metalAsset = (entries) => ({ id: 'g1', kind: 'metal', name: 'Gold', metal: 'gold', karat: 24, note: '', entries });
const e = (id, type, date, grams, amount) => ({ id, type, date, grams, amount, note: '' });
const rate = (date, pkrPerTola) => ({ date, metal: 'gold', kind: 'local', pkrPerTola, sourceUrl: 'https://example.test', fetchedAt: `${date}T08:00:00Z` });

test('an asset is valued as it stood on the day, not as it stands today', () => {
  const a = metalAsset([e('1', 'buy', '2026-01-02', TOLA_GRAMS, 400000), e('2', 'buy', '2026-03-02', TOLA_GRAMS, 450000)]);
  const early = assetAsOf(a, '2026-02-01');
  assert.equal(early.entries.length, 1);
  assert.equal(a.entries.length, 2);
});

function base(overrides = {}) {
  const p = blankPortfolio();
  p.companies = [{ ticker: 'AAA', name: 'AAA', sector: 'Bank', target: 0, approved: true, screenDate: '2026-01-01', note: '' }];
  p.trades = [{ id: 't1', ticker: 'AAA', kind: 'buy', date: '2026-01-05', shares: 10, price: 100, fees: 0, month: '2026-01', note: '' }];
  p.assets = [metalAsset([e('1', 'buy', '2026-01-05', TOLA_GRAMS, 400000)])];
  return {
    parts: [{ id: 'a', name: 'A', portfolio: p }],
    eod: { AAA: [[sec('2026-01-05'), 100], [sec('2026-01-06'), 110], [sec('2026-01-07'), 120]] },
    metalRates: [rate('2026-01-05', 400000), rate('2026-01-06', 420000), rate('2026-01-07', 440000)],
    fxRates: [],
    fundNavs: [],
    planNavs: [],
    skipTickers: new Set(),
    assetIds: new Set(['g1']),
    flows: [{ date: '2026-01-05', amount: 1000 }, { date: '2026-01-05', amount: 400000 }],
    asOf: '2026-01-07',
    endValue: null,
    ...overrides,
  };
}

test('the account series adds stocks and other assets day by day', () => {
  const s = accountValueSeries(base());
  assert.deepEqual(s.points.map((p) => p.date), ['2026-01-05', '2026-01-06', '2026-01-07']);
  // gold: 1 tola (11.6638 g) at the local rate that day
  assert.equal(s.points[0].value, 1000 + 400000);
  assert.equal(s.points[1].value, 1100 + 420000);
  assert.equal(s.points[2].value, 1200 + 440000);
  assert.equal(s.startsLater, false);
});

test('a day with an asset that cannot be priced is not a value date, and the last point is the live value', () => {
  const s = accountValueSeries(base({ metalRates: [rate('2026-01-06', 420000), rate('2026-01-07', 440000)], endValue: 450000 }));
  assert.equal(s.points[0].date, '2026-01-06');
  assert.equal(s.startsLater, true);
  assert.equal(s.points.at(-1).value, 450000);
});

test('holdings with no known cost are left out', () => {
  const s = accountValueSeries(base({ skipTickers: new Set(['AAA']) }));
  assert.equal(s.points[0].value, 400000);
});
