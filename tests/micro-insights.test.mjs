import test from 'node:test';
import assert from 'node:assert/strict';
import { microInsights } from '../lib/micro-insights.ts';

const fmt = (n) => `Rs ${Math.round(n).toLocaleString('en-US')}`;
const quiet = { asOf: '2026-11-30', fmt, week: null, announced: [], concentration: { largest: null, limitPercent: 20 }, sip: null, drift: [], bonuses: [], tax: null };
const row = (over = {}) => ({ ticker: 'MEBL', month: '2026-12', bookClosureStart: '2026-12-04', bookClosureEnd: '2026-12-05', perShare: 8, shares: 100, gross: 800, net: 680, status: 'announced', confidence: 'high', basis: '', ...over });

test('a quiet account gives no insights', () => {
  assert.deepEqual(microInsights(quiet), []);
});

test('week change fires at 0.5% and splits money added from prices', () => {
  const small = microInsights({ ...quiet, week: { delta: 400, added: 0, fromPrices: 400, base: 100000 } });
  assert.equal(small.length, 0);
  const [i] = microInsights({ ...quiet, week: { delta: 61200, added: 23700, fromPrices: 37500, base: 5000000 } });
  assert.equal(i.rule, 'week_change');
  assert.match(i.text, /rose Rs 61,200 this week: Rs 23,700 you added and Rs 37,500 from prices/);
});

test('upcoming payouts count holdings within 14 days', () => {
  const i = microInsights({ ...quiet, announced: [row(), row({ ticker: 'OGDC', net: 100 })] }).find((x) => x.rule === 'upcoming_payouts');
    assert.match(i.text, /2 holdings pay in the next 14 days, about Rs 780 after tax/);
  assert.equal(microInsights({ ...quiet, announced: [row({ bookClosureStart: '2027-02-01', bookClosureEnd: '2027-02-02' })] }).length, 0);
});

test('buy-by appears in the last week before the cutoff and expires after it', () => {
  const near = microInsights({ ...quiet, asOf: '2026-12-01', announced: [row()] });
  assert.ok(near.some((i) => i.rule === 'buy_by' && /MEBL pays Rs 8/.test(i.text)));
  const after = microInsights({ ...quiet, asOf: '2026-12-04', announced: [row()] });
  assert.ok(!after.some((i) => i.rule === 'buy_by'));
});

test('concentration only above the limit; sip due only after the 10th with budget unspent', () => {
  assert.equal(microInsights({ ...quiet, concentration: { largest: { name: 'MEBL', share: 18 }, limitPercent: 20 } }).length, 0);
  assert.equal(microInsights({ ...quiet, concentration: { largest: { name: 'MEBL', share: 31.4 }, limitPercent: 20 } })[0].rule, 'concentration');
  assert.equal(microInsights({ ...quiet, asOf: '2026-11-05', sip: { budget: 100000, invested: 0 } }).length, 0);
  assert.equal(microInsights({ ...quiet, sip: { budget: 100000, invested: 0 } })[0].rule, 'sip_due');
  assert.equal(microInsights({ ...quiet, sip: { budget: 100000, invested: 5000 } }).length, 0);
});

test('order is by priority then key, dismissed keys are removed, sentences never carry NaN', () => {
  const ctx = { ...quiet, week: { delta: 61200, added: 0, fromPrices: 61200, base: 1000000 }, announced: [row()], concentration: { largest: { name: 'MEBL', share: 40 }, limitPercent: 20 }, sip: { budget: 1, invested: 0 } };
  const all = microInsights(ctx);
  assert.deepEqual(all.map((i) => i.rule), ['week_change', 'buy_by', 'sip_due', 'upcoming_payouts', 'concentration']);
  assert.ok(all.every((i) => !/NaN|null|undefined/.test(i.text)));
  const rest = microInsights(ctx, new Set([all[0].key]));
  assert.equal(rest[0].rule, 'buy_by');
  assert.equal(microInsights({ ...ctx, week: { delta: NaN, added: 0, fromPrices: 0, base: 1 } }).some((i) => i.rule === 'week_change'), false);
});

test('drift needs a 10 point gap and names the worst class', () => {
  assert.equal(microInsights({ ...quiet, drift: [{ label: 'Gold', share: 45, target: 40 }] }).length, 0);
  const [i] = microInsights({ ...quiet, drift: [{ label: 'Stocks', share: 30, target: 40 }, { label: 'Gold', share: 65, target: 40 }] });
  assert.equal(i.rule, 'drift');
  assert.match(i.text, /Gold is 65% of your money, 25 points over its 40% target/);
});

test('a bonus announcement names the company and the extra shares', () => {
  const [i] = microInsights({ ...quiet, bonuses: [{ ticker: 'AAAA', percent: 10, extraShares: 52, bookClosureEnd: '2026-12-10' }] });
  assert.equal(i.rule, 'bonus');
  assert.match(i.text, /AAAA announced a 10% bonus: about 52 extra shares/);
});

test('tax year end shows only in May and June with realised gains', () => {
  const tax = { taxYear: '2025-26', netTaxableGain: 36400, estimatedTax: 5460 };
  assert.equal(microInsights({ ...quiet, tax }).length, 0);
  const [i] = microInsights({ ...quiet, asOf: '2026-05-20', tax });
  assert.equal(i.rule, 'tax_year_end');
  assert.match(i.text, /Rs 36,400 realised gains so far in tax year 2025-26; estimated tax Rs 5,460/);
  assert.equal(microInsights({ ...quiet, asOf: '2026-05-20', tax: { ...tax, netTaxableGain: 0 } }).length, 0);
  assert.equal(microInsights({ ...quiet, asOf: '2026-05-20', tax: { ...tax, estimatedTax: null } })[0].text.includes('estimated'), false);
});
