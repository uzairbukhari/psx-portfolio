'use client';

import type { ComponentType } from 'react';
import { Banknote, Coins, Landmark, PiggyBank, TrendingUp, Wallet } from 'lucide-react';

export type AssetPick = 'stock' | 'metal' | 'plan' | 'fund' | 'currency' | 'cash';

export const ASSET_CHOICES: {
  kind: AssetPick;
  label: string;
  hint: string;
  Icon: ComponentType<{ size?: number }>;
}[] = [
  {
    kind: 'stock',
    label: 'Stocks',
    hint: 'PSX shares: record a purchase or import your broker history.',
    Icon: TrendingUp,
  },
  {
    kind: 'fund',
    label: 'Mutual fund',
    hint: 'Any fund listed with MUFAP, valued from its daily price.',
    Icon: Landmark,
  },
  {
    kind: 'metal',
    label: 'Gold or Silver',
    hint: 'Coins and bars, valued at today’s rate.',
    Icon: Coins,
  },
  {
    kind: 'currency',
    label: 'Foreign currency',
    hint: 'US dollars, UAE dirhams or Saudi riyals, tracked in rupees.',
    Icon: Banknote,
  },
  {
    kind: 'cash',
    label: 'Cash',
    hint: 'Rupees in a bank account, wallet or at home, counted in net worth.',
    Icon: Wallet,
  },
  {
    kind: 'plan',
    label: 'Savings plan',
    hint: 'Pak-Qatar Mahana Bachat or any plan that reports a value.',
    Icon: PiggyBank,
  },
];

/** The empty-portfolio screen's choices. */
export function StartTiles({
  onPick,
  disabled,
  only,
}: {
  onPick: (kind: AssetPick) => void;
  disabled?: boolean;
  /** Limit the choices (the All view can only start with stocks). */
  only?: AssetPick[];
}) {
  return (
    <div className="start-grid">
      {ASSET_CHOICES.filter((c) => !only || only.includes(c.kind)).map(
        ({ kind, label, hint, Icon }) => (
          <button
            key={kind}
            type="button"
            className="start-tile"
            disabled={disabled}
            onClick={() => onPick(kind)}
          >
            <span className="start-tile__icon" aria-hidden="true">
              <Icon size={20} />
            </span>
            <b>{label}</b>
            <small>{hint}</small>
          </button>
        ),
      )}
    </div>
  );
}
