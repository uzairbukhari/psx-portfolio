'use client';
// Today's market for the dashboard and the holdings table: the KSE-100, how many shares rose and fell, and the day's
// move of each stock you hold. The answer is public market data; names and saved prices are folded in on the device.
// The last answer is kept on the device so it shows at once, and while PSX is open a live stream updates single prices.
import { useEffect, useRef, useState } from 'react';
import type { IndexPoint, IndexSummary, MarketState, ShortlistPerformance } from '@/lib/psx-market';
import type { MarketBreadthView } from '@/lib/api-types';
import type { Portfolio, Quote } from '@/lib/portfolio';
import type { PypsxLiveQuote } from '@/lib/pypsx-market';
import { applyLocalWatch, watchQuery } from '@/lib/market-watch';
import { readJson } from '@/lib/safe-json';

type Summary = {
  index: IndexSummary | null;
  breadth?: MarketBreadthView | null;
  series?: IndexPoint[];
  companies: ShortlistPerformance[];
  quotes?: Record<string, Quote>;
  market: MarketState;
  live?: { available: boolean };
};
export type MarketGlance = {
  index: IndexSummary | null;
  breadth: MarketBreadthView | null;
  series: IndexPoint[];
  companies: ShortlistPerformance[];
  market: MarketState | null;
  /** Prices are arriving one by one from the live stream. */
  live: boolean;
};
export const EMPTY_GLANCE: MarketGlance = { index: null, breadth: null, series: [], companies: [], market: null, live: false };

const SAVED_KEY = 'sipwise:market-summary:v1';
const POLL_MS = 120_000;
/** Asking the server to fetch new prices is only worth it this often. */
const REFRESH_MS = 10 * 60_000;

/** Mon-Fri 09:00-16:45 Pakistan time, a little wider than the trading hours. Outside it the answer cannot change. */
function sessionWindow(now = new Date()) {
  const pkt = new Date(now.getTime() + 5 * 3_600_000);
  const day = pkt.getUTCDay();
  const minutes = pkt.getUTCHours() * 60 + pkt.getUTCMinutes();
  return day >= 1 && day <= 5 && minutes >= 9 * 60 && minutes <= 16 * 60 + 45;
}

function readSaved(key: string): Summary | null {
  try {
    const saved = JSON.parse(localStorage.getItem(`${SAVED_KEY}:${key}`) ?? 'null') as { summary?: Summary } | null;
    return saved?.summary?.companies ? saved.summary : null;
  } catch {
    return null;
  }
}

function withTick(s: Summary, tick: PypsxLiveQuote): Summary {
  const open = tick.providerMarketState === 'OPN';
  const closed = ['CLS', 'SUS'].includes(tick.providerMarketState ?? '');
  return {
    ...s,
    market: open || closed ? { ...s.market, isOpen: open, label: open ? 'Open' : 'Closed', estimated: false } : s.market,
    companies: s.companies.map((c) => {
      if (c.ticker !== tick.ticker) return c;
      const change = tick.change ?? (c.previousClose === null ? c.change : tick.price - c.previousClose);
      return {
        ...c,
        price: tick.price,
        change,
        changePercent: tick.changePercent ?? (c.previousClose && change !== null ? (change / c.previousClose) * 100 : c.changePercent),
        high: tick.high ?? c.high,
        low: tick.low ?? c.low,
        volume: tick.volume ?? c.volume,
      };
    }),
  };
}

export function useMarketGlance(tickers: string[], names: Record<string, string>, saved: Portfolio['quotes']): MarketGlance {
  const [state, setState] = useState<{ key: string; summary: Summary } | null>(null);
  const [live, setLive] = useState(false);
  const watch = useRef({ names, saved });
  useEffect(() => {
    watch.current = { names, saved };
  });
  const key = tickers.join(',');
  const summary = state?.key === key ? state.summary : null;

  useEffect(() => {
    let alive = true;
    let lastRefresh = 0;
    const fold = (s: Summary): Summary => ({ ...s, companies: applyLocalWatch(s.companies, watch.current.names, watch.current.saved, s.quotes) });
    const load = async (refresh = false) => {
      if (refresh) lastRefresh = Date.now();
      try {
        const query = watchQuery(key ? key.split(',') : []);
        const res = await fetch(`/api/market-summary${query ? `?${query}` : ''}`, { method: refresh ? 'POST' : 'GET' });
        const body = (await readJson(res)) as { summary?: Summary };
        if (!alive || !res.ok || !body.summary) return;
        try {
          localStorage.setItem(`${SAVED_KEY}:${key}`, JSON.stringify({ summary: body.summary }));
        } catch {}
        setState({ key, summary: fold(body.summary) });
      } catch {}
    };
    const kept = readSaved(key);
    if (kept) queueMicrotask(() => alive && setState((s) => (s?.key === key ? s : { key, summary: fold(kept) })));
    void load();
    const due = () => Date.now() - lastRefresh > REFRESH_MS;
    const timer = window.setInterval(() => {
      if (!document.hidden && sessionWindow()) void load(due());
    }, POLL_MS);
    let hiddenAt = 0;
    const visible = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hiddenAt && Date.now() - hiddenAt > POLL_MS) void load(sessionWindow() && due());
    };
    document.addEventListener('visibilitychange', visible);
    return () => {
      alive = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [key]);

  const streaming = !!key && !!summary?.live?.available && summary.market.isOpen;
  useEffect(() => {
    if (!streaming) return;
    let source: EventSource | null = null;
    // A browser reconnects for ever by itself; after three failures the two-minute poll is enough.
    let failures = 0;
    let retry: number | undefined;
    const close = () => {
      source?.close();
      source = null;
      setLive(false);
    };
    const connect = () => {
      if (document.hidden || source) return;
      source = new EventSource(`/api/market-stream?${watchQuery(key.split(','))}`);
      source.addEventListener('status', (event) => {
        const status = JSON.parse((event as MessageEvent<string>).data) as { connected?: boolean; reason?: string };
        setLive(status.connected === true);
        if (status.connected === true) failures = 0;
        else if (status.reason) {
          close();
          retry = window.setTimeout(connect, 5000);
        }
      });
      source.addEventListener('quote', (event) => {
        const tick = JSON.parse((event as MessageEvent<string>).data) as PypsxLiveQuote;
        setLive(true);
        setState((s) => (s?.key === key ? { key, summary: withTick(s.summary, tick) } : s));
      });
      source.onerror = () => {
        close();
        failures += 1;
        if (failures <= 3) retry = window.setTimeout(connect, 5000 * 3 ** (failures - 1));
      };
    };
    const visible = () => (document.hidden ? close() : connect());
    connect();
    document.addEventListener('visibilitychange', visible);
    return () => {
      window.clearTimeout(retry);
      close();
      document.removeEventListener('visibilitychange', visible);
    };
  }, [streaming, key]);

  if (!summary) return EMPTY_GLANCE;
  return { index: summary.index, breadth: summary.breadth ?? null, series: summary.series ?? [], companies: summary.companies, market: summary.market, live };
}
