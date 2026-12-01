'use client';

import { useState, type FormEvent } from 'react';
import { Plus } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { newAssetId } from '@/lib/assets';
import { cashBalance, validateCash, type CashAsset, type CashEntry } from '@/lib/cash';
import { money, moneyShort, today } from '@/lib/portfolio';

export type OwnedCash = { asset: CashAsset; portfolioId?: string; portfolioName?: string };

const WHERE: Record<NonNullable<CashAsset['heldAt']>, string> = { bank: 'Bank account', wallet: 'Mobile wallet', home: 'At home' };
const TYPE_LABEL: Record<CashEntry['type'], string> = { opening: 'Opening balance', deposit: 'Added', withdraw: 'Taken out' };

function balanceOf(a: CashAsset): number {
  try {
    return cashBalance(a);
  } catch {
    return 0;
  }
}

/** Rupee cash in banks, wallets or at home. Part of net worth only: it never counts as an investment return. */
export default function CashAccounts({
  owned,
  canEdit,
  busy,
  addRequest = 0,
  onChange,
}: {
  owned: OwnedCash[];
  canEdit: boolean;
  busy: boolean;
  /** Bumped by the page's + menu to open the add dialog. */
  addRequest?: number;
  /** Receives this portfolio's complete cash list after an add or void. */
  onChange: (assets: CashAsset[], message: string) => Promise<void>;
}) {
  const [open, setOpen] = useState<{ assetId?: string; type: CashEntry['type'] } | null>(null);
  const [error, setError] = useState('');
  const [seen, setSeen] = useState(addRequest);
  if (addRequest !== seen) {
    setSeen(addRequest);
    if (addRequest > 0 && canEdit) setOpen({ type: 'opening' });
  }
  const assets = owned.map((o) => o.asset);
  const total = assets.reduce((sum, a) => sum + balanceOf(a), 0);

  async function toggleVoid(assetId: string, entryId: string) {
    setError('');
    const next = assets.map((a) =>
      a.id === assetId ? { ...a, entries: a.entries.map((e) => (e.id === entryId ? { ...e, voided: !e.voided } : e)) } : a,
    );
    try {
      for (const a of next) validateCash(a, today());
      await onChange(next, 'Entry updated.');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <section className="card cash-card" aria-label="Cash">
      <div className="holdings-bar">
        <h3>
          Cash <small className="muted">{moneyShort(total)}</small>
        </h3>
        {canEdit && (
          <button className="secondary compact" disabled={busy} onClick={() => setOpen({ type: 'opening' })}>
            <Plus size={14} /> Add account
          </button>
        )}
      </div>
      <p className="muted">
        Counted in your net worth. Money you move in or out is not an investment gain or loss.
      </p>
      {error && <p className="notice error">{error}</p>}
      {owned.length === 0 && <p className="muted">No cash recorded yet.</p>}
      {owned.map(({ asset, portfolioName }) => (
        <details key={asset.id} className="cash-row">
          <summary>
            <span>
              <b>{asset.name}</b>
              <small className="muted">
                {' '}
                {asset.heldAt ? WHERE[asset.heldAt] : 'Cash'}
                {portfolioName ? ` · ${portfolioName}` : ''}
              </small>
            </span>
            <b className="num">{money(balanceOf(asset))}</b>
          </summary>
          {canEdit && (
            <div className="row">
              <button className="compact" disabled={busy} onClick={() => setOpen({ assetId: asset.id, type: 'deposit' })}>
                Add money
              </button>
              <button className="secondary compact" disabled={busy} onClick={() => setOpen({ assetId: asset.id, type: 'withdraw' })}>
                Take money out
              </button>
            </div>
          )}
          <ul className="cash-entries">
            {[...asset.entries]
              .sort((a, b) => (a.date < b.date ? 1 : -1))
              .map((e) => (
                <li key={e.id} className={e.voided ? 'voided' : ''}>
                  <span>
                    {e.date} · {TYPE_LABEL[e.type]}
                    {e.note ? ` · ${e.note}` : ''}
                  </span>
                  <span className="num">
                    {e.type === 'withdraw' ? '−' : '+'}
                    {money(e.amount)}
                  </span>
                  {canEdit && (
                    <button type="button" data-slot="link" disabled={busy} onClick={() => void toggleVoid(asset.id, e.id)}>
                      {e.voided ? 'Restore' : 'Void'}
                    </button>
                  )}
                </li>
              ))}
          </ul>
        </details>
      ))}
      {open && (
        <CashDialog
          initial={open}
          assets={assets}
          busy={busy}
          onClose={() => setOpen(null)}
          onSave={async (next, message) => {
            await onChange(next, message);
            setOpen(null);
          }}
        />
      )}
    </section>
  );
}

function CashDialog({
  initial,
  assets,
  busy,
  onClose,
  onSave,
}: {
  initial: { assetId?: string; type: CashEntry['type'] };
  assets: CashAsset[];
  busy: boolean;
  onClose: () => void;
  onSave: (assets: CashAsset[], message: string) => Promise<void>;
}) {
  const [assetId, setAssetId] = useState(initial.assetId ?? '');
  const [name, setName] = useState('');
  const [heldAt, setHeldAt] = useState<NonNullable<CashAsset['heldAt']>>('bank');
  const [type, setType] = useState<CashEntry['type']>(initial.assetId ? initial.type : 'opening');
  const [date, setDate] = useState(today());
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const isNew = assetId === '';

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setError('');
    try {
      const value = Number(amount);
      if (!(value > 0) || !Number.isFinite(value)) throw new Error('Enter an amount greater than zero.');
      const entry: CashEntry = {
        id: `c-${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36)}`,
        date,
        type: isNew ? 'opening' : type,
        amount: Math.round(value * 100) / 100,
        note: note.trim(),
      };
      const next: CashAsset[] = isNew
        ? [...assets, { id: newAssetId(), kind: 'cash', name: name.trim() || WHERE[heldAt], heldAt, note: '', entries: [entry] }]
        : assets.map((a) => (a.id === assetId ? { ...a, entries: [...a.entries, entry] } : a));
      for (const a of next) validateCash(a, today());
      await onSave(next, isNew ? 'Cash account added.' : type === 'withdraw' ? 'Money taken out.' : 'Money added.');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  }

  return (
    <Dialog open onOpenChange={(v) => !v && onClose()}>
      <DialogContent className="form-dialog tx-dialog asset-dialog">
        <DialogTitle>{isNew ? 'Add a cash account' : type === 'withdraw' ? 'Take money out' : 'Add money'}</DialogTitle>
        <DialogDescription>
          Rupees in a bank account, wallet or at home. It counts toward your net worth and is never shown as an investment gain.
        </DialogDescription>
        <form onSubmit={(e) => void submit(e)}>
          <div className="form-grid">
            {assets.length > 0 && (
              <label>
                Account
                <select value={assetId} onChange={(e) => setAssetId(e.target.value)}>
                  <option value="">New account</option>
                  {assets.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {isNew ? (
              <>
                <label>
                  Name
                  <input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder="Savings account" />
                </label>
                <label>
                  Kept in
                  <select value={heldAt} onChange={(e) => setHeldAt(e.target.value as NonNullable<CashAsset['heldAt']>)}>
                    <option value="bank">Bank account</option>
                    <option value="wallet">Mobile wallet</option>
                    <option value="home">At home</option>
                  </select>
                </label>
              </>
            ) : (
              <label>
                What happened
                <select value={type} onChange={(e) => setType(e.target.value as CashEntry['type'])}>
                  <option value="deposit">Money added</option>
                  <option value="withdraw">Money taken out</option>
                </select>
              </label>
            )}
            <label>
              Date
              <input type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} required />
            </label>
            <label>
              {isNew ? 'Balance (Rs)' : 'Amount (Rs)'}
              <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} required />
            </label>
            <label>
              Note
              <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
            </label>
          </div>
          {error && <p className="notice error">{error}</p>}
          <div className="row tx-actions">
            <button type="submit" disabled={busy}>
              Save
            </button>
            <button type="button" className="secondary" onClick={onClose}>
              Cancel
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
