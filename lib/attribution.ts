// Which holdings made (or lost) the money over a period. Pure. For each holding: what it was worth at the start, what it
// is worth now, and the money that moved in between; the rest is what it earned. Holdings whose start value or cost
// cannot be known are listed as left out, never counted as zero.
import { ASSET_CLASS_LABELS, type AssetClassKey } from './account-overview.ts';
import { assetAsOf, closeOnOrBefore } from './account-performance.ts';
import { valueAsset } from './assets.ts';
import type { InsightOptions } from './insights.ts';
import { positionTimeline, taxSummary, round, type DisplayPart } from './portfolio.ts';
import { pktDate, type PricePoint } from './price-history.ts';

export type AttributionRow = {
  key: string;
  name: string;
  ticker?: string;
  classKey: AssetClassKey;
  gain: number;
  /** Dividends inside `gain`. */
  income: number;
  /** Points of the whole return this holding brought. */
  points: number;
};
export type Attribution = { rows: AttributionRow[]; classes: { key: AssetClassKey; label: string; gain: number; points: number }[]; gain: number; base: number; leftOut: string[] };

type Acc = { name: string; ticker?: string; classKey: AssetClassKey; start: number; end: number; flow: number; paidIn: number; income: number; ok: boolean };

/** `from` is the last day before the period (its closing values are the start); null means since the first entry. */
export function attribution(parts: DisplayPart[], eod: Record<string, PricePoint[]>, from: string | null, asOf: string, o: InsightOptions = {}): Attribution {
  const acc = new Map<string, Acc>();
  const row = (key: string, init: Pick<Acc, 'name' | 'classKey' | 'ticker'>) => {
    const r = acc.get(key) ?? { ...init, start: 0, end: 0, flow: 0, paidIn: 0, income: 0, ok: true };
    acc.set(key, r);
    return r;
  };
  const inside = (date: string) => date <= asOf && (from === null || date > from);
  const add = (r: Acc, date: string, amount: number) => {
    if (!inside(date)) return;
    r.flow += amount;
    if (amount > 0) r.paidIn += amount;
  };
  for (const { portfolio: p } of parts) {
    const names = new Map(p.companies.map((c) => [c.ticker, c.name]));
    const closes = new Map<string, [string, number][]>();
    for (const ticker of new Set(p.trades.filter((t) => !t.voided).map((t) => t.ticker))) {
      const r = row(ticker, { name: names.get(ticker) ?? ticker, ticker, classKey: 'stocks' });
      const timeline = positionTimeline(p, ticker);
      const sharesOn = (date: string) => {
        let shares = 0;
        for (const e of timeline) if (e.date <= date) shares = e.shares;
        return shares;
      };
      const now = sharesOn(asOf);
      if (now > 0) {
        const price = p.quotes[ticker]?.price;
        if (price === undefined) r.ok = false;
        else r.end += now * price;
      }
      const before = from === null ? 0 : sharesOn(from);
      if (before > 0) {
        if (!closes.has(ticker)) closes.set(ticker, (eod[ticker] ?? []).map(([sec, c]) => [pktDate(sec), c]));
        const close = closeOnOrBefore(closes.get(ticker)!, from!);
        if (close === null) r.ok = false;
        else r.start += before * close;
      }
    }
    for (const t of p.trades) {
      if (t.voided || !inside(t.date)) continue;
      const r = acc.get(t.ticker)!;
      if (t.price === null) r.ok = false;
      else add(r, t.date, t.kind === 'sell' ? -(t.shares * t.price - t.fees) : t.shares * t.price + t.fees);
    }
    for (const d of taxSummary(p).dividends) {
      const date = d.paymentDate ?? d.date;
      const r = acc.get(d.ticker);
      if (!r || d.status !== 'received' || d.paymentDateUnknown || !inside(date)) continue;
      r.income += d.netAmount ?? d.grossAmount;
    }
    for (const asset of p.assets ?? []) {
      if (asset.kind === 'cash') continue;
      const value = (date: string) =>
        valueAsset(assetAsOf(asset, date), o.metalRates ?? [], date, o.fundNavs ?? [], o.planNavs ?? [], o.fxRates ?? []);
      const end = value(asOf);
      const r = row(asset.id, { name: asset.name, classKey: end.classKey });
      const start = from !== null && asset.entries.some((e) => e.date <= from) ? value(from) : null;
      if (end.unknownCost || (end.open && end.value === null) || (start?.open && start.value === null)) r.ok = false;
      r.end += end.open ? (end.value ?? 0) : 0;
      r.start += start?.open ? (start.value ?? 0) : 0;
      for (const f of end.flows) add(r, f.date, f.amount);
    }
  }
  const all = [...acc.entries()].filter(([, r]) => r.start || r.end || r.flow || r.income);
  const good = all.filter(([, r]) => r.ok);
  // What was at work: the opening value plus the money added during the period.
  const base = good.reduce((n, [, r]) => n + r.start + r.paidIn, 0);
  const rows = good
    .map(([key, r]): AttributionRow => {
      const gain = round(r.end - r.start - r.flow + r.income);
      return { key, name: r.name, ticker: r.ticker, classKey: r.classKey, gain, income: round(r.income), points: base > 0 ? (gain / base) * 100 : 0 };
    })
    .sort((a, b) => b.gain - a.gain);
  const byClass = new Map<AssetClassKey, number>();
  for (const r of rows) byClass.set(r.classKey, (byClass.get(r.classKey) ?? 0) + r.gain);
  return {
    rows,
    classes: [...byClass.entries()]
      .map(([key, gain]) => ({ key, label: ASSET_CLASS_LABELS[key], gain: round(gain), points: base > 0 ? (gain / base) * 100 : 0 }))
      .sort((a, b) => b.gain - a.gain),
    gain: round(rows.reduce((n, r) => n + r.gain, 0)),
    base: round(base),
    leftOut: all.filter(([, r]) => !r.ok).map(([key, r]) => r.ticker ?? r.name ?? key),
  };
}
