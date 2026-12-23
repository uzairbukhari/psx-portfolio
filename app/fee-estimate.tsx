'use client';
// "Estimate fees" under the Fees field: fills the box from a broker fee profile you can edit. The rates are kept on
// this device only. They are estimates; the broker's contract note is the truth.
import { useState } from 'react';
import { DEFAULT_FEE_PROFILE, cleanProfile, estimateFees, type FeeProfile } from '@/lib/fees';
import { moneyPkr as money } from '@/lib/portfolio';

const STORE = 'sipwise.feeProfile';
export const savedFeeProfile = (): FeeProfile => {
  try {
    return cleanProfile(JSON.parse(localStorage.getItem(STORE) ?? 'null'));
  } catch {
    return DEFAULT_FEE_PROFILE;
  }
};
const FIELDS: { key: keyof FeeProfile; label: string }[] = [
  { key: 'commissionPct', label: 'Brokerage %' },
  { key: 'minCommissionPerShare', label: 'Minimum brokerage per share (Rs)' },
  { key: 'salesTaxPct', label: 'Sales tax on brokerage %' },
  { key: 'cdcPerShare', label: 'CDC per share (Rs)' },
  { key: 'otherLeviesPct', label: 'SECP, NCCPL and other levies %' },
];

export default function FeeEstimate({ shares, price, onApply }: { shares: number; price: number; onApply: (fees: number) => void }) {
  const [profile, setProfile] = useState<FeeProfile>(savedFeeProfile);
  const est = estimateFees(shares, price, profile);
  const save = (next: FeeProfile) => {
    setProfile(next);
    try {
      localStorage.setItem(STORE, JSON.stringify(next));
    } catch {}
  };
  return (
    <div className="fee-estimate">
      <button type="button" data-slot="chip" disabled={!est} onClick={() => est && onApply(est.total)}>
        {est ? `Estimate fees: ${money(est.total)}` : 'Estimate fees (enter shares and price)'}
      </button>
      <details>
        <summary>Rates used</summary>
        <p className="g-hint">Defaults only. Brokers differ and rates change, so use your contract note for the real figure.</p>
        {FIELDS.map((f) => (
          <label key={f.key}>
            {f.label}
            <input type="number" inputMode="decimal" min="0" step="0.001" value={profile[f.key]} onChange={(e) => save(cleanProfile({ ...profile, [f.key]: Number(e.target.value) }))} />
          </label>
        ))}
        <button type="button" data-slot="chip" onClick={() => save(DEFAULT_FEE_PROFILE)}>Reset</button>
      </details>
    </div>
  );
}
