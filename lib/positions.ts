// Every open holding of every asset class as one flat list, so allocation, rebalancing, attribution and the health
// check all read the same rows. Pure. A value or cost that is not known is null, never zero.
import type { AssetClassKey } from './account-overview.ts';
import { valueAsset, type Asset } from './assets.ts';
import type { InsightOptions } from './insights.ts';
import { holdings, round, type DisplayPart } from './portfolio.ts';

export type Position = {
  /** Ticker for a stock, asset id for anything else. */
  key: string;
  name: string;
  classKey: AssetClassKey;
  ticker?: string;
  sector?: string;
  /** What its price moves with. */
  exposure: Exposure;
  value: number | null;
  cost: number | null;
  gain: number | null;
  /** Stocks only. */
  shares?: number;
  price?: number | null;
  priceDate?: string | null;
  asset?: Asset;
};
export type Exposure = 'PKR' | 'USD' | 'AED' | 'SAR' | 'METAL';
export const EXPOSURE_LABELS: Record<Exposure, string> = {
  PKR: 'Pakistan, rupee',
  USD: 'US dollar',
  AED: 'UAE dirham',
  SAR: 'Saudi riyal',
  METAL: 'Global metals, priced in dollars',
};

/** Open holdings, largest first. A stock held in several portfolios is one row. */
export function accountPositions(parts: DisplayPart[], asOf: string, o: InsightOptions = {}): Position[] {
  const stocks = new Map<string, Position>();
  const rest: Position[] = [];
  const add = (a: number | null, b: number | null) => (a === null || b === null ? null : round(a + b));
  for (const part of parts) {
    for (const h of holdings(part.portfolio)) {
      if (h.shares <= 0) continue;
      const before = stocks.get(h.ticker);
      stocks.set(h.ticker, {
        key: h.ticker, ticker: h.ticker, name: h.name, sector: h.sector || 'Others', classKey: 'stocks', exposure: 'PKR',
        value: before ? add(before.value, h.value) : h.value,
        cost: before ? add(before.cost, h.cost) : h.cost,
        gain: before ? add(before.gain, h.gain) : h.gain,
        shares: (before?.shares ?? 0) + h.shares,
        price: h.quote?.price ?? before?.price ?? null,
        priceDate: h.quote?.date ?? before?.priceDate ?? null,
      });
    }
    for (const asset of part.portfolio.assets ?? []) {
      const v = valueAsset(asset, o.metalRates ?? [], asOf, o.fundNavs ?? [], o.planNavs ?? [], o.fxRates ?? []);
      if (!v.open) continue;
      rest.push({
        key: asset.id, name: asset.name, classKey: v.classKey, asset, value: v.value, cost: v.cost, gain: v.gain,
        exposure: asset.kind === 'currency' ? asset.currency : asset.kind === 'metal' ? 'METAL' : 'PKR',
      });
    }
  }
  return [...stocks.values(), ...rest].sort((a, b) => (b.value ?? -1) - (a.value ?? -1));
}

export type Slice = { key: string; label: string; value: number; share: number };

/** Adds positions up by a label, largest first. Unpriced positions are left out. */
export function sliceBy(rows: Position[], keyOf: (p: Position) => string, labelOf: (key: string) => string = (k) => k): Slice[] {
  const sums = new Map<string, number>();
  let total = 0;
  for (const p of rows) {
    if (p.value === null || p.value <= 0) continue;
    const key = keyOf(p);
    sums.set(key, (sums.get(key) ?? 0) + p.value);
    total += p.value;
  }
  return [...sums.entries()]
    .map(([key, value]) => ({ key, label: labelOf(key), value: round(value), share: total > 0 ? (value / total) * 100 : 0 }))
    .sort((a, b) => b.value - a.value);
}
