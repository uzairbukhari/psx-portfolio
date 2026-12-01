import test from 'node:test';
import assert from 'node:assert/strict';
import { cashBalance, validateCash } from '../lib/cash.ts';
import { valueAsset } from '../lib/assets.ts';

const acct = (entries) => ({ id: 'c', kind: 'cash', name: 'Bank', heldAt: 'bank', note: '', entries });
const e = (id, date, type, amount, extra = {}) => ({ id, date, type, amount, note: '', ...extra });

test('balance follows entries up to a date and skips voided ones', () => {
  const a = acct([e('1', '2026-01-01', 'opening', 1000), e('2', '2026-02-01', 'deposit', 500), e('3', '2026-03-01', 'withdraw', 300), e('4', '2026-03-02', 'deposit', 99, { voided: true })]);
  assert.equal(cashBalance(a), 1200);
  assert.equal(cashBalance(a, '2026-01-15'), 1000);
  assert.equal(cashBalance(a, '2025-12-31'), 0);
});

test('a withdrawal larger than the balance is refused', () => {
  const a = acct([e('1', '2026-01-01', 'opening', 100), e('2', '2026-01-02', 'withdraw', 101)]);
  assert.throws(() => cashBalance(a));
  assert.throws(() => validateCash(a, '2026-06-01'));
});

test('validation rejects future dates, bad amounts and duplicate ids', () => {
  assert.throws(() => validateCash(acct([e('1', '2027-01-01', 'opening', 1)]), '2026-06-01'));
  assert.throws(() => validateCash(acct([e('1', '2026-01-01', 'opening', 0)]), '2026-06-01'));
  assert.throws(() => validateCash(acct([e('1', '2026-01-01', 'opening', 1), e('1', '2026-01-02', 'deposit', 1)]), '2026-06-01'));
  assert.doesNotThrow(() => validateCash(acct([e('1', '2026-01-01', 'opening', 1)]), '2026-06-01'));
});

test('cash is valued at its balance with no gain and no investment flows', () => {
  const a = acct([e('1', '2026-01-01', 'opening', 1000), e('2', '2026-02-01', 'deposit', 500)]);
  const v = valueAsset(a, [], '2026-06-01', [], [], []);
  assert.equal(v.classKey, 'cash');
  assert.equal(v.value, 1500);
  assert.equal(v.gain, 0);
  assert.deepEqual(v.flows, []);
});
