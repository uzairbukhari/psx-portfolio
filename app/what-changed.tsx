'use client';
// "What changed": up to three plain sentences under the Holdings slab, worked out on this device (lib/micro-insights.ts).
// Dismissed insights are remembered on this device only. The only thing analytics sees is the rule's name.
import { useMemo, useState } from 'react';
import { ChevronRight, X } from 'lucide-react';
import { allocationTree, concentration, treeLeaves, type InsightOptions } from '@/lib/insights';
import { CONCENTRATION_LIMIT_PERCENT } from '@/lib/insights-guided';
import { microInsights, type Insight } from '@/lib/micro-insights';
import { money, taxSummary, taxYearOf, type DisplayPart } from '@/lib/portfolio';
import { SIP_CLASSES, SIP_CLASS_LABELS, type SipBlueprint } from '@/lib/sip-blueprint';
import { classWeights, type SipRates } from '@/lib/sip-blueprint-data';
import { pendingBonuses } from '@/lib/bonus-issues';
import { track } from './analytics';
import { useIncomeForecast } from './use-income-forecast';
import { useOpenCompany } from './ticker-link';

function driftRows(b: SipBlueprint | null | undefined, parts: DisplayPart[], asOf: string, rates?: SipRates) {
  if (!b) return [];
  const held = classWeights(parts, asOf, rates ?? {});
  const total = SIP_CLASSES.reduce((n, k) => n + (held.values[k] ?? 0), 0);
  if (!(total > 0)) return [];
  return SIP_CLASSES.filter((k) => b.targets[k] > 0 || (held.values[k] ?? 0) > 0).map((k) => ({ label: SIP_CLASS_LABELS[k], share: ((held.values[k] ?? 0) / total) * 100, target: b.targets[k] }));
}

function taxNow(parts: DisplayPart[], asOf: string) {
  const year = taxYearOf(asOf);
  const rows = parts.map((part) => taxSummary(part.portfolio).taxYears.find((y) => y.taxYear === year));
  const net = rows.reduce((n, r) => n + (r?.netTaxableGain ?? 0), 0);
  const est = rows.some((r) => r && r.estimatedTax === null) ? null : rows.reduce((n, r) => n + (r?.estimatedTax ?? 0), 0);
  return { taxYear: year, netTaxableGain: net, estimatedTax: est };
}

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
  blueprint,
  rates,
  onOpenSip,
}: {
  parts: DisplayPart[];
  asOf: string;
  options: InsightOptions;
  week: WeekChange | null;
  /** This month's SIP budget (null when none is set) and what has been invested. */
  sip: { budget: number; invested: number } | null;
  /** The SIP Blueprint, when set up, for the drift sentence. */
  blueprint?: SipBlueprint | null;
  rates?: SipRates;
  onOpenSip?: () => void;
}) {
  const openCompany = useOpenCompany();
  const { forecast, announcements } = useIncomeForecast(parts, asOf);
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
        drift: driftRows(blueprint, parts, asOf, rates),
        tax: taxNow(parts, asOf),
        bonuses: parts.flatMap((part) => pendingBonuses(part.portfolio, announcements, asOf)),
      },
      new Set(dismissed),
    );
  }, [parts, asOf, options, week, forecast, sip, dismissed, blueprint, rates, announcements]);
  if (!insights.length) return null;
  const shown = all ? insights : insights.slice(0, 3);
  const open = (i: Insight) => {
    track('insight_opened', { rule: i.rule });
    if (i.link.tab === 'company' && i.link.ticker) openCompany(i.link.ticker);
    else if (i.link.tab === 'sip' || i.link.tab === 'sip-tracker') onOpenSip?.();
  };
  const dismiss = (key: string) => {
    const next = [...dismissed, key].slice(-200);
    setDismissed(next);
    try {
      localStorage.setItem(STORE, JSON.stringify(next));
    } catch {}
  };
  const actionable = (i: Insight) => (i.link.tab === 'company' && !!i.link.ticker) || ((i.link.tab === 'sip' || i.link.tab === 'sip-tracker') && !!onOpenSip);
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
