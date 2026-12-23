// Adds typed or pasted rows (`lib/quick-entry.ts`) to a portfolio in one go. Pure: it returns the next portfolio and
// says which rows could not be used, so the screen can show both before anything is saved.
import { newAssetId } from './assets.ts';
import type { CashAsset, CashEntry } from './cash.ts';
import { round, sharesHeldOn, validate, type Portfolio } from './portfolio.ts';
import { describeQuick, type QuickRow } from './quick-entry.ts';

export type AppliedRow = { index: number; state: 'ok' | 'duplicate' | 'error'; message: string };
export type ApplyResult = { next: Portfolio; rows: AppliedRow[]; added: number; newTickers: string[] };

const id = () => crypto.randomUUID();
/** Same day: opening balances first, then splits, buys, cash in, dividends, sales and cash out, so a sale finds its shares. */
const ORDER: Record<QuickRow['type'], number> = { opening: 0, split: 1, buy: 2, deposit: 3, dividend: 4, sell: 5, withdraw: 6 };

function isRecorded(p: Portfolio, r: QuickRow): boolean {
  switch (r.type) {
    case 'buy':
    case 'sell':
    case 'opening':
      return p.trades.some((t) => !t.voided && t.kind === r.type && t.ticker === r.ticker && t.date === r.date && t.shares === r.shares && t.price === r.price);
    case 'dividend':
      return (p.dividends ?? []).some((d) => !d.voided && d.ticker === r.ticker && d.date === r.date && d.perShare === r.price);
    case 'split':
      return (p.stockSplits ?? []).some((s) => !s.voided && s.ticker === r.ticker && s.date === r.date);
    default:
      return false;
  }
}

function addCash(p: Portfolio, type: CashEntry['type'], r: { date: string; amount: number; note: string }, accountId?: string, name = 'Cash') {
  const entry: CashEntry = { id: `c-${id()}`, date: r.date, type, amount: round(r.amount), note: r.note.slice(0, 500) };
  const account = (p.assets ?? []).find((a): a is CashAsset => a.kind === 'cash' && (!accountId || a.id === accountId));
  if (account) account.entries.push(entry);
  else if (type === 'withdraw') throw new Error('There is no cash account to take this from.');
  else p.assets = [...(p.assets ?? []), { id: newAssetId(), kind: 'cash', name, heldAt: 'bank', note: '', entries: [{ ...entry, type: 'opening' }] }];
}

/** Money in, out or between two cash accounts of one portfolio. `accountId` empty starts a new account called `name`. */
export function applyCashMove(
  p: Portfolio,
  move: { type: 'deposit' | 'withdraw' | 'transfer'; accountId?: string; toId?: string; name?: string; date: string; amount: number; note: string },
): Portfolio {
  if (!(move.amount > 0)) throw new Error('Enter an amount greater than zero.');
  const next = structuredClone(p);
  const has = (key?: string) => !!key && (next.assets ?? []).some((a) => a.kind === 'cash' && a.id === key);
  if (move.type !== 'deposit' && !has(move.accountId)) throw new Error('Choose the account the money leaves.');
  if (move.type === 'transfer') {
    if (!has(move.toId) || move.toId === move.accountId) throw new Error('Choose a different account to move the money to.');
    addCash(next, 'withdraw', move, move.accountId);
    addCash(next, 'deposit', move, move.toId);
  } else if (!move.accountId) addNewAccount(next, move);
  else addCash(next, move.type, move, move.accountId);
  validate(next);
  return next;
}
function addNewAccount(p: Portfolio, move: { name?: string; date: string; amount: number; note: string }) {
  p.assets = [
    ...(p.assets ?? []),
    {
      id: newAssetId(),
      kind: 'cash',
      name: move.name?.trim().slice(0, 80) || 'Cash',
      heldAt: 'bank',
      note: '',
      entries: [{ id: `c-${id()}`, date: move.date, type: 'opening', amount: round(move.amount), note: move.note.slice(0, 500) }],
    },
  ];
}

function applyOne(p: Portfolio, r: QuickRow) {
  const owned = p.companies.some((c) => c.ticker === r.ticker);
  switch (r.type) {
    case 'deposit':
    case 'withdraw':
      return addCash(p, r.type, { date: r.date, amount: r.price ?? 0, note: r.note });
    case 'dividend': {
      if (!owned) throw new Error(`${r.ticker} is not in this portfolio.`);
      const shares = sharesHeldOn(p, r.ticker, r.date);
      if (!shares) throw new Error(`No ${r.ticker} shares were held on ${r.date}.`);
      p.dividends = [
        ...(p.dividends ?? []),
        { id: id(), ticker: r.ticker, date: r.date, source: 'manual', perShare: r.price ?? 0, grossAmount: round((r.price ?? 0) * shares), note: r.note },
      ];
      return;
    }
    case 'split':
      if (!owned) throw new Error(`${r.ticker} is not in this portfolio.`);
      p.stockSplits = [...(p.stockSplits ?? []), { id: id(), ticker: r.ticker, date: r.date, oldShares: r.shares, newShares: r.price ?? 0, note: r.note }];
      return;
    default:
      if (!owned) {
        if (r.type === 'sell') throw new Error(`${r.ticker} is not in this portfolio.`);
        // Name and sector are filled in from the public company directory when this saves.
        p.companies.push({ ticker: r.ticker, name: r.ticker, sector: '', target: 0, approved: false, screenDate: '', note: '' });
      }
      p.trades.push({
        id: id(), ticker: r.ticker, kind: r.type, date: r.date, shares: r.shares, price: r.price, fees: r.fees,
        month: r.type === 'buy' ? r.date.slice(0, 7) : '', note: r.note,
      });
  }
}

/** Tries every row in date order and keeps the ones the ledger accepts. Rows already recorded are left out unless asked for. */
export function applyRows(p: Portfolio, rows: { index: number; row: QuickRow }[], options: { keepDuplicates?: boolean } = {}): ApplyResult {
  let next = structuredClone(p);
  const out: AppliedRow[] = [];
  const known = new Set(p.companies.map((c) => c.ticker));
  const sorted = [...rows].sort((a, b) => (a.row.date === b.row.date ? ORDER[a.row.type] - ORDER[b.row.type] || a.index - b.index : a.row.date < b.row.date ? -1 : 1));
  for (const { index, row } of sorted) {
    if (!options.keepDuplicates && isRecorded(next, row)) {
      out.push({ index, state: 'duplicate', message: 'Already recorded' });
      continue;
    }
    const trial = structuredClone(next);
    try {
      applyOne(trial, row);
      validate(trial);
      next = trial;
      out.push({ index, state: 'ok', message: describeQuick(row) });
    } catch (e) {
      out.push({ index, state: 'error', message: e instanceof Error ? e.message : String(e) });
    }
  }
  return {
    next,
    rows: out.sort((a, b) => a.index - b.index),
    added: out.filter((r) => r.state === 'ok').length,
    newTickers: next.companies.map((c) => c.ticker).filter((t) => !known.has(t)),
  };
}
