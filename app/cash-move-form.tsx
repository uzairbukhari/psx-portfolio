'use client';
// Deposit, withdrawal or a transfer between two cash accounts, inside the Add transaction dialog.
import { useMemo, useState } from 'react';
import { applyCashMove } from '@/lib/apply-rows';
import { cashBalance, type CashAsset } from '@/lib/cash';
import { money, type Portfolio } from '@/lib/portfolio';

export type CashMove = 'deposit' | 'withdraw' | 'transfer';

export default function CashMoveForm({
  portfolio,
  type,
  today,
  busy,
  initial,
  onSave,
}: {
  portfolio: Portfolio;
  type: CashMove;
  today: string;
  busy: boolean;
  initial?: { date: string; amount: number | null; note: string };
  onSave: (next: Portfolio, message: string) => void;
}) {
  const accounts = (portfolio.assets ?? []).filter((a): a is CashAsset => a.kind === 'cash');
  const [accountId, setAccountId] = useState(accounts[0]?.id ?? '');
  const [toId, setToId] = useState(accounts[1]?.id ?? '');
  const [name, setName] = useState('');
  const [date, setDate] = useState(initial?.date ?? today);
  const [amount, setAmount] = useState(initial?.amount ? String(initial.amount) : '');
  const [note, setNote] = useState(initial?.note ?? '');
  const value = Number(amount.replace(/,/g, ''));
  const check = useMemo(() => {
    if (!amount) return { next: null, error: '' };
    try {
      return { next: applyCashMove(portfolio, { type, accountId, toId, name, date, amount: value, note: note.trim() }), error: '' };
    } catch (e) {
      return { next: null, error: e instanceof Error ? e.message : String(e) };
    }
  }, [portfolio, type, accountId, toId, name, date, amount, value, note]);
  const balance = (p: Portfolio, id: string) => {
    const a = (p.assets ?? []).find((x): x is CashAsset => x.kind === 'cash' && x.id === id);
    return a ? cashBalance(a) : 0;
  };
  const nameOf = (id: string) => accounts.find((a) => a.id === id)?.name ?? (name.trim() || 'New account');

  if (type !== 'deposit' && accounts.length < (type === 'transfer' ? 2 : 1))
    return (
      <p className="notice">
        {type === 'transfer' ? 'A transfer needs two cash accounts in this portfolio.' : 'There is no cash account in this portfolio yet.'} Record a deposit first to create one.
      </p>
    );
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (check.next) onSave(check.next, { deposit: 'Deposit saved.', withdraw: 'Withdrawal saved.', transfer: 'Transfer saved.' }[type]);
      }}
    >
      <div className="form-grid">
        <label>
          {type === 'deposit' ? 'Into account' : 'From account'}
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            {type === 'deposit' && <option value="">New account</option>}
          </select>
        </label>
        {type === 'transfer' && (
          <label>
            To account
            <select value={toId} onChange={(e) => setToId(e.target.value)}>
              {accounts.map((a) => <option key={a.id} value={a.id} disabled={a.id === accountId}>{a.name}</option>)}
            </select>
          </label>
        )}
        {type === 'deposit' && !accountId && (
          <label>
            Account name
            <input value={name} maxLength={80} placeholder="Savings account" onChange={(e) => setName(e.target.value)} />
          </label>
        )}
        <label>
          Date
          <input type="date" max={today} value={date} required onChange={(e) => setDate(e.target.value)} />
        </label>
        <label>
          Amount (PKR)
          <input inputMode="decimal" autoFocus required value={amount} onChange={(e) => setAmount(e.target.value)} />
        </label>
        <label className="wide">
          Note
          <input value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
        </label>
      </div>
      {check.error && <p className="tx-problem" role="alert">{check.error}</p>}
      {check.next && (
        <dl className="tx-effect">
          {(type === 'transfer' ? [accountId, toId] : [accountId]).map((id) => (
            <div key={id || 'new'}>
              <dt>{nameOf(id)}</dt>
              <dd>
                {id && <s>{money(balance(portfolio, id))}</s>} {money(id ? balance(check.next!, id) : value)}
              </dd>
            </div>
          ))}
        </dl>
      )}
      <div className="tx-foot">
        <span className="muted">Counts in your net worth, never as a gain.</span>
        <button type="submit" disabled={busy || !check.next}>Save</button>
      </div>
    </form>
  );
}
