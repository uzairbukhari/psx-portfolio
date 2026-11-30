'use client';
// "What changed": up to three plain sentences under the Holdings slab, worked out on this device (lib/micro-insights.ts).
// Dismissed insights are remembered on this device only. The only thing analytics sees is the rule's name.
import { useMemo, useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { allocationTree, concentration, treeLeaves, type InsightOptions } from '@/lib/insights';
import { CONCENTRATION_LIMIT_PERCENT } from '@/lib/insights-guided';
import { microInsights, type Insight } from '@/lib/micro-insights';
import { money, type DisplayPart } from '@/lib/portfolio';
import { track } from './analytics';
import { useIncomeForecast } from './use-income-forecast';
import { useOpenCompany } from './ticker-link';

const STORE = 'sipwise.dismissedInsights';
const readDismissed = (): string[] => {
  try {
    const v = JSON.parse(localStorage.getItem(STORE) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(-200) : [];
  } catch {
    return [];
  }
};

export type WeekChange = { delta: number; added: number; fromPrices: number; base: number };

export default function WhatChanged({
  parts,
  asOf,
  options,
  week,
  sip,
  onOpenSip,
}: {
  parts: DisplayPart[];
  asOf: string;
  options: InsightOptions;
  week: WeekChange | null;
  /** This month's SIP budget (null when none is set) and what has been invested. */
  sip: { budget: number; invested: number } | null;
  onOpenSip?: () => void;
}) {
  const openCompany = useOpenCompany();
  const { forecast } = useIncomeForecast(parts, asOf);
  const [dismissed, setDismissed] = useState<string[]>(readDismissed);
  const [all, setAll] = useState(false);
  const insights = useMemo(() => {
    const conc = concentration(treeLeaves(allocationTree(parts, asOf, options).root));
    return microInsights(
      {
        asOf, fmt: money, week,
        announced: forecast?.rows.filter((r) => r.status === 'announced') ?? [],
        concentration: { largest: conc.largest, limitPercent: CONCENTRATION_LIMIT_PERCENT },
        sip,
      },
      new Set(dismissed),
    );
  }, [parts, asOf, options, week, forecast, sip, dismissed]);
  if (!insights.length) return null;
  const shown = all ? insights : insights.slice(0, 3);
  const open = (i: Insight) => {
    track('insight_opened', { rule: i.rule });
    if (i.link.tab === 'company' && i.link.ticker) openCompany(i.link.ticker);
    else if (i.link.tab === 'sip') onOpenSip?.();
  };
  const dismiss = (key: string) => {
    const next = [...dismissed, key].slice(-200);
    setDismissed(next);
    try {
      localStorage.setItem(STORE, JSON.stringify(next));
    } catch {}
  };
  const actionable = (i: Insight) => (i.link.tab === 'company' && !!i.link.ticker) || (i.link.tab === 'sip' && !!onOpenSip);
  return (
    <section className="card what-changed" aria-label="What changed">
      <div className="between">
        <span className="lbl">What changed</span>
        <span className="wc-note">Worked out on your device</span>
      </div>
      <ul>
        {shown.map((i) => (
          <li key={i.key} data-tone={i.tone}>
            {actionable(i) ? (
              <button type="button" data-slot="insight" className="wc-text" onClick={() => open(i)}>
                <span>{i.text}</span>
                <ChevronRight size={15} aria-hidden />
              </button>
            ) : (
              <span className="wc-text">{i.text}</span>
            )}
            <button type="button" data-slot="insight-x" className="wc-x" aria-label="Dismiss" onClick={() => dismiss(i.key)}>
              <X size={13} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      {insights.length > 3 && (
        <button type="button" data-slot="insight-more" className="wc-more" onClick={() => setAll((v) => !v)}>
          {all ? 'Show fewer' : `See all ${insights.length}`}
        </button>
      )}
    </section>
  );
}
