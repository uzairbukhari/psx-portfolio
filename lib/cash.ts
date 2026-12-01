// Rupee cash kept in a bank account, wallet or at home, tracked as part of net worth. Pure and self-contained so the
// ledger can validate it without a cycle. Cash is worth its balance and earns nothing here, so it has no cost basis and
// no investment flows: moving money in or out of an account changes net worth but never counts as a return.
export type CashEntry = {
  id: string;
  date: string;
  type: 'opening' | 'deposit' | 'withdraw';
  /** Rupees, always positive; the type says which way it moves. */
  amount: number;
  note: string;
  voided?: boolean;
};
export type CashAsset = {
  id: string;
  kind: 'cash';
  name: string;
  /** Where it is kept, for display only. */
  heldAt?: 'bank' | 'wallet' | 'home';
  note: string;
  entries: CashEntry[];
};

export const MAX_CASH_ENTRIES = 5000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const cents = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const rank = (e: CashEntry) => (e.type === 'opening' ? 0 : e.type === 'deposit' ? 1 : 2);

const ordered = (entries: CashEntry[]) =>
  entries
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => !entry.voided)
    .sort((a, b) => (a.entry.date === b.entry.date ? rank(a.entry) - rank(b.entry) || a.index - b.index : a.entry.date < b.entry.date ? -1 : 1))
    .map(({ entry }) => entry);

/** Balance on a date (entries up to and including it). Throws when a withdrawal would take the balance below zero. */
export function cashBalance(a: CashAsset, asOf?: string): number {
  let balance = 0;
  for (const e of ordered(a.entries)) {
    if (asOf !== undefined && e.date > asOf) break;
    balance = cents(balance + (e.type === 'withdraw' ? -e.amount : e.amount));
    if (balance < 0) throw new Error('A withdrawal is larger than the cash in this account on that date.');
  }
  return balance;
}

export function validateCash(a: CashAsset, today: string): void {
  if (a.heldAt !== undefined && !['bank', 'wallet', 'home'].includes(a.heldAt)) throw new Error('Invalid place.');
  if (!Array.isArray(a.entries) || a.entries.length > MAX_CASH_ENTRIES) throw new Error('Invalid cash entries.');
  const ids = new Set<string>();
  for (const e of a.entries) {
    if (!e || typeof e.id !== 'string' || !e.id || ids.has(e.id)) throw new Error('Invalid cash entry identifier.');
    ids.add(e.id);
    if (!['opening', 'deposit', 'withdraw'].includes(e.type)) throw new Error('Invalid cash entry type.');
    if (typeof e.date !== 'string' || !DATE.test(e.date) || e.date > today) throw new Error('Cash entry dates must be real dates that are not in the future.');
    if (!Number.isFinite(e.amount) || e.amount <= 0 || e.amount > 1e12) throw new Error('Enter an amount greater than zero.');
    if (typeof e.note !== 'string' || e.note.length > 500) throw new Error('Entry note is too long.');
  }
  cashBalance(a);
}
