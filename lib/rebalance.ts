// Target allocation and the trades that close the gap. Pure: values in rupees, targets in percent. A person sets one
// target mix (account-wide, kept inside the encrypted portfolio); the page applies it to whatever is on screen.
import { DEFAULT_BAND, type AllocationTargets } from './allocation-targets.ts';
import { DEFAULT_FEE_PROFILE, estimateFees, type FeeProfile } from './fees.ts';

/** Smaller trades than this are not worth the fees. */
export const MIN_TRADE = 1000;

export const TARGET_PRESETS: { key: string; label: string; hint: string; classes: AllocationTargets['classes'] }[] = [
  { key: 'growth', label: 'Growth', hint: 'Mostly shares, for ten years or more', classes: { stocks: 65, funds: 15, gold: 10, currency: 5, cash: 5 } },
  { key: 'balanced', label: 'Balanced', hint: 'Shares steadied by funds and gold', classes: { stocks: 45, funds: 25, gold: 15, currency: 5, cash: 10 } },
  { key: 'careful', label: 'Careful', hint: 'Smaller swings, more cash and funds', classes: { stocks: 25, funds: 40, gold: 15, currency: 5, cash: 15 } },
];

const sum = (values: number[]) => values.reduce((n, v) => n + v, 0);
const cents = (n: number) => Math.round(n * 100) / 100;

/** Whole-number shares of a list that add up to exactly 100. */
export function evenPercents(values: { key: string; value: number }[]): Record<string, number> {
  const total = sum(values.map((v) => v.value));
  if (!(total > 0)) return {};
  const rows = values.map((v) => ({ key: v.key, exact: (v.value / total) * 100 }));
  const out = Object.fromEntries(rows.map((r) => [r.key, Math.floor(r.exact)]));
  let left = 100 - sum(Object.values(out));
  for (const r of [...rows].sort((a, b) => (b.exact % 1) - (a.exact % 1))) {
    if (left <= 0) break;
    out[r.key] += 1;
    left -= 1;
  }
  return out;
}

export type RebalanceItem = {
  key: string;
  label: string;
  value: number;
  target: number;
  /** A stock: trades are in whole shares at this price. */
  price?: number | null;
  shares?: number;
  average?: number | null;
};
export type RebalanceRow = {
  key: string;
  label: string;
  value: number;
  share: number;
  target: number;
  /** Share minus target, in percentage points. */
  drift: number;
  off: boolean;
  /** Positive to buy, negative to sell, in rupees. */
  trade: number;
  /** Whole shares behind `trade`, for stocks with a price. */
  tradeShares: number | null;
  fees: number;
  /** Gain this sale would realise at average cost; null when the cost is unknown. */
  realised: number | null;
  after: number;
  afterShare: number;
};
export type RebalancePlan = {
  rows: RebalanceRow[];
  total: number;
  buys: number;
  sells: number;
  fees: number;
  /** Estimated capital gains tax on the sales, or null when a cost or the filer status is unknown. */
  tax: number | null;
  /** New money (plus sale proceeds) left after the buys. */
  leftover: number;
  /** Largest drift in points. */
  maxDrift: number;
  balanced: boolean;
};

/**
 * The trades that move `items` to their targets. `cash` is money to add (or, negative, to take out). With `sell`
 * false nothing is sold: the new money goes to whatever is under target, in proportion to each gap.
 */
export function rebalance(
  items: RebalanceItem[],
  options: { cash?: number; sell?: boolean; band?: number; taxRate?: number | null; feeProfile?: FeeProfile } = {},
): RebalancePlan {
  const { cash = 0, sell = true, band = DEFAULT_BAND, taxRate = null, feeProfile = DEFAULT_FEE_PROFILE } = options;
  const total = sum(items.map((i) => i.value));
  const after = Math.max(0, total + cash);
  const gaps = items.map((i) => (i.target / 100) * after - i.value);
  const under = sum(gaps.map((g) => Math.max(0, g)));
  const over = sum(gaps.map((g) => Math.max(0, -g)));
  const wanted = gaps.map((g) => {
    if (sell) return g;
    if (cash >= 0) return under > 0 ? (cash * Math.max(0, g)) / under : 0;
    return over > 0 ? (cash * Math.max(0, -g)) / over : 0;
  });
  const rows = items.map((item, i): RebalanceRow => {
    let trade = wanted[i];
    let tradeShares: number | null = null;
    let fees = 0;
    let realised: number | null = 0;
    if (Math.abs(trade) < MIN_TRADE && !(item.target === 0 && sell && trade < 0)) trade = 0;
    if (item.price !== undefined) {
      if (item.price && item.price > 0) {
        // Buys round down so the money is enough; sales round down so no more is sold than needed.
        const count = Math.min(Math.floor(Math.abs(trade) / item.price + 1e-9), trade < 0 ? Math.floor(item.shares ?? 0) : Infinity);
        tradeShares = trade < 0 ? -count : count;
        if (item.target === 0 && trade < 0 && sell && item.shares) tradeShares = -item.shares;
        trade = tradeShares * item.price;
        fees = tradeShares ? (estimateFees(Math.abs(tradeShares), item.price, feeProfile)?.total ?? 0) : 0;
        if (tradeShares < 0) realised = item.average == null ? null : -tradeShares * (item.price - item.average) - fees;
      } else trade = 0;
    }
    const share = total > 0 ? (item.value / total) * 100 : 0;
    const drift = share - item.target;
    return {
      key: item.key, label: item.label, value: item.value, share, target: item.target, drift, off: Math.abs(drift) > band + 1e-9,
      trade: cents(trade), tradeShares, fees, realised, after: cents(item.value + trade), afterShare: 0,
    };
  });
  const afterTotal = sum(rows.map((r) => r.after));
  for (const r of rows) r.afterShare = afterTotal > 0 ? (r.after / afterTotal) * 100 : 0;
  const buys = sum(rows.map((r) => Math.max(0, r.trade)));
  const sells = sum(rows.map((r) => Math.max(0, -r.trade)));
  const fees = sum(rows.map((r) => r.fees));
  const sales = rows.filter((r) => r.trade < 0);
  const gain = sales.some((r) => r.realised === null) ? null : sum(sales.map((r) => r.realised!));
  return {
    rows, total: cents(total), buys: cents(buys), sells: cents(sells), fees: cents(fees),
    tax: !sales.length ? 0 : gain === null || taxRate === null ? null : cents(Math.max(0, gain) * taxRate),
    leftover: cents(sells + cash - buys),
    maxDrift: Math.max(0, ...rows.map((r) => Math.abs(r.drift))),
    balanced: !rows.some((r) => r.off),
  };
}
