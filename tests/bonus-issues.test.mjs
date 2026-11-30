import test from 'node:test';
import assert from 'node:assert/strict';
import { pendingBonuses } from '../lib/bonus-issues.ts';
import { blankPortfolio } from '../lib/portfolio.ts';

const company = (ticker) => ({ ticker, name: ticker, sector: 'X', target: 0, approved: false, screenDate: '', note: '' });
const ledger = () => {
  const p = blankPortfolio();
  p.companies.push(company('AAAA'));
  p.trades.push({ id: 'b1', ticker: 'AAAA', kind: 'buy', date: '2026-01-10', shares: 520, price: 100, fees: 0, month: '', note: '' });
  return p;
};
const bonus = (over = {}) => ({ ticker: 'AAAA', announcedOn: '2026-11-10', period: '', details: '10(B)', kind: 'bonus', percent: 10, perShareRs: null, bookClosureStart: '2026-12-08', bookClosureEnd: '2026-12-10', ...over });

test('an announced bonus on a held stock needs recording, with whole extra shares', () => {
  const [b] = pendingBonuses(ledger(), [bonus()], '2026-11-30');
  assert.equal(b.ticker, 'AAAA');
  assert.equal(b.extraShares, 52);
  assert.equal(b.oldShares, 100);
  assert.equal(b.newShares, 110);
});

test('cash payouts, unheld stocks and old bonuses are ignored', () => {
  const p = ledger();
  assert.equal(pendingBonuses(p, [bonus({ kind: 'cash' })], '2026-11-30').length, 0);
  assert.equal(pendingBonuses(p, [bonus({ ticker: 'ZZZZ' })], '2026-11-30').length, 0);
  assert.equal(pendingBonuses(p, [bonus({ bookClosureStart: '2026-03-01', bookClosureEnd: '2026-03-03' })], '2026-11-30').length, 0);
});

test('a split already in the ledger for the same ratio hides it', () => {
  const p = ledger();
  p.stockSplits = [{ id: 's1', ticker: 'AAAA', date: '2026-12-12', oldShares: 10, newShares: 11, note: '' }];
  assert.equal(pendingBonuses(p, [bonus()], '2026-11-30').length, 0);
});
