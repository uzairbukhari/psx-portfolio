// Adding and correcting entries of the other asset classes (cash, foreign currency, gold and silver, funds, savings
// plans) from the phone. Each call returns the next portfolio; the ledger validates it (validateAssets) before saving.
import type { Portfolio } from '../../../lib/portfolio.ts';
import type { Asset } from '../../../lib/assets.ts';
import { KARATS, type Karat, type Metal } from '../../../lib/metal-rates.ts';
import { isCurrencyCode } from '../../../lib/fx-rates.ts';
import { clonePortfolio, isIsoDate, newId, parseNumber } from '../../../mobile/src/data/mutations.ts';

type Params = Record<string, unknown>;
const str = (p: Params, key: string): string => (typeof p[key] === 'string' ? (p[key] as string).trim() : '');
const num = (p: Params, key: string): number | null => {
  const v = p[key];
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  return typeof v === 'string' && v.trim() !== '' ? parseNumber(v) : null;
};

const positive = (value: number | null, message: string): number => {
  if (value === null || !(value > 0)) throw new Error(message);
  return value;
};

/** An existing asset of this kind, or a new one built from the typed details. */
function target(next: Portfolio, p: Params): Asset {
  const kind = str(p, 'assetKind');
  const assets = (next.assets ??= []);
  const id = str(p, 'assetId');
  if (id) {
    const found = assets.find((a) => a.id === id && a.kind === kind);
    if (!found) throw new Error('That account no longer exists. Reload and try again.');
    return found;
  }
  const name = str(p, 'name');
  const note = '';
  let asset: Asset;
  switch (kind) {
    case 'cash': {
      const heldAt = str(p, 'heldAt');
      if (!name) throw new Error('Give the account a name.');
      asset = { id: newId(), kind: 'cash', name, heldAt: heldAt === 'wallet' || heldAt === 'home' ? heldAt : 'bank', note, entries: [] };
      break;
    }
    case 'currency': {
      const code = str(p, 'currency').toUpperCase();
      if (!isCurrencyCode(code)) throw new Error('Choose USD, AED or SAR.');
      asset = { id: newId(), kind: 'currency', name: name || code, currency: code, heldAt: str(p, 'heldAt') === 'bank' ? 'bank' : 'cash', note, entries: [] };
      break;
    }
    case 'metal': {
      const metal = str(p, 'metal') === 'silver' ? 'silver' : 'gold';
      const karat = (num(p, 'karat') ?? 24) as Karat;
      if (!KARATS.includes(karat)) throw new Error('Choose 24, 22, 21 or 18 karat.');
      asset = { id: newId(), kind: 'metal', name: name || (metal === 'gold' ? `Gold ${karat}K` : 'Silver'), metal: metal as Metal, karat: metal === 'silver' ? 24 : karat, note, entries: [] };
      break;
    }
    case 'fund': {
      const mufapId = str(p, 'mufapId');
      if (!/^\d{1,8}$/.test(mufapId)) throw new Error('Choose a fund from the list.');
      const existing = assets.find((a) => a.kind === 'fund' && a.mufapId === mufapId);
      if (existing) return existing;
      const fundName = str(p, 'fundName');
      asset = { id: newId(), kind: 'fund', name: fundName || 'Fund', mufapId, amc: str(p, 'amc'), fundName, category: str(p, 'category'), note, entries: [], manualNavs: [], rules: [] };
      break;
    }
    case 'plan': {
      if (!name) throw new Error('Give the plan a name.');
      const provider = str(p, 'provider') === 'pak-qatar-mbp' ? 'pak-qatar-mbp' : 'other';
      const subFund = str(p, 'subFund');
      asset = { id: newId(), kind: 'plan', name, provider, ...(provider === 'pak-qatar-mbp' && subFund ? { subFund } : {}), note, entries: [], valuations: [], rules: [] };
      break;
    }
    default:
      throw new Error('Unsupported asset type.');
  }
  assets.push(asset);
  return asset;
}

function dateOf(p: Params): string {
  const date = str(p, 'date');
  if (!isIsoDate(date)) throw new Error('Enter the date as YYYY-MM-DD.');
  return date;
}

/** Replaces the entry being corrected (kept as a voided record) or appends a new one. */
function place<T extends { id: string; voided?: boolean }>(list: T[], entry: T, editingId: string) {
  if (!editingId) {
    list.push(entry);
    return;
  }
  const at = list.findIndex((e) => e.id === editingId);
  if (at < 0) throw new Error('That entry no longer exists. Reload and try again.');
  list[at].voided = true;
  list.splice(at + 1, 0, entry);
}

export function assetEntry(portfolio: Portfolio, p: Params): Portfolio {
  const next = clonePortfolio(portfolio);
  const asset = target(next, p);
  const type = str(p, 'entryType');
  const date = dateOf(p);
  const note = str(p, 'note');
  const editingId = str(p, 'editingId');
  const id = newId();
  switch (asset.kind) {
    case 'cash': {
      if (!['opening', 'deposit', 'withdraw'].includes(type)) throw new Error('Choose deposit, withdraw or opening balance.');
      place(asset.entries, { id, date, type: type as 'opening', amount: positive(num(p, 'amount'), 'Enter an amount greater than zero.'), note }, editingId);
      break;
    }
    case 'currency': {
      if (!['opening', 'buy', 'sell'].includes(type)) throw new Error('Choose buy, sell or opening balance.');
      const units = positive(num(p, 'units'), 'Enter how much currency.');
      const pkr = num(p, 'pkr');
      if (type !== 'opening' && !(pkr !== null && pkr > 0)) throw new Error('Enter the rupees paid or received.');
      place(asset.entries, { id, date, type: type as 'buy', units, pkr: pkr !== null && pkr > 0 ? pkr : null, note }, editingId);
      break;
    }
    case 'metal': {
      if (!['opening', 'buy', 'sell'].includes(type)) throw new Error('Choose buy, sell or opening balance.');
      const grams = positive(num(p, 'grams'), 'Enter the weight in grams.');
      const amount = num(p, 'amount');
      if (type !== 'opening' && !(amount !== null && amount > 0)) throw new Error('Enter the rupees paid or received.');
      place(asset.entries, { id, date, type: type as 'buy', grams, amount: amount !== null && amount > 0 ? amount : null, note }, editingId);
      break;
    }
    case 'fund': {
      if (!['opening', 'buy', 'redeem', 'dividend', 'reinvest'].includes(type)) throw new Error('Choose buy, redeem, dividend or opening balance.');
      const amount = num(p, 'amount');
      if (type === 'dividend') {
        place(asset.entries, { id, date, type: 'dividend', amount: positive(amount, 'Enter the amount received.'), note }, editingId);
        break;
      }
      const units = positive(num(p, 'units'), 'Enter the number of units.');
      if (type !== 'opening' && !(amount !== null && amount > 0)) throw new Error('Enter the rupees paid or received.');
      place(asset.entries, { id, date, type: type as 'buy', units, amount: amount !== null && amount > 0 ? amount : null, note }, editingId);
      break;
    }
    case 'plan': {
      if (type === 'valuation') {
        place(asset.valuations, { id, date, value: positive(num(p, 'amount'), 'Enter the value from your statement.'), note }, editingId);
        break;
      }
      if (!['contribution', 'redeem'].includes(type)) throw new Error('Choose a payment, a redemption or a statement value.');
      place(asset.entries, { id, date, type: type as 'contribution', amount: positive(num(p, 'amount'), 'Enter an amount greater than zero.'), note }, editingId);
      break;
    }
  }
  return next;
}

/** Marks one entry void; it stays in the history but stops counting. */
export function assetVoid(portfolio: Portfolio, p: Params): Portfolio {
  const next = clonePortfolio(portfolio);
  const id = str(p, 'assetId');
  const entryId = str(p, 'entryId');
  const asset = (next.assets ?? []).find((a) => a.id === id);
  if (!asset) throw new Error('That account no longer exists. Reload and try again.');
  const lists = [asset.entries, asset.kind === 'plan' ? asset.valuations : []] as { id: string; voided?: boolean }[][];
  const entry = lists.flat().find((e) => e.id === entryId);
  if (!entry) throw new Error('That entry no longer exists. Reload and try again.');
  entry.voided = true;
  return next;
}
