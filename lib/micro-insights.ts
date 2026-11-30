// "What changed": a few trustworthy sentences about the account, worked out on the device from numbers it already has.
// Deterministic and shared-safe: no clock (the caller passes `asOf`), no network, no AI. Every rule returns null when
// an input is unknown or the change is too small, so quiet weeks stay quiet. Figures are formatted by the caller's
// `money` so sentences read like the rest of the app. Rule keys are the only thing analytics ever sees.
import type { ForecastRow } from './income-forecast.ts';
import { buyByDate } from './income-forecast.ts';

export type InsightTab = 'holdings' | 'reports' | 'sip' | 'sip-tracker' | 'company';

export type Insight = {
  /** Stable id of the rule plus what it is about, for de-duping and dismissing. */
  key: string;
  /** The rule's name (closed list): the only part of an insight analytics may record. */
  rule: InsightRule;
  priority: number;
  tone: 'good' | 'neutral' | 'attention';
  text: string;
  link: { tab: InsightTab; ticker?: string };
  /** The insight is dropped after this date (YYYY-MM-DD). */
  validUntil: string;
};

export const INSIGHT_RULES = ['week_change', 'upcoming_payouts', 'buy_by', 'concentration', 'sip_due', 'drift', 'bonus', 'tax_year_end'] as const;
export type InsightRule = (typeof INSIGHT_RULES)[number];

export type InsightContext = {
  asOf: string;
  fmt: (n: number) => string;
  /** Net worth change over the last 7 days, split into money added and market movement. Null when history is missing. */
  week: { delta: number; added: number; fromPrices: number; base: number } | null;
  /** Announced payouts for the holdings, from the income forecast. */
  announced: ForecastRow[];
  concentration: { largest: { name: string; share: number } | null; limitPercent: number };
  /** This month's SIP budget and what has been invested; null when there is no budget. */
  sip: { budget: number; invested: number } | null;
  /** Share held now (0 to 100) against the SIP Blueprint target, per class. Empty when there is no blueprint or nothing held. */
  drift: { label: string; share: number; target: number }[];
  /** Announced bonus issues on held stocks that are not in the ledger yet. */
  /** The current tax year's realised result; null when not known. */
  tax: { taxYear: string; netTaxableGain: number; estimatedTax: number | null } | null;
  bonuses: { ticker: string; percent: number; extraShares: number; bookClosureEnd: string }[];
};

const addDays = (date: string, n: number) => new Date(Date.parse(date + 'T00:00:00Z') + n * 86_400_000).toISOString().slice(0, 10);
const days = (a: string, b: string) => Math.round((Date.parse(b + 'T00:00:00Z') - Date.parse(a + 'T00:00:00Z')) / 86_400_000);
const weekday = (d: string) => new Date(d + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
const monthEnd = (d: string) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 0)).toISOString().slice(0, 10);

type Rule = (c: InsightContext) => Insight[];

const weekChange: Rule = (c) => {
  const w = c.week;
  if (!w || !(w.base > 0) || Math.abs(w.delta) / w.base < 0.005) return [];
  const up = w.delta >= 0;
  const parts: string[] = [];
  if (Math.abs(w.added) >= 1) parts.push(`${c.fmt(Math.abs(w.added))} ${w.added >= 0 ? 'you added' : 'you took out'}`);
  if (Math.abs(w.fromPrices) >= 1) parts.push(`${c.fmt(Math.abs(w.fromPrices))} ${w.fromPrices >= 0 ? 'from prices and dividends' : 'lost to prices'}`);
  return [{
    key: `week_change:${addDays(c.asOf, 0)}`, rule: 'week_change', priority: 80, tone: up ? 'good' : 'neutral',
    text: `Net worth ${up ? 'rose' : 'fell'} ${c.fmt(Math.abs(w.delta))} this week${parts.length ? `: ${parts.join(' and ')}` : ''}.`,
    link: { tab: 'holdings' }, validUntil: addDays(c.asOf, 6),
  }];
};

const upcomingPayouts: Rule = (c) => {
  const soon = c.announced.filter((r) => r.bookClosureEnd >= c.asOf && days(c.asOf, r.bookClosureStart) <= 14);
  if (!soon.length) return [];
  const tickers = new Set(soon.map((r) => r.ticker));
  const net = soon.reduce((n, r) => n + r.net, 0);
  return [{
    key: `upcoming_payouts:${[...tickers].sort().join(',')}`, rule: 'upcoming_payouts', priority: 60, tone: 'good',
    text: `${tickers.size} ${tickers.size === 1 ? 'holding pays' : 'holdings pay'} in the next 14 days, about ${c.fmt(net)} after tax.`,
    link: { tab: 'reports' }, validUntil: addDays(c.asOf, 14),
  }];
};

const buyBy: Rule = (c) => {
  const out: Insight[] = [];
  for (const r of c.announced) {
    const by = buyByDate(r.bookClosureStart);
    const left = days(c.asOf, by);
    // Only for a company you already hold: buying more by that date also earns the payout on the extra shares.
    if (left < 0 || left > 7) continue;
    out.push({
      key: `buy_by:${r.ticker}:${r.bookClosureStart}`, rule: 'buy_by', priority: 70, tone: 'neutral',
      text: `${r.ticker} pays Rs ${r.perShare} a share. Shares bought by ${weekday(by)} still qualify.`,
      link: { tab: 'company', ticker: r.ticker }, validUntil: by,
    });
  }
  return out.slice(0, 2);
};

const concentration: Rule = (c) => {
  const l = c.concentration.largest;
  if (!l || !(l.share > c.concentration.limitPercent)) return [];
  return [{
    key: `concentration:${l.name}`, rule: 'concentration', priority: 50, tone: 'attention',
    text: `${l.name} is ${Math.round(l.share)}% of your money, over the ${c.concentration.limitPercent}% guide.`,
    link: { tab: 'reports' }, validUntil: addDays(c.asOf, 7),
  }];
};

const sipDue: Rule = (c) => {
  if (!c.sip || !(c.sip.budget > 0) || c.sip.invested > 0) return [];
  if (Number(c.asOf.slice(8, 10)) < 10) return [];
  return [{
    key: `sip_due:${c.asOf.slice(0, 7)}`, rule: 'sip_due', priority: 65, tone: 'attention',
    text: 'You have not invested this month yet.', link: { tab: 'sip' }, validUntil: monthEnd(c.asOf),
  }];
};

const drift: Rule = (c) => {
  const worst = [...c.drift].filter((d) => Number.isFinite(d.share) && Number.isFinite(d.target)).sort((a, b) => Math.abs(b.share - b.target) - Math.abs(a.share - a.target))[0];
  if (!worst || Math.abs(worst.share - worst.target) < 10) return [];
  const gap = Math.round(Math.abs(worst.share - worst.target));
  const over = worst.share > worst.target;
  return [{
    key: `drift:${worst.label}`, rule: 'drift', priority: 45, tone: 'attention',
    text: `${worst.label} is ${Math.round(worst.share)}% of your money, ${gap} points ${over ? 'over' : 'under'} its ${Math.round(worst.target)}% target.`,
    link: { tab: 'sip-tracker' }, validUntil: addDays(c.asOf, 14),
  }];
};

const bonus: Rule = (c) =>
  c.bonuses.slice(0, 2).map((b) => ({
    key: `bonus:${b.ticker}:${b.bookClosureEnd}`, rule: 'bonus' as const, priority: 55, tone: 'good' as const,
    text: `${b.ticker} announced a ${Number(b.percent.toFixed(2))}% bonus: about ${b.extraShares.toLocaleString('en-US')} extra shares for you. Record the split once they arrive.`,
    link: { tab: 'company' as const, ticker: b.ticker }, validUntil: addDays(b.bookClosureEnd, 45),
  }));

const taxYearEnd: Rule = (c) => {
  const month = Number(c.asOf.slice(5, 7));
  if (month !== 5 && month !== 6) return [];
  const t = c.tax;
  if (!t || !Number.isFinite(t.netTaxableGain) || !(t.netTaxableGain > 0)) return [];
  const est = t.estimatedTax !== null && Number.isFinite(t.estimatedTax) ? `; estimated tax ${c.fmt(t.estimatedTax)}` : '';
  return [{
    key: `tax_year_end:${t.taxYear}`, rule: 'tax_year_end', priority: 75, tone: 'attention',
    text: `${c.fmt(t.netTaxableGain)} realised gains so far in tax year ${t.taxYear}${est}. The tax year ends on 30 June.`,
    link: { tab: 'reports' }, validUntil: `${c.asOf.slice(0, 4)}-06-30`,
  }];
};

const RULES: Rule[] = [weekChange, upcomingPayouts, buyBy, sipDue, concentration, drift, bonus, taxYearEnd];

/** All current insights, strongest first, with dismissed ones and expired ones removed. */
export function microInsights(c: InsightContext, dismissed: ReadonlySet<string> = new Set()): Insight[] {
  const all = RULES.flatMap((r) => r(c)).filter((i) => i.validUntil >= c.asOf && !dismissed.has(i.key) && !/NaN|undefined|null/.test(i.text));
  return all.sort((a, b) => b.priority - a.priority || a.key.localeCompare(b.key));
}
