// One performance engine for the whole account. Pure: no React, no I/O, no clock (`asOf` is passed in).
//
// Everything that says how you are doing (period returns, the net worth chart, the KSE-100 comparison, drawdown and
// volatility) is computed here from two things: a value series (what the counted holdings were worth on each day)
// and the cash flows (money paid in positive, money that came back, dividends included, negative). Because every
// figure reads the same two inputs they cannot disagree.
//
// Definitions (the same words are shown to users):
// - Value series: stocks from daily closes (split-aware share counts), every other asset valued on the day from the
//   public rates in force that day. A day counts only when every counted holding could be priced.
// - Time-weighted return (TWR): the growth of the holdings themselves, with the effect of when you added or took out
//   money removed. Each interval from one value date to the next earns
//       r = (V1 - V0 - F) / (V0 + sum(w_i * f_i))
//   where F is the net flow in the interval and w_i is the share of the interval a flow was in the market (Modified
//   Dietz: money in counts from its day, money out and dividends from the end of theirs). Returns are chained:
//   wealth = product(1 + r).
// - Gain: V1 - V0 - F, in rupees (dividends are money back, so they count as gain).
// - Money-weighted return (per year) stays `moneyWeightedReturn` in performance.ts (XIRR).
// - Holdings with no known cost are left out of both the value series and the flows (the caller decides which).
import { valueAsset, type Asset } from './assets.ts';
import { daysBetween, type CashFlow } from './performance.ts';
import { policyRateOn } from './pk-benchmarks.ts';
import { pktDate, portfolioValueSeries, type PricePoint } from './price-history.ts';
import { round, type DisplayPart, type Portfolio } from './portfolio.ts';
import type { FxRateRow } from './fx-rates.ts';
import type { MetalRateRow } from './metal-rates.ts';
import type { FundNavRow } from './mufap.ts';
import type { PlanNavRow } from './plans.ts';

export type SeriesPoint = { date: string; value: number };

const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const byDate = (a: { date: string }, b: { date: string }) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0);
const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

// ───────────────────────── the value series ─────────────────────────

/** A copy of an asset as it stood at the end of `date`: later entries, statements and manual prices are dropped. */
export function assetAsOf(asset: Asset, date: string): Asset {
  const copy = { ...asset } as Record<string, unknown> & { entries: { date: string }[] };
  copy.entries = asset.entries.filter((e) => e.date <= date) as typeof copy.entries;
  if ('valuations' in asset) copy.valuations = asset.valuations.filter((v) => v.date <= date);
  if ('manualNavs' in asset) copy.manualNavs = asset.manualNavs.filter((v) => v.date <= date);
  return copy as unknown as Asset;
}

export type SeriesInputs = {
  parts: DisplayPart[];
  /** Daily closes per stock ticker. */
  eod: Record<string, PricePoint[]>;
  metalRates: MetalRateRow[];
  /** Rates for any past day: recent rows plus unpacked history (`fxRowsWithHistory`). */
  fxRates: FxRateRow[];
  /** Fund prices with history for the held funds. */
  fundNavs: FundNavRow[];
  planNavs: PlanNavRow[];
  /** Stock tickers with no known cost: left out. */
  skipTickers: ReadonlySet<string>;
  /** Other assets counted (the rest are left out). */
  assetIds: ReadonlySet<string>;
  /** Cash flows the series is measured against; their dates are always value dates. */
  flows: CashFlow[];
  asOf: string;
  /** The live value of everything counted, dated `asOf`; becomes the last point so the series ends on the headline. */
  endValue: number | null;
};

export type ValueSeries = {
  points: SeriesPoint[];
  /** Held stock tickers with no price history, left out of the value. */
  unpricedTickers: string[];
  /** Tickers whose ledger sells more than was held. */
  inconsistentTickers: string[];
  /** The first value date is later than the first cash flow, because earlier days could not be priced. */
  startsLater: boolean;
  firstFlowDate: string | null;
};

/** Keeps the grid small: all days for the last year, then month ends and flow dates. */
function thin(dates: string[], flowDates: Set<string>, asOf: string): string[] {
  const recent = addDays(asOf, -400);
  const out: string[] = [];
  let lastKept = '';
  for (const d of dates) {
    const newer = d >= recent;
    const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
    if (newer || flowDates.has(d) || dow === 5 || lastKept === '') {
      out.push(d);
      lastKept = d;
    }
  }
  return out;
}

/** Value of everything counted on each value date, oldest first. */
export function accountValueSeries(input: SeriesInputs): ValueSeries {
  const stockTickers = new Set<string>();
  const stockSeries: SeriesPoint[][] = [];
  const unpriced = new Set<string>();
  const inconsistent = new Set<string>();
  for (const part of input.parts) {
    const trades = part.portfolio.trades.filter((t) => !input.skipTickers.has(t.ticker));
    for (const t of trades) if (!t.voided) stockTickers.add(t.ticker);
    if (!trades.some((t) => !t.voided)) continue;
    const p: Portfolio = { ...part.portfolio, trades };
    const r = portfolioValueSeries(p, input.eod);
    r.unpriced.forEach((t) => unpriced.add(t));
    r.inconsistent.forEach((t) => inconsistent.add(t));
    if (r.points.length) stockSeries.push(r.points.map((pt) => ({ date: pt.date, value: pt.value })));
  }
  const assets: Asset[] = input.parts.flatMap((part) => (part.portfolio.assets ?? []).filter((a) => input.assetIds.has(a.id)));
  const flowDates = new Set(input.flows.filter((f) => f.date <= input.asOf).map((f) => f.date));
  const firstFlowDate = [...flowDates].sort()[0] ?? null;

  // Grid: every day a stock traded (when stocks are held), every flow day, and weekly points for assets alone.
  let grid = new Set<string>();
  for (const s of stockSeries) for (const pt of s) grid.add(pt.date);
  for (const d of flowDates) grid.add(d);
  if (!stockSeries.length && firstFlowDate) {
    for (let d = firstFlowDate; d <= input.asOf; d = addDays(d, 1)) {
      const dow = new Date(`${d}T00:00:00Z`).getUTCDay();
      if (dow === 5 || d >= addDays(input.asOf, -400)) grid.add(d);
    }
  }
  grid = new Set([...grid].filter((d) => d <= input.asOf));
  const dates = thin([...grid].sort(), flowDates, input.asOf);

  // The stock start: every portfolio with stock history must be ready, so a late-starting one does not make a jump.
  const stockStart = stockSeries.length ? stockSeries.map((s) => s[0].date).sort().at(-1)! : null;
  const cursors = stockSeries.map(() => 0);
  const points: SeriesPoint[] = [];
  for (const date of dates) {
    if (stockStart && date < stockStart) continue;
    let value = 0;
    stockSeries.forEach((s, i) => {
      let c = cursors[i];
      while (c + 1 < s.length && s[c + 1].date <= date) c++;
      cursors[i] = c;
      if (s[c].date <= date) value += s[c].value;
    });
    let ready = true;
    for (const asset of assets) {
      if (!asset.entries.some((e) => e.date <= date)) continue;
      const v = valueAsset(assetAsOf(asset, date), input.metalRates, date, input.fundNavs, input.planNavs, input.fxRates);
      if (!v.open) continue;
      if (v.value === null) {
        ready = false;
        break;
      }
      value += v.value;
    }
    if (!ready) continue;
    points.push({ date, value: cents(value) });
  }
  // End on the live headline value.
  if (input.endValue !== null && Number.isFinite(input.endValue)) {
    const last = points.at(-1);
    if (last?.date === input.asOf) last.value = cents(input.endValue);
    else if (!last || last.date < input.asOf) points.push({ date: input.asOf, value: cents(input.endValue) });
  }
  // Nothing is worth measuring before something is held.
  const firstHeld = points.findIndex((pt) => pt.value > 0);
  const trimmed = firstHeld < 0 ? [] : points.slice(firstHeld);
  return {
    points: trimmed,
    unpricedTickers: [...unpriced].sort(),
    inconsistentTickers: [...inconsistent].sort(),
    startsLater: firstFlowDate !== null && trimmed.length > 0 && trimmed[0].date > firstFlowDate,
    firstFlowDate,
  };
}

// ───────────────────────── time-weighted returns ─────────────────────────

export type PerfPoint = {
  date: string;
  value: number;
  /** Net flow in the interval ending on this date. */
  flow: number;
  /** Return of the interval, as a fraction. */
  ret: number;
  /** Growth of 1 since the first point (chained returns). */
  wealth: number;
  /** Days since the previous point. */
  gap: number;
  /** Cumulative net money in since the first point (flows summed, opening money included). */
  netIn: number;
};

/**
 * Chains the interval returns. Flows dated on or before the first point are already inside its value and are
 * counted only in `netIn`; flows after the last point are ignored.
 */
export function performanceSeries(points: SeriesPoint[], flows: CashFlow[]): PerfPoint[] {
  if (points.length < 1) return [];
  const sortedFlows = [...flows].sort(byDate);
  const first = points[0].date;
  let fi = 0;
  let netIn = 0;
  while (fi < sortedFlows.length && sortedFlows[fi].date <= first) netIn += sortedFlows[fi++].amount;
  const out: PerfPoint[] = [{ date: first, value: points[0].value, flow: 0, ret: 0, wealth: 1, gap: 0, netIn: cents(netIn) }];
  for (let i = 1; i < points.length; i++) {
    const prev = points[i - 1];
    const cur = points[i];
    const gap = Math.max(1, daysBetween(prev.date, cur.date));
    let F = 0;
    let weighted = 0;
    while (fi < sortedFlows.length && sortedFlows[fi].date <= cur.date) {
      const f = sortedFlows[fi++];
      // Money in is in the market for the day it arrived (a buy earns that day's move); money out and dividends left at
      // the end of their day, so the day's move was still earned on them.
      const left = daysBetween(f.date, cur.date);
      const weight = f.amount >= 0 ? Math.min(1, (left + 1) / gap) : Math.min(1, left / gap);
      F += f.amount;
      weighted += f.amount * weight;
    }
    netIn += F;
    const base = prev.value + weighted;
    const ret = base > 0 ? (cur.value - prev.value - F) / base : 0;
    out.push({
      date: cur.date,
      value: cur.value,
      flow: cents(F),
      ret,
      wealth: out[i - 1].wealth * (1 + ret),
      gap,
      netIn: cents(netIn),
    });
  }
  return out;
}

export type PeriodKey = '1d' | '1w' | '1m' | '3m' | '6m' | 'ytd' | 'fy' | '1y' | 'all';
export const PERIOD_LABELS: Record<PeriodKey, string> = {
  '1d': '1D',
  '1w': '1W',
  '1m': '1M',
  '3m': '3M',
  '6m': '6M',
  ytd: 'YTD',
  fy: 'FY',
  '1y': '1Y',
  all: 'All',
};

/** First day a period covers; the return runs from the last value on or before the day before it. */
export function periodStart(key: PeriodKey, asOf: string): string | null {
  switch (key) {
    case '1d':
      return asOf;
    case '1w':
      return addDays(asOf, -6);
    case '1m':
      return addDays(asOf, -31);
    case '3m':
      return addDays(asOf, -92);
    case '6m':
      return addDays(asOf, -183);
    case '1y':
      return addDays(asOf, -366);
    case 'ytd':
      return `${asOf.slice(0, 4)}-01-01`;
    case 'fy': {
      // Pakistan's financial and tax year runs 1 July to 30 June.
      const y = Number(asOf.slice(0, 4));
      return `${Number(asOf.slice(5, 7)) >= 7 ? y : y - 1}-07-01`;
    }
    case 'all':
      return null;
  }
}

export type PeriodReturn = {
  key: PeriodKey;
  from: string;
  to: string;
  /** Time-weighted return over the period, as a fraction. */
  twr: number;
  /** Rupees the holdings earned in the period (prices and dividends), flows removed. */
  gain: number;
  /** Net money added in the period (negative when more came back than went in). */
  netFlow: number;
  startValue: number;
  endValue: number;
  /** The period starts before the first value date, so it covers less than its name says. */
  partial: boolean;
  days: number;
};

/** Return over one period from a performance series. Null when the series has too few points. */
export function periodReturn(series: PerfPoint[], key: PeriodKey, asOf: string): PeriodReturn | null {
  if (series.length < 2) return null;
  const start = periodStart(key, asOf);
  let baseIdx = 0;
  if (start !== null) {
    // Last point strictly before the period's first day.
    for (let i = 0; i < series.length; i++) if (series[i].date < start) baseIdx = i;
  }
  const partial = start !== null && series[0].date >= start;
  const base = series[baseIdx];
  const end = series[series.length - 1];
  if (baseIdx >= series.length - 1) return null;
  let netFlow = 0;
  for (let i = baseIdx + 1; i < series.length; i++) netFlow += series[i].flow;
  return {
    key,
    from: base.date,
    to: end.date,
    twr: end.wealth / base.wealth - 1,
    gain: cents(end.value - base.value - netFlow),
    netFlow: cents(netFlow),
    startValue: base.value,
    endValue: end.value,
    partial,
    days: daysBetween(base.date, end.date),
  };
}

/** Closes on or before a date, found by binary search; null before the first close. */
export function closeOnOrBefore(closes: [string, number][], date: string): number | null {
  let lo = 0;
  let hi = closes.length - 1;
  let found = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (closes[mid][0] <= date) {
      found = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return found < 0 ? null : closes[found][1];
}

export function indexCloses(index: PricePoint[], asOf: string): [string, number][] {
  return index
    .filter((r) => Number.isFinite(r[0]) && Number.isFinite(r[1]) && r[1] > 0)
    .map(([sec, c]): [string, number] => [pktDate(sec), c])
    .filter(([d]) => d <= asOf)
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
}

/** The KSE-100 (total return) change over a period, as a fraction; null when the index does not cover it. */
export function indexReturn(closes: [string, number][], from: string, to: string): number | null {
  if (!closes.length || closes[0][0] > from) return null;
  const a = closeOnOrBefore(closes, from);
  const b = closeOnOrBefore(closes, to);
  return a === null || b === null || a <= 0 ? null : b / a - 1;
}

export type VersusPoint = { date: string; you: number; index: number };

/** You and the index as growth of 100 over a period, on the series' own dates. Null when the index does not cover it. */
export function versusIndex(series: PerfPoint[], closes: [string, number][], from: string): VersusPoint[] | null {
  const rows = series.filter((p) => p.date >= from);
  if (rows.length < 2 || !closes.length || closes[0][0] > from) return null;
  const base = closeOnOrBefore(closes, rows[0].date);
  if (base === null) return null;
  const w0 = rows[0].wealth;
  const out: VersusPoint[] = [];
  for (const r of rows) {
    const c = closeOnOrBefore(closes, r.date);
    if (c === null) continue;
    out.push({ date: r.date, you: round((r.wealth / w0) * 100), index: round((c / base) * 100) });
  }
  return out.length > 1 ? out : null;
}

// ───────────────────────── risk ─────────────────────────

export type Drawdown = {
  /** Largest peak-to-trough fall of the wealth index, as a positive fraction (0.12 = fell 12%). */
  max: number;
  peakDate: string | null;
  troughDate: string | null;
  /** The date wealth got back to the old peak; null while still below it. */
  recoveredDate: string | null;
  /** How far below the highest point you are now (positive fraction). */
  current: number;
  /** Fraction below the previous peak on each date (zero or negative), for the underwater chart. */
  underwater: { date: string; depth: number }[];
};

export function drawdown(series: PerfPoint[]): Drawdown {
  let peak = 0;
  let peakDate: string | null = null;
  let max = 0;
  let maxPeak: string | null = null;
  let trough: string | null = null;
  const underwater: { date: string; depth: number }[] = [];
  for (const p of series) {
    if (p.wealth > peak) {
      peak = p.wealth;
      peakDate = p.date;
    }
    const depth = peak > 0 ? p.wealth / peak - 1 : 0;
    underwater.push({ date: p.date, depth });
    if (-depth > max) {
      max = -depth;
      maxPeak = peakDate;
      trough = p.date;
    }
  }
  let recoveredDate: string | null = null;
  if (maxPeak && trough) {
    const peakWealth = series.find((p) => p.date === maxPeak)!.wealth;
    recoveredDate = series.find((p) => p.date > trough! && p.wealth >= peakWealth)?.date ?? null;
  }
  const last = underwater.at(-1)?.depth ?? 0;
  return { max, peakDate: maxPeak, troughDate: trough, recoveredDate, current: -last, underwater };
}

export const TRADING_DAYS_PER_YEAR = 245;
/** Fewer daily observations than this and a risk figure says nothing. */
export const MIN_RISK_OBSERVATIONS = 120;

export type RiskStats =
  | { available: false; reason: 'too-short'; observations: number }
  | {
      available: true;
      observations: number;
      /** Annualised standard deviation of daily returns, as a fraction. */
      volatility: number;
      /** Sensitivity to the KSE-100: 1 moves with it. Null when the index does not overlap. */
      beta: number | null;
      /** (annualised time-weighted return - policy rate) / volatility. Null when the span is under a year. */
      sharpe: number | null;
      maxDrawdown: number;
      currentDrawdown: number;
    };

const mean = (xs: number[]) => xs.reduce((n, x) => n + x, 0) / xs.length;
const variance = (xs: number[]) => {
  const m = mean(xs);
  return xs.reduce((n, x) => n + (x - m) ** 2, 0) / (xs.length - 1);
};

/**
 * Volatility, beta, Sharpe and drawdown from daily intervals only (gaps over four days, where the series is
 * thinned to weekly points, are skipped so they do not look like calm days).
 */
export function riskStats(series: PerfPoint[], closes: [string, number][], asOf: string): RiskStats {
  const daily = series.filter((p, i) => i > 0 && p.gap <= 4);
  if (daily.length < MIN_RISK_OBSERVATIONS) return { available: false, reason: 'too-short', observations: daily.length };
  const rets = daily.map((p) => p.ret);
  const volatility = Math.sqrt(variance(rets)) * Math.sqrt(TRADING_DAYS_PER_YEAR);
  // Beta over the days both series have a move.
  const pairs: [number, number][] = [];
  const all = series;
  for (let i = 1; i < all.length; i++) {
    if (all[i].gap > 4) continue;
    const a = closeOnOrBefore(closes, all[i - 1].date);
    const b = closeOnOrBefore(closes, all[i].date);
    if (a === null || b === null || a <= 0) continue;
    pairs.push([all[i].ret, b / a - 1]);
  }
  let beta: number | null = null;
  if (pairs.length >= MIN_RISK_OBSERVATIONS) {
    const mp = mean(pairs.map((p) => p[0]));
    const mi = mean(pairs.map((p) => p[1]));
    const cov = pairs.reduce((n, p) => n + (p[0] - mp) * (p[1] - mi), 0) / (pairs.length - 1);
    const vi = variance(pairs.map((p) => p[1]));
    beta = vi > 0 ? cov / vi : null;
  }
  const spanDays = daysBetween(series[0].date, series[series.length - 1].date);
  let sharpe: number | null = null;
  if (spanDays >= 365 && volatility > 0) {
    const annual = Math.pow(series[series.length - 1].wealth, 365 / spanDays) - 1;
    const rf = (policyRateOn(asOf) ?? 0) / 100;
    sharpe = (annual - rf) / volatility;
  }
  const dd = drawdown(series);
  return { available: true, observations: daily.length, volatility, beta, sharpe, maxDrawdown: dd.max, currentDrawdown: dd.current };
}

// ───────────────────────── monthly returns ─────────────────────────

export type MonthReturn = { month: string; twr: number };

/** Time-weighted return of each calendar month the series covers (the first and last may be partial). */
export function monthlyReturns(series: PerfPoint[]): MonthReturn[] {
  const out: MonthReturn[] = [];
  let monthStartWealth: number | null = null;
  let current = '';
  let lastWealth = 1;
  for (let i = 0; i < series.length; i++) {
    const m = series[i].date.slice(0, 7);
    if (m !== current) {
      if (current && monthStartWealth !== null) out.push({ month: current, twr: lastWealth / monthStartWealth - 1 });
      current = m;
      // The month starts from the last wealth of the month before.
      monthStartWealth = i === 0 ? series[0].wealth : series[i - 1].wealth;
    }
    lastWealth = series[i].wealth;
  }
  if (current && monthStartWealth !== null && series.length > 1) out.push({ month: current, twr: lastWealth / monthStartWealth - 1 });
  return out;
}
