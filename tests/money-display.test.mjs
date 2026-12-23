import test from 'node:test';
import assert from 'node:assert/strict';
import { MASK, setMoneyDisplay, showQty, showText, currencySign } from '../lib/money-display.ts';
import { money, moneyPkr, moneyPrice, moneyShort } from '../lib/portfolio.ts';
import { compact } from '../lib/chart-kit.ts';

const reset = () => setMoneyDisplay({ currency: 'PKR', rate: 1, hidden: false });

test('rupees are the default and unchanged', () => {
  reset();
  assert.equal(money(3240.4), moneyPkr(3240.4));
  assert.equal(moneyShort(25000.75), moneyPkr(25001));
  assert.equal(money(null), 'Unknown');
});

test('another currency converts at the rate given; stored text stays in rupees', () => {
  setMoneyDisplay({ currency: 'USD', rate: 280, hidden: false });
  assert.equal(money(28000), '$100.00');
  assert.equal(compact(2_800_000), '10K');
  assert.equal(currencySign(), '$');
  assert.match(moneyPkr(28000), /28,000/);
  setMoneyDisplay({ currency: 'USD', rate: 0, hidden: false });
  assert.equal(money(28000), moneyPkr(28000), 'no rate falls back to rupees');
  reset();
});

test('hiding masks amounts and share counts but not public prices', () => {
  setMoneyDisplay({ currency: 'PKR', rate: 1, hidden: true });
  assert.equal(money(5), MASK);
  assert.equal(showQty(5), MASK);
  assert.equal(compact(5000), MASK);
  assert.equal(moneyPrice(5), moneyPkr(5));
  assert.equal(money(null), 'Unknown');
  assert.equal(showText('Rs 3,300.50 gross, 2 payouts'), `${MASK} gross, 2 payouts`);
  reset();
  assert.equal(showText('Rs 5'), 'Rs 5');
  assert.equal(showQty(1234.5), '1,234.5');
});
