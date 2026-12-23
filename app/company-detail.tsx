'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowLeft, MoreHorizontal, Plus } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { TabLoader } from './tab-loader';
import { EChart } from './charts/echart';
import { barOption, timeSeriesOption } from '@/lib/chart-kit';
import {
  money,
  moneyPrice,
  moneyShort,
  type Dividend,
  type Portfolio,
  type StockSplit,
  type TaxedDividend,
  type Trade,
  today,
} from '@/lib/portfolio';
import {
  rangeChange,
  sliceRange,
  type HistoryRange,
  type PricePoint,
} from '@/lib/price-history';
import LedgerTimeline from './ledger-timeline';
import {
  realisedProfit as realisedProfitOf,
  tradeMarkers,
  weightInStocks,
} from '@/lib/company-view';
import { buildEntries } from '@/lib/ledger-entries';
import { readJson } from '@/lib/safe-json';
import { useAccountView, useGlance } from './account-view';
import { openLots } from '@/lib/lots';
import { displayValue, showQty } from '@/lib/money-display';
import { Bars, Delta, Empty, Stats, shortDay, signedPct, toneOf } from './ui';
import { TickerTile } from './ui-kit';
import { track } from './analytics';
import CompanyKeyStats from './company-key-stats';
import { pendingBonuses } from '@/lib/bonus-issues';
import { NextPayout } from './income-forecast-card';
import { useIncomeForecast } from './use-income-forecast';

type Holding = {
  ticker: string;
  name: string;
  sector: string;
  shares: number;
  cost: number | null;
  average: number | null;
  value: number | null;
  gain: number | null;
  quote?: { price: number; date: string; manual?: boolean };
};

type Summary = {
  cost: number | null;
  value: number | null;
  gain: number | null;
  gainPercent: number | null;
  dividendGross: number;
  dividendNet: number | null;
};

type History = { eod: PricePoint[]; intraday: PricePoint[] };

const RANGES: [HistoryRange, string][] = [
  ['today', '1D'],
  ['7d', '1W'],
  ['1m', '1M'],
  ['3m', '3M'],
  ['6m', '6M'],
  ['1y', '1Y'],
  ['5y', '5Y'],
];
/** The usage-catalog name of each chart range (lib/analytics-events.ts). */
const RANGE_EVENT: Record<HistoryRange, string> = { today: '1d', '7d': '1w', '1m': '1m', '3m': '3m', '6m': '6m', '1y': '1y', '3y': '3y', '5y': '5y' };


function tickLabel(seconds: number, range: HistoryRange) {
  const d = new Date(seconds * 1000);
  return range === 'today'
    ? d.toLocaleTimeString('en-GB', {
        hour: '2-digit',
        minute: '2-digit',
        timeZone: 'Asia/Karachi',
      })
    : d.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'short',
        year:
          range === '1y' || range === '3y' || range === '5y'
            ? '2-digit'
            : undefined,
        timeZone: 'Asia/Karachi',
      });
}

function PriceChart({
  ticker,
  holding,
  trades,
  onHistory,
}: {
  ticker: string;
  holding: Holding | undefined;
  trades: Trade[];
  onHistory?: (history: History | null) => void;
}) {
  const [range, setRange] = useState<HistoryRange>('1y');
  const [attempt, setAttempt] = useState(0);
  // Keyed by request, so switching company (or retrying) never shows the previous
  // company's history or error while the next load runs.
  const requestKey = `${ticker}#${attempt}`;
  const [loaded, setLoaded] = useState<{
    key: string;
    history?: History;
    error?: string;
  } | null>(null);
  const current = loaded?.key === requestKey ? loaded : null;
  const history = current?.history ?? null;
  const error = current?.error ?? '';
  useEffect(() => {
    let live = true;
    fetch(`/api/price-history?ticker=${encodeURIComponent(ticker)}`)
      .then(async (r) => {
        const d = (await readJson(r)) as History & { error?: string };
        if (!r.ok) throw Error(d.error ?? 'Could not load price history.');
        if (live) {
          setLoaded({
            key: requestKey,
            history: { eod: d.eod, intraday: d.intraday },
          });
          onHistory?.({ eod: d.eod, intraday: d.intraday });
        }
      })
      .catch((e: unknown) => {
        if (live)
          setLoaded({
            key: requestKey,
            error:
              e instanceof Error ? e.message : 'Could not load price history.',
          });
      });
    return () => {
      live = false;
    };
  }, [ticker, requestKey, onHistory]);

  const points = useMemo(
    () => (history ? sliceRange(history.eod, history.intraday, range) : []),
    [history, range],
  );
  const change = rangeChange(points);
  const lo = points.length ? Math.min(...points.map((p) => p[1])) : 0;
  const hi = points.length ? Math.max(...points.map((p) => p[1])) : 0;
  const pad = (hi - lo) * 0.08 || hi * 0.02;
  const first = points[0]?.[0];
  const last = points.at(-1)?.[0];
  const markers =
    range === 'today'
      ? []
      : tradeMarkers(trades, ticker, first, last, money);

  return (
    <section className="card company-price-card">
      <div className="company-chart-head">
        <div>
          <span className="lbl">Price</span>
          {change && (
            <div className="company-chart-delta">
              <Delta percent={change.percent} badge>{` · ${moneyPrice(Math.abs(change.change))}`}</Delta>
              <small>over {RANGES.find(([v]) => v === range)![1]}</small>
            </div>
          )}
        </div>
        <div className="sw-seg" role="group" aria-label="Chart range">
          {RANGES.map(([value, label]) => (
            <button
              key={value}
              type="button"
              data-slot="seg"
              aria-pressed={range === value}
              onClick={() => {
                setRange(value);
                track('chart_range_changed', { range: RANGE_EVENT[value] });
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      {error ? (
        <p className="muted">
          Price history unavailable: {error}{' '}
          <button
            type="button"
            className="link-button"
            onClick={() => setAttempt((n) => n + 1)}
          >
            Retry
          </button>
        </p>
      ) : !history ? (
        <TabLoader label="Loading price history…" />
      ) : points.length < 2 ? (
        <p className="muted">
          {range === 'today'
            ? 'No intraday ticks stored yet — they fill in while the PSX is open.'
            : 'Price history has not been collected for this company yet. The scheduled PSX history job fills it in.'}
        </p>
      ) : (
        <EChart
          className="company-chart"
          label={`${ticker} price, ${RANGES.find(([v]) => v === range)![1]}. ${points.length} points, latest ${moneyPrice(points[points.length - 1][1])}.`}
          build={(t) =>
            timeSeriesOption(t, {
              name: 'Price',
              data: points.map(([sec, price]) => ({
                x: sec * 1000,
                y: price,
              })),
              area: true,
              color: t.primary,
              valueFormat: moneyPrice,
              axisFormat: (v) => String(Math.round(displayValue(v) * 100) / 100),
              dateLabel: (x) => tickLabel(Number(x) / 1000, range),
              refLines:
                holding?.average != null &&
                holding.average >= lo - pad &&
                holding.average <= hi + pad
                  ? [{ y: holding.average, label: 'Avg. cost' }]
                  : undefined,
              markers: markers.map((m) => ({
                x: m.x * 1000,
                y: m.y,
                color: m.kind === 'sell' ? t.danger : t.success,
                label: m.label,
              })),
            })
          }
        />
      )}
      <div className="company-legend">
        <span>
          <i className="swatch" /> Close
        </span>
        {holding?.average != null && (
          <span>
            <i className="swatch dash" /> Your average cost
          </span>
        )}
        <span>
          <i className="dot buy" /> Your buys
        </span>
        <span>
          <i className="dot sell" /> Your sales
        </span>
        <span className="hint">Scroll to zoom · drag to pan</span>
      </div>
    </section>
  );
}

/** History depth when the app loaded; anything above it was pushed by in-app navigation. */
const ENTRY_HISTORY_LENGTH =
  typeof window === 'undefined' ? 0 : window.history.length;

export default function CompanyDetail({
  portfolio,
  ticker,
  holding,
  summary,
  taxed,
  busy,
  onBack,
  onAddPurchase,
  onSell,
  onDividend,
  onSplit,
  onEdit,
  onChangeTicker,
  onCorrectTrade,
  onCorrectDividend,
  onCorrectSplit,
  onConfirmDividend,
}: {
  portfolio: Portfolio;
  ticker: string;
  holding: Holding | undefined;
  summary: Summary;
  taxed: TaxedDividend[];
  busy: boolean;
  onBack: () => void;
  onAddPurchase: () => void;
  onSell: () => void;
  onDividend: () => void;
  onSplit: () => void;
  onEdit: () => void;
  onChangeTicker: () => void;
  onCorrectTrade: (t: Trade) => void;
  onCorrectDividend: (d: Dividend) => void;
  onCorrectSplit: (s: StockSplit) => void;
  onConfirmDividend: (d: Dividend) => void;
}) {
  const trades = portfolio.trades.filter((t) => t.ticker === ticker);
  const onlyThis = useMemo(
    () => [{ id: 'this', name: ticker, portfolio: { ...portfolio, companies: portfolio.companies.filter((c) => c.ticker === ticker), trades: portfolio.trades.filter((t) => t.ticker === ticker) } }],
    [portfolio, ticker],
  );
  const { forecast, announcements } = useIncomeForecast(onlyThis, today());
  const bonuses = useMemo(() => pendingBonuses(portfolio, announcements, today()).filter((b) => b.ticker === ticker), [portfolio, announcements, ticker]);
  const dividends = (portfolio.dividends ?? []).filter(
    (d) => d.ticker === ticker,
  );
  const splits = (portfolio.stockSplits ?? []).filter(
    (s) => s.ticker === ticker,
  );
  const entries = buildEntries({
    trades,
    dividends,
    splits,
    taxed,
    onCorrectTrade,
    onCorrectDividend,
    onCorrectSplit,
    onConfirmDividend,
  });
  const byId = new Map(taxed.map((t) => [t.id, t]));
  const expectedDividends = dividends
    .filter((d) => !d.voided && byId.get(d.id)?.status === 'expected')
    .sort((a, b) => a.date.localeCompare(b.date));
  const received = dividends
    .filter((d) => !d.voided && byId.get(d.id)?.status !== 'expected')
    .sort((a, b) => a.date.localeCompare(b.date))
    .map((d) => {
      const t = byId.get(d.id);
      return {
        d,
        gross: t?.grossAmount ?? 0,
        net: t?.netAmount ?? t?.grossAmount ?? 0,
      };
    });
  const cumulative = received.map((r, i) => ({
    date: r.d.date,
    net: Math.round(r.net * 100) / 100,
    total:
      Math.round(
        received.slice(0, i + 1).reduce((a, x) => a + x.net, 0) * 100,
      ) / 100,
  }));
  const known = holding !== undefined;
  // Only step back through history the app itself added; a direct link falls back to Holdings.
  const goBack = () => {
    if (window.history.length > ENTRY_HISTORY_LENGTH) window.history.back();
    else onBack();
  };
  const held = (holding?.shares ?? 0) > 0;
  const weight = useMemo(
    () => weightInStocks(portfolio, summary.value),
    [portfolio, summary.value],
  );

  const glance = useGlance();
  const todayRow = glance.companies.find((c) => c.ticker === ticker);
  const [history, setHistory] = useState<{
    ticker: string;
    data: History | null;
  } | null>(null);
  const onHistory = useCallback(
    (data: History | null) => setHistory({ ticker, data }),
    [ticker],
  );
  const priceHistory = history?.ticker === ticker ? history.data : null;
  const [lowerTab, setLowerTab] = useState<'activity' | 'lots' | 'dividends'>(
    'activity',
  );
  // Profit on shares already sold; unknown when any sale has no cost basis.
  const realisedProfit = useMemo(
    () => realisedProfitOf(portfolio, ticker),
    [portfolio, ticker],
  );
  const { overview, asOf } = useAccountView();
  const lots = useMemo(() => openLots(portfolio, ticker, asOf), [portfolio, ticker, asOf]);
  const price = holding?.quote?.price ?? null;
  const dayGain = todayRow?.change != null && holding ? todayRow.change * holding.shares : null;
  const shareOfAll = summary.value !== null && overview.total.value > 0 ? (summary.value / overview.total.value) * 100 : null;
  const dividendTotal =
    summary.dividendNet === null ? summary.dividendGross : summary.dividendNet;
  // Everything this company has brought: what is still held, what was sold, and dividends.
  const totalReturn = realisedProfit === null || (held && summary.gain === null) ? null : (held ? summary.gain! : 0) + realisedProfit + dividendTotal;

  return (
    <div className="company-page">
      <button
        type="button"
        data-slot="link"
        className="back-link company-back"
        onClick={goBack}
      >
        <ArrowLeft size={15} /> Holdings
        {holding?.sector && (
          <>
            <span className="sep">/</span>
            {holding.sector}
          </>
        )}
      </button>
      <div className="company-head">
        <div className="company-id">
          <TickerTile ticker={ticker} size={56} />
          <div>
            <h1>{holding?.name ?? ticker}</h1>
            <p className="company-sub">
              <b className="num">{ticker}</b>
              {holding?.sector && (
                <span className="pill">{holding.sector}</span>
              )}
              {!holding && <span>Not in your companies list</span>}
            </p>
          </div>
        </div>
        <div className="company-price">
          {holding?.quote ? (
            <strong>{moneyPrice(holding.quote.price)}</strong>
          ) : (
            <strong className="num">—</strong>
          )}
          <div className="company-price-meta">
            {todayRow?.changePercent != null && <Delta percent={todayRow.changePercent} badge />}
            <small>
              {holding?.quote
                ? `Latest quote · ${shortDay(holding.quote.date, true)}${holding.quote.manual ? ' · manual' : ''}`
                : 'No quote yet'}
            </small>
          </div>
        </div>
        <div className="company-actions">
          <button type="button" data-slot="ui-btn" data-primary className="ui-btn" disabled={busy} onClick={onAddPurchase}>
            <Plus size={16} /> Record trade
          </button>
          <DropdownMenu>
            <DropdownMenuTrigger
              data-slot="ui-btn"
              className="ui-btn company-more"
              aria-label="More actions"
            >
              <MoreHorizontal size={18} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {held && (
                <DropdownMenuItem disabled={busy} onClick={onSell}>
                  Sell
                </DropdownMenuItem>
              )}
              {held && (
                <DropdownMenuItem disabled={busy} onClick={onDividend}>
                  Dividend
                </DropdownMenuItem>
              )}
              <DropdownMenuItem disabled={busy} onClick={onSplit}>
                Bonus / split
              </DropdownMenuItem>
              <DropdownMenuItem disabled={busy || !known} onClick={onEdit}>
                Edit company
              </DropdownMenuItem>
              <DropdownMenuItem
                disabled={busy || !known}
                onClick={onChangeTicker}
              >
                Change symbol
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <Stats
        label="Your position"
        items={[
          { label: 'Shares', value: showQty(holding?.shares ?? 0), note: holding?.average == null ? 'Average cost unknown' : `at ${money(holding.average)} average` },
          { label: 'Value', value: summary.value === null ? '—' : moneyShort(summary.value), note: summary.cost === null ? 'Cost unknown' : `${moneyShort(summary.cost)} paid` },
          { label: 'Today', value: dayGain === null || !held ? '—' : <Delta amount={dayGain} /> },
          { label: 'Unrealised gain', value: summary.gain === null ? '—' : moneyShort(summary.gain), tone: toneOf(summary.gain), note: summary.gainPercent === null ? 'Needs a cost and a price' : signedPct(summary.gainPercent) },
          { label: 'Realised profit', value: realisedProfit === null ? '—' : moneyShort(realisedProfit), tone: toneOf(realisedProfit), note: 'On shares sold' },
          { label: 'Total return', value: totalReturn === null ? '—' : moneyShort(totalReturn), tone: toneOf(totalReturn), note: `With ${moneyShort(dividendTotal)} dividends` },
        ]}
      />

      <div className="company-grid">
        <PriceChart
          key={ticker}
          ticker={ticker}
          holding={holding}
          trades={trades}
          onHistory={onHistory}
        />
        <CompanyKeyStats
          ticker={ticker}
          company={(() => {
            const c = portfolio.companies.find((x) => x.ticker === ticker);
            // An "assume Rs 10" face value is the account's own guess, so it never feeds a published-looking yield.
            return c?.faceValueAssumed ? undefined : c;
          })()}
          day={
            todayRow || holding?.quote
              ? {
                  high: todayRow?.high ?? null,
                  low: todayRow?.low ?? null,
                  volume: todayRow?.volume ?? null,
                  previousClose: todayRow?.previousClose ?? null,
                  price: todayRow?.price ?? holding?.quote?.price ?? null,
                }
              : undefined
          }
          eod={priceHistory?.eod ?? []}
          intraday={priceHistory?.intraday ?? []}
        />
        <section className="card company-dividends-card">
          <div className="between">
            <span className="lbl">Dividends</span>
            <b className="num pos-text">+{money(dividendTotal)}</b>
          </div>
          {holding && holding.shares > 0 && <NextPayout ticker={ticker} forecast={forecast} />}
          {bonuses.map((b) => (
            <p key={b.key} className="position-note">
              Bonus announced: {b.percent}% on {b.shares} shares, about {b.extraShares} extra, books close {b.bookClosureStart}. When they arrive, record it as a split of {b.oldShares} to {b.newShares} (cost stays the same).{' '}
              <button type="button" className="link-button" onClick={onSplit}>Record split</button>
            </p>
          ))}
          {received.length > 0 && received.length < 3 && (
            <ul className="position-note" aria-label="Dividends received">
              {received.map(({ d, net }) => (
                <li key={d.id}>
                  {d.paymentDate ?? d.date} · {money(net)}
                </li>
              ))}
            </ul>
          )}
          {received.length >= 3 && (
            <EChart
              className="company-div-chart"
              label={`Dividends received, ${received.length} payments.`}
              build={(t) =>
                barOption(t, {
                  cats: received.map(({ d }) => d.date.slice(0, 7)),
                  series: [
                    {
                      name: 'Received',
                      data: received.map(({ net }) => net),
                      color: t.success,
                    },
                  ],
                  valueFormat: (n) => money(n),
                })
              }
            />
          )}
          <small className="position-note">
            {summary.dividendNet === null
              ? 'Gross · set filer status for net'
              : 'Net of tax'}
          </small>
        </section>
        {weight !== null && (
          <section className="card company-position">
            <span className="lbl">Weight</span>
            <Bars
              label="Weight of this company"
              scale={100}
              rows={[
                { key: 'stocks', name: 'Of your stocks', share: weight * 100 },
                ...(shareOfAll === null ? [] : [{ key: 'all', name: 'Of everything', share: shareOfAll }]),
              ]}
            />
          </section>
        )}
      </div>

      <section className="card company-lower">
        <div className="sw-seg" role="tablist" aria-label="Company details">
          {(
            [
              ['activity', 'Activity'],
              ['lots', `Cost lots${lots.length ? ` (${lots.length})` : ''}`],
              ['dividends', 'Dividends'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              role="tab"
              data-slot="seg"
              aria-selected={lowerTab === key}
              onClick={() => setLowerTab(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {lowerTab === 'lots' && (
          <section className="company-section">
            <h2>Cost lots</h2>
            <p className="muted">Shares you still hold, by the purchase they came from. Sales use up the oldest shares first here; gains and tax everywhere else use your average cost.</p>
            {lots.length === 0 ? (
              <Empty title={`You hold no ${ticker} shares`} />
            ) : (
              <div className="dt-scroll">
                <table className="dt mini" aria-label="Cost lots">
                  <thead><tr><th data-left>Bought</th><th>Held</th><th data-wide>Of</th><th>Cost each</th><th data-wide>Paid</th><th data-wide>Value</th><th>Gain</th><th data-wide>Held for</th></tr></thead>
                  <tbody>
                    {lots.map((l) => {
                      const gain = l.unitCost === null || price === null ? null : (price - l.unitCost) * l.remaining;
                      return (
                        <tr key={l.id}>
                          <td data-left>{shortDay(l.date, true)}{(l.kind !== 'buy' || l.portfolio) && <small>{[l.kind === 'opening' ? 'Opening balance' : l.kind === 'adjustment' ? 'Adjustment' : null, l.portfolio].filter(Boolean).join(' · ')}</small>}</td>
                          <td>{showQty(l.remaining)}</td>
                          <td data-wide>{showQty(l.bought)}</td>
                          <td>{l.unitCost === null ? '—' : money(l.unitCost)}</td>
                          <td data-wide>{l.unitCost === null ? '—' : moneyShort(l.unitCost * l.remaining)}</td>
                          <td data-wide>{price === null ? '—' : moneyShort(price * l.remaining)}</td>
                          <td className={toneOf(gain)}>{gain === null ? '—' : moneyShort(gain)}{gain !== null && l.unitCost! > 0 && <small className={toneOf(gain)}>{signedPct((price! / l.unitCost! - 1) * 100, 1)}</small>}</td>
                          <td data-wide>{l.days} {l.days === 1 ? 'day' : 'days'}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {lowerTab === 'activity' && (
          <section className="company-section">
            <h2>Activity</h2>
            {entries.length === 0 ? (
              <p className="muted">
                No transactions recorded for {ticker} yet.
              </p>
            ) : (
              <LedgerTimeline
                portfolio={portfolio}
                entries={entries}
                ticker={ticker}
                hideKpis
              />
            )}
          </section>
        )}

        {lowerTab === 'dividends' && (
          <>
            {expectedDividends.length > 0 && (
              <section className="company-section">
                <h2>Expected dividends</h2>
                <p className="muted">
                  Announced by PSX but not confirmed as paid. They are not
                  counted as income until you mark them received.
                </p>
                <div className="dividend-grid">
                  {expectedDividends.map((d) => {
                    const t = byId.get(d.id);
                    return (
                      <div className="dividend-card" key={d.id}>
                        <span>
                          Book closure {d.date}
                          {d.financialYear ? ` · FY ${d.financialYear}` : ''}
                        </span>
                        <strong>
                          {money(
                            Math.round(
                              (t?.netAmount ?? t?.grossAmount ?? 0) * 100,
                            ) / 100,
                          )}
                        </strong>
                        <small>
                          {d.perShare === undefined
                            ? ''
                            : `${money(d.perShare)}/sh · `}
                          {money(Math.round((t?.grossAmount ?? 0) * 100) / 100)}{' '}
                          gross · estimated tax · entitled on{' '}
                          {d.entitlementDate ?? 'unknown date'}
                          {d.entitlementCertain === false
                            ? ' (unconfirmed)'
                            : ''}
                        </small>
                        <button
                          type="button"
                          className="secondary compact card-action"
                          onClick={() => onConfirmDividend(d)}
                        >
                          Mark received
                        </button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
            <section className="company-section">
              <h2>Dividends received</h2>
              {received.length === 0 ? (
                <p className="muted">No dividends recorded for {ticker} yet.</p>
              ) : (
                <>
                  <div className="dividend-grid">
                    {[...received].reverse().map(({ d, gross, net }) => (
                      <div className="dividend-card" key={d.id}>
                        <span>
                          {d.date}
                          {d.financialYear ? ` · FY ${d.financialYear}` : ''}
                        </span>
                        <strong>{money(Math.round(net * 100) / 100)}</strong>
                        <small>
                          {d.perShare === undefined
                            ? ''
                            : `${money(d.perShare)}/sh · `}
                          {money(Math.round(gross * 100) / 100)} gross ·{' '}
                          {d.source === 'import'
                            ? 'CDC import'
                            : d.source === 'auto'
                              ? 'PSX auto'
                              : 'Manual'}
                        </small>
                      </div>
                    ))}
                  </div>
                  <div className="dividend-charts">
                    <div className="panel">
                      <h3>Per payment</h3>
                      <EChart
                        className="company-chart"
                        label={`Dividends received per payment, ${cumulative.length} payments.`}
                        build={(t) =>
                          barOption(t, {
                            cats: cumulative.map((d) => d.date),
                            series: [
                              {
                                name: 'Received',
                                data: cumulative.map((d) => d.net),
                                color: t.success,
                              },
                            ],
                            valueFormat: (n) => money(n),
                          })
                        }
                      />
                    </div>
                    <div className="panel">
                      <h3>Cumulative</h3>
                      <EChart
                        className="company-chart"
                        label={`Cumulative dividends received, ${cumulative.length} payments.`}
                        build={(t) =>
                          timeSeriesOption(t, {
                            name: 'Cumulative',
                            data: cumulative.map((d) => ({
                              x: d.date,
                              y: d.total,
                            })),
                            categorical: true,
                            step: true,
                            zoom: false,
                            includeZero: true,
                            valueFormat: (n) => money(n),
                            dateLabel: (x) => String(x),
                          })
                        }
                      />
                    </div>
                  </div>
                </>
              )}
            </section>
          </>
        )}
      </section>
    </div>
  );
}
