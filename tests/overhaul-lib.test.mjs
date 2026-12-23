import test from 'node:test';
import assert from 'node:assert/strict';
import { blankPortfolio, validate, holdings } from '../lib/portfolio.ts';
import { applyRows, applyCashMove } from '../lib/apply-rows.ts';
import { parseBulk } from '../lib/quick-entry.ts';
import { openLots } from '../lib/lots.ts';
import { evenPercents, rebalance } from '../lib/rebalance.ts';
import { validateTargets } from '../lib/allocation-targets.ts';
import { accountTargets, setAccountTargets, dashboardPortfolio } from '../lib/portfolio-account.ts';
import { cashFlowReport } from '../lib/cash-flow.ts';
import { attribution } from '../lib/attribution.ts';
import { accountPositions, sliceBy } from '../lib/positions.ts';
import { healthCheck } from '../lib/health-check.ts';
import { sortRows, toggleSort } from '../lib/table-sort.ts';
import { performanceSeries, periodReturn } from '../lib/account-performance.ts';

const company = (ticker, sector = 'Bank') => ({ ticker, name: `${ticker} Ltd`, sector, target: 0, approved: false, screenDate: '', note: '' });
const trade = (id, ticker, kind, shares, price, date, fees = 0) => ({ id, ticker, kind, shares, price, date, fees, month: '', note: '' });
const quote = (price, date = '2026-12-22') => ({ price, asOf: date, date, source: 'https://dps.psx.com.pk/', fetchedAt: `${date}T10:00:00Z` });
const T = '2026-12-22';
const book = (extra = {}) => ({
  ...blankPortfolio(),
  companies: [company('MEBL'), company('LUCK', 'Cement')],
  trades: [trade('1', 'MEBL', 'buy', 100, 200, '2026-01-05', 100), trade('2', 'MEBL', 'buy', 100, 300, '2026-06-01'), trade('3', 'LUCK', 'buy', 10, 1000, '2026-02-01')],
  quotes: { MEBL: quote(320), LUCK: quote(900) },
  ...extra,
});
const part = (portfolio, id = 'a') => ({ id, name: id, portfolio });
const close = (a, b, e = 0.01) => assert.ok(Math.abs(a - b) <= e, `${a} is not ${b}`);

test('pasted rows are applied in date order, keep duplicates out and report what fails', () => {
  const rows = parseBulk('sell 50 MEBL 330 on 2 jul 2026\nbuy 100 MEBL 200 on 5 jan 2026\nsell 500 LUCK 900\nbuy 20 OGDC 150 on 3 mar 2026\ndeposit 5000', T);
  const plan = applyRows(book(), rows.map((r, index) => ({ index, row: r.result.row })));
  assert.deepEqual(plan.rows.map((r) => r.state), ['ok', 'duplicate', 'error', 'ok', 'ok']);
  assert.match(plan.rows[2].message, /LUCK/);
  assert.deepEqual(plan.newTickers, ['OGDC']);
  assert.equal(holdings(plan.next).find((h) => h.ticker === 'MEBL').shares, 150);
  assert.equal(plan.next.assets[0].kind, 'cash');
  validate(plan.next);
});

test('cash moves create, spend and transfer, and never overdraw', () => {
  const one = applyCashMove(blankPortfolio(), { type: 'deposit', name: 'Bank', date: T, amount: 1000, note: '' });
  const two = applyCashMove(one, { type: 'deposit', name: 'Wallet', date: T, amount: 10, note: '' });
  const [bank, wallet] = two.assets.map((a) => a.id);
  const moved = applyCashMove(two, { type: 'transfer', accountId: bank, toId: wallet, date: T, amount: 400, note: '' });
  assert.deepEqual(moved.assets.map((a) => a.entries.length), [2, 2]);
  assert.throws(() => applyCashMove(two, { type: 'withdraw', accountId: wallet, date: T, amount: 11, note: '' }), /larger/);
  assert.throws(() => applyCashMove(two, { type: 'transfer', accountId: bank, toId: bank, date: T, amount: 1, note: '' }), /different/);
});

test('lots sell oldest first and follow splits', () => {
  const p = book({ stockSplits: [{ id: 's', ticker: 'MEBL', date: '2026-07-01', oldShares: 1, newShares: 2, note: '' }] });
  p.trades.push(trade('4', 'MEBL', 'sell', 250, 170, '2026-08-01'));
  const lots = openLots(p, 'MEBL', T);
  assert.equal(lots.length, 1);
  assert.equal(lots[0].remaining, 150);
  close(lots[0].unitCost, 150);
  const all = openLots(book(), 'MEBL', T);
  close(all[0].unitCost, 201);
  assert.equal(all.reduce((n, l) => n + l.remaining, 0), holdings(book()).find((h) => h.ticker === 'MEBL').shares);
});

test('rebalancing trades to target, in whole shares, and new money never sells', () => {
  const items = [{ key: 'stocks', label: 'Stocks', value: 80_000, target: 60 }, { key: 'gold', label: 'Gold', value: 20_000, target: 40 }];
  const full = rebalance(items);
  assert.deepEqual(full.rows.map((r) => r.trade), [-20_000, 20_000]);
  assert.equal(full.balanced, false);
  close(full.leftover, 0);
  const fresh = rebalance(items, { cash: 10_000, sell: false });
  assert.deepEqual(fresh.rows.map((r) => r.trade), [0, 10_000]);
  const shares = rebalance(
    [{ key: 'A', label: 'A', value: 10_000, target: 50, price: 100, shares: 100, average: 80 }, { key: 'B', label: 'B', value: 4_000, target: 50, price: 333, shares: 12, average: 300 }],
    { taxRate: 0.15 },
  );
  assert.deepEqual(shares.rows.map((r) => r.tradeShares), [-30, 9]);
  assert.ok(shares.leftover >= 0 && shares.leftover < 333);
  assert.ok(shares.tax > 0 && shares.tax < 30 * 20 * 0.15);
  assert.equal(rebalance([{ key: 'A', label: 'A', value: 5000, target: 0, price: 10, shares: 500, average: null }, { key: 'B', label: 'B', value: 5000, target: 100 }], { taxRate: 0.15 }).tax, null);
  assert.equal(Object.values(evenPercents([{ key: 'a', value: 1 }, { key: 'b', value: 1 }, { key: 'c', value: 1 }])).reduce((a, b) => a + b), 100);
});

test('the target mix is validated and shared by every portfolio', () => {
  const t = { classes: { stocks: 60, gold: 40 }, band: 5, updatedOn: T };
  validateTargets(t);
  assert.throws(() => validateTargets({ ...t, classes: { stocks: 60 } }), /100/);
  assert.throws(() => validateTargets({ ...t, classes: { stocks: 60, houses: 40 } }));
  assert.throws(() => validateTargets({ ...t, stocks: { MEBL: 50 } }), /100/);
  const account = { kind: 'sipwise-portfolio-account', version: 1, portfolios: [part(book()), part(book(), 'b')] };
  const saved = setAccountTargets(account, t);
  assert.deepEqual(accountTargets(saved), t);
  assert.deepEqual(dashboardPortfolio(saved).allocationTargets, t);
  assert.equal(accountTargets(setAccountTargets(saved, null)), null);
  for (const p of saved.portfolios) validate(p.portfolio);
  assert.throws(() => validate({ ...book(), allocationTargets: { classes: {} } }));
});

test('cash flow separates buys, sales and income', () => {
  const p = book({ dividends: [{ id: 'd', ticker: 'MEBL', date: '2026-03-10', source: 'manual', grossAmount: 700, note: '' }] });
  p.trades.push(trade('9', 'LUCK', 'sell', 5, 1100, '2026-03-20', 50));
  const r = cashFlowReport([part(p)], T);
  const march = r.months.find((m) => m.month === '2026-03');
  assert.deepEqual(march, { month: '2026-03', invested: 0, returned: 5450, income: 700, net: 6150 });
  assert.equal(r.income12, 700);
  assert.deepEqual(r.years, [{ taxYear: '2025-26', gross: 700 }]);
  assert.equal(r.sources[0].ticker, 'MEBL');
});

test('attribution adds up to the change that prices made', () => {
  const p = book({ dividends: [{ id: 'd', ticker: 'MEBL', date: '2026-03-10', source: 'manual', grossAmount: 700, note: '' }] });
  const all = attribution([part(p)], {}, null, T);
  close(all.rows.find((r) => r.ticker === 'LUCK').gain, -1000);
  close(all.rows.find((r) => r.ticker === 'MEBL').gain, 200 * 320 - 50_100 + 595);
  close(all.gain, all.rows.reduce((n, r) => n + r.gain, 0));
  const sec = (d) => Date.parse(`${d}T10:00:00Z`) / 1000;
  const later = attribution([part(p)], { MEBL: [[sec('2026-11-30'), 310, 0]] }, '2026-11-30', T);
  close(later.rows.find((r) => r.ticker === 'MEBL').gain, 2000);
  assert.deepEqual(later.leftOut, ['LUCK']);
});

test('the health check scores only what it can judge and points at the worst first', () => {
  const input = (portfolio) => ({
    asOf: T, positions: accountPositions([part(portfolio)], T), drawdown: null, volatility: null, fees: { paid: 0, traded: 0 },
    tax: { taxYear: '2026-27', realised: 0, estimated: null, filerSet: true }, fmt: (n) => `Rs ${n}`,
  });
  const narrow = healthCheck(input(book()));
  assert.ok(narrow.score < 50, String(narrow.score));
  assert.equal(narrow.checks[0].state, 'act');
  assert.equal(narrow.checks.find((c) => c.key === 'drawdown').state, 'unknown');
  const names = Array.from({ length: 14 }, (_, i) => `CO${i}A`);
  const wide = {
    ...blankPortfolio(), companies: names.map((t, i) => company(t, `S${i % 5}`)), trades: names.map((t, i) => trade(String(i), t, 'buy', 10, 100, '2026-01-01')),
    quotes: Object.fromEntries(names.map((t) => [t, quote(110)])),
  };
  assert.ok(healthCheck(input(wide)).score > narrow.score);
  assert.equal(healthCheck(input(blankPortfolio())).score, null);
  assert.equal(sliceBy(input(wide).positions, (p) => p.sector).length, 5);
});

test('one-day and one-week returns start from the close before', () => {
  const series = performanceSeries([['2026-12-14', 100], ['2026-12-15', 110], ['2026-12-21', 120], ['2026-12-22', 126]].map(([date, value]) => ({ date, value })), []);
  close(periodReturn(series, '1d', T).twr, 0.05, 1e-9);
  assert.equal(periodReturn(series, '1w', T).from, '2026-12-15');
});

test('tables sort by several keys and keep unknown values last', () => {
  const rows = [{ n: 'b', v: 1 }, { n: 'a', v: 2 }, { n: 'c', v: null }, { n: 'd', v: 2 }];
  const by = (sort) => sortRows(rows, sort, (r, k) => r[k]).map((r) => r.n).join('');
  assert.equal(by([{ key: 'v', dir: 'desc' }]), 'adbc');
  assert.equal(by([{ key: 'v', dir: 'asc' }]), 'badc');
  assert.equal(by([{ key: 'v', dir: 'desc' }, { key: 'n', dir: 'asc' }]), 'dabc');
  assert.equal(by([{ key: 'n', dir: 'desc' }]), 'abcd');
  assert.deepEqual(toggleSort([{ key: 'v', dir: 'desc' }], 'v'), [{ key: 'v', dir: 'asc' }]);
  assert.deepEqual(toggleSort([{ key: 'v', dir: 'desc' }], 'n', true).map((s) => s.key), ['v', 'n']);
});
