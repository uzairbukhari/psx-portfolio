// Bonus shares announced by companies you hold. A bonus is recorded in the ledger as a split (shares go up, cost stays),
// so this only finds announcements that still need recording: it never changes the ledger. Pure and shared-safe.
import type { PayoutAnnouncement } from './psx-payouts.ts';
import { historicalEntitlement } from './psx-calendar.ts';
import { sharesHeldOn, type Portfolio } from './portfolio.ts';
import { splitKey } from './import-splits.ts';

export type PendingBonus = {
  key: string;
  ticker: string;
  percent: number;
  bookClosureStart: string;
  bookClosureEnd: string;
  /** Shares held on the last qualifying day. */
  shares: number;
  /** Whole extra shares expected (fractions are usually paid out in cash). */
  extraShares: number;
  /** The split to record once the shares arrive: oldShares become newShares. */
  oldShares: number;
  newShares: number;
};

/** Bonus announcements (still open or closed within `lookbackDays`) that the ledger has no matching split for. */
export function pendingBonuses(p: Portfolio, announcements: PayoutAnnouncement[], asOf: string, lookbackDays = 60): PendingBonus[] {
  const from = new Date(Date.parse(asOf + 'T00:00:00Z') - lookbackDays * 86_400_000).toISOString().slice(0, 10);
  const latest = new Map<string, PayoutAnnouncement>();
  for (const a of announcements) {
    if (a.kind !== 'bonus' || a.percent === null || !(a.percent > 0) || a.bookClosureEnd < from) continue;
    const k = `${a.ticker}|${a.bookClosureStart}`;
    const cur = latest.get(k);
    if (!cur || a.announcedOn > cur.announcedOn) latest.set(k, a);
  }
  const out: PendingBonus[] = [];
  for (const a of latest.values()) {
    let shares = 0;
    try {
      shares = sharesHeldOn(p, a.ticker, historicalEntitlement(a.bookClosureStart).date);
    } catch {
      shares = 0;
    }
    if (shares <= 0) continue;
    const oldShares = 100;
    const newShares = Math.round((100 + a.percent!) * 1000) / 1000;
    const recorded = (p.stockSplits ?? []).some(
      (s) => s.ticker === a.ticker && Math.abs(Date.parse(s.date) - Date.parse(a.bookClosureEnd)) <= 45 * 86_400_000 && s.newShares * oldShares === s.oldShares * newShares,
    );
    if (recorded) continue;
    out.push({
      key: splitKey(a.ticker, a.bookClosureEnd, oldShares, newShares), ticker: a.ticker, percent: a.percent!, bookClosureStart: a.bookClosureStart,
      bookClosureEnd: a.bookClosureEnd, shares, extraShares: Math.floor((shares * a.percent!) / 100), oldShares, newShares,
    });
  }
  return out.sort((x, y) => x.bookClosureEnd.localeCompare(y.bookClosureEnd) || x.ticker.localeCompare(y.ticker));
}
