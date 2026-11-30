// What the holdings are likely to pay over the next 12 months, and when. Pure and shared-safe: the caller passes
// holdings, the shared payout announcements, resolved face values, today and the tax rate. Nothing here is a promise:
// announced rows come from a PSX book closure still ahead, projected rows repeat the last 12 months of payouts.
import type { PayoutAnnouncement } from './psx-payouts.ts';
import { estimatePaymentDate } from './dividend-auto.ts';
import { historicalEntitlement } from './psx-calendar.ts';

export type ForecastRow = {
  ticker: string;
  /** YYYY-MM the money is expected (book closure end plus the usual lag). */
  month: string;
  bookClosureStart: string;
  bookClosureEnd: string;
  perShare: number;
  shares: number;
  gross: number;
  net: number;
  status: 'announced' | 'projected';
  confidence: 'high' | 'medium' | 'low';
  /** Plain-language reason, e.g. "Same as the payout that closed 2026-03-12". */
  basis: string;
};

export type FundForecastInput = { id: string; name: string; units: number; payouts: { date: string; perUnit: number }[] };

export type IncomeForecast = {
  rows: ForecastRow[];
  total: { gross: number; net: number; announcedNet: number };
  /** Net amount per expected month (12 entries starting at the month of `asOf`). */
  months: { month: string; announced: number; projected: number }[];
  /** Tickers left out, each with the reason. */
  excluded: { ticker: string; reason: string }[];
};

type Input = {
  holdings: { ticker: string; shares: number }[];
  announcements: PayoutAnnouncement[];
  /** Confirmed face value per ticker (null or missing = unknown). */
  faceValues: Record<string, number | null | undefined>;
  asOf: string;
  /** Dividend withholding rate, 0 to 1 (filer 0.15, non-filer 0.3). */
  taxRate: number;
  funds?: FundForecastInput[];
};

const round = (n: number) => Math.round(n * 100) / 100;
const DAY = 86_400_000;
const days = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / DAY);

export function addMonths(date: string, n: number): string {
  const d = new Date(date + 'T00:00:00Z');
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + n);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.toISOString().slice(0, 10);
}

function perShareOf(a: PayoutAnnouncement, faceValue: number | null | undefined): number | null {
  if (a.perShareRs !== null) return a.perShareRs > 0 ? a.perShareRs : null;
  if (a.percent === null || faceValue == null) return null;
  const v = round((a.percent / 100) * faceValue);
  return v > 0 ? v : null;
}

/** The latest announcement per (ticker, book closure start): amended payouts replace earlier ones. */
function latestPerClosure(list: PayoutAnnouncement[]): PayoutAnnouncement[] {
  const best = new Map<string, PayoutAnnouncement>();
  for (const a of list) {
    const key = `${a.ticker}|${a.bookClosureStart}`;
    const cur = best.get(key);
    if (!cur || a.announcedOn > cur.announcedOn) best.set(key, a);
  }
  return [...best.values()];
}

export function incomeForecast(input: Input): IncomeForecast {
  const { asOf, taxRate } = input;
  const horizon = addMonths(asOf, 12);
  const held = new Map(input.holdings.filter((h) => h.shares > 0).map((h) => [h.ticker, h.shares]));
  const cash = latestPerClosure(input.announcements.filter((a) => a.kind === 'cash' && held.has(a.ticker)));
  const rows: ForecastRow[] = [];
  const excluded: { ticker: string; reason: string }[] = [];
  const skip = (ticker: string, reason: string) => {
    if (!excluded.some((e) => e.ticker === ticker && e.reason === reason)) excluded.push({ ticker, reason });
  };
  const add = (r: Omit<ForecastRow, 'month' | 'gross' | 'net' | 'bookClosureStart' | 'bookClosureEnd'> & { start: string; end: string }) => {
    const gross = round(r.perShare * r.shares);
    rows.push({
      ticker: r.ticker, month: estimatePaymentDate(r.end).slice(0, 7), bookClosureStart: r.start, bookClosureEnd: r.end,
      perShare: r.perShare, shares: r.shares, gross, net: round(gross * (1 - taxRate)), status: r.status, confidence: r.confidence, basis: r.basis,
    });
  };

  for (const ticker of held.keys()) {
    const shares = held.get(ticker)!;
    const mine = cash.filter((a) => a.ticker === ticker);

    // 1. Announced: the book closure has not ended yet.
    const announced = mine.filter((a) => a.bookClosureEnd >= asOf && a.bookClosureStart <= horizon);
    for (const a of announced) {
      const perShare = perShareOf(a, input.faceValues[ticker]);
      if (perShare === null) {
        skip(ticker, 'The payout is quoted as a percentage and the face value is not confirmed yet.');
        continue;
      }
      add({ ticker, start: a.bookClosureStart, end: a.bookClosureEnd, perShare, shares, status: 'announced', confidence: 'high', basis: `Announced by the company on ${a.announcedOn}` });
    }

    // 2. Projected: repeat each payout of the last 12 months one year later, unless that slot is already announced.
    const past = mine.filter((a) => a.bookClosureEnd < asOf && a.bookClosureStart >= addMonths(asOf, -12));
    for (const a of past) {
      const start = addMonths(a.bookClosureStart, 12);
      const end = addMonths(a.bookClosureEnd, 12);
      if (start > horizon || end < asOf) continue;
      if (announced.some((x) => Math.abs(days(x.bookClosureStart, start)) <= 45)) continue;
      const perShare = perShareOf(a, input.faceValues[ticker]);
      if (perShare === null) {
        skip(ticker, 'The payout is quoted as a percentage and the face value is not confirmed yet.');
        continue;
      }
      // Did it pay in the same slot the year before that, and did the amount hold?
      const before = mine.find((x) => Math.abs(days(x.bookClosureStart, addMonths(a.bookClosureStart, -12))) <= 45);
      const beforePer = before ? perShareOf(before, input.faceValues[ticker]) : null;
      let confidence: ForecastRow['confidence'] = before ? 'high' : 'medium';
      if (beforePer !== null && Math.abs(perShare - beforePer) / beforePer > 0.3) confidence = 'low';
      add({ ticker, start, end, perShare, shares, status: 'projected', confidence, basis: `Same as the payout that closed ${a.bookClosureEnd}${before ? ' and the year before' : ''}` });
    }
  }

  // Funds: the last 12 months of payouts per unit repeat on the same dates next year.
  for (const f of input.funds ?? []) {
    if (f.units <= 0) continue;
    for (const p of f.payouts.filter((x) => x.date < asOf && x.date >= addMonths(asOf, -12) && x.perUnit > 0)) {
      const next = addMonths(p.date, 12);
      if (next > horizon) continue;
      add({ ticker: f.name, start: next, end: next, perShare: p.perUnit, shares: f.units, status: 'projected', confidence: 'medium', basis: `Same as the fund payout of ${p.date}` });
    }
  }

  rows.sort((a, b) => a.bookClosureEnd.localeCompare(b.bookClosureEnd) || a.ticker.localeCompare(b.ticker));
  const first = asOf.slice(0, 7) + '-01';
  const months = Array.from({ length: 12 }, (_, i) => ({ month: addMonths(first, i).slice(0, 7), announced: 0, projected: 0 }));
  for (const r of rows) {
    const slot = months.find((m) => m.month === r.month);
    if (slot) slot[r.status] = round(slot[r.status] + r.net);
  }
  const inWindow = rows.filter((r) => months.some((m) => m.month === r.month));
  const sum = (list: ForecastRow[], k: 'gross' | 'net') => round(list.reduce((n, r) => n + r[k], 0));
  return {
    rows: inWindow,
    total: { gross: sum(inWindow, 'gross'), net: sum(inWindow, 'net'), announcedNet: sum(inWindow.filter((r) => r.status === 'announced'), 'net') },
    months,
    excluded,
  };
}

/** Last day to buy and still be entitled to an announced payout (T+1 cash settlement, T+2 before). */
export const buyByDate = (bookClosureStart: string): string => historicalEntitlement(bookClosureStart).date;
