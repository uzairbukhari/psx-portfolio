'use client';
// Analytics: where the money is, how it has done, how healthy the mix is, and the detailed reports of each class.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { CircleAlert, CircleCheck, CircleDashed, TriangleAlert } from 'lucide-react';
import { ASSET_CLASS_LABELS, type AssetClassKey } from '@/lib/account-overview';
import { MIN_RISK_OBSERVATIONS, PERIOD_LABELS, drawdown, monthlyReturns, periodReturn, riskStats, versusIndex, type PeriodKey } from '@/lib/account-performance';
import { attribution } from '@/lib/attribution';
import { barOption, classColor, compact, hBarOption, timeSeriesOption, treemapOption, type TreeNode } from '@/lib/chart-kit';
import { healthCheck, type HealthAction, type HealthState } from '@/lib/health-check';
import { allocationTree, type InsightNode } from '@/lib/insights';
import { CONCENTRATION_LIMIT_PERCENT } from '@/lib/insights-guided';
import { money, moneyShort, taxSummary, taxYearOf } from '@/lib/portfolio';
import { EXPOSURE_LABELS, sliceBy, type Exposure, type Slice } from '@/lib/positions';
import type { ChartTokens } from '@/lib/chart-kit';
import { useAccountView, usePerformance, type Performance } from './account-view';
import { track } from './analytics';
import { CLASS_COLOR } from './class-color';
import { EChart } from './charts/echart';
import { useOpenCompany } from './ticker-link';
import { Bars, Card, Delta, Empty, Seg, Stats, monthName, shortDay, signedPct, toneOf } from './ui';

export type AnalyticsView = 'allocation' | 'performance' | 'health' | 'reports';
const VIEWS: { value: AnalyticsView; label: string }[] = [
  { value: 'allocation', label: 'Allocation' },
  { value: 'performance', label: 'Performance' },
  { value: 'health', label: 'Health check' },
  { value: 'reports', label: 'Reports' },
];
const SECTOR_LIMIT = 35;
const cat = (i: number) => `var(--cat-${(i % 7) + 1})`;

const toTree = (t: ChartTokens, nodes: InsightNode[]): TreeNode[] =>
  nodes.map((n) => ({ name: n.name, value: n.children?.length ? undefined : n.value, ticker: n.ticker, color: classColor(t, n.classKey), children: n.children ? toTree(t, n.children) : undefined }));

function Allocation({ onTab }: { onTab: (tab: string) => void }) {
  const { parts, asOf, rates, positions, overview } = useAccountView();
  const open = useOpenCompany();
  const tree = useMemo(() => allocationTree(parts, asOf, rates), [parts, asOf, rates]);
  const [by, setBy] = useState<'exposure' | 'class'>('exposure');
  const priced = positions.filter((p) => p.value !== null && p.value > 0);
  const total = priced.reduce((n, p) => n + p.value!, 0);
  if (!(total > 0)) return <Card><Empty title="Nothing to break down yet">Add a holding with a price and its place in your mix shows here.</Empty></Card>;
  const classes = sliceBy(priced, (p) => p.classKey, (k) => ASSET_CLASS_LABELS[k as AssetClassKey]);
  const exposures = sliceBy(priced, (p) => p.exposure, (k) => EXPOSURE_LABELS[k as Exposure]);
  const stocks = priced.filter((p) => p.ticker);
  const sectors = sliceBy(stocks, (p) => p.sector ?? 'Others');
  const share = (v: number) => (v / total) * 100;
  const over = priced.filter((p) => p.classKey !== 'cash' && share(p.value!) > CONCENTRATION_LIMIT_PERCENT);
  const top5 = share(priced.slice(0, 5).reduce((n, p) => n + p.value!, 0));
  const heavySector = sectors.length > 1 && sectors[0].share > SECTOR_LIMIT ? sectors[0] : null;
  const abroad = exposures.filter((e) => e.key !== 'PKR').reduce((n, e) => n + e.share, 0);
  const rows = (slices: Slice[], color: (s: Slice, i: number) => string) =>
    slices.map((s, i) => ({ key: s.key, name: s.label, amount: moneyShort(s.value), share: s.share, color: color(s, i) }));
  return (
    <div className="ui-grid">
      {(over.length > 0 || heavySector) && (
        <div className="alert-row" role="status">
          <TriangleAlert size={17} aria-hidden="true" />
          <p>
            {over.map((p) => `${p.ticker ?? p.name} is ${share(p.value!).toFixed(0)}% of everything, above the ${CONCENTRATION_LIMIT_PERCENT}% guide.`).join(' ')}
            {heavySector && ` ${heavySector.label} is ${heavySector.share.toFixed(0)}% of your stocks, above the ${SECTOR_LIMIT}% guide.`}
          </p>
          <button type="button" data-slot="ui-btn" className="ui-btn" onClick={() => onTab('rebalance')}>Plan a rebalance</button>
        </div>
      )}
      <Card title="Everything you own" span={8} note={`${moneyShort(total)} across ${priced.length} ${priced.length === 1 ? 'holding' : 'holdings'}. Select a company to open it.`}>
        <EChart
          className="map-chart"
          label={`Treemap of ${priced.length} holdings by value. Largest: ${priced.slice(0, 3).map((p) => `${p.ticker ?? p.name} ${share(p.value!).toFixed(0)}%`).join(', ')}.`}
          build={(t) => treemapOption(t, { root: toTree(t, tree.root), total: tree.total, valueFormat: moneyShort })}
          onPick={(p) => {
            const leaf = positions.find((x) => (x.ticker ?? x.name) === p.name);
            if (leaf?.ticker) open(leaf.ticker);
          }}
        />
      </Card>
      <Card title="Concentration" span={4} note={`The five largest are ${top5.toFixed(0)}% of the total.`}>
        <Bars
          label="Largest holdings"
          scale={Math.max(CONCENTRATION_LIMIT_PERCENT * 1.5, share(priced[0].value!))}
          rows={priced.slice(0, 8).map((p) => ({ key: p.key, name: p.ticker ?? p.name, amount: moneyShort(p.value), share: share(p.value!), color: over.includes(p) ? 'var(--warn-ink)' : CLASS_COLOR[p.classKey], warn: over.includes(p), target: CONCENTRATION_LIMIT_PERCENT, onClick: p.ticker ? () => open(p.ticker!) : undefined }))}
        />
        <p className="ui-note">The mark is the {CONCENTRATION_LIMIT_PERCENT}% guide for a single holding.</p>
      </Card>
      <Card title={by === 'exposure' ? 'Geography and currency' : 'Asset class'} span={6} note={by === 'exposure' ? (abroad > 0 ? `${abroad.toFixed(0)}% does not depend on the rupee alone.` : 'Everything depends on Pakistan and the rupee.') : `${classes.length} of 7 classes held.`} action={<Seg label="Split by" value={by} onChange={setBy} options={[{ value: 'exposure', label: 'Currency' }, { value: 'class', label: 'Class' }]} />}>
        <Bars label={by === 'exposure' ? 'By currency' : 'By asset class'} scale={100} rows={by === 'exposure' ? rows(exposures, (_, i) => cat(i)) : rows(classes, (s) => CLASS_COLOR[s.key as AssetClassKey])} />
      </Card>
      <Card title="Stock sectors" span={6} note={sectors.length ? `${sectors.length} ${sectors.length === 1 ? 'sector' : 'sectors'} in ${moneyShort(stocks.reduce((n, p) => n + p.value!, 0))} of stocks.` : undefined}>
        {sectors.length ? (
          <Bars label="Stocks by sector" scale={Math.max(SECTOR_LIMIT, sectors[0].share)} rows={rows(sectors, (_, i) => cat(i)).map((r, i) => ({ ...r, warn: i === 0 && !!heavySector }))} />
        ) : (
          <Empty title="No stocks in this view" />
        )}
      </Card>
      {overview.total.incomplete.length > 0 && <p className="ui-note">{overview.total.incomplete.join(' ')}</p>}
    </div>
  );
}

const TABLE: PeriodKey[] = ['1w', '1m', '3m', '6m', 'ytd', 'fy', '1y', 'all'];

function PerformanceView({ performance }: { performance: Performance }) {
  const { parts, asOf, rates } = useAccountView();
  const { state, error, retry, perf, closes, eod, fundNavs, series } = performance;
  const open = useOpenCompany();
  const [period, setPeriod] = useState<PeriodKey>('all');
  const range = useMemo(() => periodReturn(perf, period, asOf), [perf, period, asOf]);
  const race = useMemo(() => (range && closes.length ? versusIndex(perf, closes, range.from) : null), [perf, closes, range]);
  const table = useMemo(
    () =>
      TABLE.flatMap((k) => {
        const r = periodReturn(perf, k, asOf);
        if (!r || (r.partial && k !== 'all')) return [];
        const v = closes.length ? versusIndex(perf, closes, r.from) : null;
        return [{ k, r, index: v ? v[v.length - 1].index - 100 : null }];
      }),
    [perf, closes, asOf],
  );
  const risk = useMemo(() => riskStats(perf, closes, asOf), [perf, closes, asOf]);
  const falls = useMemo(() => drawdown(perf), [perf]);
  const months = useMemo(() => monthlyReturns(perf).slice(-24), [perf]);
  const why = useMemo(
    () => (state === 'loading' ? null : attribution(parts, eod, period === 'all' ? null : (range?.from ?? null), asOf, { ...rates, fundNavs })),
    [state, parts, eod, period, range?.from, asOf, rates, fundNavs],
  );
  if (state === 'loading') return <Card><div className="skeleton" style={{ height: 320 }} aria-label="Loading price history" /></Card>;
  if (state === 'error') return <Card><Empty title="Price history did not load" action={<button type="button" data-slot="ui-btn" className="ui-btn" onClick={retry}>Try again</button>}>{error}</Empty></Card>;
  if (state === 'empty' || !range) return <Card><Empty title="Not enough history yet">Returns need at least two days of prices for holdings with a known cost.</Empty></Card>;
  const last = race?.[race.length - 1];
  const movers = why ? [...why.rows.slice(0, 6), ...why.rows.slice(6).slice(-4)].filter((r) => r.gain !== 0) : [];
  return (
    <>
      <div className="page-bar">
        <Seg label="Period" value={period} onChange={setPeriod} options={(['1m', '3m', '6m', 'ytd', '1y', 'all'] as PeriodKey[]).map((k) => ({ value: k, label: k === 'all' ? 'ALL' : PERIOD_LABELS[k] }))} />
        <span className="muted">From {shortDay(range.from, true)}</span>
      </div>
      <div className="ui-grid">
        <Stats
          label="Performance figures"
          items={[
            { label: 'Your return', value: signedPct(range.twr * 100), tone: toneOf(range.twr), note: 'New money removed' },
            { label: 'KSE-100', value: last ? signedPct(last.index - 100) : '—', note: last ? `You are ${Math.abs(last.you - last.index).toFixed(1)} points ${last.you >= last.index ? 'ahead' : 'behind'}` : 'No index history that far back' },
            { label: 'Gain', value: <Delta amount={range.gain} />, note: `${moneyShort(range.netFlow)} added in the period` },
            { label: 'Swings in a year', value: risk.available ? `${(risk.volatility * 100).toFixed(1)}%` : '—', note: risk.available ? (risk.beta === null ? undefined : `Moves ${risk.beta.toFixed(2)} for each 1 of the index`) : `After ${MIN_RISK_OBSERVATIONS} days, ${risk.observations} so far` },
            { label: 'Worst fall', value: `${(Math.abs(falls.max) * 100).toFixed(1)}%`, note: falls.troughDate && falls.max !== 0 ? `Low on ${shortDay(falls.troughDate, true)}` : 'No fall so far' },
          ]}
        />
        <Card title="You against the KSE-100" span={8} note="Both start at 0%. The index counts dividends, and so does your line.">
          {race ? (
            <EChart
              className="line-chart"
              label={`Your return ${signedPct(race[race.length - 1].you - 100)} against ${signedPct(race[race.length - 1].index - 100)} for the KSE-100.`}
              build={(t) =>
                timeSeriesOption(t, {
                  name: 'You', data: race.map((d) => ({ x: d.date, y: d.you })), color: t.primary,
                  extra: [{ name: 'KSE-100', data: race.map((d) => d.index), color: t.muted, dashed: true }],
                  valueFormat: (n) => signedPct(n - 100), axisFormat: (n) => signedPct(n - 100, 0), dateLabel: (x, long) => shortDay(String(x), long),
                  rows: (i) => [{ label: 'KSE-100', value: signedPct(race[i].index - 100), tone: 'muted' }],
                })
              }
            />
          ) : (
            <Empty title="No index history for this period">Pick a shorter period to compare.</Empty>
          )}
        </Card>
        <Card title="By period" span={4}>
          <table className="dt mini" aria-label="Returns by period">
            <thead><tr><th data-left>Period</th><th>You</th><th>KSE-100</th></tr></thead>
            <tbody>
              {table.map(({ k, r, index }) => (
                <tr key={k}><td data-left>{PERIOD_LABELS[k]}</td><td className={toneOf(r.twr)}>{signedPct(r.twr * 100, 1)}</td><td className={toneOf(index)}>{index === null ? '—' : signedPct(index, 1)}</td></tr>
              ))}
            </tbody>
          </table>
        </Card>
        <Card title="What made the return" span={8} note={why ? `${moneyShort(why.gain)} earned${period === 'all' ? ' since your first entry' : ''}${why.leftOut.length ? `. Left out, price or cost unknown: ${why.leftOut.slice(0, 5).join(', ')}` : ''}` : undefined}>
          {movers.length ? (
            <EChart
              height={movers.length * 32 + 40}
              label={`Gain by holding. Best: ${movers[0].name} ${money(movers[0].gain)}.`}
              build={(t) =>
                hBarOption(t, {
                  name: 'Gain', diverging: true, selectable: true, cats: movers.map((r) => r.ticker ?? r.name), values: movers.map((r) => r.gain), valueFormat: money, labelFormat: compact, axisFormat: compact,
                  rows: (i) => [{ label: 'Of the whole return', value: `${signedPct(movers[i].points)} pts` }, ...(movers[i].income ? [{ label: 'Dividends inside', value: money(movers[i].income) }] : [])],
                })
              }
              onPick={(p) => {
                const row = movers.find((r) => (r.ticker ?? r.name) === p.name);
                if (row?.ticker) open(row.ticker);
              }}
            />
          ) : (
            <Empty title="No gains or losses in this period" />
          )}
        </Card>
        <Card title="By asset class" span={4} note="Points of your whole return">
          {why?.classes.length ? (
            <ul className="row-list">
              {why.classes.map((c) => (
                <li key={c.key}><div><span className="grow"><b>{c.label}</b><small>{moneyShort(c.gain)}</small></span><span className={`end ${toneOf(c.points) ?? ''}`}>{signedPct(c.points)}</span></div></li>
              ))}
            </ul>
          ) : (
            <Empty title="Nothing to show" />
          )}
        </Card>
        <Card title="Return each month" span={12}>
          <EChart
            className="bar-chart"
            label={`Monthly returns for ${months.length} months.`}
            build={(t) => barOption(t, { cats: months.map((m) => `${monthName(m.month)} ’${m.month.slice(2, 4)}`), series: [{ name: 'Return', data: months.map((m) => m.twr * 100), color: t.success }], bySign: true, valueFormat: (n) => signedPct(n), axisFormat: (n) => `${n}%`})}
          />
        </Card>
        {series?.startsLater && <p className="ui-note">History starts {shortDay(series.points[0].date, true)}; earlier days could not be priced.</p>}
      </div>
    </>
  );
}

const STATE: Record<HealthState, { icon: typeof CircleCheck; label: string }> = {
  good: { icon: CircleCheck, label: 'Good' },
  watch: { icon: CircleAlert, label: 'Watch' },
  act: { icon: TriangleAlert, label: 'Needs action' },
  unknown: { icon: CircleDashed, label: 'Not known yet' },
};

function Health({ performance, onTo }: { performance: Performance; onTo: (to: HealthAction, key: string) => void }) {
  const { p, parts, asOf, positions } = useAccountView();
  const { perf, closes } = performance;
  useEffect(() => track('tool_used', { tool: 'health_opened' }), []);
  const report = useMemo(() => {
    const risk = riskStats(perf, closes, asOf);
    const yearAgo = `${Number(asOf.slice(0, 4)) - 1}${asOf.slice(4)}`;
    let paid = 0;
    let traded = 0;
    for (const { portfolio } of parts)
      for (const t of portfolio.trades) {
        if (t.voided || t.price === null || t.date <= yearAgo || (t.kind !== 'buy' && t.kind !== 'sell')) continue;
        paid += t.fees;
        traded += t.shares * t.price;
      }
    const year = taxSummary(p).taxYears.find((y) => y.taxYear === taxYearOf(asOf));
    return healthCheck({
      asOf, positions, fmt: moneyShort, fees: { paid, traded },
      drawdown: risk.available ? { current: Math.abs(risk.currentDrawdown), max: Math.abs(risk.maxDrawdown) } : null,
      volatility: risk.available ? risk.volatility : null,
      tax: { taxYear: taxYearOf(asOf), realised: year?.netTaxableGain ?? 0, estimated: year?.estimatedTax ?? null, filerSet: !!p.taxProfile },
    });
  }, [p, parts, asOf, positions, perf, closes]);
  if (report.score === null) return <Card><Empty title="Nothing to check yet">Add a holding with a price first.</Empty></Card>;
  const act = report.checks.filter((c) => c.state === 'act').length;
  const watch = report.checks.filter((c) => c.state === 'watch').length;
  return (
    <div className="ui-grid">
      <Card span={4} label="Health score" className="hc-score">
        <div className="hc-dial" style={{ '--v': report.score } as React.CSSProperties} data-state={report.score >= 60 ? 'good' : report.score >= 40 ? 'watch' : 'act'}>
          <b>{report.score}</b><small>out of 100</small>
        </div>
        <h2>{report.grade}</h2>
        <p>
          {act ? `${act} ${act === 1 ? 'thing needs' : 'things need'} action` : 'Nothing needs action'}
          {watch ? ` and ${watch} to watch.` : '.'}
          {report.effective !== null && ` Your money is as spread out as ${report.effective.toFixed(1)} equal holdings.`}
        </p>
        <p className="ui-note">Worked out on your device from common rules of thumb. It is not investment advice.</p>
      </Card>
      <Card span={8} title="Checks">
        <ul className="hc-list">
          {report.checks.map((c) => {
            const { icon: Icon, label } = STATE[c.state];
            return (
              <li key={c.key} data-state={c.state}>
                <Icon size={18} aria-label={label} />
                <div><b>{c.title}</b><p>{c.finding}</p><small>{c.rule}</small></div>
                <span className="end">
                  {c.max > 0 && <small>{c.points} of {c.max}</small>}
                  {c.action && <button type="button" data-slot="link" className="sw-link" onClick={() => onTo(c.action!.to, c.key)}>{c.action.label}</button>}
                </span>
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}

export default function AnalyticsPage({ view, onView, onTab, children }: { view: AnalyticsView; onView: (v: AnalyticsView) => void; onTab: (tab: string) => void; /** The detailed reports. */ children: ReactNode }) {
  const performance = usePerformance();
  return (
    <>
      <div className="page-bar"><Seg label="Analytics view" value={view} onChange={onView} options={VIEWS} /></div>
      {view === 'allocation' && <Allocation onTab={onTab} />}
      {view === 'performance' && <PerformanceView performance={performance} />}
      {view === 'health' && <Health performance={performance} onTo={(to, key) => (to === 'reports' ? onView(key === 'drawdown' ? 'performance' : 'reports') : onTab(to))} />}
      {view === 'reports' && children}
    </>
  );
}
