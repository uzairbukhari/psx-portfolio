import type { AssetClassKey } from '@/lib/account-overview';

/** One colour per asset class everywhere (the `--asset-*` tokens; charts read the same ones through `classColor`). */
export const CLASS_COLOR: Record<AssetClassKey, string> = {
  stocks: 'var(--asset-stocks)',
  gold: 'var(--asset-gold)',
  silver: 'var(--asset-silver)',
  plans: 'var(--asset-plans)',
  funds: 'var(--asset-funds)',
  currency: 'var(--asset-fx)',
  cash: 'var(--chart-neutral)',
};
