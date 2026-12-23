'use client';
// Display currency and hide balances: per-device choices kept in this browser only, like the theme. The numbers are
// formatted by lib/money-display.ts, which this hook keeps in step before the page below it renders.
import { useCallback, useState } from 'react';
import { track } from './analytics';
import { DISPLAY_CURRENCIES, setMoneyDisplay, type DisplayCurrency } from '@/lib/money-display';
import { chooseFxRate, type FxRateRow } from '@/lib/fx-rates';

const CURRENCY_KEY = 'sipwise.displayCurrency';
const HIDDEN_KEY = 'sipwise.hideBalances';
const read = (key: string) => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};
const write = (key: string, value: string) => {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    /* private window: the choice lasts for this visit */
  }
};

export type DisplayPrefs = {
  currency: DisplayCurrency;
  hidden: boolean;
  setCurrency: (c: DisplayCurrency) => void;
  toggleHidden: () => void;
};

export function useDisplayPrefs(): DisplayPrefs {
  const [currency, setCurrencyState] = useState<DisplayCurrency>(() => {
    const saved = typeof window === 'undefined' ? null : read(CURRENCY_KEY);
    return (DISPLAY_CURRENCIES as readonly (string | null)[]).includes(saved) ? (saved as DisplayCurrency) : 'PKR';
  });
  const [hidden, setHidden] = useState(() => typeof window !== 'undefined' && read(HIDDEN_KEY) === '1');
  const setCurrency = useCallback((c: DisplayCurrency) => {
    track('tool_used', { tool: 'display_currency' });
    write(CURRENCY_KEY, c);
    setCurrencyState(c);
  }, []);
  const toggleHidden = useCallback(() => {
    track('tool_used', { tool: 'hide_balances' });
    write(HIDDEN_KEY, hidden ? '0' : '1');
    setHidden(!hidden);
  }, [hidden]);
  return { currency, hidden, setCurrency, toggleHidden };
}

export type AppliedDisplay = {
  /** Changes whenever every figure on the page has to be written again. */
  key: string;
  /** What the footer says about the conversion; null in rupees. */
  note: string | null;
  /** The chosen currency has no rate yet, so rupees are shown. */
  waiting: boolean;
};

/** Applies the choices to the money formatter. Called while rendering, so the first paint is already right. */
export function applyDisplay(prefs: DisplayPrefs, rates: FxRateRow[], asOf: string): AppliedDisplay {
  if (typeof window === 'undefined') return { key: 'PKR', note: null, waiting: false };
  const rate = prefs.currency === 'PKR' ? null : chooseFxRate(rates, prefs.currency, asOf);
  const applied = setMoneyDisplay({ currency: prefs.currency, rate: rate?.pkrPerUnit ?? 0, hidden: prefs.hidden });
  return {
    key: `${applied.currency}:${applied.rate}:${applied.hidden}`,
    note: rate
      ? `Shown in ${prefs.currency} at Rs ${rate.pkrPerUnit.toFixed(2)} (${rate.kind === 'open_market' ? 'open market' : 'interbank'}, ${rate.date}). Past amounts use this same rate; records stay in PKR.`
      : null,
    waiting: prefs.currency !== 'PKR' && !rate,
  };
}
