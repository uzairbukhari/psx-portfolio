'use client';
// The net worth chart on Holdings: what everything you hold was worth over time, next to the money you put in, with
// the return for the chosen period (time-weighted, so adding money never looks like a gain) and an optional
// comparison with the KSE-100 on the same dates. All figures come from `lib/account-performance.ts`.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { EChart } from './charts/echart';
import { TabLoader } from './tab-loader';
import { compact as compactNum, timeSeriesOption, type TipRow } from '@/lib/chart-kit';
import {
  PERIOD_LABELS,
  accountValueSeries,
  indexCloses,
  monthlyReturns,
  riskStats,
  performanceSeries,
  periodReturn,
  versusIndex,
  type PeriodKey,
} from '@/lib/account-performance';
import type { AccountOverview } from '@/lib/account-overview';
import { fundAssetIds, heldStockTickers, firstLedgerDate } from '@/lib/account-performance-inputs';
import type { FxRateRow } from '@/lib/fx-rates';
import type { MetalRateRow } from '@/lib/metal-rates';
import type { FundNavRow } from '@/lib/mufap';
import type { PlanNavRow } from '@/lib/plans';
import { money, moneyShort, type DisplayPart } from '@/lib/portfolio';
import { useFundNavHistories, useKse100, useStockHistories } from './use-performance-data';

const PERIODS: PeriodKey[] = ['1m', '3m', '6m', 'ytd', 'fy', '1y', 'all'];
const signedMoney = (n: number) => `${n >= 0 ? '+' : '−'}${moneyShort(Math.abs(n))}`;
const pct = (fraction: number, digits = 1) => `${fraction >= 0 ? '+' : '−'}${Math.abs(fraction * 100).toFixed(digits)}%`;
const dateLabel = (date: string, withYear: boolean) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: withYear ? '2-digit' : undefined,
    timeZone: 'UTC',
  });

export default function AccountPerformanceCard({
  parts,
  overview,
  asOf,
  metalRates,
  fxRates,
  fundNavs,
  planNavs,
  fallback,
  onWeek,
}: {
  parts: DisplayPart[];
  overview: AccountOverview;
  asOf: string;
  metalRates: MetalRateRow[];
  /** Recent rates and the stored history together, so a rate can be found for any past day. */
  fxRates: FxRateRow[];
  fundNavs: FundNavRow[];
  planNavs: PlanNavRow[];
  /** Shown when there is not enough history to draw (for example, money in by class). */
  fallback?: ReactNode;
  /** Told the last seven days (net worth change split into money added and market movement) once history is loaded. */
  onWeek?: (week: { delta: number; added: number; fromPrices: number; base: number } | null) => void;
}) {
  const [period, setPeriod] = useState<PeriodKey>('all');
  const [compare, setCompare] = useState(false);
  const skip = useMemo(() => new Set(overview.performance.skippedTickers), [overview.performance.skippedTickers]);
  const assetIds = useMemo(() => new Set(overview.performance.includedAssetIds), [overview.performance.includedAssetIds]);
  const tickers = useMemo(() => heldStockTickers(parts, skip), [parts, skip]);
  const first = useMemo(() => firstLedgerDate(parts), [parts]);
  const from = useMemo(
    () => (first ? new Date(Date.parse(`${first}T00:00:00Z`) - 14 * 86_400_000).toISOString().slice(0, 10) : ''),
    [first],
  );
  const stocks = useStockHistories(tickers, from);
  const fundIds = useMemo(() => fundAssetIds(parts, assetIds), [parts, assetIds]);
  const fundHistory = useFundNavHistories(fundIds);
  const kse = useKse100();

  const series = useMemo(() => {
    if (stocks.eod === null || fundHistory === null) return null;
    return accountValueSeries({
      parts,
      eod: stocks.eod,
      metalRates,
      fxRates,
      fundNavs: [...fundNavs, ...fundHistory],
      planNavs,
      skipTickers: skip,
      assetIds,
      flows: overview.performance.flows,
      asOf,
      endValue: overview.performance.endValue,
    });
  }, [stocks.eod, fundHistory, parts, metalRates, fxRates, fundNavs, planNavs, skip, assetIds, overview.performance, asOf]);
  const perf = useMemo(() => (series ? performanceSeries(series.points, overview.performance.flows) : []), [series, overview.performance.flows]);
  useEffect(() => {
    if (!onWeek) return;
    const last = perf[perf.length - 1];
    const start = new Date(Date.parse(`${asOf}T00:00:00Z`) - 7 * 86_400_000).toISOString().slice(0, 10);
    let base = -1;
    for (let i = 0; i < perf.length; i++) if (perf[i].date <= start) base = i;
    if (!last || base < 0 || base >= perf.length - 1 || !(perf[base].value > 0)) return onWeek(null);
    const added = perf.slice(base + 1).reduce((n, p) => n + p.flow, 0);
    const delta = last.value - perf[base].value;
    onWeek({ delta, added, fromPrices: delta - added, base: perf[base].value });
  }, [perf, asOf, onWeek]);
  const closes = useMemo(() => (kse ? indexCloses(kse, asOf) : []), [kse, asOf]);
  const range = useMemo(() => periodReturn(perf, period, asOf), [perf, period, asOf]);
  const rows = useMemo(() => (range ? perf.filter((p) => p.date >= range.from) : []), [perf, range]);
  const versus = useMemo(() => (range && closes.length ? versusIndex(perf, closes, range.from) : null), [perf, closes, range]);
  const indexChange = versus ? versus[versus.length - 1].index / 100 - 1 : null;
  const showCompare = compare && versus !== null;
  const table = useMemo(() => PERIODS.map((k) => ({ key: k, r: periodReturn(perf, k, asOf) })).filter((x) => x.r && !x.r.partial), [perf, asOf]);
  const risk = useMemo(() => riskStats(perf, closes, asOf), [perf, closes, asOf]);
  const months = useMemo(() => monthlyReturns(perf).slice(-12), [perf]);
  const rising = (range?.gain ?? 0) >= 0;

  if (!tickers.length && !assetIds.size) return <>{fallback ?? null}</>;
  if (stocks.error)
    return (
      <p className="value-chart-note">
        History unavailable: {stocks.error}{' '}
        <button type="button" className="link-button" onClick={stocks.retry}>
          Retry
        </button>
      </p>
    );
  if (!series) return <TabLoader label="Loading history…" />;
  if (!range || rows.length < 2) return <>{fallback ?? <p className="value-chart-note">Not enough price history yet. The scheduled PSX history job fills it in.</p>}</>;

  return (
    <div className="value-chart">
      <div className="value-chart-head">
        <div className="legend">
          <span>
            <i className={`swatch${rising || showCompare ? '' : ' loss'}`} />
            {showCompare ? 'You' : 'Net worth'}
          </span>
          <span>
            <i className="swatch dash" />
            {showCompare ? 'KSE-100' : 'Money in, net of what came back'}
          </span>
        </div>
        <div className="sw-seg" aria-label="Chart range" data-group>
          {PERIODS.map((k) => (
            <button key={k} type="button" data-slot="seg" aria-pressed={period === k} onClick={() => setPeriod(k)}>
              {PERIOD_LABELS[k]}
            </button>
          ))}
        </div>
      </div>
      <p className="perf-line">
        <b className={`num ${rising ? 'hero-gain' : 'hero-loss'}`}>
          {signedMoney(range.gain)} · {pct(range.twr)}
        </b>
        <span className="value-chart-note">
          {' '}
          {range.partial ? `since ${dateLabel(range.from, true)}` : period === 'all' ? 'since you started' : PERIOD_LABELS[period]}, from prices and
          dividends only (new money removed)
          {indexChange !== null && <> · KSE-100 {pct(indexChange)}</>}
        </span>
        <button
          type="button"
          data-slot="chip"
          className="perf-toggle"
          aria-pressed={showCompare}
          disabled={!versus}
          title={versus ? undefined : 'The KSE-100 history does not reach back that far yet.'}
          onClick={() => setCompare((c) => !c)}
        >
          vs KSE-100
        </button>
      </p>
      <EChart
        className="value-chart-canvas"
        label={`${showCompare ? 'Your growth against the KSE-100' : 'Net worth against money in'}, ${PERIOD_LABELS[period]}. ${rows.length} points, latest ${money(rows[rows.length - 1].value)}.`}
        build={(t) =>
          showCompare && versus
            ? timeSeriesOption(t, {
                name: 'You',
                zoom: false,
                data: versus.map((d) => ({ x: d.date, y: d.you })),
                color: t.success,
                extra: [{ name: 'KSE-100', data: versus.map((d) => d.index), color: t.muted, dashed: true }],
                valueFormat: (n) => `${n.toFixed(1)}`,
                axisFormat: (v) => v.toFixed(0),
                dateLabel: (x, long) => dateLabel(String(x), long),
                rows: (i): TipRow[] => [
                  { label: 'KSE-100', value: `${versus[i].index.toFixed(1)}`, tone: 'muted' as const },
                  {
                    label: 'You vs index',
                    value: `${(versus[i].you - versus[i].index >= 0 ? '+' : '−')}${Math.abs(versus[i].you - versus[i].index).toFixed(1)} pts`,
                    tone: (versus[i].you >= versus[i].index ? 'pos' : 'neg') as 'pos' | 'neg',
                  },
                ],
              })
            : timeSeriesOption(t, {
                name: 'Net worth',
                zoom: false,
                data: rows.map((d) => ({ x: d.date, y: d.value })),
                color: rising ? t.success : t.danger,
                area: true,
                extra: [{ name: 'Money in', data: rows.map((d) => d.netIn), color: t.muted, dashed: true, step: true }],
                valueFormat: (n) => money(Math.round(n)),
                axisFormat: (v) => compactNum(v),
                dateLabel: (x, long) => dateLabel(String(x), long),
                rows: (i): TipRow[] => [
                  { label: 'Money in (net)', value: money(rows[i].netIn), tone: 'muted' as const },
                  {
                    label: 'Gain',
                    value: signedMoney(Math.round((rows[i].value - rows[i].netIn) * 100) / 100),
                    tone: (rows[i].value >= rows[i].netIn ? 'pos' : 'neg') as 'pos' | 'neg',
                  },
                ],
              })
        }
      />
      <details className="perf-risk">
        <summary>Returns by period and risk</summary>
        {table.length > 0 && (
          <table className="perf-table">
            <thead>
              <tr><th>Period</th><th>Return</th><th>Gain</th></tr>
            </thead>
            <tbody>
              {table.map(({ key, r }) => (
                <tr key={key}><td>{PERIOD_LABELS[key]}</td><td className="num">{pct(r!.twr)}</td><td className="num">{signedMoney(r!.gain)}</td></tr>
              ))}
            </tbody>
          </table>
        )}
        {risk.available ? (
          <dl className="perf-stats">
            <div><dt>Ups and downs a year</dt><dd className="num">{(risk.volatility * 100).toFixed(1)}%</dd></div>
            <div><dt>Worst fall from a peak</dt><dd className="num">−{(Math.abs(risk.maxDrawdown) * 100).toFixed(1)}%</dd></div>
            <div><dt>Now below peak by</dt><dd className="num">{(Math.abs(risk.currentDrawdown) * 100).toFixed(1)}%</dd></div>
            {risk.beta !== null && <div><dt>Moves with the KSE-100 (1 = same)</dt><dd className="num">{risk.beta.toFixed(2)}</dd></div>}
            {risk.sharpe !== null && <div><dt>Return for the risk taken</dt><dd className="num">{risk.sharpe.toFixed(2)}</dd></div>}
          </dl>
        ) : (
          <p className="value-chart-note">Risk figures appear after about 6 months of daily prices ({risk.observations} so far).</p>
        )}
        {months.length > 0 && (
          <ol className="perf-months" aria-label="Return each month">
            {months.map((m) => (
              <li key={m.month} data-neg={m.twr < 0 || undefined} title={`${m.month}: ${pct(m.twr)}`}>
                <span>{m.month.slice(2)}</span>
                <b className="num">{pct(m.twr)}</b>
              </li>
            ))}
          </ol>
        )}
        <p className="value-chart-note">Returns remove the effect of money you added or took out. Past returns do not predict future ones.</p>
      </details>
      <p className="value-chart-note">
        {series.startsLater ? `Starts ${dateLabel(series.points[0].date, true)}: earlier days could not be priced. ` : ''}
        Counts every holding with a known cost. Gold, silver, funds and currency are valued at the rate of each day.
        {overview.returns.skippedCount > 0 &&
          overview.total.value - overview.performance.endValue > 0 &&
          ` ${moneyShort(overview.total.value - overview.performance.endValue)} in ${overview.returns.skippedCount} ${overview.returns.skippedCount === 1 ? 'holding' : 'holdings'} with no cost is not in this chart.`}
        {series.unpricedTickers.length ? ` No price history for ${series.unpricedTickers.join(', ')}.` : ''}
      </p>
    </div>
  );
}
