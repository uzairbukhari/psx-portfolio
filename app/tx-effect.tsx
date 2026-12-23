'use client';
// What a trade would do to the position before it is saved: shares, average cost, total cost and, for a sale, the
// realised gain. It runs the real ledger on a copy, so a sale larger than the holding is refused here and not on save.
import { useMemo } from 'react';
import { showQty } from '@/lib/money-display';
import { holdings, money, realizedSales, validate, type Portfolio, type Trade } from '@/lib/portfolio';

export function TxEffect({ portfolio, trade, editing, date }: { portfolio: Portfolio; trade: Trade; editing: string | null; date: string }) {
  const result = useMemo(() => {
    const ready = trade.ticker && trade.shares > 0 && (trade.price !== null || trade.kind === 'opening') && date;
    if (!ready) return null;
    try {
      const base = structuredClone(portfolio);
      if (editing) {
        const old = base.trades.find((t) => t.id === editing);
        if (old) old.voided = true;
      }
      const before = holdings(base).find((h) => h.ticker === trade.ticker);
      const next = structuredClone(base);
      if (!next.companies.some((c) => c.ticker === trade.ticker))
        next.companies.push({ ticker: trade.ticker, name: trade.ticker, sector: '', target: 0, approved: false, screenDate: '', note: '' });
      next.trades.push({ ...trade, id: 'draft' });
      validate(next);
      const sale = trade.kind === 'sell' ? realizedSales(next).find((s) => s.tradeId === 'draft') : undefined;
      return { before, after: holdings(next).find((h) => h.ticker === trade.ticker), gain: sale?.realizedGain ?? null, error: '' };
    } catch (e) {
      return { before: undefined, after: undefined, gain: null, error: e instanceof Error ? e.message : String(e) };
    }
  }, [portfolio, trade, editing, date]);
  if (!result) return <p className="tx-hint muted">Enter the company, shares and price to see the effect on your position.</p>;
  if (result.error) return <p className="tx-problem" role="alert">{result.error}</p>;
  const { before, after, gain } = result;
  const amount = trade.shares * (trade.price ?? 0);
  return (
    <dl className="tx-effect" aria-live="polite">
      <div>
        <dt>{trade.kind === 'sell' ? 'You receive' : trade.kind === 'opening' ? 'Cost' : 'You pay'}</dt>
        <dd>{trade.price === null ? 'Unknown' : money(amount + (trade.kind === 'sell' ? -trade.fees : trade.fees))}</dd>
      </div>
      <div>
        <dt>Shares</dt>
        <dd>{before && before.shares > 0 && <s>{showQty(before.shares, 0)}</s>} {showQty(after?.shares ?? 0, 0)}</dd>
      </div>
      <div>
        <dt>Average cost</dt>
        <dd>
          {before?.average != null && before.average !== after?.average && <s>{money(before.average)}</s>}{' '}
          {after?.shares ? (after.average === null ? 'Unknown' : money(after.average)) : 'Closed'}
        </dd>
      </div>
      {gain !== null && (
        <div>
          <dt>Realised gain</dt>
          <dd className={gain < 0 ? 'neg' : 'pos'}>{money(gain)}</dd>
        </div>
      )}
    </dl>
  );
}
