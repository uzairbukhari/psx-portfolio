'use client';
// Loads the public payout announcements for the stocks you hold (only tickers leave the device) and runs the pure
// income forecast on them.
import { useEffect, useMemo, useState } from 'react';
import { incomeForecast, type IncomeForecast } from '@/lib/income-forecast';
import { resolveFaceValue } from '@/lib/face-values';
import { holdings, TAX_RATES, type DisplayPart } from '@/lib/portfolio';
import type { PayoutAnnouncement } from '@/lib/psx-payouts';
import type { FaceValueEvidence } from '@/lib/face-values';
import { webPublicData } from './vault-transport';

const NONE: PayoutAnnouncement[] = [];
type Market = { announcements: PayoutAnnouncement[]; faceValues: Record<string, FaceValueEvidence[]> };

export function useIncomeForecast(parts: DisplayPart[], asOf: string): { forecast: IncomeForecast | null; loading: boolean; announcements: PayoutAnnouncement[] } {
  const held = useMemo(() => {
    const byTicker = new Map<string, number>();
    const faceOwn = new Map<string, number>();
    for (const part of parts)
      for (const h of holdings(part.portfolio)) {
        if (h.shares > 0) byTicker.set(h.ticker, (byTicker.get(h.ticker) ?? 0) + h.shares);
        const own = part.portfolio.companies.find((c) => c.ticker === h.ticker)?.faceValue;
        if (own !== undefined) faceOwn.set(h.ticker, own);
      }
    return { list: [...byTicker].map(([ticker, shares]) => ({ ticker, shares })), faceOwn };
  }, [parts]);
  const key = held.list.map((h) => h.ticker).sort().join(',');
  const [market, setMarket] = useState<{ key: string; data: Market | null } | null>(null);
  useEffect(() => {
    if (!key) return;
    let live = true;
    webPublicData
      .market(key.split(','))
      .then((m) => live && setMarket({ key, data: { announcements: m.announcements, faceValues: m.faceValues } }))
      .catch(() => live && setMarket({ key, data: null }));
    return () => {
      live = false;
    };
  }, [key]);
  const data = market?.key === key ? market.data : null;
  const filer = parts[0]?.portfolio.taxProfile?.filerStatus ?? 'filer';
  const forecast = useMemo(() => {
    if (!data) return null;
    const faceValues: Record<string, number | null> = {};
    for (const { ticker } of held.list) {
      const own = held.faceOwn.get(ticker);
      if (own !== undefined) faceValues[ticker] = own;
      else {
        const r = resolveFaceValue(data.faceValues[ticker], asOf);
        faceValues[ticker] = r.status === 'verified' ? r.faceValue : null;
      }
    }
    return incomeForecast({ holdings: held.list, announcements: data.announcements, faceValues, asOf, taxRate: TAX_RATES[filer] });
  }, [data, held, asOf, filer]);
  return { forecast, announcements: data?.announcements ?? NONE, loading: !!key && data === null && market?.key !== key };
}
