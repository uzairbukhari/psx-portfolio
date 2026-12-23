'use client';
// What the pages about the whole account read: the portfolios on screen, public prices and the figures built from them.
// One place loads price histories and the market summary, so the Dashboard, Analytics and Income pages agree.
import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { accountOverview, type AccountOverview } from '@/lib/account-overview';
import {
  accountValueSeries,
  indexCloses,
  performanceSeries,
  type PerfPoint,
  type ValueSeries,
} from '@/lib/account-performance';
import { firstLedgerDate, fundAssetIds, heldStockTickers } from '@/lib/account-performance-inputs';
import type { FxRateRow } from '@/lib/fx-rates';
import type { MetalRateRow } from '@/lib/metal-rates';
import type { FundNavRow } from '@/lib/mufap';
import type { PlanNavRow } from '@/lib/plans';
import type { DisplayPart, Portfolio } from '@/lib/portfolio';
import { accountPositions, type Position } from '@/lib/positions';
import type { PricePoint } from '@/lib/price-history';
import { useMarketGlance, EMPTY_GLANCE, type MarketGlance } from './use-market-glance';
import { useFundNavHistories, useKse100, useStockHistories } from './use-performance-data';

export type Rates = { metalRates: MetalRateRow[]; fxRates: FxRateRow[]; fundNavs: FundNavRow[]; planNavs: PlanNavRow[] };
export type AccountView = {
  /** The portfolio on screen (the combined one for All). */
  p: Portfolio;
  /** The portfolios it is made of; one entry when a single portfolio is open. */
  parts: DisplayPart[];
  isAll: boolean;
  asOf: string;
  rates: Rates;
  /** Recent currency rates and the stored history together, for valuing past days. */
  fxHistory: FxRateRow[];
  overview: AccountOverview;
  positions: Position[];
  /** What the stocks held moved today; null until prices are in. */
  today: { amount: number; percent: number } | null;
};
const ViewContext = createContext<AccountView | null>(null);
const GlanceContext = createContext<MarketGlance>(EMPTY_GLANCE);
export const useGlance = () => useContext(GlanceContext);
export function useAccountView(): AccountView {
  const view = useContext(ViewContext);
  if (!view) throw new Error('This page needs the account view.');
  return view;
}

export function AccountViewProvider({ p, parts, isAll, asOf, rates, fxHistory, watching, children }: Pick<AccountView, 'p' | 'parts' | 'isAll' | 'asOf' | 'fxHistory' | 'rates'> & { /** A company on screen that may not be held. */ watching?: string; children: ReactNode }) {
  const { metalRates, fxRates, fundNavs, planNavs } = rates;
  const options = useMemo(() => ({ metalRates, fxRates, fundNavs, planNavs }), [metalRates, fxRates, fundNavs, planNavs]);
  const overview = useMemo(() => accountOverview(parts, asOf, options), [parts, asOf, options]);
  const positions = useMemo(() => accountPositions(parts, asOf, options), [parts, asOf, options]);
  const tickers = useMemo(() => {
    const held = positions.flatMap((h) => (h.ticker ? [h.ticker] : [])).slice(0, watching ? 59 : 60);
    return [...new Set(watching ? [...held, watching] : held)].sort();
  }, [positions, watching]);
  const names = useMemo(() => Object.fromEntries(p.companies.map((c) => [c.ticker, c.name])), [p.companies]);
  const glance = useMarketGlance(tickers, names, p.quotes);
  const today = useMemo(() => {
    const moves = new Map(glance.companies.map((c) => [c.ticker, c]));
    let amount = 0;
    let base = 0;
    for (const h of positions) {
      const c = h.ticker ? moves.get(h.ticker) : undefined;
      if (!c || c.change === null || c.price === null || !h.shares) continue;
      amount += c.change * h.shares;
      base += (c.price - c.change) * h.shares;
    }
    return base > 0 ? { amount, percent: (amount / base) * 100 } : null;
  }, [glance.companies, positions]);
  const view = useMemo(() => ({ p, parts, isAll, asOf, rates: options, fxHistory, overview, positions, today }), [p, parts, isAll, asOf, options, fxHistory, overview, positions, today]);
  return (
    <ViewContext value={view}>
      <GlanceContext value={glance}>{children}</GlanceContext>
    </ViewContext>
  );
}

export type Performance = {
  state: 'loading' | 'error' | 'empty' | 'ready';
  error: string;
  retry: () => void;
  series: ValueSeries | null;
  perf: PerfPoint[];
  /** KSE-100 closes up to today, oldest first. */
  closes: [string, number][];
  eod: Record<string, PricePoint[]>;
  /** Fund prices with the history of the funds held. */
  fundNavs: FundNavRow[];
};

/** Daily value and return of everything counted, from public price histories. */
export function usePerformance(): Performance {
  const { parts, overview, asOf, rates, fxHistory } = useAccountView();
  const { skippedTickers, includedAssetIds, flows, endValue } = overview.performance;
  const skip = useMemo(() => new Set(skippedTickers), [skippedTickers]);
  const assetIds = useMemo(() => new Set(includedAssetIds), [includedAssetIds]);
  const tickers = useMemo(() => heldStockTickers(parts, skip), [parts, skip]);
  const from = useMemo(() => {
    const first = firstLedgerDate(parts);
    return first ? new Date(Date.parse(`${first}T00:00:00Z`) - 14 * 86_400_000).toISOString().slice(0, 10) : '';
  }, [parts]);
  const stocks = useStockHistories(tickers, from);
  const fundHistory = useFundNavHistories(useMemo(() => fundAssetIds(parts, assetIds), [parts, assetIds]));
  const kse = useKse100();
  const { eod } = stocks;
  const fundNavs = useMemo(() => [...rates.fundNavs, ...(fundHistory ?? [])], [rates.fundNavs, fundHistory]);
  const series = useMemo(
    () =>
      eod === null || fundHistory === null
        ? null
        : accountValueSeries({ parts, eod, metalRates: rates.metalRates, fxRates: fxHistory, fundNavs, planNavs: rates.planNavs, skipTickers: skip, assetIds, flows, asOf, endValue }),
    [eod, fundHistory, parts, rates.metalRates, fxHistory, fundNavs, rates.planNavs, skip, assetIds, flows, asOf, endValue],
  );
  const perf = useMemo(() => (series ? performanceSeries(series.points, flows) : []), [series, flows]);
  const closes = useMemo(() => (kse ? indexCloses(kse, asOf) : []), [kse, asOf]);
  const nothing = !tickers.length && !assetIds.size;
  return {
    state: stocks.error ? 'error' : nothing ? 'empty' : !series ? 'loading' : perf.length < 2 ? 'empty' : 'ready',
    error: stocks.error,
    retry: stocks.retry,
    series,
    perf,
    closes,
    eod: eod ?? {},
    fundNavs,
  };
}
