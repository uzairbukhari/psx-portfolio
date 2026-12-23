// Open purchase lots of one stock, oldest first, with sales taken from the oldest lot (first in, first out). The ledger
// itself uses average cost for every gain and tax figure; lots are for reading how the position was built.
import { DISPLAY_PARTS, type Portfolio } from './portfolio.ts';

export type Lot = {
  id: string;
  date: string;
  kind: 'buy' | 'opening' | 'adjustment';
  /** Shares bought, in today's share count (splits applied). */
  bought: number;
  /** Shares still held from this lot. */
  remaining: number;
  /** Cost per share with fees, in today's share count; null when it was never recorded. */
  unitCost: number | null;
  days: number;
  portfolio?: string;
};

const EPS = 1e-9;

export function openLots(p: Portfolio, ticker: string, asOf: string): Lot[] {
  const parts = p[DISPLAY_PARTS];
  if (parts)
    return parts
      .flatMap((part) => openLots(part.portfolio, ticker, asOf).map((l) => ({ ...l, id: `${part.id}::${l.id}`, portfolio: part.name })))
      .sort((a, b) => a.date.localeCompare(b.date));
  const events = [
    ...(p.stockSplits ?? []).filter((s) => s.ticker === ticker && !s.voided && s.date <= asOf).map((s) => ({ date: s.date, rank: 0, split: s, trade: null })),
    ...p.trades
      .filter((t) => t.ticker === ticker && !t.voided && t.date <= asOf)
      .map((t) => ({ date: t.date, rank: t.kind === 'opening' ? 1 : t.kind === 'sell' ? 3 : 2, split: null, trade: t })),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.rank - b.rank);
  let lots: Lot[] = [];
  const take = (count: number) => {
    let left = count;
    for (const lot of lots) {
      const used = Math.min(lot.remaining, left);
      lot.remaining -= used;
      left -= used;
      if (left <= EPS) break;
    }
    lots = lots.filter((l) => l.remaining > EPS);
  };
  for (const { split, trade } of events) {
    if (split) {
      const ratio = split.newShares / split.oldShares;
      for (const l of lots) {
        l.bought *= ratio;
        l.remaining *= ratio;
        if (l.unitCost !== null) l.unitCost /= ratio;
      }
    } else if (trade) {
      if (trade.kind === 'sell') take(trade.shares);
      else if (trade.shares < 0) take(-trade.shares);
      else
        lots.push({
          id: trade.id, date: trade.date, kind: trade.kind, bought: trade.shares, remaining: trade.shares,
          unitCost: trade.price === null ? null : trade.price + trade.fees / trade.shares,
          days: Math.round((Date.parse(asOf) - Date.parse(trade.date)) / 86_400_000),
        });
    }
  }
  return lots;
}
