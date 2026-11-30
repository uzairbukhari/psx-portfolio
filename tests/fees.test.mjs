import test from 'node:test';
import assert from 'node:assert/strict';
import { estimateFees, feesFromNet, cleanProfile, DEFAULT_FEE_PROFILE } from '../lib/fees.ts';

test('estimate adds commission, sales tax, CDC and levies', () => {
  const e = estimateFees(1000, 100);
  assert.equal(e.commission, 150);
  assert.equal(e.salesTax, 22.5);
  assert.equal(e.cdc, 5);
  assert.equal(e.levies, 30);
  assert.equal(e.total, 207.5);
});

test('minimum commission per share applies to cheap shares', () => {
  const e = estimateFees(10000, 2);
  assert.equal(e.commission, 500); // 0.05 x 10000 beats 0.15% of 20000 (30)
});

test('not a real trade gives null', () => {
  assert.equal(estimateFees(0, 100), null);
  assert.equal(estimateFees(10, NaN), null);
  assert.equal(estimateFees(10, -1), null);
});

test('fees from net cash for a buy and a sell, never negative', () => {
  assert.equal(feesFromNet(100, 50, 5020, 'buy'), 20);
  assert.equal(feesFromNet(100, 50, 4980, 'sell'), 20);
  assert.equal(feesFromNet(100, 50, 4900, 'buy'), null);
});

test('clean profile falls back per field', () => {
  assert.deepEqual(cleanProfile({ commissionPct: -1, cdcPerShare: 0.01 }), { ...DEFAULT_FEE_PROFILE, cdcPerShare: 0.01 });
  assert.deepEqual(cleanProfile(null), DEFAULT_FEE_PROFILE);
});
