// PDF statement import for the Android app: the phone extracts the text of the PDF (page-marked, like the web's
// extraction), and these functions read it with the same parsers as the web, plan against the chosen portfolio and apply.
// Nothing here fetches anything; the statement never leaves the device.
import { parseAhlLedgerTextSync, type AhlLedgerStatement } from '../../../lib/ahl-ledger-pdf.ts';
import { applyAhlLedgerPlan, planAhlLedgerImport, planIsNoop, type AhlImportPlan } from '../../../lib/ahl-reconcile.ts';
import { applyBrokerImport, planBrokerImport, validateBrokerStatement, type BrokerImportPlan, type BrokerStatement } from '../../../lib/broker-import.ts';
import { detectJsGlobalLedger, parseJsGlobalLedger } from '../../../lib/js-global-ledger.ts';
import { detectPsxConfirmation, detectPsxLedger, parsePsxConfirmation, parsePsxLedger } from '../../../lib/psx-confirmation.ts';
import type { Portfolio } from '../../../lib/portfolio.ts';

export type ParsedStatement = { kind: 'ahl'; statement: AhlLedgerStatement } | { kind: 'broker'; statement: BrokerStatement };
export type Decisions = Record<string, 'import' | 'skip'>;

export type PlanRowView = { key: string; label: string; detail: string; status: string; action: 'import' | 'skip'; needsDecision: boolean };
export type PlanView = {
  kind: 'ahl' | 'broker';
  broker: string;
  ready: boolean;
  noop: boolean;
  counts: { new: number; duplicate: number; needsDecision: number; imported: number };
  rows: PlanRowView[];
  newCompanies: string[];
  warnings: string[];
  blockers: string[];
};

/** Reads the extracted text of a PDF. Throws a plain-language error when the layout is not a supported statement. */
export function parseStatementText(text: string): ParsedStatement {
  if (/Arif\s+Habib\s+Limited/i.test(text) && /Client\s+Ledger/i.test(text)) return { kind: 'ahl', statement: parseAhlLedgerTextSync(text) };
  if (detectPsxConfirmation(text)) return { kind: 'broker', statement: validateBrokerStatement(parsePsxConfirmation(text)) };
  if (detectJsGlobalLedger(text)) return { kind: 'broker', statement: validateBrokerStatement(parseJsGlobalLedger(text)) };
  if (detectPsxLedger(text)) return { kind: 'broker', statement: validateBrokerStatement(parsePsxLedger(text)) };
  throw new Error('This PDF is not a supported broker statement. Supported: Arif Habib Client Ledger, PSX broker Client Confirmation and Statement of Account, JS Global Statement of Account.');
}

const qty = (n: number) => n.toLocaleString('en-US');
const price = (n: number | null) => (n === null ? '' : n.toLocaleString('en-US', { maximumFractionDigits: 4 }));

function ahlPlan(portfolio: Portfolio, s: AhlLedgerStatement, d: Decisions): AhlImportPlan {
  const resolutions: Record<string, { action?: 'import' | 'skip'; date?: string }> = {};
  // The first plan shows which rows need a decision; a chosen row also accepts the date shown for it.
  const first = planAhlLedgerImport(portfolio, s, {});
  for (const row of first.rows) {
    const choice = d[row.trade.identity];
    if (choice) resolutions[row.trade.identity] = { action: choice, date: row.date };
  }
  return planAhlLedgerImport(portfolio, s, { resolutions });
}

function brokerPlan(portfolio: Portfolio, s: BrokerStatement, d: Decisions): BrokerImportPlan {
  return planBrokerImport(portfolio, s, d);
}

export function planStatement(portfolio: Portfolio, parsed: ParsedStatement, decisions: Decisions): PlanView {
  if (parsed.kind === 'ahl') {
    const plan = ahlPlan(portfolio, parsed.statement, decisions);
    const rows: PlanRowView[] = plan.rows.map((r) => ({
      key: r.trade.identity,
      label: `${r.trade.kind === 'buy' ? 'Buy' : 'Sell'} ${qty(r.trade.shares)} ${r.trade.ticker}`,
      detail: `${r.date}${r.dateCertainty === 'inferred' ? ' (date estimated)' : ''} at ${price(r.trade.price)}`,
      status: r.status,
      action: r.action,
      needsDecision: r.needsResolution && !decisions[r.trade.identity],
    }));
    const blockers = plan.blockers.filter((b) => !/need your decision/.test(b) || rows.some((r) => r.needsDecision));
    return {
      kind: 'ahl',
      broker: 'Arif Habib',
      ready: !blockers.length,
      noop: planIsNoop(plan),
      counts: {
        new: plan.counts.new,
        duplicate: plan.counts.duplicate,
        needsDecision: rows.filter((r) => r.needsDecision).length,
        imported: plan.counts.imported,
      },
      rows,
      newCompanies: plan.newCompanies,
      warnings: plan.warnings,
      blockers,
    };
  }
  const plan = brokerPlan(portfolio, parsed.statement, decisions);
  const rows: PlanRowView[] = [
    ...plan.rows.map((r) => ({
      key: r.key,
      label: `${r.trade.side === 'buy' ? 'Buy' : 'Sell'} ${qty(r.trade.shares)} ${r.trade.ticker}`,
      detail: `${r.trade.date} at ${price(r.trade.price)}`,
      status: r.status,
      action: r.action,
      needsDecision: r.status === 'ambiguous' && !decisions[r.key],
    })),
    ...plan.adjustments.map((a) => ({
      key: a.key,
      label: `${a.ticker} balance ${a.difference > 0 ? '+' : ''}${qty(a.difference)}`,
      detail: `Statement says ${qty(a.reported)} on ${a.asOf}; you have ${qty(a.before)}`,
      status: 'adjustment',
      action: a.action,
      needsDecision: !decisions[a.key],
    })),
  ];
  const imported = rows.filter((r) => r.action === 'import').length;
  return {
    kind: 'broker',
    broker: parsed.statement.broker,
    ready: !plan.blockers.length,
    noop: imported === 0 && plan.newCompanies.length === 0,
    counts: {
      new: plan.rows.filter((r) => r.status === 'new').length,
      duplicate: plan.rows.filter((r) => r.status === 'duplicate').length,
      needsDecision: rows.filter((r) => r.needsDecision).length,
      imported,
    },
    rows,
    newCompanies: plan.newCompanies,
    warnings: parsed.statement.warnings,
    blockers: plan.blockers,
  };
}

/** The portfolio after the import. Throws while the plan still has blockers. */
export function applyStatement(portfolio: Portfolio, parsed: ParsedStatement, decisions: Decisions): Portfolio {
  if (parsed.kind === 'ahl') {
    const plan = ahlPlan(portfolio, parsed.statement, decisions);
    return applyAhlLedgerPlan(portfolio, plan, newId);
  }
  return applyBrokerImport(portfolio, parsed.statement, brokerPlan(portfolio, parsed.statement, decisions));
}

let counter = 0;
const newId = () => `${Date.now().toString(36)}-${(counter++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
