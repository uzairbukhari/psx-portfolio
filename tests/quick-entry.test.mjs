import test from 'node:test';
import assert from 'node:assert/strict';
import { parseBulk, parseQuickLine, quickDate, quickNumber, describeQuick } from '../lib/quick-entry.ts';

const T = '2026-12-22';
const row = (line) => {
  const r = parseQuickLine(line, T);
  assert.ok(r.ok, `${line}: ${r.error}`);
  return r.row;
};

test('typed trades read shares, symbol, price, date and fees in any order', () => {
  assert.deepEqual(row('buy 100 mebl @ 320'), { type: 'buy', ticker: 'MEBL', date: T, shares: 100, price: 320, fees: 0, note: '' });
  assert.deepEqual(row('sold MEBL 1,250 shares at Rs 345.5 on 1 dec fees 120 note half out'), {
    type: 'sell', ticker: 'MEBL', date: '2026-12-01', shares: 1250, price: 345.5, fees: 120, note: 'half out',
  });
  assert.equal(row('buy 10 LUCK 900 yesterday').date, '2026-12-21');
  assert.equal(row('opening 50 OGDC').price, null);
});

test('dividends, splits and cash moves', () => {
  assert.deepEqual([row('div MEBL 7.5').ticker, row('div MEBL 7.5').price], ['MEBL', 7.5]);
  assert.deepEqual([row('split SYS 1:5').shares, row('split SYS 1:5').price], [1, 5]);
  assert.equal(row('deposit 50k').price, 50000);
  assert.equal(row('cash out 2,000').type, 'withdraw');
});

test('bad lines say what is missing', () => {
  for (const [line, re] of [
    ['hello', /Start with/],
    ['buy 100 @ 5', /symbol/],
    ['buy 100 MEBL', /price/],
    ['buy 1.5 MEBL 300', /whole number/],
    ['buy 10 MEBL 300 2027-01-01', /future/],
    ['split SYS 5:4', /old:new/],
  ]) {
    const r = parseQuickLine(line, T);
    assert.equal(r.ok, false, line);
    assert.match(r.error, re);
  }
});

test('dates are day first and a month without a year is never in the future', () => {
  assert.equal(quickDate('03/02/2026', T), '2026-02-03');
  assert.equal(quickDate('31/02/2026', T), null);
  assert.equal(quickDate('25 dec', T), '2025-12-25');
  assert.equal(quickNumber('2lakh'), 200000);
  assert.equal(quickNumber('abc'), null);
});

test('a pasted table maps its columns by header, keeps line numbers and reports each bad row', () => {
  const out = parseBulk('Date,Type,Symbol,Qty,Rate,Commission\n2026-11-02,Buy,MEBL,"1,000",310.25,150\n\n2026-11-03,Hold,MEBL,1,1,0\nbad,Sell,MEBL,1,1,0', T);
  assert.deepEqual(out.map((l) => [l.line, l.result.ok]), [[2, true], [4, false], [5, false]]);
  assert.equal(out[0].result.row.shares, 1000);
  assert.equal(out[0].result.row.fees, 150);
  assert.equal(parseBulk('buy 1 MEBL 300\nsell 1 MEBL 310', T).filter((l) => l.result.ok).length, 2);
});

test('rows read back in words', () => {
  assert.equal(describeQuick(row('buy 100 MEBL 320')), 'Buy 100 MEBL at Rs 320 on 2026-12-22');
});
