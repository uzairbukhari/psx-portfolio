'use client';
// The Dashboard: what everything is worth and how it got there, today's moves, the mix, and what needs attention.
import { useMemo, useState } from 'react';
import { CalendarClock, ChevronRight } from 'lucide-react';
import { ASSET_CLASS_LABELS } from '@/lib/account-overview';
import { PERIOD_LABELS, periodReturn, versusIndex, type PeriodKey } from '@/lib/account-performance';
import { timeSeriesOption } from '@/lib/chart-kit';
import { money, moneyShort, taxSummary, type DisplayPart, type Portfolio } from '@/lib/portfolio';
import { moneyInFlows } from '@/lib/performance';
import type { SipBlueprint, SipClass } from '@/lib/sip-blueprint';
import { useAccountView, useGlance, usePerformance, type Performance } from './account-view';
import { track } from './analytics';
import { CLASS_COLOR } from './class-color';
import { EChart } from './charts/echart';
import { portfolioColor } from './portfolio-color';
import SipGlance from './sip-glance';
import { useOpenCompany } from './ticker-link';
import { TickerTile } from './ui-kit';
import { Bars, Card, Delta, Empty, Seg, Stats, bar, monthName, shortDay, signedPct, toneOf } from './ui';
import { useIncomeForecast } from './use-income-forecast';
import WhatChanged from './what-changed';

const PERIODS: PeriodKey[] = ['1d', '1w', '1m', '3m', 'ytd', '1y', 'all'];
const PERIOD_WORDS: Partial<Record<PeriodKey, string>> = { '1d': 'today', '1w': 'this week', '1m': 'in a month', '3m': 'in 3 months', ytd: 'this year', '1y': 'in a year', all: 'since you started' };

function NetWorth({ performance: { state, error, retry, perf, closes, series } }: { performance: Performance }) {
  const { overview, asOf } = useAccountView();
  const [period, setPeriod] = useState<PeriodKey>('all');
  const [versus, setVersus] = useState(false);
  const [at, setAt] = useState<number | null>(null);
  const range = useMemo(() => periodReturn(perf, period, asOf), [perf, period, asOf]);
  const rows = useMemo(() => (range ? perf.filter((p) => p.date >= range.from) : []), [perf, range]);
  const race = useMemo(() => (range && closes.length ? versusIndex(perf, closes, range.from) : null), [perf, closes, range]);
  const comparing = versus && race !== null;
  const hovered = at === null ? null : (rows[at] ?? null);
  const { total, performance } = overview;
  // Money still in plus what came back: the whole gain, from prices, sales and dividends.
  // Cash and holdings with an unknown cost are in the total but cannot be in a return, so they are not in the chart.
  const uncounted = Math.max(0, total.value - performance.endValue) > 1 ? total.value - performance.endValue : 0;
  const moneyIn = performance.flows.reduce((n, f) => n + Math.max(0, f.amount), 0);
  const totalReturn = performance.endValue - performance.flows.reduce((n, f) => n + f.amount, 0);
  const rising = (range?.gain ?? 0) >= 0;
  const indexChange = race ? race[race.length - 1].index - 100 : null;

  return (
    <section className="ui-card nw" data-span="8" aria-label="Net worth" data-tour="value">
      <div className="nw-top">
        <div>
          <h2>{hovered ? `${uncounted ? 'Counted holdings' : 'Net worth'}, ${shortDay(hovered.date, true)}` : 'Net worth'}</h2>
          <p className="nw-value">{total.incomplete.length && !total.value ? 'Prices needed' : money(Math.round(hovered ? hovered.value : total.value)).replace(/\.00$/, '')}</p>
          <p className="nw-change">
            {hovered ? (
              <>
                <Delta amount={hovered.value - hovered.netIn} percent={hovered.netIn > 0 ? ((hovered.value - hovered.netIn) / hovered.netIn) * 100 : undefined} />
                <span className="muted">on {moneyShort(hovered.netIn)} in at the time</span>
              </>
            ) : range ? (
              <>
                <Delta amount={range.gain} percent={range.twr * 100} />
                <span className="muted">
                  {range.partial || (period === 'all' && series?.startsLater) ? `since ${shortDay(range.from, true)}` : PERIOD_WORDS[period]}
                  {indexChange !== null && `, KSE-100 ${signedPct(indexChange)}`}
                </span>
              </>
            ) : (
              <span className="muted">{state === 'loading' ? 'Reading price history' : 'History appears after the first day of prices'}</span>
            )}
          </p>
        </div>
        <dl className="nw-total">
          <dt>Total return</dt>
          <dd className={toneOf(totalReturn)}>{performance.flows.length ? moneyShort(totalReturn) : '—'}</dd>
          <dd className="muted">
            {moneyIn > 0 ? `${signedPct((totalReturn / moneyIn) * 100, 1)} on ${moneyShort(moneyIn)} paid in` : 'No purchases recorded'}
          </dd>
        </dl>
      </div>
      {state === 'error' ? (
        <Empty title="Price history did not load" action={<button type="button" data-slot="ui-btn" className="ui-btn" onClick={retry}>Try again</button>}>{error}</Empty>
      ) : state === 'loading' ? (
        <div className="nw-chart skeleton" aria-hidden="true" />
      ) : rows.length > 1 ? (
        <EChart
          className="nw-chart"
          onHover={comparing ? undefined : setAt}
          label={`Net worth, ${PERIOD_LABELS[period]}: ${money(rows[0].value)} to ${money(rows[rows.length - 1].value)}.`}
          build={(t) =>
            comparing && race
              ? timeSeriesOption(t, {
                  name: 'You', zoom: false, data: race.map((d) => ({ x: d.date, y: d.you })), color: t.primary,
                  extra: [{ name: 'KSE-100', data: race.map((d) => d.index), color: t.muted, dashed: true }],
                  valueFormat: (n) => signedPct(n - 100), axisFormat: (n) => signedPct(n - 100, 0), dateLabel: (x, long) => shortDay(String(x), long),
                  rows: (i) => [{ label: 'KSE-100', value: signedPct(race[i].index - 100), tone: 'muted' }],
                })
              : timeSeriesOption(t, {
                  name: 'Net worth', zoom: false, bare: true, area: true, data: rows.map((d) => ({ x: d.date, y: d.value })), color: rising ? t.success : t.danger,
                  extra: [{ name: 'Money in', data: rows.map((d) => d.netIn), color: t.muted, dashed: true, step: true }],
                  valueFormat: (n) => money(Math.round(n)), dateLabel: (x, long) => shortDay(String(x), long),
                })
          }
        />
      ) : (
        <Empty title="Not enough history yet">The chart starts once there are two days of prices.</Empty>
      )}
      <div className="nw-foot">
        <Seg
          label="Chart range"
          value={period}
          options={PERIODS.map((k) => ({ value: k, label: k === 'all' ? 'ALL' : PERIOD_LABELS[k] }))}
          onChange={(k) => {
            setPeriod(k);
            setAt(null);
            if (k !== 'ytd' && k !== 'fy') track('chart_range_changed', { range: k });
          }}
        />
        <ul className="ui-legend">
          <li style={bar('var(--muted-foreground)')}><i />{comparing ? 'KSE-100' : 'Money in'}</li>
        </ul>
        <button type="button" data-slot="ui-btn" className="ui-btn" aria-pressed={comparing} disabled={!race} title={race ? undefined : 'The index history does not reach back that far.'} onClick={() => setVersus((v) => !v)}>
          Compare with KSE-100
        </button>
      </div>
      {(uncounted > 0 || total.incomplete.length > 0 || series?.startsLater || !!series?.unpricedTickers.length) && state !== 'loading' && (
        <p className="ui-note">
          {uncounted > 0 && `The chart leaves out ${moneyShort(uncounted)} in cash and holdings without a cost. `}
          {total.incomplete.join(' ')}
          {series?.startsLater ? ` The chart starts ${shortDay(series.points[0].date, true)}; earlier days could not be priced.` : ''}
          {series?.unpricedTickers.length ? ` No price history for ${series.unpricedTickers.join(', ')}.` : ''}
        </p>
      )}
    </section>
  );
}

function Movers() {
  const { positions } = useAccountView();
  const { companies, market, live } = useGlance();
  const open = useOpenCompany();
  const [side, setSide] = useState<'up' | 'down'>('up');
  const rows = useMemo(() => {
    const shares = new Map(positions.map((p) => [p.ticker, p.shares ?? 0]));
    return companies
      .filter((c) => c.changePercent !== null && c.price !== null && (side === 'up' ? c.changePercent > 0 : c.changePercent < 0) && shares.has(c.ticker))
      .sort((a, b) => (side === 'up' ? 1 : -1) * (b.changePercent! - a.changePercent!))
      .slice(0, 5)
      .map((c) => ({ ...c, effect: (c.change ?? 0) * (shares.get(c.ticker) ?? 0) }));
  }, [companies, positions, side]);
  return (
    <Card
      title="Top movers"
      span={4}
      note={market ? `Your stocks today · market ${market.label.toLowerCase()}${live ? ' · live' : ''}` : 'Your stocks today'}
      action={<Seg label="Movers" value={side} onChange={setSide} options={[{ value: 'up', label: 'Up' }, { value: 'down', label: 'Down' }]} />}
    >
      {rows.length ? (
        <ul className="row-list">
          {rows.map((c) => (
            <li key={c.ticker}>
              <button type="button" data-slot="row" onClick={() => open(c.ticker)}>
                <TickerTile ticker={c.ticker} size={28} />
                <span className="grow"><b>{c.ticker}</b><small>{c.name}</small></span>
                <span className="end"><Delta percent={c.changePercent} /><small className={toneOf(c.effect)}>{moneyShort(c.effect)}</small></span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title={companies.length ? `Nothing is ${side} today` : 'No prices for today yet'} />
      )}
    </Card>
  );
}

function Mix({ onOpen }: { onOpen: () => void }) {
  const { overview } = useAccountView();
  const classes = [...overview.classes].filter((c) => c.value > 0).sort((a, b) => b.value - a.value);
  const cash = classes.find((c) => c.key === 'cash');
  return (
    <Card title="Asset mix" span={4} action={<button type="button" data-slot="link" className="sw-link" onClick={onOpen}>Analyse <ChevronRight size={14} aria-hidden="true" /></button>}>
      {classes.length ? (
        <>
          <div className="ui-split" aria-hidden="true">
            {classes.map((c) => <i key={c.key} style={{ ...bar(CLASS_COLOR[c.key]), flex: c.value }} />)}
          </div>
          <ul className="mix-list">
            {classes.map((c) => (
              <li key={c.key} style={bar(CLASS_COLOR[c.key])}>
                <i aria-hidden="true" />
                <span>{c.label}<small>{c.count} {c.count === 1 ? 'holding' : 'holdings'}</small></span>
                <span className="end">{moneyShort(c.value)}<small>{c.gain === null || c.key === 'cash' ? `${c.share.toFixed(1)}%` : <>{c.share.toFixed(1)}% <span className={toneOf(c.gain)}>{signedPct(c.gainPercent ?? 0, 1)}</span></>}</small></span>
              </li>
            ))}
          </ul>
          <p className="ui-note">{cash ? `${(100 - cash.share).toFixed(0)}% invested, ${cash.share.toFixed(0)}% in cash.` : 'Fully invested. Add cash accounts to see your full net worth.'}</p>
        </>
      ) : (
        <Empty title="Add prices to see the mix" />
      )}
    </Card>
  );
}

function Upcoming({ income: { forecast, loading }, onOpen }: { income: ReturnType<typeof useIncomeForecast>; onOpen: () => void }) {
  const rows = forecast?.rows.slice(0, 4) ?? [];
  return (
    <Card title="Upcoming income" span={4} note={forecast?.rows.length ? `About ${moneyShort(forecast.total.net)} in the next 12 months, after tax` : undefined} action={<button type="button" data-slot="link" className="sw-link" onClick={onOpen}>All income <ChevronRight size={14} aria-hidden="true" /></button>}>
      {loading ? (
        <div className="skeleton" style={{ height: 150 }} aria-hidden="true" />
      ) : rows.length ? (
        <ul className="row-list">
          {rows.map((r) => (
            <li key={r.ticker + r.bookClosureStart}>
              <div>
                <CalendarClock size={17} aria-hidden="true" />
                <span className="grow"><b>{r.ticker}</b><small>{r.status === 'announced' ? `Books close ${shortDay(r.bookClosureStart)}` : 'Likely, as last year'}</small></span>
                <span className="end">{moneyShort(r.net)}<small>{monthName(r.month, true)}</small></span>
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <Empty title="No dividends expected yet">They appear when a company you hold announces one.</Empty>
      )}
    </Card>
  );
}

function Market() {
  const { index, breadth, series, market } = useGlance();
  const up = (index?.change ?? 0) >= 0;
  return (
    <Card title="KSE-100" span={4} note={market ? `Market ${market.label.toLowerCase()}` : undefined} action={index ? <Delta percent={index.changePercent} badge /> : undefined}>
      {index ? (
        <>
          <p className="mk-value">{index.close.toLocaleString('en-US', { maximumFractionDigits: 2 })}</p>
          <Spark points={series.map((s) => s.value)} up={up} />
          {breadth && breadth.covered > 0 && (
            <>
              <div className="ui-split" aria-hidden="true">
                <i style={{ ...bar('var(--success)'), flex: breadth.advances }} />
                <i style={{ ...bar('var(--border-strong)'), flex: breadth.unchanged }} />
                <i style={{ ...bar('var(--danger)'), flex: breadth.declines }} />
              </div>
              <p className="ui-note">{breadth.advances} shares up, {breadth.declines} down, {breadth.unchanged} unchanged.</p>
            </>
          )}
        </>
      ) : (
        <Empty title="No reading yet">It appears after the next market session.</Empty>
      )}
    </Card>
  );
}

export function Spark({ points, up, height = 48 }: { points: number[]; up: boolean; height?: number }) {
  if (points.length < 2) return null;
  const lo = Math.min(...points);
  const span = Math.max(...points) - lo || 1;
  const xy = points.map((v, i) => `${((i / (points.length - 1)) * 300).toFixed(1)},${(height - 2 - ((v - lo) / span) * (height - 4)).toFixed(1)}`).join(' ');
  return (
    <svg className="spark" data-dir={up ? 'up' : 'down'} viewBox={`0 0 300 ${height}`} preserveAspectRatio="none" height={height} aria-hidden="true">
      <polyline points={xy} fill="none" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

function SipCard({ p, month, onSetup }: { p: Portfolio; month: string; onSetup: () => void }) {
  const budget = p.budgets[month];
  const put = moneyInFlows(p).flows.filter((f) => f.date.startsWith(month)).reduce((n, f) => n + f.amount, 0);
  return (
    <Card title="Monthly investing" span={4}>
      <Empty title={budget ? `${moneyShort(put)} of ${moneyShort(budget)} invested in ${monthName(month)}` : 'No monthly plan yet'} action={<button type="button" data-slot="ui-btn" className="ui-btn" onClick={onSetup}>Set up a SIP plan</button>}>
        Choose a monthly amount and how to split it; this card then tracks each step.
      </Empty>
    </Card>
  );
}

export default function DashboardHome({
  month,
  sipBlueprint,
  sipParts,
  onOpenSip,
  onOpenPortfolio,
  onTab,
}: {
  month: string;
  /** My SIP plan (account-wide). */
  sipBlueprint: SipBlueprint | null;
  /** Every portfolio, because the SIP plan covers the whole account whichever portfolio is on screen. */
  sipParts: DisplayPart[];
  onOpenSip: (step?: SipClass) => void;
  onOpenPortfolio: (id: string) => void;
  onTab: (tab: string) => void;
}) {
  const { p, parts, isAll, asOf, overview, positions, today, rates } = useAccountView();
  const { index } = useGlance();
  const open = useOpenCompany();
  const performance = usePerformance();
  const { perf } = performance;
  const payouts = useIncomeForecast(parts, asOf);
  const realised = useMemo(() => {
    const taxes = parts.map((part) => taxSummary(part.portfolio));
    return { gain: taxes.reduce((n, t) => n + t.totalRealizedGain, 0), sales: taxes.reduce((n, t) => n + t.sales.length, 0) };
  }, [parts]);
  const week = useMemo(() => {
    const r = periodReturn(perf, '1w', asOf);
    return r && !r.partial && r.startValue > 0 ? { delta: r.endValue - r.startValue, added: r.netFlow, fromPrices: r.gain, base: r.startValue } : null;
  }, [perf, asOf]);
  const { total, returns, income, classes } = overview;
  const cash = classes.find((c) => c.key === 'cash')?.value ?? 0;
  const known = classes.filter((c) => c.gain !== null);
  const unrealised = total.gain ?? (known.length ? known.reduce((n, c) => n + c.gain!, 0) : null);
  const hasStocks = positions.some((h) => h.ticker);
  const budget = p.budgets[month];
  const sip = useMemo(
    () => (budget === undefined ? null : { budget, invested: moneyInFlows(p).flows.filter((f) => f.date.startsWith(month)).reduce((n, f) => n + f.amount, 0) }),
    [p, budget, month],
  );

  return (
    <div className="ui-grid home">
      <NetWorth performance={performance} />
      <Mix onOpen={() => onTab('reports')} />
      <Stats
        label="Key figures"
        items={[
          hasStocks && { label: 'Day’s P&L', value: today ? <Delta amount={today.amount} /> : '—', note: today ? `${signedPct(today.percent)}${index ? `, index ${signedPct(index.changePercent)}` : ''}` : 'Waiting for prices' },
          { label: 'Unrealised gain', value: unrealised === null ? '—' : moneyShort(unrealised), tone: toneOf(unrealised), note: total.gain === null ? 'Known costs only' : total.gainPercent === null ? undefined : `${signedPct(total.gainPercent, 1)} on cost` },
          { label: 'Realised gain', value: moneyShort(realised.gain), tone: toneOf(realised.gain), note: realised.sales ? `${realised.sales} stock ${realised.sales === 1 ? 'sale' : 'sales'}` : 'No stock sales yet' },
          { label: 'Invested', value: moneyShort(total.value - cash), note: cash ? `${moneyShort(cash)} in cash` : 'No cash recorded' },
          { label: 'Return per year', value: returns.rate === null ? '—' : signedPct(returns.rate * 100, 1), tone: toneOf(returns.rate), note: returns.rate === null ? (returns.blockedBy ?? 'After 90 days of history') : 'Weighted by your cash flows' },
          { label: 'Dividends, tax year', value: moneyShort(income.received), note: income.expectedCount ? `${moneyShort(income.expected)} expected` : `${moneyShort(income.receivedPrevious)} last year` },
        ]}
      />
      {hasStocks && <Movers />}
      <WhatChanged income={payouts} parts={parts} asOf={asOf} options={rates} week={week} sip={sip} blueprint={sipBlueprint} rates={rates} onOpenSip={() => onOpenSip()} onTab={onTab} />
      <Market />
      {sipBlueprint ? (
        <div data-span="4" className="cell"><SipGlance b={sipBlueprint} parts={sipParts} rates={rates} asOf={asOf} onOpen={onOpenSip} /></div>
      ) : (
        <SipCard p={p} month={month} onSetup={() => onOpenSip()} />
      )}
      <Upcoming income={payouts} onOpen={() => onTab('income')} />
      {isAll ? (
        <Card title="Portfolios" span={4}>
          <Bars
            label="Portfolios by value"
            rows={overview.portfolios.map((x, i) => ({
              key: x.id, name: x.name, share: x.share, color: portfolioColor(i), onClick: () => onOpenPortfolio(x.id),
              amount: <>{moneyShort(x.value)} {x.gainPercent !== null && <span className={toneOf(x.gainPercent)}>{signedPct(x.gainPercent, 1)}</span>}</>,
            }))}
          />
        </Card>
      ) : (
        <Card title="Largest holdings" span={4} action={<button type="button" data-slot="link" className="sw-link" onClick={() => onTab('holdings')}>All holdings <ChevronRight size={14} aria-hidden="true" /></button>}>
          <Bars
            label="Largest holdings"
            rows={positions.filter((h) => h.value).slice(0, 5).map((h) => ({
              key: h.key, name: h.ticker ?? h.name, amount: moneyShort(h.value), share: total.value > 0 ? (h.value! / total.value) * 100 : 0,
              color: CLASS_COLOR[h.classKey], onClick: h.ticker ? () => open(h.ticker!) : undefined,
            }))}
          />
          <p className="ui-note">{[...new Set(positions.map((h) => ASSET_CLASS_LABELS[h.classKey]))].join(', ')}.</p>
        </Card>
      )}
    </div>
  );
}
