'use client';

import { useAddRequest } from './use-add-request';
import { useState, type SubmitEvent } from 'react';
import { Banknote, ChevronDown, Minus, Plus } from 'lucide-react';
import { Card, Empty, shortDay } from './ui';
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
  const [expanded, setExpanded] = useState<string | null>(null);
  const [error, setError] = useState('');
  useAddRequest(addRequest, canEdit, () => setOpen({ type: 'opening' }));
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
    <section className="flat-panel" aria-label="Cash">
      {error && <p className="notice error">{error}</p>}
      {owned.length === 0 ? (
        <Card>
          <Empty
            icon={<Banknote size={18} />}
            title="No cash recorded yet"
            action={
              canEdit && (
                <button type="button" data-slot="ui-btn" data-primary className="ui-btn" disabled={busy} onClick={() => setOpen({ type: 'opening' })}>
                  Add a cash account
                </button>
              )
            }
          >
            Add a bank account, wallet or cash at home to see it in your net worth.
          </Empty>
        </Card>
      ) : (
        <section className="fund-group">
          <header className="fund-group__head">
            <div>
              <b>Cash</b>
              <small>
                {owned.length} {owned.length === 1 ? 'account' : 'accounts'}
              </small>
            </div>
            <div className="fund-group__totals amount">{moneyShort(total)}</div>
          </header>
          <div className="fund-table-wrap">
            <table className="fund-table cash-table">
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Last change</th>
                  <th>Added</th>
                  <th>Taken out</th>
                  <th>Balance</th>
                </tr>
              </thead>
              {owned.map(({ asset, portfolioName }) => {
                const live = asset.entries.filter((e) => !e.voided);
                const sum = (out: boolean) => live.reduce((n, e) => ((e.type === 'withdraw') === out ? n + e.amount : n), 0);
                const last = live.reduce((d, e) => (e.date > d ? e.date : d), '');
                const isOpen = expanded === asset.id;
                return (
                  <tbody key={asset.id} data-open={isOpen || undefined}>
                    <tr className="fund-row">
                      <td data-label="Account" className="fund-row__name">
                        <button type="button" className="fund-row__toggle" aria-expanded={isOpen} onClick={() => setExpanded(isOpen ? null : asset.id)}>
                          <span>
                            <b>{asset.name}</b>
                            <small>
                              {asset.heldAt ? WHERE[asset.heldAt] : 'Cash'}
                              {portfolioName ? ` · ${portfolioName}` : ''}
                            </small>
                          </span>
                          <ChevronDown className="fund-row__chevron" size={14} aria-hidden="true" />
                        </button>
                      </td>
                      <td data-label="Last change">{last ? shortDay(last, true) : '—'}</td>
                      <td data-label="Added">{moneyShort(sum(false))}</td>
                      <td data-label="Taken out">{sum(true) ? moneyShort(sum(true)) : '—'}</td>
                      <td data-label="Balance" className="amount">
                        <b>{money(balanceOf(asset))}</b>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="fund-detail">
                        <td colSpan={5}>
                          {canEdit && (
                            <div className="cash-actions">
                              <button type="button" data-slot="ui-btn" className="ui-btn" disabled={busy} onClick={() => setOpen({ assetId: asset.id, type: 'deposit' })}>
                                <Plus size={14} /> Add money
                              </button>
                              <button type="button" data-slot="ui-btn" className="ui-btn" disabled={busy} onClick={() => setOpen({ assetId: asset.id, type: 'withdraw' })}>
                                <Minus size={14} /> Take money out
                              </button>
                            </div>
                          )}
                          <ul className="cash-entries">
                            {[...asset.entries]
                              .sort((x, y) => (x.date < y.date ? 1 : -1))
                              .map((e) => (
                                <li key={e.id} data-voided={e.voided || undefined}>
                                  <span>{shortDay(e.date, true)}</span>
                                  <span>
                                    {TYPE_LABEL[e.type]}
                                    {e.note ? ` · ${e.note}` : ''}
                                  </span>
                                  <b className="num">
                                    {e.type === 'withdraw' ? '−' : '+'}
                                    {money(e.amount)}
                                  </b>
                                  {canEdit && (
                                    <button type="button" data-slot="link" disabled={busy} onClick={() => void toggleVoid(asset.id, e.id)}>
                                      {e.voided ? 'Restore' : 'Void'}
                                    </button>
                                  )}
                                </li>
                              ))}
                          </ul>
                        </td>
                      </tr>
                    )}
                  </tbody>
                );
              })}
            </table>
          </div>
        </section>
      )}
      <p className="cash-note">Counted in your net worth. Money you move in or out is not an investment gain or loss.</p>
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

  async function submit(ev: SubmitEvent) {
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
