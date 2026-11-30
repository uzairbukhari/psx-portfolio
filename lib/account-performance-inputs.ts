// Small helpers that decide which holdings the performance views load history for. Pure.
import type { DisplayPart } from './portfolio.ts';

/** Stock tickers ever traded (open or sold out) other than the ones with an unknown cost. */
export function heldStockTickers(parts: DisplayPart[], skip: ReadonlySet<string>): string[] {
  const out = new Set<string>();
  for (const part of parts)
    for (const t of part.portfolio.trades) if (!t.voided && !skip.has(t.ticker)) out.add(t.ticker);
  return [...out].sort();
}

/** The earliest dated ledger entry of any kind, or null. */
export function firstLedgerDate(parts: DisplayPart[]): string | null {
  let first: string | null = null;
  const see = (d: string | undefined) => {
    if (d && /^\d{4}-\d{2}-\d{2}$/.test(d) && (first === null || d < first)) first = d;
  };
  for (const part of parts) {
    for (const t of part.portfolio.trades) if (!t.voided) see(t.date);
    for (const a of part.portfolio.assets ?? []) for (const e of a.entries) if (!(e as { voided?: boolean }).voided) see(e.date);
  }
  return first;
}

/** MUFAP ids of the counted funds, so only their price history is fetched. */
export function fundAssetIds(parts: DisplayPart[], counted: ReadonlySet<string>): string[] {
  const out = new Set<string>();
  for (const part of parts)
    for (const a of part.portfolio.assets ?? []) if (a.kind === 'fund' && counted.has(a.id)) out.add(a.mufapId);
  return [...out].sort();
}
