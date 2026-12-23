// Money in, money out and income per month and per tax year, from the ledger. Pure. Cash accounts are left out: moving
// rupees between a bank account and this app is not an investment flow.
import { valueAsset } from './assets.ts';
import type { InsightOptions } from './insights.ts';
import { round, taxSummary, taxYearOf, type DisplayPart } from './portfolio.ts';

export type FlowMonth = { month: string; invested: number; returned: number; income: number; net: number };
export type IncomeSource = { key: string; name: string; ticker?: string; received: number; lastYear: number };
export type IncomeYear = { taxYear: string; gross: number };
export type CashFlowReport = {
  months: FlowMonth[];
  /** Last twelve months, received only. */
  income12: number;
  invested12: number;
  returned12: number;
  years: IncomeYear[];
  sources: IncomeSource[];
  /** Received dividends confirmed without a payment date: in the totals, in no month. */
  undated: number;
};

const monthsBack = (asOf: string, count: number) => {
  const index = Number(asOf.slice(0, 4)) * 12 + Number(asOf.slice(5, 7)) - 1;
  return Array.from({ length: count }, (_, i) => {
    const n = index - (count - 1 - i);
    return `${Math.floor(n / 12)}-${String((n % 12) + 1).padStart(2, '0')}`;
  });
};

export function cashFlowReport(parts: DisplayPart[], asOf: string, o: InsightOptions = {}, count = 24): CashFlowReport {
  const months = new Map(monthsBack(asOf, count).map((month) => [month, { month, invested: 0, returned: 0, income: 0, net: 0 }]));
  const years = new Map<string, number>();
  const sources = new Map<string, IncomeSource>();
  const yearAgo = `${Number(asOf.slice(0, 4)) - 1}${asOf.slice(4)}`;
  let undated = 0;
  const flow = (date: string, amount: number) => {
    const m = months.get(date.slice(0, 7));
    if (!m || date > asOf) return;
    if (amount > 0) m.invested += amount;
    else m.returned -= amount;
  };
  const income = (key: string, name: string, date: string | null, amount: number, ticker?: string) => {
    if (date && date > asOf) return;
    const s = sources.get(key) ?? { key, name, ticker, received: 0, lastYear: 0 };
    s.received += amount;
    if (date && date > yearAgo) s.lastYear += amount;
    sources.set(key, s);
    if (!date) return void (undated += amount);
    years.set(taxYearOf(date), (years.get(taxYearOf(date)) ?? 0) + amount);
    const m = months.get(date.slice(0, 7));
    if (m) m.income += amount;
  };
  for (const { portfolio: p } of parts) {
    const names = new Map(p.companies.map((c) => [c.ticker, c.name]));
    for (const t of p.trades) {
      if (t.voided || t.price === null || t.kind === 'adjustment') continue;
      flow(t.date, t.kind === 'sell' ? -(t.shares * t.price - t.fees) : t.shares * t.price + t.fees);
    }
    for (const d of taxSummary(p).dividends)
      if (d.status === 'received') income(d.ticker, names.get(d.ticker) ?? d.ticker, d.paymentDateUnknown ? null : (d.paymentDate ?? d.date), d.grossAmount, d.ticker);
    for (const asset of p.assets ?? []) {
      if (asset.kind === 'cash') continue;
      const paid = new Map<string, number>();
      if (asset.kind === 'fund')
        for (const e of asset.entries) {
          if (e.voided || !e.amount || (e.type !== 'dividend' && e.type !== 'reinvest')) continue;
          income(asset.id, asset.name, e.date, e.amount);
          if (e.type === 'dividend') paid.set(e.date, (paid.get(e.date) ?? 0) + e.amount);
        }
      for (const f of valueAsset(asset, o.metalRates ?? [], asOf, o.fundNavs ?? [], o.planNavs ?? [], o.fxRates ?? []).flows) {
        // A cash dividend of a fund is also one of its flows; it is income here, not money taken out.
        const dividend = f.amount < 0 ? Math.min(-f.amount, paid.get(f.date) ?? 0) : 0;
        if (dividend) paid.set(f.date, paid.get(f.date)! - dividend);
        flow(f.date, f.amount + dividend);
      }
    }
  }
  const list = [...months.values()].map((m) => ({
    month: m.month, invested: round(m.invested), returned: round(m.returned), income: round(m.income), net: round(m.returned + m.income - m.invested),
  }));
  const last = list.slice(-12);
  const total = (k: 'invested' | 'returned' | 'income') => round(last.reduce((n, m) => n + m[k], 0));
  return {
    months: list,
    income12: total('income'), invested12: total('invested'), returned12: total('returned'),
    years: [...years.entries()].map(([taxYear, gross]) => ({ taxYear, gross: round(gross) })).sort((a, b) => a.taxYear.localeCompare(b.taxYear)),
    sources: [...sources.values()].map((s) => ({ ...s, received: round(s.received), lastYear: round(s.lastYear) })).sort((a, b) => b.lastYear - a.lastYear || b.received - a.received),
    undated: round(undated),
  };
}
