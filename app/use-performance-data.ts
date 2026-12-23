'use client';
// Public price histories the performance views need: the KSE-100, daily closes of the stocks you hold, and the price
// history of the funds you hold. Each request names only public tickers or fund ids.
import { useEffect, useMemo, useState } from 'react';
import type { FundNavRow } from '@/lib/mufap';
import type { PricePoint } from '@/lib/price-history';
import { readJson } from '@/lib/safe-json';
import { webPublicData } from './vault-transport';

async function getJson<T>(url: string): Promise<T | null> {
  const r = await fetch(url);
  return r.ok ? ((await r.json()) as T) : null;
}

/** KSE-100 daily closes (public data). Null while loading; an empty list when it could not be loaded. */
export function useKse100(): PricePoint[] | null {
  const [points, setPoints] = useState<PricePoint[] | null>(null);
  useEffect(() => {
    let live = true;
    getJson<{ eod?: PricePoint[] }>('/api/price-history?ticker=KSE100')
      .then((body) => live && setPoints(body?.eod ?? []))
      .catch(() => live && setPoints([]));
    return () => {
      live = false;
    };
  }, []);
  return points;
}

/** Daily closes of the given stocks since a date. `eod` is null while loading; `error` is set when the load failed. */
export function useStockHistories(tickers: string[], from: string) {
  const tickerKey = useMemo(() => [...new Set(tickers)].sort().join(','), [tickers]);
  const [attempt, setAttempt] = useState(0);
  const requestKey = `${tickerKey}@${from}#${attempt}`;
  const [loaded, setLoaded] = useState<{ key: string; eod?: Record<string, PricePoint[]>; error?: string } | null>(null);
  useEffect(() => {
    if (!tickerKey) return;
    let live = true;
    fetch(`/api/price-history?tickers=${encodeURIComponent(tickerKey)}${from ? `&from=${from}` : ''}`)
      .then(async (r) => {
        const d = (await readJson(r)) as { histories?: Record<string, { eod: number[][] }>; error?: string };
        if (!r.ok || !d.histories) throw Error(d.error ?? 'Could not load price history.');
        if (live)
          setLoaded({
            key: requestKey,
            eod: Object.fromEntries(
              Object.entries(d.histories).map(([t, h]) => [
                t,
                h.eod
                  .filter((row) => Number.isFinite(row[0]) && Number.isFinite(row[1]) && row[1] > 0)
                  .map((row): PricePoint => [row[0], row[1]])
                  .sort((a, b) => a[0] - b[0]),
              ]),
            ),
          });
      })
      .catch((e: unknown) => {
        if (live) setLoaded({ key: requestKey, error: e instanceof Error ? e.message : 'Could not load price history.' });
      });
    return () => {
      live = false;
    };
  }, [tickerKey, from, requestKey]);
  const current = loaded?.key === requestKey ? loaded : null;
  return {
    /** No stocks to load counts as loaded with nothing. */
    eod: tickerKey ? (current?.eod ?? null) : {},
    error: current?.error ?? '',
    retry: () => setAttempt((n) => n + 1),
  };
}

/** The stored price history of each given fund (public MUFAP ids), merged into one list. Null while loading. */
export function useFundNavHistories(ids: string[]): FundNavRow[] | null {
  const key = useMemo(() => [...new Set(ids)].sort().join(','), [ids]);
  const [state, setState] = useState<{ key: string; navs: FundNavRow[] } | null>(null);
  useEffect(() => {
    if (!key) return;
    let live = true;
    void Promise.all(
      key.split(',').map((id) =>
        webPublicData.fundHistory
          ? webPublicData.fundHistory(id).then((r) => r.navs).catch(() => [] as FundNavRow[])
          : Promise.resolve([] as FundNavRow[]),
      ),
    ).then((lists) => live && setState({ key, navs: lists.flat() }));
    return () => {
      live = false;
    };
  }, [key]);
  if (!key) return [];
  return state?.key === key ? state.navs : null;
}
