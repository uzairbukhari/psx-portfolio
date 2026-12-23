'use client';
// "Type or paste" in the Add transaction dialog: one typed line, or a whole table copied from a sheet or CSV file.
// Everything is read and checked on this device; nothing is saved until the person confirms.
import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { CircleAlert, CircleCheck, CopyCheck, FileUp } from 'lucide-react';
import { applyRows } from '@/lib/apply-rows';
import type { Portfolio } from '@/lib/portfolio';
import { MAX_BULK_LINES, parseBulk } from '@/lib/quick-entry';

const EXAMPLE = 'buy 100 MEBL @ 320 on 1 dec\nsell 50 LUCK 1200 yesterday fees 90\ndividend OGDC 4.5\ndeposit 50000';
const TEMPLATE = 'Type,Symbol,Date,Shares,Price,Fees,Note\nBuy,MEBL,2026-01-15,100,320.50,96,First buy\n';
const ICON = { ok: CircleCheck, duplicate: CopyCheck, error: CircleAlert };

export default function QuickAdd({
  portfolio,
  today,
  busy,
  onSave,
}: {
  portfolio: Portfolio;
  today: string;
  busy: boolean;
  onSave: (next: Portfolio, added: number, newTickers: string[]) => void;
}) {
  const [text, setText] = useState('');
  const [duplicates, setDuplicates] = useState(false);
  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const settled = useDeferredValue(text);
  const lines = useMemo(() => parseBulk(settled, today), [settled, today]);
  const plan = useMemo(
    () => applyRows(portfolio, lines.flatMap((l, index) => (l.result.ok ? [{ index, row: l.result.row }] : [])), { keepDuplicates: duplicates }),
    [portfolio, lines, duplicates],
  );
  const state = new Map(plan.rows.map((r) => [r.index, r]));
  const shown = lines.map((l, i) => ({ key: l.line, text: l.text, ...(l.result.ok ? state.get(i)! : { state: 'error' as const, message: l.result.error }) }));
  const failed = shown.filter((r) => r.state === 'error').length;
  const repeats = shown.filter((r) => r.state === 'duplicate').length;
  const template = `data:text/csv;charset=utf-8,${encodeURIComponent(TEMPLATE)}`;

  return (
    <div className="qa">
      <label>
        Type entries, one per line, or paste rows from a sheet
        <textarea
          className="qa-text"
          rows={6}
          autoFocus
          spellCheck={false}
          value={text}
          placeholder={EXAMPLE}
          onChange={(e) => setText(e.target.value)}
        />
      </label>
      <div className="qa-tools">
        <button type="button" data-slot="ui-btn" className="ui-btn" onClick={() => file.current?.click()}>
          <FileUp size={15} aria-hidden="true" /> Open a CSV file
        </button>
        <a href={template} download="sipwise-transactions.csv">Download a template</a>
        <input
          ref={file}
          type="file"
          accept=".csv,.txt,text/csv,text/plain"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            setError('');
            if (f.size > 1_000_000) return setError('That file is larger than 1 MB. Broker statements go through Import instead.');
            setText(await f.text());
          }}
        />
      </div>
      {error && <p className="notice error" role="alert">{error}</p>}
      {shown.length > 0 && (
        <ol className="qa-rows" aria-label="What will be saved">
          {shown.map((r) => {
            const Icon = ICON[r.state];
            return (
              <li key={r.key} data-state={r.state}>
                <Icon size={15} aria-hidden="true" />
                <span>
                  {r.state === 'ok' ? r.message : r.text}
                  {r.state !== 'ok' && <small>{r.message}</small>}
                </span>
              </li>
            );
          })}
        </ol>
      )}
      {lines.length >= MAX_BULK_LINES && <p className="muted">Only the first {MAX_BULK_LINES} rows are read at a time.</p>}
      {(repeats > 0 || duplicates) && (
        <label className="check-row">
          <input type="checkbox" checked={duplicates} onChange={(e) => setDuplicates(e.target.checked)} />
          Add rows that look already recorded
        </label>
      )}
      <div className="tx-foot">
        <span className="muted">
          {shown.length === 0 ? 'Dates default to today.' : `${plan.added} ready${repeats ? `, ${repeats} already recorded` : ''}${failed ? `, ${failed} to fix` : ''}`}
        </span>
        <button type="button" disabled={busy || plan.added === 0 || text !== settled} onClick={() => onSave(plan.next, plan.added, plan.newTickers)}>
          {plan.added > 1 ? `Save ${plan.added} entries` : 'Save entry'}
        </button>
      </div>
    </div>
  );
}
