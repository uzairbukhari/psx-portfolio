// A portfolio health check: a few plain tests, each worth some points, added up to a score out of 100. Pure. A test
// that cannot be judged (no history yet, no stocks) is left out of the score instead of counting against you. The
// limits are common rules of thumb, not advice, and each one is shown next to its result.
import { inflationOn } from './pk-benchmarks.ts';
import { sliceBy, type Position } from './positions.ts';
import { round } from './portfolio.ts';

export type HealthState = 'good' | 'watch' | 'act' | 'unknown';
export type HealthAction = 'rebalance' | 'holdings' | 'reports' | 'settings' | 'income';
export type HealthCheck = {
  key: 'spread' | 'single' | 'sector' | 'mix' | 'cash' | 'drawdown' | 'costs' | 'records' | 'tax';
  title: string;
  state: HealthState;
  /** What was measured, e.g. "18.2% in LUCK". */
  finding: string;
  /** The rule it is measured against. */
  rule: string;
  points: number;
  max: number;
  action?: { label: string; to: HealthAction };
};
export type HealthReport = {
  score: number | null;
  grade: 'Strong' | 'Good' | 'Needs work' | 'At risk' | null;
  checks: HealthCheck[];
  /** Equal-sized holdings that would be as spread out as this. */
  effective: number | null;
};
export type HealthInput = {
  asOf: string;
  positions: Position[];
  /** Fractions; null until there is enough history. */
  drawdown: { current: number; max: number } | null;
  volatility: number | null;
  /** Broker fees in the last twelve months and the average value of what was traded. */
  fees: { paid: number; traded: number };
  tax: { taxYear: string; realised: number; estimated: number | null; filerSet: boolean };
  fmt: (n: number) => string;
};

/** Full points at or better than `good`, none at or worse than `bad`, a straight line in between. */
const scale = (value: number, good: number, bad: number, max: number) => {
  const t = (value - bad) / (good - bad);
  return Math.round(Math.min(1, Math.max(0, t)) * max);
};
const stateOf = (points: number, max: number): HealthState => (points >= max * 0.75 ? 'good' : points >= max * 0.35 ? 'watch' : 'act');
const pct = (n: number) => `${n.toFixed(1)}%`;

export function healthCheck(i: HealthInput): HealthReport {
  const checks: HealthCheck[] = [];
  const priced = i.positions.filter((p) => p.value !== null && p.value > 0);
  const total = priced.reduce((n, p) => n + p.value!, 0);
  const add = (c: Omit<HealthCheck, 'state'> & { state?: HealthState }) => checks.push({ ...c, state: c.state ?? stateOf(c.points, c.max) });
  if (!(total > 0)) return { score: null, grade: null, checks, effective: null };
  const share = (n: number) => (n / total) * 100;

  // Invested holdings only: cash is not a holding that can go wrong the same way.
  const invested = priced.filter((p) => p.classKey !== 'cash');
  const investedTotal = invested.reduce((n, p) => n + p.value!, 0);
  const effective = investedTotal > 0 ? 1 / invested.reduce((n, p) => n + (p.value! / investedTotal) ** 2, 0) : null;
  if (effective !== null)
    add({
      key: 'spread', title: 'Spread across holdings', max: 20, points: scale(effective, 10, 2, 20),
      finding: `${invested.length} ${invested.length === 1 ? 'holding' : 'holdings'}, as spread out as ${effective.toFixed(1)} equal ones`,
      rule: '10 or more equal holdings is well spread; below 4 is narrow.',
      action: { label: 'Plan a rebalance', to: 'rebalance' },
    });

  const stocks = priced.filter((p) => p.classKey === 'stocks');
  if (stocks.length) {
    const top = stocks[0];
    const s = share(top.value!);
    add({
      key: 'single', title: 'Largest single company', max: 20, points: scale(s, 10, 30, 20), finding: `${pct(s)} of everything is in ${top.key}`,
      rule: 'Under 10% keeps one bad result small; above 25% is overweight.', action: { label: 'See holdings', to: 'holdings' },
    });
    const stockTotal = stocks.reduce((n, p) => n + p.value!, 0);
    const sector = sliceBy(stocks, (p) => p.sector ?? 'Others')[0];
    if (stockTotal > 0 && stocks.length > 1)
      add({
        key: 'sector', title: 'Largest sector', max: 15, points: scale(sector.share, 35, 70, 15), finding: `${pct(sector.share)} of your stocks are in ${sector.label}`,
        rule: 'Under 35% of stocks in one sector.', action: { label: 'Plan a rebalance', to: 'rebalance' },
      });
  }

  const classes = sliceBy(priced, (p) => p.classKey);
  add({
    key: 'mix', title: 'Mix of asset types', max: 15,
    points: Math.round(scale(classes[0].share, 65, 100, 10) + Math.min(5, (classes.length - 1) * 2.5)),
    finding: `${classes.length} asset ${classes.length === 1 ? 'type' : 'types'}, the largest at ${pct(classes[0].share)}`,
    rule: 'Three or more types with none above about two thirds.', action: { label: 'Set a target mix', to: 'rebalance' },
  });

  const cash = priced.filter((p) => p.classKey === 'cash').reduce((n, p) => n + p.value!, 0);
  const cashShare = share(cash);
  const inflation = inflationOn(i.asOf);
  add({
    key: 'cash', title: 'Idle cash', max: 10, points: cashShare > 15 ? scale(cashShare, 15, 50, 10) : 10,
    finding: cash > 0 ? `${pct(cashShare)} is in cash${inflation ? `, losing about ${i.fmt((cash * inflation) / 100)} a year to inflation` : ''}` : 'No idle cash recorded here',
    rule: 'Above 15% drags on returns unless it is your emergency fund.', action: cashShare > 15 ? { label: 'Put it to work', to: 'rebalance' } : undefined,
  });

  if (i.drawdown)
    add({
      key: 'drawdown', title: 'Fall from the peak', max: 10, points: scale(i.drawdown.current * 100, 8, 35, 10),
      finding: `Now ${pct(i.drawdown.current * 100)} below its best day; the worst so far was ${pct(i.drawdown.max * 100)}`,
      rule: `Within 8% of the peak is normal movement${i.volatility === null ? '' : `; yours swings about ${pct(i.volatility * 100)} a year`}.`,
      action: { label: 'See performance', to: 'reports' },
    });
  else checks.push({ key: 'drawdown', title: 'Fall from the peak', max: 0, points: 0, state: 'unknown', finding: 'Not enough daily prices yet', rule: 'Judged after about six months of prices.' });

  if (i.fees.traded > 0) {
    const rate = (i.fees.paid / i.fees.traded) * 100;
    add({
      key: 'costs', title: 'Trading costs', max: 5, points: scale(rate, 0.3, 1.2, 5),
      finding: `${i.fmt(i.fees.paid)} in fees on ${i.fmt(i.fees.traded)} traded in 12 months (${rate.toFixed(2)}%)`,
      rule: 'About 0.3% a trade is usual for PSX brokers.', action: { label: 'See reports', to: 'reports' },
    });
  }

  const missing = i.positions.filter((p) => p.value === null || p.cost === null);
  add({
    key: 'records', title: 'Complete records', max: 5, points: scale(missing.length, 0, 4, 5),
    finding: missing.length ? `${missing.length} ${missing.length === 1 ? 'holding has' : 'holdings have'} no price or cost: ${missing.slice(0, 3).map((p) => p.ticker ?? p.name).join(', ')}` : 'Every holding has a price and a cost',
    rule: 'Gains and tax are only right when every cost is known.', action: missing.length ? { label: 'Fix records', to: 'holdings' } : undefined,
  });

  // Tax is information, not a score: the point is losses that could still be used this year.
  const losers = stocks.filter((p) => (p.gain ?? 0) < 0);
  const losses = -losers.reduce((n, p) => n + p.gain!, 0);
  checks.push({
    key: 'tax', title: `Tax year ${i.tax.taxYear}`, max: 0, points: 0, state: i.tax.realised > 0 && losses > 0 ? 'watch' : 'good',
    finding:
      i.tax.realised > 0 && losses > 0
        ? `${i.fmt(i.tax.realised)} of realised gains; ${i.fmt(losses)} of paper losses in ${losers.slice(0, 3).map((p) => p.key).join(', ')} could offset them if sold`
        : i.tax.realised > 0
          ? `${i.fmt(i.tax.realised)} of realised gains${i.tax.estimated === null ? '' : `, about ${i.fmt(i.tax.estimated)} tax`}`
          : 'No taxable gains realised so far',
    rule: i.tax.filerSet ? 'Losses offset gains made in the same tax year, 1 July to 30 June.' : 'Set your filer status to see the tax estimate.',
    action: i.tax.filerSet ? { label: 'See the tax report', to: 'reports' } : { label: 'Set filer status', to: 'settings' },
  });

  const max = checks.reduce((n, c) => n + c.max, 0);
  const score = max > 0 ? Math.round((checks.reduce((n, c) => n + c.points, 0) / max) * 100) : null;
  const order: Record<HealthState, number> = { act: 0, watch: 1, good: 2, unknown: 3 };
  checks.sort((a, b) => order[a.state] - order[b.state] || b.max - a.max);
  return {
    score, checks, effective: effective === null ? null : round(effective),
    grade: score === null ? null : score >= 80 ? 'Strong' : score >= 60 ? 'Good' : score >= 40 ? 'Needs work' : 'At risk',
  };
}
