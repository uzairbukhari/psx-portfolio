// Estimated broker costs for one PSX trade. Rates change and differ between brokers, so every figure is an editable
// default (kept on the device), never a rule: the real contract note always wins. Pure and shared-safe.
export type FeeProfile = {
  /** Brokerage as a percent of the trade value. */
  commissionPct: number;
  /** Brokerage never falls below this many rupees per share. */
  minCommissionPerShare: number;
  /** Sales tax on the brokerage, as a percent of the brokerage. */
  salesTaxPct: number;
  /** CDC charge in rupees per share. */
  cdcPerShare: number;
  /** SECP, NCCPL and similar levies together, as a percent of the trade value. */
  otherLeviesPct: number;
};

export const DEFAULT_FEE_PROFILE: FeeProfile = {
  commissionPct: 0.15,
  minCommissionPerShare: 0.05,
  salesTaxPct: 15,
  cdcPerShare: 0.005,
  otherLeviesPct: 0.03,
};

const round2 = (n: number) => Math.round(n * 100) / 100;
const finite = (n: unknown, fallback: number) => (typeof n === 'number' && Number.isFinite(n) && n >= 0 ? n : fallback);

/** Keeps stored or typed values sane: anything missing or negative falls back to the default. */
export function cleanProfile(p: Partial<FeeProfile> | null | undefined): FeeProfile {
  return {
    commissionPct: finite(p?.commissionPct, DEFAULT_FEE_PROFILE.commissionPct),
    minCommissionPerShare: finite(p?.minCommissionPerShare, DEFAULT_FEE_PROFILE.minCommissionPerShare),
    salesTaxPct: finite(p?.salesTaxPct, DEFAULT_FEE_PROFILE.salesTaxPct),
    cdcPerShare: finite(p?.cdcPerShare, DEFAULT_FEE_PROFILE.cdcPerShare),
    otherLeviesPct: finite(p?.otherLeviesPct, DEFAULT_FEE_PROFILE.otherLeviesPct),
  };
}

export type FeeEstimate = { commission: number; salesTax: number; cdc: number; levies: number; total: number };

/** Costs of buying or selling `shares` at `price`. Null when the inputs are not a real trade. */
export function estimateFees(shares: number, price: number, profile: FeeProfile = DEFAULT_FEE_PROFILE): FeeEstimate | null {
  if (!(shares > 0) || !(price > 0) || !Number.isFinite(shares * price)) return null;
  const value = shares * price;
  const commission = Math.max(value * (profile.commissionPct / 100), shares * profile.minCommissionPerShare);
  const salesTax = commission * (profile.salesTaxPct / 100);
  const cdc = shares * profile.cdcPerShare;
  const levies = value * (profile.otherLeviesPct / 100);
  return { commission: round2(commission), salesTax: round2(salesTax), cdc: round2(cdc), levies: round2(levies), total: round2(commission + salesTax + cdc + levies) };
}

/** What a broker confirmation shows: you paid `netCash` for `shares` at `price`, so the difference is the fees. */
export function feesFromNet(shares: number, price: number, netCash: number, side: 'buy' | 'sell'): number | null {
  if (!(shares > 0) || !(price > 0) || !(netCash > 0)) return null;
  const fees = side === 'buy' ? netCash - shares * price : shares * price - netCash;
  return fees >= 0 ? round2(fees) : null;
}
