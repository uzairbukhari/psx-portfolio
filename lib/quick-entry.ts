// Reads transactions typed as plain text ("buy 100 MEBL @ 320 on 1 dec") and pasted tables (CSV or copied from a
// sheet). Pure: it only turns text into rows and says what is wrong; the caller validates against the ledger and saves.
export type QuickType = 'buy' | 'sell' | 'dividend' | 'split' | 'opening' | 'deposit' | 'withdraw';
export type QuickRow = {
  type: QuickType;
  /** Empty for cash moves. */
  ticker: string;
  date: string;
  /** Shares for trades and opening balances; the old share count for a split. */
  shares: number;
  /** Price per share, dividend per share, the new share count for a split, or the amount of a cash move. */
  price: number | null;
  fees: number;
  note: string;
};
export type QuickResult = { ok: true; row: QuickRow } | { ok: false; error: string };

const TYPES: Record<string, QuickType> = {
  buy: 'buy', bought: 'buy', b: 'buy', purchase: 'buy',
  sell: 'sell', sold: 'sell', s: 'sell', sale: 'sell',
  dividend: 'dividend', div: 'dividend',
  split: 'split', bonus: 'split',
  opening: 'opening', open: 'opening', holding: 'opening',
  deposit: 'deposit', 'cash in': 'deposit',
  withdraw: 'withdraw', withdrawal: 'withdraw', withdrew: 'withdraw', 'cash out': 'withdraw',
};
export const quickType = (word: string): QuickType | null => TYPES[word.trim().toLowerCase()] ?? null;

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const iso = (y: number, m: number, d: number): string | null => {
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d ? date.toISOString().slice(0, 10) : null;
};
const shift = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** Dates as people write them here: 2026-12-01, 01/12/2026 (day first), 1 Dec, 1 Dec 2026, today, yesterday. */
export function quickDate(text: string, today: string): string | null {
  const t = text.trim().toLowerCase();
  if (t === 'today') return today;
  if (t === 'yesterday') return shift(today, -1);
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})$/.exec(t);
  if (m) return iso(m[3].length === 2 ? 2000 + +m[3] : +m[3], +m[2], +m[1]);
  m = /^(\d{1,2})[\s-]?([a-z]{3})[a-z]*[\s,-]*(\d{4}|\d{2})?$/.exec(t);
  if (m) {
    const month = MONTHS.indexOf(m[2]) + 1;
    if (!month) return null;
    const year = m[3] ? (m[3].length === 2 ? 2000 + +m[3] : +m[3]) : Number(today.slice(0, 4));
    const date = iso(year, month, +m[1]);
    // "20 dec" typed in January means last December, not a future one.
    return date && !m[3] && date > today ? iso(year - 1, month, +m[1]) : date;
  }
  return null;
}

/** "1,250.50", "Rs 320", "320/-", "5k", "2 lakh" as a number; null when it is not one. */
export function quickNumber(text: string): number | null {
  const m = /^(?:rs\.?|pkr)?\s*(-?[\d,]*\.?\d+)\s*(k|lakh|lac|m)?(?:\/-)?$/i.exec(text.trim());
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, '')) * ({ k: 1e3, lakh: 1e5, lac: 1e5, m: 1e6 }[m[2]?.toLowerCase() ?? ''] ?? 1);
  return Number.isFinite(n) ? n : null;
}

function check(row: QuickRow, today: string): QuickResult {
  const bad = (error: string): QuickResult => ({ ok: false, error });
  if (row.date > today) return bad('The date is in the future.');
  if (row.type === 'deposit' || row.type === 'withdraw') return (row.price ?? 0) > 0 ? { ok: true, row } : bad('Enter an amount above zero.');
  if (!/^[A-Z0-9]{2,12}$/.test(row.ticker)) return bad('Add the PSX symbol, for example MEBL.');
  if (row.type === 'dividend') return (row.price ?? 0) > 0 ? { ok: true, row } : bad('Add the dividend per share.');
  if (row.type === 'split')
    return Number.isInteger(row.shares) && Number.isInteger(row.price) && row.shares > 0 && row.price! > row.shares
      ? { ok: true, row }
      : bad('Write a split as old:new shares, for example 4:5.');
  if (!(row.shares > 0) || !Number.isInteger(row.shares)) return bad('Shares must be a whole number above zero.');
  if (row.type !== 'opening' && !((row.price ?? 0) > 0)) return bad('Add the price per share.');
  if (row.fees < 0) return bad('Fees cannot be negative.');
  return { ok: true, row };
}

/** One typed line. Word order is free: the first number is the shares, the second the price. */
export function parseQuickLine(line: string, today: string): QuickResult {
  let text = ` ${line.trim().replace(/\s+/g, ' ')} `;
  const first = /^ (cash in|cash out|[a-z]+) /i.exec(text);
  const type = first ? quickType(first[1]) : null;
  if (!type) return { ok: false, error: 'Start with buy, sell, dividend, split, deposit or withdraw.' };
  text = ` ${text.slice(first![0].length)}`;
  const take = (re: RegExp): RegExpExecArray | null => {
    const m = re.exec(text);
    if (m) text = `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`;
    return m;
  };
  const note = take(/ (?:note|#) ?(.+)$/i)?.[1].trim() ?? '';
  const feesText = take(/ (?:fees?|comm(?:ission)?) ?(?:rs\.? ?)?([\d,.]+k?) /i)?.[1];
  let date = today;
  const dateHit = take(/ (?:on )?(today|yesterday|\d{4}-\d{1,2}-\d{1,2}|\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}|\d{1,2} ?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:,? \d{4})?) /i);
  if (dateHit) {
    const d = quickDate(dateHit[1], today);
    if (!d) return { ok: false, error: `${dateHit[1]} is not a date.` };
    date = d;
  }
  const row: QuickRow = { type, ticker: '', date, shares: 0, price: null, fees: feesText ? (quickNumber(feesText) ?? 0) : 0, note };
  const ratio = type === 'split' ? take(/ (\d+) ?(?::|for|to|→) ?(\d+) /i) : null;
  const words = text.replace(/@/g, ' ').trim().split(' ').filter((w) => w && !/^(of|at|shares?|for|per|rs\.?|pkr|each)$/i.test(w));
  const numbers: number[] = [];
  for (const w of words) {
    const n = quickNumber(w);
    if (n !== null) numbers.push(n);
    else if (!row.ticker && type !== 'deposit' && type !== 'withdraw') row.ticker = w.toUpperCase();
  }
  if (type === 'deposit' || type === 'withdraw' || type === 'dividend') row.price = numbers[0] ?? null;
  else if (type === 'split') {
    row.shares = ratio ? +ratio[1] : (numbers[0] ?? 0);
    row.price = ratio ? +ratio[2] : (numbers[1] ?? null);
  } else {
    row.shares = numbers[0] ?? 0;
    row.price = numbers[1] ?? null;
  }
  return check(row, today);
}

const HEADERS: Record<keyof QuickRow, RegExp> = {
  type: /^(type|side|action|transaction( type)?|kind|b\/s)$/,
  ticker: /^(ticker|symbol|scrip|company|stock|security)$/,
  date: /^(date|trade date|transaction date|payment date)$/,
  shares: /^(shares|qty|quantity|volume|units)$/,
  price: /^(price|rate|price per share|avg price|average price|amount|per share)$/,
  fees: /^(fees?|commission|charges|costs)$/,
  note: /^(note|notes|remarks|comment|memo)$/,
};

/** Splits one line of a table on tabs, or on commas/semicolons outside quotes. */
function cells(line: string): string[] {
  if (line.includes('\t')) return line.split('\t').map((c) => c.trim());
  const out: string[] = [];
  let cell = '';
  let quoted = false;
  for (const ch of line) {
    if (ch === '"') quoted = !quoted;
    else if ((ch === ',' || ch === ';') && !quoted) {
      out.push(cell.trim());
      cell = '';
    } else cell += ch;
  }
  out.push(cell.trim());
  return out;
}

export type BulkLine = { line: number; text: string; result: QuickResult };
export const MAX_BULK_LINES = 500;

/**
 * Pasted text: a table with a header row (type, symbol, date, shares, price, fees, note in any order), or one typed
 * entry per line. Blank lines are skipped; every other line comes back with either a row or the reason it was refused.
 */
export function parseBulk(text: string, today: string): BulkLine[] {
  const lines = text
    .split(/\r?\n/)
    .map((t, i) => ({ text: t.trim(), line: i + 1 }))
    .filter((l) => l.text)
    .slice(0, MAX_BULK_LINES);
  if (!lines.length) return [];
  const head = cells(lines[0].text).map((h) => h.toLowerCase());
  const at = (key: keyof QuickRow) => head.findIndex((h) => HEADERS[key].test(h));
  const columns = Object.fromEntries((Object.keys(HEADERS) as (keyof QuickRow)[]).map((k) => [k, at(k)])) as Record<keyof QuickRow, number>;
  if (columns.type < 0 || columns.date < 0) return lines.map((l) => ({ ...l, result: parseQuickLine(l.text, today) }));
  return lines.slice(1).map((l) => {
    const row = cells(l.text);
    const get = (key: keyof QuickRow) => (columns[key] < 0 ? '' : (row[columns[key]] ?? ''));
    const type = quickType(get('type'));
    if (!type) return { ...l, result: { ok: false, error: `“${get('type')}” is not a type this can read.` } };
    const date = quickDate(get('date'), today);
    if (!date) return { ...l, result: { ok: false, error: `“${get('date')}” is not a date.` } };
    return {
      ...l,
      result: check(
        {
          type,
          ticker: type === 'deposit' || type === 'withdraw' ? '' : get('ticker').toUpperCase(),
          date,
          shares: quickNumber(get('shares')) ?? 0,
          price: get('price') === '' ? null : quickNumber(get('price')),
          fees: quickNumber(get('fees')) ?? 0,
          note: get('note').slice(0, 2000),
        },
        today,
      ),
    };
  });
}

/** A row in words, for the preview ("Buy 100 MEBL at Rs 320 on 2026-12-01"). */
export function describeQuick(r: QuickRow): string {
  const n = (v: number) => v.toLocaleString('en-US', { maximumFractionDigits: 4 });
  const on = ` on ${r.date}`;
  switch (r.type) {
    case 'deposit':
    case 'withdraw':
      return `${r.type === 'deposit' ? 'Deposit' : 'Withdraw'} Rs ${n(r.price ?? 0)}${on}`;
    case 'dividend':
      return `Dividend ${r.ticker} Rs ${n(r.price ?? 0)} per share${on}`;
    case 'split':
      return `${r.ticker} ${r.shares} old shares become ${r.price} new${on}`;
    default:
      return `${{ buy: 'Buy', sell: 'Sell', opening: 'Opening balance' }[r.type]} ${n(r.shares)} ${r.ticker}${r.price === null ? '' : ` at Rs ${n(r.price)}`}${on}`;
  }
}
