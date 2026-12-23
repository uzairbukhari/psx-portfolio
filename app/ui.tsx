'use client';
// Small building blocks of the signed-in pages. Styles are in ui.css.
import { useEffect, useRef, type CSSProperties, type ReactNode } from 'react';
import { ArrowDown, ArrowUp } from 'lucide-react';
import { money } from '@/lib/portfolio';

export const bar = (color: string): CSSProperties => ({ '--bar': color }) as CSSProperties;
export const signedPct = (n: number, digits = 2) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n).toFixed(digits)}%`;
export const signedMoney = (n: number, format: (n: number) => string = money) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${format(Math.abs(n))}`;
export const toneOf = (n: number | null | undefined) => (n === null || n === undefined || n === 0 ? undefined : n > 0 ? 'pos' : 'neg');
export const shortDay = (date: string, year = false) =>
  new Date(`${date}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}), timeZone: 'UTC' });
export const monthName = (month: string, long = false) =>
  new Date(`${month}-15T12:00:00Z`).toLocaleDateString('en-GB', { month: 'short', ...(long ? { year: 'numeric' } : {}), timeZone: 'UTC' });

/** A change with its direction: an arrow and a colour, never colour alone. `amount` is rupees, `percent` a percentage. */
export function Delta({ amount, percent, badge, children }: { amount?: number | null; percent?: number | null; badge?: boolean; children?: ReactNode }) {
  const n = amount ?? percent;
  if (n === null || n === undefined) return <span className="ui-delta">—</span>;
  const Icon = n > 0 ? ArrowUp : n < 0 ? ArrowDown : null;
  return (
    <span className="ui-delta" data-dir={n > 0 ? 'up' : n < 0 ? 'down' : undefined} data-badge={badge || undefined}>
      {Icon && <Icon size={12} strokeWidth={2.4} aria-label={n > 0 ? 'up' : 'down'} />}
      {amount !== undefined && amount !== null && money(Math.abs(amount))}
      {amount !== undefined && amount !== null && percent !== undefined && percent !== null && ' · '}
      {percent !== undefined && percent !== null && `${Math.abs(percent).toFixed(2)}%`}
      {children}
    </span>
  );
}

export function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: readonly { value: T; label: string; count?: number }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="ui-seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" data-slot="seg" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
          {o.count !== undefined && <b>{o.count}</b>}
        </button>
      ))}
    </div>
  );
}

export function Card({ title, note, action, children, span, label, className }: { title?: ReactNode; note?: ReactNode; action?: ReactNode; children: ReactNode; span?: number; label?: string; className?: string }) {
  return (
    <section className={`ui-card${className ? ` ${className}` : ''}`} data-span={span} aria-label={label ?? (typeof title === 'string' ? title : undefined)}>
      {(title || action) && (
        <header>
          <div>
            {title && <h2>{title}</h2>}
            {note && <p>{note}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

export type Stat = { label: string; value: ReactNode; note?: ReactNode; tone?: 'pos' | 'neg'; title?: string };
export function Stats({ items, label }: { items: (Stat | null | false)[]; label: string }) {
  return (
    <dl className="ui-stats" aria-label={label}>
      {items.map(
        (s) =>
          s && (
            <div key={s.label} title={s.title}>
              <dt>{s.label}</dt>
              <dd className={s.tone}>
                {s.value}
                {s.note && <small>{s.note}</small>}
              </dd>
            </div>
          ),
      )}
    </dl>
  );
}

export type BarRow = { key: string; name: ReactNode; amount?: ReactNode; share: number; color?: string; warn?: boolean; target?: number; onClick?: () => void };
/** Parts of a whole as labelled bars; `scale` sets what a full bar means (the largest share by default). */
export function Bars({ rows, scale, label }: { rows: BarRow[]; scale?: number; label: string }) {
  const full = scale ?? Math.max(1, ...rows.map((r) => Math.max(r.share, r.target ?? 0)));
  return (
    <ul className="ui-bars" aria-label={label}>
      {rows.map((r) => (
        <li key={r.key} data-warn={r.warn || undefined} style={r.color ? bar(r.color) : undefined}>
          {r.onClick ? (
            <button type="button" data-slot="link" className="name ui-link" onClick={r.onClick}>{r.name}</button>
          ) : (
            <span className="name">{r.name}</span>
          )}
          <span className="amt">{r.amount}</span>
          <span className="pc">{r.share.toFixed(1)}%</span>
          <span className="track" aria-hidden="true">
            <i style={{ width: `${Math.min(100, (Math.max(0, r.share) / full) * 100)}%` }} />
            {r.target !== undefined && r.target > 0 && <u style={{ left: `${Math.min(100, (r.target / full) * 100)}%` }} />}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function Empty({ icon, title, children, action }: { icon?: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="ui-empty">
      {icon}
      <b>{title}</b>
      {children && <p>{children}</p>}
      {action}
    </div>
  );
}

/** Calls `onMore` when `n` changes by the keyboard arrows inside a list of rows (used by tables). */
export function useRowKeys(onOpen: (index: number) => void) {
  const open = useRef(onOpen);
  useEffect(() => {
    open.current = onOpen;
  });
  return (e: React.KeyboardEvent<HTMLElement>) => {
    const rows = [...e.currentTarget.querySelectorAll<HTMLElement>('tr[tabindex]')];
    const at = rows.indexOf(document.activeElement as HTMLElement);
    if (at < 0) return;
    const go = { ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: rows.length - 1 }[e.key];
    if (go !== undefined) {
      e.preventDefault();
      rows[Math.max(0, Math.min(rows.length - 1, go))]?.focus();
    } else if (e.key === 'Enter' && document.activeElement === rows[at]) open.current(at);
  };
}
