// How rupee amounts are shown: the display currency and the hide-balances switch. Amounts are always stored and
// calculated in rupees; only the text on screen changes. The default (rupees, visible) is what every other client uses,
// so nothing here changes the phone apps or the tests.
export type DisplayCurrency = 'PKR' | 'USD' | 'AED' | 'SAR';
export const DISPLAY_CURRENCIES: readonly DisplayCurrency[] = ['PKR', 'USD', 'AED', 'SAR'];

export type MoneyDisplay = {
  currency: DisplayCurrency;
  /** Rupees per one unit of the display currency; 1 for rupees. */
  rate: number;
  hidden: boolean;
};

/** Shown instead of a private amount while balances are hidden. */
export const MASK = '••••';
const PLAIN: MoneyDisplay = { currency: 'PKR', rate: 1, hidden: false };
let current: MoneyDisplay = PLAIN;

export const moneyDisplay = (): MoneyDisplay => current;

/** An unusable rate falls back to rupees, so a missing rate can never show a wrong amount. */
export function setMoneyDisplay(next: MoneyDisplay): MoneyDisplay {
  const usable = next.currency === 'PKR' || (Number.isFinite(next.rate) && next.rate > 0);
  current = usable
    ? { ...next, rate: next.currency === 'PKR' ? 1 : next.rate }
    : { currency: 'PKR', rate: 1, hidden: next.hidden };
  return current;
}

const formats = new Map<string, Intl.NumberFormat>();
function foreign(currency: DisplayCurrency, digits: number): Intl.NumberFormat {
  const key = `${currency}${digits}`;
  let f = formats.get(key);
  if (!f) {
    f = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      currencyDisplay: currency === 'USD' ? 'narrowSymbol' : 'code',
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    });
    formats.set(key, f);
  }
  return f;
}

/** A rupee amount in the chosen currency. `pkr` prints it in rupees, exactly as before. */
export function showMoney(n: number, pkr: (n: number) => string, options: { isPublic?: boolean; whole?: boolean } = {}): string {
  if (current.hidden && !options.isPublic) return MASK;
  if (current.currency === 'PKR') return pkr(n);
  const value = n / current.rate;
  return foreign(current.currency, options.whole || Math.abs(value) >= 10_000 ? 0 : 2).format(value);
}

/** The number behind an axis label or a compact figure, in the display currency. */
export const displayValue = (n: number): number => n / current.rate;

/** Counts that give an amount away together with a public price (shares, units, grams). */
export const showQty = (n: number, digits = 4): string =>
  current.hidden ? MASK : n.toLocaleString('en-US', { maximumFractionDigits: digits });

/** The sign in front of a figure: "Rs", "$", "AED" or "SAR". */
export const currencySign = (): string => (current.currency === 'PKR' ? 'Rs' : current.currency === 'USD' ? '$' : current.currency);

/** A stored sentence (a notification) with its rupee amounts covered while balances are hidden. */
export const showText = (text: string): string => (current.hidden ? text.replace(/Rs\s?[\d,]+(\.\d+)?/g, MASK) : text);
