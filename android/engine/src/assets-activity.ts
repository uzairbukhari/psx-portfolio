// The other asset classes as Activity lines, and one entry as the edit form needs it.
import type { ActivityEntry } from '../../../mobile/src/data/derive.ts';
import type { Asset } from '../../../lib/assets.ts';
import type { Portfolio } from '../../../lib/portfolio.ts';

type Part = { id: string; name: string; locked?: boolean; portfolio: Portfolio };

const num = (n: number) => new Intl.NumberFormat('en-PK', { maximumFractionDigits: 4 }).format(n);
const rupees = (n: number | null) => (n === null ? 'cost unknown' : `Rs ${new Intl.NumberFormat('en-PK', { maximumFractionDigits: 2 }).format(n)}`);

/** The id the phone passes back to edit or void a line: portfolio, account and entry. */
export const assetLineId = (partId: string, assetId: string, entryId: string) => `asset|${partId}|${assetId}|${entryId}`;

function lines(asset: Asset): { id: string; date: string; ticker: string; title: string; detail: string; amount: number | null; auto: boolean }[] {
  switch (asset.kind) {
    case 'cash':
      return asset.entries
        .filter((e) => !e.voided)
        .map((e) => ({ id: e.id, date: e.date, ticker: 'CASH', title: e.type === 'deposit' ? 'Deposit' : e.type === 'withdraw' ? 'Withdrawal' : 'Opening balance', detail: asset.name, amount: e.amount, auto: false }));
    case 'currency':
      return asset.entries
        .filter((e) => !e.voided)
        .map((e) => ({ id: e.id, date: e.date, ticker: asset.currency, title: `${e.type === 'sell' ? 'Sold' : e.type === 'buy' ? 'Bought' : 'Opening'} ${num(e.units)} ${asset.currency}`, detail: rupees(e.pkr), amount: e.pkr, auto: false }));
    case 'metal':
      return asset.entries
        .filter((e) => !e.voided)
        .map((e) => ({ id: e.id, date: e.date, ticker: asset.metal === 'gold' ? 'GOLD' : 'SILVER', title: `${e.type === 'sell' ? 'Sold' : e.type === 'buy' ? 'Bought' : 'Opening'} ${num(e.grams)} g`, detail: asset.name, amount: e.amount, auto: false }));
    case 'fund':
      return asset.entries
        .filter((e) => !e.voided)
        .map((e) => ({
          id: e.id,
          date: e.date,
          ticker: 'FUND',
          title: `${{ buy: 'Bought', redeem: 'Redeemed', dividend: 'Dividend from', reinvest: 'Reinvested in', opening: 'Opening' }[e.type]}${e.units ? ` ${num(e.units)} units` : ''}`,
          detail: asset.name,
          amount: e.amount,
          auto: e.source === 'auto',
        }));
    case 'plan':
      return [
        ...asset.entries.filter((e) => !e.voided).map((e) => ({ id: e.id, date: e.date, ticker: 'PLAN', title: e.type === 'redeem' ? 'Redeemed' : 'Payment', detail: asset.name, amount: e.amount, auto: false })),
        ...asset.valuations.filter((v) => !v.voided).map((v) => ({ id: v.id, date: v.date, ticker: 'PLAN', title: 'Statement value', detail: asset.name, amount: v.value, auto: false })),
      ];
  }
}

export function assetActivity(parts: Part[], labelled: boolean): ActivityEntry[] {
  return parts.flatMap((part) =>
    (part.portfolio.assets ?? []).flatMap((asset) =>
      lines(asset).map((l) => ({
        id: assetLineId(part.id, asset.id, l.id),
        date: l.date,
        kind: 'asset' as unknown as ActivityEntry['kind'], // not in the phone's union; the Activity filters read it as a string
        ticker: l.ticker,
        title: l.title,
        detail: labelled ? `${part.name} · ${l.detail}` : l.detail,
        amount: l.amount,
        editable: !part.locked && !l.auto,
      })),
    ),
  );
}

/** One entry of one account as typed form fields; `entryType` 'valuation' is a plan's statement value. */
export function assetEntryForm(portfolio: Portfolio, assetId: string, entryId: string) {
  const asset = (portfolio.assets ?? []).find((a) => a.id === assetId);
  if (!asset) return { found: false };
  const base = { found: true, assetKind: asset.kind, assetId, name: asset.name, editingId: entryId };
  if (asset.kind === 'plan') {
    const v = asset.valuations.find((x) => x.id === entryId);
    if (v) return { ...base, entryType: 'valuation', date: v.date, amount: String(v.value), note: v.note };
  }
  const e = asset.entries.find((x) => x.id === entryId) as Record<string, unknown> | undefined;
  if (!e) return { found: false };
  const text = (key: string) => (typeof e[key] === 'number' ? String(e[key]) : '');
  return {
    ...base,
    entryType: String(e.type),
    date: String(e.date),
    note: String(e.note ?? ''),
    amount: text('amount'),
    units: text('units'),
    grams: text('grams'),
    pkr: text('pkr'),
  };
}
